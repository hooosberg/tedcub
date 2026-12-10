import {
  getNotificationSound,
  type NotificationSoundId,
  type SoundPreferences,
  type SoundSlotId,
} from "./sound-catalog";

let sharedAudioCtx: AudioContext | null = null;
const decodedBufferCache = new Map<string, Promise<AudioBuffer | null>>();
let activePreviewSource: AudioBufferSourceNode | null = null;
let activePreviewHtmlAudio: HTMLAudioElement | null = null;
let unlockListenersAttached = false;
const lastPlayedAtBySlot: Record<SoundSlotId, number> = {
  chatDone: 0,
  scheduleTrigger: 0,
};

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function getOrCreateAudioContext(): AudioContext | null {
  if (sharedAudioCtx) return sharedAudioCtx;
  const Ctor = getAudioContextConstructor();
  if (!Ctor) return null;
  try {
    sharedAudioCtx = new Ctor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function initSoundEngineUnlock(): void {
  if (typeof window === "undefined" || unlockListenersAttached) return;
  unlockListenersAttached = true;
  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
  };
  window.addEventListener("pointerdown", unlock, { passive: true, capture: true });
  window.addEventListener("keydown", unlock, { passive: true, capture: true });
}

function stopActivePreview(): void {
  if (activePreviewSource) {
    try {
      activePreviewSource.stop();
      activePreviewSource.disconnect();
    } catch {
      // ignore already stopped source
    }
    activePreviewSource = null;
  }
  if (activePreviewHtmlAudio) {
    try {
      activePreviewHtmlAudio.pause();
      activePreviewHtmlAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activePreviewHtmlAudio = null;
  }
}

async function loadDecodedBuffer(url: string, ctx: AudioContext): Promise<AudioBuffer | null> {
  const cached = decodedBufferCache.get(url);
  if (cached) return cached;

  const task = (async () => {
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const arr = await resp.arrayBuffer();
      return await ctx.decodeAudioData(arr);
    } catch {
      return null;
    }
  })();

  decodedBufferCache.set(url, task);
  const resolved = await task;
  if (!resolved) {
    decodedBufferCache.delete(url);
  }
  return resolved;
}

async function playViaHtmlAudio(url: string, volume: number, isPreview: boolean): Promise<void> {
  if (typeof Audio === "undefined") return;
  try {
    const audio = new Audio(url);
    audio.volume = Math.min(1, Math.max(0, volume));
    audio.preload = "auto";
    if (isPreview) {
      activePreviewHtmlAudio = audio;
      audio.addEventListener(
        "ended",
        () => {
          if (activePreviewHtmlAudio === audio) {
            activePreviewHtmlAudio = null;
          }
        },
        { once: true },
      );
    }
    await audio.play();
  } catch {
    // Autoplay/device errors are non-fatal for notification cues
  }
}

export async function playSoundById(
  soundId: NotificationSoundId,
  volume: number,
  options?: { isPreview?: boolean },
): Promise<void> {
  const clampedVol = Math.min(1, Math.max(0, volume));
  if (clampedVol <= 0.005) return;

  const descriptor = getNotificationSound(soundId);
  const isPreview = Boolean(options?.isPreview);
  if (isPreview) {
    stopActivePreview();
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) {
    await playViaHtmlAudio(descriptor.audioUrl, clampedVol, isPreview);
    return;
  }

  try {
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const buffer = await loadDecodedBuffer(descriptor.audioUrl, ctx);
    if (!buffer) {
      await playViaHtmlAudio(descriptor.audioUrl, clampedVol, isPreview);
      return;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.value = clampedVol;

    source.connect(gain);
    gain.connect(ctx.destination);

    if (isPreview) {
      activePreviewSource = source;
      source.onended = () => {
        if (activePreviewSource === source) {
          activePreviewSource = null;
        }
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
    } else {
      source.onended = () => {
        try {
          source.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
    }

    source.start(0);
  } catch {
    await playViaHtmlAudio(descriptor.audioUrl, clampedVol, isPreview);
  }
}

export function previewNotificationSound(
  soundId: NotificationSoundId,
  volume: number,
): Promise<void> {
  return playSoundById(soundId, Math.max(0.15, volume), { isPreview: true });
}

export function playNotificationSlotSound(
  slot: SoundSlotId,
  prefs: SoundPreferences,
): void {
  if (!prefs.enabled || prefs.volume <= 0.005) return;
  if (slot === "chatDone" && !prefs.chatDoneEnabled) return;
  if (slot === "scheduleTrigger" && !prefs.scheduleTriggerEnabled) return;

  const now = Date.now();
  if (now - lastPlayedAtBySlot[slot] < 400) {
    return;
  }
  lastPlayedAtBySlot[slot] = now;

  const soundId =
    slot === "chatDone" ? prefs.chatDoneSound : prefs.scheduleTriggerSound;
  void playSoundById(soundId, prefs.volume, { isPreview: false });
}
