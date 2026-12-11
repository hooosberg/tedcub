import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  FileQuestion,
  FolderOpen,
  Loader2,
  Maximize2,
  Music,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { api, type ArtifactMeta } from "../api";
import { useAppPreferences } from "../preferences";
import { shellBridge } from "../shell-bridge";
import { getFileExt, isImageFilePath } from "../utils/file-link";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { PdfReadOnlyPreview } from "./PdfReadOnlyPreview";

export interface PreviewTargetItem {
  path: string;
  label?: string;
}

function extToFenceLang(ext: string): string {
  const map: Record<string, string> = {
    ".ts": "typescript",
    ".tsx": "tsx",
    ".js": "javascript",
    ".jsx": "jsx",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".py": "python",
    ".rb": "ruby",
    ".swift": "swift",
    ".go": "go",
    ".rs": "rust",
    ".java": "java",
    ".kt": "kotlin",
    ".c": "c",
    ".cpp": "cpp",
    ".h": "c",
    ".hpp": "cpp",
    ".cs": "csharp",
    ".php": "php",
    ".json": "json",
    ".jsonl": "json",
    ".html": "html",
    ".htm": "html",
    ".css": "css",
    ".scss": "scss",
    ".less": "less",
    ".sh": "bash",
    ".zsh": "bash",
    ".bash": "bash",
    ".sql": "sql",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".toml": "toml",
    ".ini": "ini",
    ".xml": "xml",
    ".plist": "xml",
    ".svg": "xml",
    ".diff": "diff",
    ".patch": "diff",
    ".md": "markdown",
  };
  return map[ext.toLowerCase()] || "text";
}

function formatMediaClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const VIDEO_PLAYBACK_RATES = [1, 1.25, 1.5, 2, 0.75] as const;

/**
 * Dedicated crisp video player for the right preview drawer:
 * Avoids macOS 26+ WebKit Liquid Glass native `<video controls>` translucent
 * capsules blurring/hiding the progress track & volume slider in narrow panes.
 */
