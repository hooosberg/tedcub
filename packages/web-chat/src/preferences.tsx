import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { translate, type AppLanguage, type I18nKey } from "./i18n";
import { shellBridge } from "./shell-bridge";
import {
  DEFAULT_SOUND_PREFERENCES,
  initSoundEngineUnlock,
  normalizeSoundPreferences,
  type SoundPreferences,
} from "./audio";

export type AppThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const PREFERENCES_STORAGE_KEY = "tedcub_app_preferences_v2";
const LEGACY_PREFERENCES_STORAGE_KEY = "tedcub_app_preferences_v1";

interface PersistedPreferences {
  theme: AppThemeMode;
  language: AppLanguage;
  sound: SoundPreferences;
}

function isNativeMacShell(): boolean {
  return (
    typeof document !== "undefined" &&
    document.documentElement.dataset.tedcubShell === "macos"
  );
}

function getSystemTheme(): ResolvedTheme {
  if (typeof document !== "undefined") {
    const nativeAppearance = document.documentElement.dataset.tedcubSystemAppearance;
    if (nativeAppearance === "dark" || nativeAppearance === "light") {
      return nativeAppearance;
    }
  }
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "light";
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function detectDefaultLanguage(): AppLanguage {
  // English-first global default; users can switch to Simplified Chinese anytime with one click
  return "en";
}

export function loadAppPreferences(): PersistedPreferences {
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedPreferences>;
      const theme: AppThemeMode =
        parsed.theme === "light" || parsed.theme === "dark" || parsed.theme === "system"
          ? parsed.theme
          : "system";
      const language: AppLanguage =
        parsed.language === "zh-CN" || parsed.language === "en"
          ? parsed.language
          : detectDefaultLanguage();
      const sound = normalizeSoundPreferences(parsed.sound);
      return { theme, language, sound };
    }

    // One-time migration from v1 (where default theme was hardcoded to "light"):
    // preserve language preference and unify appearance to follow OS system channel ("system").
    const legacyRaw = window.localStorage.getItem(LEGACY_PREFERENCES_STORAGE_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as Partial<PersistedPreferences>;
      const language: AppLanguage =
        parsed.language === "zh-CN" || parsed.language === "en"
          ? parsed.language
          : detectDefaultLanguage();
      const migrated: PersistedPreferences = {
        theme: "system",
        language,
        sound: DEFAULT_SOUND_PREFERENCES,
      };
      saveAppPreferences(migrated);
      return migrated;
    }
  } catch {
    // ignore storage errors
  }
  return {
    theme: "system",
    language: detectDefaultLanguage(),
    sound: DEFAULT_SOUND_PREFERENCES,
  };
}

function saveAppPreferences(prefs: PersistedPreferences): void {
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function applyThemeToDocument(resolved: ResolvedTheme, language: AppLanguage): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
  root.lang = language;
}

export function bootstrapAppPreferences(): void {
  const prefs = loadAppPreferences();
  const resolved = prefs.theme === "system" ? getSystemTheme() : prefs.theme;
  applyThemeToDocument(resolved, prefs.language);
  void shellBridge.setAppearance?.(prefs.theme);
}

interface AppPreferencesContextValue {
  theme: AppThemeMode;
  resolvedTheme: ResolvedTheme;
  language: AppLanguage;
  sound: SoundPreferences;
  setTheme: (theme: AppThemeMode) => void;
  setLanguage: (lang: AppLanguage) => void;
  updateSound: (patch: Partial<SoundPreferences>) => void;
  t: (key: I18nKey) => string;
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null);

