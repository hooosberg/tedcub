import React, { useEffect, useMemo, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import {
  ArrowUp,
  AtSign,
  Check,
  ChevronDown,
  FileText,
  Folder,
  Image as ImageIcon,
  Loader2,
  Plus,
  Settings2,
  Square,
  Upload,
  X,
} from "lucide-react";
import {
  api,
  type ChatAttachment,
  type HealthInfo,
  type Persona,
  type SopHubSnapshot,
  type VirtualRoom,
} from "../api";
import {
  defaultComposerPluginRegistry,
  type ActiveTriggerResolution,
  type ComposerPluginRegistry,
  type ComposerSuggestion,
} from "../composer";
import { useAppPreferences } from "../preferences";
import { shellBridge, type NativePickedLocalPathItem } from "../shell-bridge";
import { PersonaAvatar } from "./PersonaAvatar";

const MAX_TEXTAREA_HEIGHT_PX = 180;

function formatBytes(size: number): string {
  if (size < 1024) return `${size}B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`;
  return `${(size / (1024 * 1024)).toFixed(1)}MB`;
}

function getProviderShortLabel(
  health: HealthInfo | null | undefined,
  isZh: boolean,
): string {
  if (!health) return isZh ? "模型" : "Model";
  const matched = health.providers?.find((p) => p.id === health.llm.mode);
  if (matched) return (isZh ? matched.shortNameZh || matched.shortName : matched.shortName);
  switch (health.llm.mode) {
    case "gemini-cli":
      return "Antigravity CLI";
    case "claude-cli":
      return "Claude Code CLI";
    case "codex-cli":
      return "Codex CLI";
    case "opencode-cli":
      return "OpenCode CLI";
    case "zengate":
      return "ZenGate";
    case "openai-compatible":
      return isZh ? "独立 API" : "Custom API";
    default:
      return isZh ? "离线演示" : "Demo";
  }
}

function getAvailableModelsForActiveProvider(health: HealthInfo | null | undefined): string[] {
  if (!health) return [];
  const current = health.llm.model?.trim();
  let list: string[] = [];
  if (health.llm.mode === "gemini-cli") {
    list = health.llm.geminiCliModels || [
      "gemini-4-hydrogen-high",
      "gemini-4-hydrogen-medium",
      "gemini-4-hydrogen-low",
      "gemini-4-neon-high",
      "gemini-4-carbon-high",
    ];
  } else if (
    health.llm.mode === "claude-cli" ||
    health.llm.mode === "codex-cli" ||
    health.llm.mode === "opencode-cli"
  ) {
    const matched = health.providers?.find((p) => p.id === health.llm.mode);
    list = matched?.presetModels || (current ? [current] : []);
  } else if (health.llm.mode === "zengate") {
    list = (health.llm.availableModels || []).map((m) => m.id);
  } else if (health.llm.mode === "openai-compatible") {
    list = current ? [current] : [];
  } else {
    list = ["demo-local"];
  }
  const unique = new Set<string>(list.filter(Boolean));
  if (current) unique.add(current);
  return Array.from(unique);
}

export function ChatComposer({
  value,
  attachments,
  disabled = false,
  streaming = false,
  stopping = false,
  allowSendWhileStreaming = false,
  placeholder,
  isGroup = false,
  currentRoomId,
  groupMembers = [],
  rooms = [],
  runningRoomIds = [],
  health = null,
  pluginRegistry = defaultComposerPluginRegistry,
  enableMentions = true,
  autoFocus = false,
  minRows = 1,
  onChange,
  onAttachmentsChange,
  onSubmit,
  onStop,
  onSelectModel,
  onOpenModelSettings,
  onOpenArtifact,
  onNotice,
  inputRefExternal,
}: {
  value: string;
  attachments: ChatAttachment[];
  disabled?: boolean;
  streaming?: boolean;
  stopping?: boolean;
  allowSendWhileStreaming?: boolean;
  placeholder?: string;
  isGroup?: boolean;
  currentRoomId?: string;
  groupMembers?: Persona[];
  rooms?: VirtualRoom[];
  runningRoomIds?: string[];
  hub?: SopHubSnapshot | null;
  health?: HealthInfo | null;
  pluginRegistry?: ComposerPluginRegistry;
  enableMentions?: boolean;
  autoFocus?: boolean;
  minRows?: number;
  onChange: (val: string) => void;
  onAttachmentsChange: (
    next: ChatAttachment[] | ((prev: ChatAttachment[]) => ChatAttachment[]),
    targetRoomKey?: string,
  ) => void;
  onSubmit: () => void;
  onStop?: () => void;
  onSelectModel?: (modelId: string) => Promise<void> | void;
  onOpenModelSettings?: () => void;
  onOpenArtifact?: (path: string, label?: string) => void;
  onNotice?: (message: string) => void;
  inputRefExternal?: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const { language } = useAppPreferences();
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRefExternal ?? internalRef;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [activeCaret, setActiveCaret] = useState<number | null>(null);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState<number>(0);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [switchingModel, setSwitchingModel] = useState(false);

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus, textareaRef]);

  // Smooth auto-growing height up to MAX_TEXTAREA_HEIGHT_PX, then switches to scrollable
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const minPx = minRows > 1 ? 62 : 42;
    const desired = Math.max(minPx, el.scrollHeight);
    if (desired > MAX_TEXTAREA_HEIGHT_PX) {
      el.style.height = `${MAX_TEXTAREA_HEIGHT_PX}px`;
      el.style.overflowY = "auto";
    } else {
      el.style.height = `${desired}px`;
      el.style.overflowY = "hidden";
    }
  }, [value, minRows, textareaRef]);

  const activeTrigger = useMemo<ActiveTriggerResolution | null>(() => {
    if (!enableMentions || activeCaret === null) return null;
    return pluginRegistry.resolveAtCaret(value, activeCaret, {
      isGroup,
      currentRoomId,
      groupMembers,
      rooms,
      runningRoomIds,
    });
  }, [enableMentions, activeCaret, value, pluginRegistry, isGroup, currentRoomId, groupMembers, rooms, runningRoomIds]);

  const suggestions = activeTrigger?.suggestions ?? [];
  const availableModels = useMemo(() => getAvailableModelsForActiveProvider(health), [health]);
  const isZh = language === "zh-CN";
  const resolvedPlaceholder =
    placeholder ||
    (isZh
      ? "输入消息，可拖入文件、粘贴图片或 @ 搭档接入摘要…"
      : "Message Tedcub, drop files, paste images, or @ mention a partner…");
  const providerShortLabel = useMemo(
    () => getProviderShortLabel(health, isZh),
    [health, isZh],
  );
  const activeModelId = health?.llm.model || "demo-local";

  useEffect(() => {
    setActiveSuggestionIdx(0);
  }, [activeTrigger?.match.query, activeTrigger?.plugin.id, suggestions.length]);

  useEffect(() => {
    if (!value) {
      setActiveCaret(null);
    }
  }, [value]);

  // Clear transient composer UI state when switching rooms/roles
  useEffect(() => {
    setActiveCaret(null);
    setDragActive(false);
  }, [currentRoomId]);

  const syncTriggerState = (text: string, caret: number) => {
    if (!text) {
      setActiveCaret(null);
      return;
    }
    setActiveCaret(caret);
  };

  const applySuggestion = (cand: ComposerSuggestion) => {
    const el = textareaRef.current;
    if (!activeTrigger) return;
    const startIdx = activeTrigger.match.startIndex;
    const caret = el?.selectionStart ?? activeCaret ?? value.length;
    const next = value.slice(0, startIdx) + cand.insertText + value.slice(caret);
    onChange(next);
    setActiveCaret(null);
    requestAnimationFrame(() => {
      if (!el) return;
      const pos = startIdx + cand.insertText.length;
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const currentRoomIdRef = useRef(currentRoomId);
  currentRoomIdRef.current = currentRoomId;
  const onAttachmentsChangeRef = useRef(onAttachmentsChange);
  onAttachmentsChangeRef.current = onAttachmentsChange;

  const appendLocalPathItems = (items: NativePickedLocalPathItem[]) => {
    if (!items || items.length === 0) return;
    const uploadTargetKey = currentRoomIdRef.current || "__draft__";
    const incoming: ChatAttachment[] = items.slice(0, 12).map((item) => ({
      id: `path_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: item.name,
      mimeType: item.mimeType || (item.kind === "folder" ? "inode/directory" : "application/octet-stream"),
      size: typeof item.size === "number" ? item.size : 0,
      kind: item.kind,
      localPath: item.path,
      url:
        item.kind === "image"
          ? `/api/artifacts/raw?path=${encodeURIComponent(item.path)}`
          : item.kind === "file"
            ? item.path
            : undefined,
    }));
    onAttachmentsChangeRef.current((prev) => {
      const existingPaths = new Set(
        prev.map((a) => a.localPath).filter((p): p is string => Boolean(p)),
      );
      const unique = incoming.filter((a) => !a.localPath || !existingPaths.has(a.localPath));
      return unique.length > 0 ? [...prev, ...unique] : prev;
    }, uploadTargetKey);
  };

  useEffect(() => {
    const onNativeDragState = (ev: Event) => {
      const active = Boolean((ev as CustomEvent<{ active?: boolean }>).detail?.active);
      setDragActive(active);
    };
    const onNativeFileDrop = (ev: Event) => {
      setDragActive(false);
      const items = (ev as CustomEvent<{ items?: NativePickedLocalPathItem[] }>).detail?.items;
      if (Array.isArray(items) && items.length > 0) {
        appendLocalPathItems(items);
      }
    };
    window.addEventListener("tedcub:native-drag-state", onNativeDragState);
    window.addEventListener("tedcub:native-file-drop", onNativeFileDrop);
    return () => {
      window.removeEventListener("tedcub:native-drag-state", onNativeDragState);
      window.removeEventListener("tedcub:native-file-drop", onNativeFileDrop);
    };
  }, []);

  const handleUploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    const uploadTargetKey = currentRoomId || "__draft__";
    setUploading(true);
    try {
      const uploaded: ChatAttachment[] = [];
      for (const file of list.slice(0, 6)) {
        if (file.size > 10 * 1024 * 1024) {
          onNotice?.(
            isZh
              ? `「${file.name}」超过 10MB 限制`
              : `"${file.name}" exceeds the 10 MB limit`,
          );
          continue;
        }
        const att = await api.uploadFile(file);
        uploaded.push(att);
      }
      if (uploaded.length > 0) {
        onAttachmentsChange((prev) => [...prev, ...uploaded], uploadTargetKey);
      }
    } catch (err) {
      onNotice?.(
        isZh
          ? `上传附件失败：${(err as Error).message}`
          : `Failed to upload attachment: ${(err as Error).message}`,
      );
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const files: File[] = [];
    for (const item of items) {
      if (item.kind === "file") {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      await handleUploadFiles(files);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      await handleUploadFiles(e.dataTransfer.files);
    }
  };

  const handlePickModel = async (nextModel: string) => {
    setModelPickerOpen(false);
    if (!onSelectModel || nextModel === activeModelId) return;
    setSwitchingModel(true);
    try {
      await onSelectModel(nextModel);
    } finally {
      setSwitchingModel(false);
    }
  };

  const hasDraftInput = Boolean(value.trim()) || attachments.length > 0;
  const isMidFlightAppendReady = Boolean(streaming && allowSendWhileStreaming && hasDraftInput);
  const canSend =
    !uploading &&
    hasDraftInput &&
    (!disabled || (streaming && allowSendWhileStreaming));
  const hasTopAttachmentsZone = attachments.length > 0 || dragActive;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDragActive(false);
        }
      }}
      onDrop={handleDrop}
      className="relative w-full min-w-0"
    >
      {/* Modular Context Editor Trigger Popover (`@` Persona Mention) */}
      {activeTrigger && (
        <div className="absolute bottom-full left-0 right-0 z-30 mb-2 max-h-64 overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl">
          {suggestions.length > 0 ? (
            <>
              <div className="px-2.5 py-1 text-[10.5px] font-medium text-slate-400">
                {activeTrigger.plugin.headerText}
              </div>
              {suggestions.map((cand, idx) => (
                <button
                  key={cand.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySuggestion(cand);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                    idx === activeSuggestionIdx
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <PersonaAvatar
                    avatar={cand.avatar}
                    name={cand.label}
                    className="h-6 w-6 shrink-0 rounded-lg"
                    emojiClassName="text-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium text-slate-900">
                        {cand.label}
                      </span>
                      {cand.badge && (
                        <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                          {cand.badge}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-slate-400">{cand.sublabel}</div>
                  </div>
                </button>
              ))}
            </>
          ) : (
            <div className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500">
              <AtSign className="h-3.5 w-3.5 text-slate-400" />
              <span>{activeTrigger.plugin.emptyText(activeTrigger.match.query)}</span>
            </div>
          )}
        </div>
      )}

      {/* Hidden File Input (WebKit-safe sr-only) */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="sr-only"
        onChange={(e) => {
          if (e.target.files) {
            void handleUploadFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />

      {/* Codex-style 3-Zone Vertical Composer Container */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            textareaRef.current?.focus();
          }
        }}
        className={`flex flex-col overflow-hidden rounded-[22px] border bg-white shadow-[0_6px_26px_rgba(15,23,42,0.055)] transition ${
          dragActive
            ? "border-blue-400 ring-2 ring-blue-100"
            : "border-slate-200/90 focus-within:border-slate-300/95 focus-within:shadow-[0_8px_30px_rgba(15,23,42,0.08)]"
        }`}
      >
        {/* ZONE 1 (Top): Attached / Dragged Files Tray */}
        {hasTopAttachmentsZone && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100/90 bg-slate-50/55 px-3.5 py-2.5">
            {attachments.map((att) => {
              const targetPath = att.localPath || att.url;
              const isFolder = att.kind === "folder";
              const canOpen = Boolean(
                isFolder ? att.localPath : targetPath && onOpenArtifact,
              );
              const metaLabel = isFolder
                ? isZh
                  ? "文件夹 · 仅传路径"
                  : "Folder · Path"
                : att.localPath
                  ? att.size > 0
                    ? `${formatBytes(att.size)} · ${isZh ? "本地路径" : "Path"}`
                    : isZh
                      ? "本地路径"
                      : "Path"
                  : formatBytes(att.size);
              const handleActivate = () => {
                if (isFolder && att.localPath) {
                  void shellBridge.revealInFileManager(att.localPath);
                  return;
                }
                if (targetPath && onOpenArtifact) {
                  onOpenArtifact(targetPath, att.name);
                }
              };
              return (
                <div
                  key={att.id}
                  onClick={handleActivate}
                  role={canOpen ? "button" : undefined}
                  tabIndex={canOpen ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (canOpen && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      handleActivate();
                    }
                  }}
                  title={att.localPath || att.name}
                  className={`group relative flex max-w-[240px] items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-2 py-1.5 text-xs shadow-2xs transition ${
                    canOpen ? "cursor-pointer hover:border-slate-300 hover:bg-slate-50/70" : ""
                  }`}
                >
                  {att.kind === "image" && att.url ? (
                    <img
                      src={att.url}
                      alt={att.name}
                      className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${
                        isFolder
                          ? "bg-amber-50 text-amber-600 ring-amber-200/80"
                          : "bg-slate-50 text-slate-500 ring-slate-200/70"
                      }`}
                    >
                      {isFolder ? (
                        <Folder className="h-4 w-4" />
                      ) : att.kind === "image" ? (
                        <ImageIcon className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                    </span>
                  )}
                  <div className="min-w-0 flex-1 pr-0.5">
                    <div className="truncate font-medium text-slate-700">{att.name}</div>
                    <div className="truncate text-[10.5px] text-slate-400">{metaLabel}</div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const removeTargetKey = currentRoomId || "__draft__";
                      onAttachmentsChange(
                        (prev) => prev.filter((item) => item.id !== att.id),
                        removeTargetKey,
                      );
                    }}
                    title="Remove"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
            {dragActive && (
              <div className="flex items-center gap-1.5 rounded-xl border border-dashed border-blue-300 bg-blue-50/70 px-3 py-1.5 text-xs font-medium text-blue-600">
                <Upload className="h-3.5 w-3.5" />
                <span>{isZh ? "松开鼠标附加文件" : "Drop to attach files"}</span>
              </div>
            )}
          </div>
        )}

        {/* ZONE 2 (Middle): Adaptive Text Input Area (Auto-grows up to 180px, then scrolls) */}
        <div className="px-4 pt-3 pb-1.5">
          <textarea
            ref={textareaRef}
            rows={minRows > 1 ? minRows : 1}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              syncTriggerState(e.target.value, e.target.selectionStart ?? e.target.value.length);
            }}
            onClick={(e) => {
              const target = e.currentTarget;
              syncTriggerState(target.value, target.selectionStart ?? target.value.length);
            }}
            onBlur={() => {
              setActiveCaret(null);
            }}
            onPaste={(e) => {
              void handlePaste(e);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (activeTrigger && e.key === "Escape") {
                e.preventDefault();
                setActiveCaret(null);
                return;
              }
              if (e.key === "Escape" && streaming && onStop) {
                e.preventDefault();
                onStop();
                return;
              }
              if (activeTrigger && suggestions.length > 0) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveSuggestionIdx((i) => (i + 1) % suggestions.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveSuggestionIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  applySuggestion(suggestions[activeSuggestionIdx]);
                  return;
                }
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (canSend) {
                  setActiveCaret(null);
                  onSubmit();
                }
              }
            }}
            placeholder={resolvedPlaceholder}
            className="block w-full min-w-0 resize-none bg-transparent text-[14px] leading-[22px] text-slate-900 outline-none placeholder:text-slate-400 placeholder:transition-opacity placeholder:duration-150 focus:placeholder:opacity-0"
            style={{
              minHeight: minRows > 1 ? "62px" : "42px",
              maxHeight: `${MAX_TEXTAREA_HEIGHT_PX}px`,
            }}
          />
        </div>

        {/* ZONE 3 (Bottom): Action Bar — Left: `+` & Inline Model Picker | Right: Send / Stop */}
        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {/* `+` Add File / Folder Path Button */}
            <button
              type="button"
              disabled={(disabled && !(streaming && allowSendWhileStreaming)) || uploading}
              onClick={async () => {
                if (window.TedcubNativeShell?.pickLocalPaths) {
                  const picked =
                    (await shellBridge.pickLocalPaths?.(
                      isZh
                        ? "选择文件、图片或文件夹（仅传本地路径，零上传）"
                        : "Select files, images, or folders (local path only)",
                    )) || [];
                  if (picked.length > 0) {
                    appendLocalPathItems(picked);
                  }
                  return;
                }
                fileInputRef.current?.click();
              }}
              title={
                isZh
                  ? "添加文件、图片或文件夹（支持拖入路径 / 粘贴截图）"
                  : "Attach files, images, or folders (drag & drop or paste)"
              }
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
            </button>

            {/* Inline Model Picker for Active Provider */}
            {health && (
              <Popover.Root open={modelPickerOpen} onOpenChange={setModelPickerOpen}>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    disabled={switchingModel}
                    title={
                      isZh
                        ? `当前接口：${providerShortLabel} · 点击切换模型`
                        : `Provider: ${providerShortLabel} · Click to switch model`
                    }
                    className="inline-flex h-8 min-w-0 max-w-full items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                  >
                    {switchingModel ? (
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                    ) : (
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          health.llm.mode === "demo" ? "bg-amber-400" : "bg-emerald-500"
                        }`}
                      />
                    )}
                    <span className="truncate">{activeModelId}</span>
                    <ChevronDown className="h-3 w-3 shrink-0 opacity-65" />
                  </button>
                </Popover.Trigger>

                <Popover.Portal>
                  <Popover.Content
                    side="top"
                    align="start"
                    sideOffset={8}
                    className="z-50 w-64 rounded-2xl border border-slate-200/90 bg-white p-1.5 text-xs text-slate-700 shadow-2xl"
                  >
                    <div className="mb-1 flex items-center justify-between border-b border-slate-100 px-2.5 py-1.5">
                      <span className="font-medium text-slate-500">{providerShortLabel}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                        {isZh
                          ? `${availableModels.length} 个可用`
                          : `${availableModels.length} available`}
                      </span>
                    </div>

                    <div className="max-h-56 space-y-0.5 overflow-y-auto">
                      {availableModels.map((m) => {
                        const selected = m === activeModelId;
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => void handlePickModel(m)}
                            className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition ${
                              selected
                                ? "bg-slate-100 font-medium text-slate-900"
                                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                          >
                            <span className="truncate font-mono text-[11.5px]">{m}</span>
                            {selected && <Check className="h-3.5 w-3.5 shrink-0 text-slate-900" />}
                          </button>
                        );
                      })}
                    </div>

                    {onOpenModelSettings && (
                      <>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setModelPickerOpen(false);
                            onOpenModelSettings();
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11.5px] text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Settings2 className="h-3.5 w-3.5" />
                          <span>
                            {isZh ? "切换接口或配置上下文…" : "Switch provider or context…"}
                          </span>
                        </button>
                      </>
                    )}
                  </Popover.Content>
                </Popover.Portal>
              </Popover.Root>
            )}
          </div>

          {/* Right: Send / Stop Button (morphs to Append-Send when typing mid-flight!) */}
          <div className="flex shrink-0 items-center gap-1.5">
            {isMidFlightAppendReady ? (
              <button
                type="button"
                disabled={!canSend}
                onClick={() => {
                  setActiveCaret(null);
                  onSubmit();
                }}
                title={
                  language === "en"
                    ? "Send & merge into current task (Enter · Esc to stop)"
                    : isZh
                      ? "断点追加发送，合并到当前任务继续推进 (Enter · 按 Esc 仅停止)"
                      : "Send follow-up to steer current task (Enter · Esc to stop)"
                }
                className="flex h-8 shrink-0 items-center justify-center gap-1 rounded-full bg-blue-600 px-3 text-xs font-medium text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                <span>{language === "en" ? "Send" : "发送"}</span>
              </button>
            ) : streaming && onStop ? (
              <button
                type="button"
                disabled={stopping}
                onClick={onStop}
                title={
                  language === "en"
                    ? stopping
                      ? "Stopping…"
                      : "Stop generation (Esc)"
                    : stopping
                      ? isZh
                        ? "正在停止…"
                        : "Stopping…"
                      : isZh
                        ? "停止生成 (Esc)"
                        : "Stop (Esc)"
                }
                className="flex h-8 shrink-0 items-center justify-center gap-1 rounded-full bg-rose-600 px-3 text-xs font-medium text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-70"
              >
                {stopping ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Square className="h-2.5 w-2.5 fill-current" />
                )}
                <span>
                  {language === "en"
                    ? stopping
                      ? "Stopping"
                      : "Stop"
                    : stopping
                      ? isZh
                        ? "停止中"
                        : "Stopping"
                      : isZh
                        ? "停止"
                        : "Stop"}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!canSend}
                onClick={() => {
                  setActiveCaret(null);
                  onSubmit();
                }}
                title={isZh ? "发送 (Enter)" : "Send (Enter)"}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