function VideoPreviewPlayer({
  src,
  isEn,
  onFailed,
}: {
  src: string;
  isEn: boolean;
  onFailed: () => void;
}) {
  const { resolvedTheme } = useAppPreferences();
  const isDark = resolvedTheme === "dark";
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [seeking, setSeeking] = useState(false);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setSeeking(false);
  }, [src]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      void v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, []);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.muted || v.volume === 0) {
      v.muted = false;
      if (v.volume === 0) {
        v.volume = 0.8;
      }
    } else {
      v.muted = true;
    }
  }, []);

  const handleVolumeChange = useCallback((nextVal: number) => {
    const v = videoRef.current;
    if (!v) return;
    const clamped = Math.max(0, Math.min(1, nextVal));
    v.volume = clamped;
    v.muted = clamped === 0;
  }, []);

  const handleSeek = useCallback((nextTime: number) => {
    const v = videoRef.current;
    setCurrentTime(nextTime);
    if (v && Number.isFinite(nextTime)) {
      v.currentTime = nextTime;
    }
  }, []);

  const cyclePlaybackRate = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const idx = VIDEO_PLAYBACK_RATES.indexOf(
      playbackRate as (typeof VIDEO_PLAYBACK_RATES)[number],
    );
    const next = VIDEO_PLAYBACK_RATES[(idx + 1) % VIDEO_PLAYBACK_RATES.length];
    v.playbackRate = next;
    setPlaybackRate(next);
  }, [playbackRate]);

  const handleFullscreen = useCallback(() => {
    const v = videoRef.current as (HTMLVideoElement & {
      webkitEnterFullscreen?: () => void;
      webkitRequestFullscreen?: () => void;
    }) | null;
    if (!v) return;
    if (typeof v.webkitEnterFullscreen === "function") {
      try {
        v.webkitEnterFullscreen();
        return;
      } catch {
        // fall through to standard fullscreen
      }
    }
    if (typeof v.requestFullscreen === "function") {
      void v.requestFullscreen().catch(() => {
        v.webkitRequestFullscreen?.();
      });
      return;
    }
    v.webkitRequestFullscreen?.();
  }, []);

  const progressPct =
    duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;
  const effectiveVolume = muted ? 0 : volume;
  const volumePct = Math.round(effectiveVolume * 100);
  const trackBg = isDark ? "rgba(148, 163, 184, 0.28)" : "rgba(148, 163, 184, 0.36)";
  const progressFill = isDark ? "#3b82f6" : "#2563eb";
  const volumeFill = isDark ? "#60a5fa" : "#0f172a";

  return (
    <div
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement) return;
        if (e.code === "Space") {
          e.preventDefault();
          togglePlay();
        } else if (e.code === "ArrowLeft" && videoRef.current) {
          e.preventDefault();
          videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 5);
        } else if (e.code === "ArrowRight" && videoRef.current) {
          e.preventDefault();
          videoRef.current.currentTime = Math.min(
            duration || videoRef.current.currentTime + 5,
            videoRef.current.currentTime + 5,
          );
        } else if (e.key.toLowerCase() === "m") {
          toggleMute();
        } else if (e.key.toLowerCase() === "f") {
          handleFullscreen();
        }
      }}
      className="flex min-h-[calc(100%+1px)] flex-col items-center justify-center gap-3 p-4 outline-none"
    >
      <div
        onClick={togglePlay}
        onDoubleClick={handleFullscreen}
        className="group relative flex max-w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-black shadow-sm"
      >
        <video
          ref={videoRef}
          key={src}
          src={src}
          playsInline
          preload="metadata"
          onError={onFailed}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setDuration(Number.isFinite(v.duration) ? v.duration : 0);
            setVolume(v.volume);
            setMuted(v.muted);
          }}
          onTimeUpdate={(e) => {
            if (!seeking) {
              setCurrentTime(e.currentTarget.currentTime);
            }
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onVolumeChange={(e) => {
            setVolume(e.currentTarget.volume);
            setMuted(e.currentTarget.muted);
          }}
          onRateChange={(e) => {
            setPlaybackRate(e.currentTarget.playbackRate);
          }}
          className="block max-h-[calc(78vh-92px)] w-auto max-w-full outline-none"
        />
        {!playing && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15 transition group-hover:bg-black/25">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-md transition group-hover:scale-105">
              <Play className="ml-0.5 h-5 w-5 fill-current" />
            </span>
          </div>
        )}
      </div>

      {/* Crisp High-Contrast Control Bar (always visible & sharp at any pane width) */}
      <div className="w-full max-w-3xl rounded-xl border border-slate-200/85 bg-white px-3 py-2.5 shadow-2xs">
        <div className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-left font-mono text-[11px] tabular-nums text-slate-600">
            {formatMediaClock(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 0}
            step={0.05}
            value={Math.min(currentTime, duration || 0)}
            disabled={duration <= 0}
            onPointerDown={() => setSeeking(true)}
            onPointerUp={() => setSeeking(false)}
            onBlur={() => setSeeking(false)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label={isEn ? "Playback progress" : "播放进度"}
            style={{
              background: `linear-gradient(to right, ${progressFill} 0%, ${progressFill} ${progressPct}%, ${trackBg} ${progressPct}%, ${trackBg} 100%)`,
            }}
            className="tedcub-sound-slider min-w-0 flex-1 disabled:cursor-default disabled:opacity-50"
          />
          <span className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-slate-500">
            {formatMediaClock(duration)}
          </span>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              title={playing ? (isEn ? "Pause" : "暂停") : isEn ? "Play" : "播放"}
              aria-label={playing ? (isEn ? "Pause" : "暂停") : isEn ? "Play" : "播放"}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-slate-900 text-white transition hover:bg-slate-800 active:scale-95"
            >
              {playing ? (
                <Pause className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={cyclePlaybackRate}
              title={isEn ? "Playback speed" : "切换播放倍速"}
              className="h-7 cursor-pointer rounded-lg border border-slate-200/90 bg-slate-50 px-2 font-mono text-[11px] font-medium tabular-nums text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
            >
              {playbackRate}x
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              title={muted || volume === 0 ? (isEn ? "Unmute" : "取消静音") : isEn ? "Mute" : "静音"}
              aria-label={muted || volume === 0 ? (isEn ? "Unmute" : "取消静音") : isEn ? "Mute" : "静音"}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              {muted || volume === 0 ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={effectiveVolume}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              aria-label={isEn ? "Volume" : "音量"}
              style={{
                background: `linear-gradient(to right, ${volumeFill} 0%, ${volumeFill} ${volumePct}%, ${trackBg} ${volumePct}%, ${trackBg} 100%)`,
              }}
              className="tedcub-sound-slider w-16 sm:w-20"
            />
            <button
              type="button"
              onClick={handleFullscreen}
              title={isEn ? "Fullscreen" : "全屏播放"}
              aria-label={isEn ? "Fullscreen" : "全屏播放"}
              className="ml-0.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Pure Read-Only Word (.docx) Renderer powered by `docx-preview` (lazy loaded on demand).
 */
function DocxReadOnlyPreview({
  rawUrl,
  expanded = false,
  onFailed,
}: {
  rawUrl: string;
  expanded?: boolean;
  onFailed: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setRendering(true);
    void (async () => {
      try {
        const [resp, docxMod] = await Promise.all([
          fetch(rawUrl),
          import("docx-preview"),
        ]);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const buf = await resp.arrayBuffer();
        if (cancelled || !containerRef.current) return;
        containerRef.current.innerHTML = "";
        await docxMod.renderAsync(buf, containerRef.current, undefined, {
          className: "tedcub-docx",
          inWrapper: false,
          ignoreWidth: true,
          ignoreHeight: true,
          breakPages: false,
          useBase64URL: true,
        });
      } catch {
        if (!cancelled) onFailed();
      } finally {
        if (!cancelled) setRendering(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rawUrl, onFailed]);

  return (
    <div className="relative min-h-full bg-[#fafbfc] p-4">
      {rendering && (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
        </div>
      )}
      <div
        ref={containerRef}
        className={`mx-auto overflow-x-auto rounded-xl border border-slate-200/80 bg-white p-6 text-[13.5px] leading-relaxed text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] [&_img]:max-w-full [&_img]:h-auto [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-slate-200 [&_td]:p-2 [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-50 [&_th]:p-2 ${
          expanded ? "max-w-5xl" : "max-w-3xl"
        }`}
      />
    </div>
  );
}

interface ParsedSheet {
  name: string;
  rows: string[][];
  truncatedRows: boolean;
}

const MAX_SHEET_ROWS = 400;
const MAX_SHEET_COLS = 40;

/**
 * Pure Read-Only Spreadsheet (.xlsx / .xls / .csv / .tsv) Renderer powered by SheetJS (`xlsx`).
 */
function SpreadsheetReadOnlyPreview({
  rawUrl,
  onFailed,
}: {
  rawUrl: string;
  onFailed: () => void;
}) {
  const [sheets, setSheets] = useState<ParsedSheet[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const [resp, XLSX] = await Promise.all([fetch(rawUrl), import("xlsx")]);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const buf = await resp.arrayBuffer();
        if (cancelled) return;
        const wb = XLSX.read(buf, { type: "array" });
        const parsed: ParsedSheet[] = wb.SheetNames.map((sheetName) => {
          const ws = wb.Sheets[sheetName];
          const rawRows = (XLSX.utils.sheet_to_json(ws, {
            header: 1,
            defval: "",
            blankrows: false,
          }) as unknown[][]) || [];
          const truncatedRows = rawRows.length > MAX_SHEET_ROWS;
          const sliced = rawRows.slice(0, MAX_SHEET_ROWS).map((row) =>
            (Array.isArray(row) ? row : [])
              .slice(0, MAX_SHEET_COLS)
              .map((cell) => (cell == null ? "" : String(cell))),
          );
          return {
            name: sheetName,
            rows: sliced,
            truncatedRows,
          };
        });
        setSheets(parsed);
        setActiveIdx(0);
      } catch {
        if (!cancelled) onFailed();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rawUrl, onFailed]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
    );
  }

  const current = sheets[activeIdx] || sheets[0];
  if (!current || current.rows.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-slate-400">
        空白表格
      </div>
    );
  }

  const colCount = Math.max(1, ...current.rows.map((r) => r.length));
  const headerRow = current.rows[0] || [];
  const bodyRows = current.rows.slice(1);

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      {sheets.length > 1 && (
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-200/75 bg-slate-50/80 px-3 py-1.5">
          {sheets.map((s, idx) => (
            <button
              key={s.name}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`shrink-0 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition ${
                idx === activeIdx
                  ? "bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200/80"
                  : "text-slate-500 hover:bg-white/60 hover:text-slate-800"
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-[12px] text-slate-700">
          <thead className="sticky top-0 z-10 bg-slate-100 text-[11.5px] font-semibold text-slate-800">
            <tr>
              {Array.from({ length: colCount }).map((_, cIdx) => (
                <th
                  key={cIdx}
                  className="border-b border-r border-slate-200/80 px-3 py-2 whitespace-nowrap"
                >
                  {headerRow[cIdx] || ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bodyRows.map((row, rIdx) => (
              <tr key={rIdx} className="even:bg-slate-50/55 hover:bg-blue-50/35">
                {Array.from({ length: colCount }).map((_, cIdx) => (
                  <td
                    key={cIdx}
                    className="max-w-[280px] truncate border-b border-r border-slate-100 px-3 py-1.5"
                    title={row[cIdx] || ""}
                  >
                    {row[cIdx] || ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CannotOpenState({
  isEn,
  reason,
  isDirectory,
  openingFolder,
  revealError,
  onOpenFolder,
}: {
  isEn: boolean;
  reason?: string | null;
  isDirectory?: boolean;
  openingFolder: boolean;
  revealError?: string | null;
  onOpenFolder: () => void;
}) {
  const subtitle = isDirectory
    ? isEn
      ? "Folders can be opened directly in Finder."
      : "这是一个文件夹，可在访达中直接打开"
    : reason ||
      (isEn
        ? "Preview is not supported for this file or it may have been moved."
        : "暂不支持内置预览此文件，或文件已被移动/删除");

  return (
    <div className="flex h-full select-none flex-col items-center justify-center p-6 text-center">
      <FileQuestion className="mb-2.5 h-8 w-8 text-slate-300" />
      <div className="text-[13px] font-medium text-slate-700">
        {isEn ? "Unable to open file" : "文件无法打开"}
      </div>
      <div className="mt-1 max-w-[260px] text-[11.5px] leading-relaxed text-slate-400">
        {subtitle}
      </div>
      <button
        type="button"
        disabled={openingFolder}
        onClick={onOpenFolder}
        className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3.5 py-1.5 text-[12px] font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
      >
        {openingFolder ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />
        ) : (
          <FolderOpen className="h-3.5 w-3.5 text-slate-500" />
        )}
        <span>
          {isDirectory
            ? isEn
              ? "Open Folder"
              : "打开文件夹"
            : isEn
              ? "Open Containing Folder"
              : "打开所在文件夹"}
        </span>
      </button>
      {revealError && (
        <div className="mt-2.5 max-w-[260px] text-[11px] text-rose-500">
          {revealError}
        </div>
      )}
    </div>
  );
}

/**
 * Built-in Minimalist Read-Only File Reader Tab Body
 *
 * - Top sub-bar: ONLY clickable file path (click = copy path) on the left + Open Folder icon on the right.
 * - Pure read-only preview across Markdown, Word (.docx), Excel/CSV, PDF, SVG, Images, Video, Audio, HTML, and Code/Text.
 * - Unsupported or unreadable files render a calm centered "文件无法打开" state with a direct "打开所在文件夹" button.
 */
export function ArtifactTabContent({
  targetPath,
  expanded = false,
  onOpenArtifact,
}: {
  targetPath: string;
  expanded?: boolean;
  onOpenArtifact?: (path: string, label?: string) => void;
}) {
  const { language } = useAppPreferences();
  const isEn = language === "en";
  const [artifact, setArtifact] = useState<ArtifactMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [failReason, setFailReason] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);
  const [openingFolder, setOpeningFolder] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const trimmedTarget = targetPath.trim();
  const isDataImageTarget = /^data:image\//i.test(trimmedTarget);
  const isRemoteHttpImageTarget =
    /^https?:\/\//i.test(trimmedTarget) && isImageFilePath(trimmedTarget);
  const isExternalImageTarget = isDataImageTarget || isRemoteHttpImageTarget;

  useEffect(() => {
    let cancelled = false;
    setArtifact(null);
    setFailed(false);
    setFailReason(null);
    setRevealError(null);
    setZoomed(false);

    if (isExternalImageTarget) {
      const ext = getFileExt(trimmedTarget) || ".png";
      const urlName = isDataImageTarget
        ? `image${ext}`
        : decodeURIComponent(trimmedTarget.split(/[?#]/)[0].split("/").pop() || `image${ext}`);
      setArtifact({
        name: urlName,
        path: trimmedTarget,
        dirPath: "",
        ext,
        isDirectory: false,
        size: 0,
        mtime: "",
        mimeType: ext === ".svg" ? "image/svg+xml" : "image/*",
        previewKind: ext === ".svg" ? "svg" : "image",
        rawUrl: trimmedTarget,
      });
      setLoading(false);
      return;
    }

    setLoading(true);

    void (async () => {
      try {
        const res = await api.getArtifactMeta(targetPath);
        if (cancelled) return;
        if (res.artifact.isDirectory || res.artifact.previewKind === "unsupported") {
          setArtifact(res.artifact);
          setFailed(true);
          setFailReason(
            res.artifact.isDirectory
              ? null
              : isEn
                ? `Built-in preview does not support ${res.artifact.ext || "this"} files.`
                : `暂不支持内置预览${res.artifact.ext ? ` ${res.artifact.ext}` : "此类"}格式文件`,
          );
        } else {
          setArtifact(res.artifact);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "";
        setArtifact(null);
        setFailed(true);
        if (msg.includes("不存在") || msg.includes("404")) {
          setFailReason(isEn ? "File not found or may have been removed." : "文件不存在，可能已被移动或清理");
        } else if (msg) {
          setFailReason(msg);
        } else {
          setFailReason(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [targetPath, isEn, isExternalImageTarget, isDataImageTarget, trimmedTarget]);

  const displayPath = artifact?.path || targetPath;
  const toolbarPathText = isDataImageTarget
    ? isEn
      ? "Inline Image"
      : "内联图片"
    : displayPath;

  const handleOpenFolder = async () => {
    if (openingFolder) return;
    setOpeningFolder(true);
    setRevealError(null);
    try {
      let okNative = false;
      try {
        okNative = await shellBridge.revealInFileManager(displayPath);
      } catch {
        okNative = false;
      }
      if (!okNative) {
        const res = await api.revealArtifact(displayPath);
        if (!res?.ok) {
          throw new Error(isEn ? "Folder not found" : "未找到对应的文件夹");
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : isEn
            ? "Unable to open folder"
            : "无法打开所在文件夹";
      console.error("打开文件夹失败：", err);
      setRevealError(msg);
    } finally {
      setOpeningFolder(false);
    }
  };

  const handleCopyPath = async () => {
    try {
      await navigator.clipboard.writeText(displayPath);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1400);
    } catch {
      // ignore silently
    }
  };

  const handleRenderFailure = useCallback(() => {
    setFailed(true);
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
      {/* Ultra-Minimal Top Toolbar: Left = Click Path to Copy, Right = Open Folder */}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-3">
        <button
          type="button"
          onClick={() => void handleCopyPath()}
          title={isEn ? `${displayPath} (Click to copy)` : `${displayPath}（点击复制路径）`}
          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left outline-none"
        >
          <code className="min-w-0 truncate font-mono text-[11px] text-slate-500 transition group-hover:text-slate-900">
            {toolbarPathText}
          </code>
          {copiedPath && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600">
              <Check className="h-2.5 w-2.5" />
              {isEn ? "Copied" : "已复制"}
            </span>
          )}
        </button>

        {isRemoteHttpImageTarget ? (
          <a
            href={displayPath}
            target="_blank"
            rel="noopener noreferrer"
            title={isEn ? "Open image in browser" : "在浏览器中打开原图"}
            aria-label={isEn ? "Open image in browser" : "在浏览器中打开原图"}
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : !isDataImageTarget ? (
          <button
            type="button"
            disabled={openingFolder}
            onClick={() => void handleOpenFolder()}
            title={isEn ? "Show in Finder" : "打开所在文件夹"}
            aria-label={isEn ? "Show in Finder" : "打开所在文件夹"}
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 disabled:cursor-wait disabled:opacity-60"
          >
            {openingFolder ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FolderOpen className="h-3.5 w-3.5" />
            )}
          </button>
        ) : null}
      </div>
      {revealError && !failed && (
        <div className="shrink-0 border-b border-rose-100 bg-rose-50/80 px-3 py-1.5 text-[11px] text-rose-600">
          {revealError}
        </div>
      )}

      {/* Main Read-Only Preview Surface */}
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden bg-[#fafbfc]">
        {loading ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        ) : failed || !artifact ? (
          <CannotOpenState
            isEn={isEn}
            reason={failReason}
            isDirectory={artifact?.isDirectory}
            openingFolder={openingFolder}
            revealError={revealError}
            onOpenFolder={() => void handleOpenFolder()}
          />
        ) : artifact.previewKind === "image" || artifact.previewKind === "svg" ? (
          <div className="flex min-h-[calc(100%+1px)] items-center justify-center overflow-auto p-4">
            <img
              src={artifact.rawUrl}
              alt={artifact.name}
              onError={handleRenderFailure}
              onClick={() => setZoomed((z) => !z)}
              className={`rounded-xl border border-slate-200/80 bg-white object-contain shadow-xs transition-[transform,opacity] duration-150 ${
                artifact.previewKind === "svg" ? "p-4" : ""
              } ${
                zoomed
                  ? "max-w-none cursor-zoom-out"
                  : "max-h-[78vh] max-w-full cursor-zoom-in"
              }`}
            />
          </div>
        ) : artifact.previewKind === "video" ? (
          <VideoPreviewPlayer
            src={artifact.rawUrl}
            isEn={isEn}
            onFailed={handleRenderFailure}
          />
        ) : artifact.previewKind === "audio" ? (
          <div className="flex min-h-[calc(100%+1px)] flex-col items-center justify-center gap-4 p-6">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-cyan-600 shadow-xs ring-1 ring-slate-200/80">
              <Music className="h-6 w-6" />
            </div>
            <div className="max-w-xs truncate text-xs font-medium text-slate-700">
              {artifact.name}
            </div>
            <audio
              key={artifact.path}
              src={artifact.rawUrl}
              controls
              preload="metadata"
              onError={handleRenderFailure}
              className="w-full max-w-sm"
            />
          </div>
        ) : artifact.previewKind === "pdf" ? (
          <PdfReadOnlyPreview
            key={artifact.path}
            rawUrl={artifact.rawUrl}
            name={artifact.name}
            isEn={isEn}
            expanded={expanded}
            onFailed={handleRenderFailure}
          />
        ) : artifact.previewKind === "html" ? (
          <iframe
            key={artifact.path}
            title={artifact.name}
            src={artifact.rawUrl}
            sandbox="allow-scripts allow-forms"
            className="h-full w-full border-0 bg-white"
          />
        ) : artifact.previewKind === "docx" ? (
          <DocxReadOnlyPreview
            rawUrl={artifact.rawUrl}
            expanded={expanded}
            onFailed={handleRenderFailure}
          />
        ) : artifact.previewKind === "spreadsheet" ? (
          <SpreadsheetReadOnlyPreview rawUrl={artifact.rawUrl} onFailed={handleRenderFailure} />
        ) : artifact.previewKind === "markdown" ? (
          <div
            className={`mx-auto min-h-[calc(100%+1px)] w-full bg-white px-5 py-5 text-[14px] leading-relaxed text-slate-800 ${
              expanded ? "max-w-4xl" : "max-w-3xl"
            }`}
          >
            <MarkdownRenderer
              text={artifact.textContent || ""}
              softWrap
              allowHtml
              baseDir={artifact.dirPath}
              onOpenArtifact={onOpenArtifact}
            />
          </div>
        ) : artifact.previewKind === "text" ? (
          <div className="min-h-[calc(100%+1px)] p-4">
            <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <pre className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] font-mono text-[12.5px] leading-[1.7] text-slate-700">
                {artifact.textContent || ""}
              </pre>
            </div>
          </div>
        ) : artifact.textContent !== undefined ? (
          <div className="min-h-[calc(100%+1px)] p-3.5">
            <MarkdownRenderer
              text={`\`\`\`${extToFenceLang(artifact.ext)}\n${artifact.textContent}\n\`\`\``}
              softWrap
            />
          </div>
        ) : (
          <CannotOpenState
            isEn={isEn}
            reason={failReason}
            isDirectory={artifact?.isDirectory}
            openingFolder={openingFolder}
            revealError={revealError}
            onOpenFolder={() => void handleOpenFolder()}
          />
        )}
      </div>
    </div>
  );
}