export function AppPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<PersistedPreferences>(() => loadAppPreferences());
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

  useEffect(() => {
    initSoundEngineUnlock();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    const handleNativeAppearance = (ev: Event) => {
      const detail = (ev as CustomEvent<{ appearance?: string }>).detail;
      if (detail?.appearance === "dark" || detail?.appearance === "light") {
        setSystemTheme(detail.appearance);
      }
    };
    window.addEventListener("tedcub:system-appearance", handleNativeAppearance);

    let nativeOccluded = document.documentElement.dataset.tedcubOccluded === "true";
    const syncOcclusionDataset = () => {
      const occluded = nativeOccluded || document.hidden;
      document.documentElement.dataset.tedcubOccluded = occluded ? "true" : "false";
    };
    const handleNativeOcclusion = (ev: Event) => {
      const detail = (ev as CustomEvent<{ occluded?: boolean }>).detail;
      if (typeof detail?.occluded === "boolean") {
        nativeOccluded = detail.occluded;
        syncOcclusionDataset();
      }
    };
    const handleVisibilityChange = () => {
      syncOcclusionDataset();
    };
    syncOcclusionDataset();
    window.addEventListener("tedcub:window-occlusion", handleNativeOcclusion);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (isNativeMacShell()) {
      void shellBridge.getSystemAppearance?.().then((appearance) => {
        if (!cancelled && (appearance === "dark" || appearance === "light")) {
          document.documentElement.dataset.tedcubSystemAppearance = appearance;
          setSystemTheme(appearance);
        }
      });
      return () => {
        cancelled = true;
        window.removeEventListener("tedcub:system-appearance", handleNativeAppearance);
        window.removeEventListener("tedcub:window-occlusion", handleNativeOcclusion);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      };
    }

    if (typeof window.matchMedia !== "function") {
      return () => {
        cancelled = true;
        window.removeEventListener("tedcub:system-appearance", handleNativeAppearance);
        window.removeEventListener("tedcub:window-occlusion", handleNativeOcclusion);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      };
    }

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? "dark" : "light");
    };
    setSystemTheme(mq.matches ? "dark" : "light");
    mq.addEventListener("change", onChange);
    return () => {
      cancelled = true;
      window.removeEventListener("tedcub:system-appearance", handleNativeAppearance);
      window.removeEventListener("tedcub:window-occlusion", handleNativeOcclusion);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      mq.removeEventListener("change", onChange);
    };
  }, []);

  const resolvedTheme: ResolvedTheme = prefs.theme === "system" ? systemTheme : prefs.theme;

  useEffect(() => {
    applyThemeToDocument(resolvedTheme, prefs.language);
  }, [resolvedTheme, prefs.language]);

  useEffect(() => {
    void shellBridge.setAppearance?.(prefs.theme);
  }, [prefs.theme]);

  const setTheme = useCallback((theme: AppThemeMode) => {
    setPrefs((prev) => {
      const next = { ...prev, theme };
      saveAppPreferences(next);
      return next;
    });
  }, []);

  const setLanguage = useCallback((language: AppLanguage) => {
    setPrefs((prev) => {
      const next = { ...prev, language };
      saveAppPreferences(next);
      return next;
    });
  }, []);

  const updateSound = useCallback((patch: Partial<SoundPreferences>) => {
    setPrefs((prev) => {
      const next = {
        ...prev,
        sound: normalizeSoundPreferences({ ...prev.sound, ...patch }),
      };
      saveAppPreferences(next);
      return next;
    });
  }, []);

  const t = useCallback((key: I18nKey) => translate(prefs.language, key), [prefs.language]);

  const value = useMemo<AppPreferencesContextValue>(
    () => ({
      theme: prefs.theme,
      resolvedTheme,
      language: prefs.language,
      sound: prefs.sound,
      setTheme,
      setLanguage,
      updateSound,
      t,
    }),
    [prefs.theme, prefs.language, prefs.sound, resolvedTheme, setTheme, setLanguage, updateSound, t],
  );

  return (
    <AppPreferencesContext.Provider value={value}>{children}</AppPreferencesContext.Provider>
  );
}

export function useAppPreferences(): AppPreferencesContextValue {
  const ctx = useContext(AppPreferencesContext);
  if (!ctx) {
    return {
      theme: "system",
      resolvedTheme: getSystemTheme(),
      language: "zh-CN",
      sound: DEFAULT_SOUND_PREFERENCES,
      setTheme: () => {},
      setLanguage: () => {},
      updateSound: () => {},
      t: (key) => translate("zh-CN", key),
    };
  }
  return ctx;
}
