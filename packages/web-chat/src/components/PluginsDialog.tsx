import React, { useCallback, useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Blocks,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Plug,
  Puzzle,
  RefreshCw,
  Search,
  Server,
  Smartphone,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  api,
  type IosSimulatorPluginStatus,
  type PiCapabilitiesSnapshot,
  type PiSkillSource,
} from "../api";
import { defaultComposerPluginRegistry } from "../composer/registry";
import { useAppPreferences } from "../preferences";
import {
  BUILTIN_UI_PLUGINS,
  type UiPluginId,
  type UiPluginStateMap,
} from "../plugins";
import { shellBridge, type OsShellInfo } from "../shell-bridge";

export function PluginsDialog({
  open,
  onOpenChange,
  pluginStates,
  onTogglePlugin,
  embedded = false,
  activeTab: controlledTab,
  onTabChange,
  onIosSimulatorStatusChange,
  onOpenIosSimulatorTab,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pluginStates: UiPluginStateMap;
  onTogglePlugin: (id: UiPluginId) => void;
  embedded?: boolean;
  activeTab?: "ui" | "pi";
  onTabChange?: (tab: "ui" | "pi") => void;
  onIosSimulatorStatusChange?: (status: IosSimulatorPluginStatus) => void;
  onOpenIosSimulatorTab?: () => void;
}) {
  const { language } = useAppPreferences();
  const isZh = language === "zh-CN";
  const [internalTab, setInternalTab] = useState<"ui" | "pi">(controlledTab ?? "ui");
  const tab = controlledTab ?? internalTab;
  const setTab = (next: "ui" | "pi") => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const [piSnap, setPiSnap] = useState<PiCapabilitiesSnapshot | null>(null);
  const [engineMode, setEngineMode] = useState<string>("");
  const [shellInfo, setShellInfo] = useState<OsShellInfo | null>(null);
  const [loadingPi, setLoadingPi] = useState(false);
  const [skillQuery, setSkillQuery] = useState("");
  const [skillSourceFilter, setSkillSourceFilter] = useState<
    "all" | "builtin" | "sop-hub" | "pi" | "local"
  >("all");
  const [expandedMcps, setExpandedMcps] = useState<Record<string, boolean>>({});
  const [showPiToolsOverride, setShowPiToolsOverride] = useState<boolean | null>(null);
  const [iosSimStatus, setIosSimStatus] = useState<IosSimulatorPluginStatus | null>(null);
  const [iosSimBusy, setIosSimBusy] = useState(false);
  const [iosSimError, setIosSimError] = useState<string | null>(null);

  const loadIosSim = useCallback(async () => {
    try {
      const res = await api.getIosSimulatorStatus(true);
      setIosSimStatus(res.status);
      onIosSimulatorStatusChange?.(res.status);
    } catch {
      // ignore if backend not updated yet
    }
  }, [onIosSimulatorStatusChange]);

  const loadPi = useCallback(async () => {
    setLoadingPi(true);
    try {
      const [capRes, osRes] = await Promise.all([
        api.getPiCapabilities(),
        shellBridge.getShellInfo().catch(() => null),
      ]);
      setPiSnap(capRes.capabilities);
      setEngineMode(capRes.engineMode);
      if (osRes) setShellInfo(osRes);
    } catch {
      // ignore
    } finally {
      setLoadingPi(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadPi();
    void loadIosSim();
  }, [open, loadPi, loadIosSim]);

  const handleInstallIosSim = async (updateIfExists = true) => {
    setIosSimBusy(true);
    setIosSimError(null);
    try {
      const res = await api.installIosSimulatorPlugin({ enableAfter: true, updateIfExists });
      setIosSimStatus(res.status);
      onIosSimulatorStatusChange?.(res.status);
    } catch (err) {
      setIosSimError((err as Error).message || (isZh ? "安装失败" : "Install failed"));
    } finally {
      setIosSimBusy(false);
    }
  };

  const handleToggleIosSim = async (patch: { enabled?: boolean; autoShutdownOnTabClose?: boolean }) => {
    setIosSimBusy(true);
    setIosSimError(null);
    try {
      const res = await api.toggleIosSimulatorPlugin(patch);
      setIosSimStatus(res.status);
      onIosSimulatorStatusChange?.(res.status);
    } catch (err) {
      setIosSimError((err as Error).message || (isZh ? "更新失败" : "Update failed"));
    } finally {
      setIosSimBusy(false);
    }
  };

  const handleUninstallIosSim = async () => {
    setIosSimBusy(true);
    setIosSimError(null);
    try {
      const res = await api.uninstallIosSimulatorPlugin();
      setIosSimStatus(res.status);
      onIosSimulatorStatusChange?.(res.status);
    } catch (err) {
      setIosSimError((err as Error).message || (isZh ? "卸载失败" : "Uninstall failed"));
    } finally {
      setIosSimBusy(false);
    }
  };

  const composerPlugins = useMemo(() => defaultComposerPluginRegistry.list(), []);
  const activeProvider = useMemo(
    () => piSnap?.providerPlugins?.find((p) => p.active || p.id === engineMode) ?? null,
    [piSnap, engineMode],
  );
  const isHostCliMode = activeProvider
    ? activeProvider.kind === "external-agent"
    : ["gemini-cli", "claude-cli", "codex-cli", "opencode-cli"].includes(engineMode);
  const showPiTools = showPiToolsOverride ?? !isHostCliMode;

  const filteredSkills = useMemo(() => {
    if (!piSnap) return [];
    const q = skillQuery.trim().toLowerCase();
    return piSnap.skills.filter((s) => {
      if (skillSourceFilter !== "all" && s.source !== skillSourceFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q)
      );
    });
  }, [piSnap, skillQuery, skillSourceFilter]);

  const formatSkillSourceLabel = (source: PiSkillSource): string => {
    if (source === "builtin") return isZh ? "Tedcub 内置" : "Tedcub Builtin";
    if (source === "sop-hub") return isZh ? "SOP 中枢" : "SOP Hub";
    if (source === "pi") return isZh ? "Pi 本地" : "Pi Local";
    return isZh ? "本机通用" : "Local";
  };

  const formatUiCategoryLabel = (category: "preview" | "inspector" | "composer"): string => {
    if (category === "preview") return isZh ? "Layer 1 · 右侧栏插件" : "Layer 1 · Right Pane";
    if (category === "composer") return isZh ? "Layer 1 · 编辑器触发器" : "Layer 1 · Composer";
    return isZh ? "Layer 1 · 架构透视" : "Layer 1 · Inspector";
  };

  const enabledUiCount = BUILTIN_UI_PLUGINS.filter((p) => pluginStates[p.id]).length;
  const providerCount = piSnap?.providerPlugins?.length ?? 0;
  const contextPluginCount = piSnap?.contextPlugins?.length ?? 0;

  const innerContent = (
    <>
      {/* Layer Tabs */}
      <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-2">
        <div className="inline-flex rounded-xl bg-slate-200/70 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab("ui")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              tab === "ui"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Blocks className="h-3.5 w-3.5" />
            <span>
              {isZh
                ? `UI 与外接插件（${enabledUiCount}/${BUILTIN_UI_PLUGINS.length}）`
                : `UI & Add-ons (${enabledUiCount}/${BUILTIN_UI_PLUGINS.length})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab("pi")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
              tab === "pi"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>
              {isZh
                ? `架构与内核透视（${piSnap ? `${contextPluginCount} 上下文 · ${piSnap.mcpServers.length} MCP · ${providerCount} 运行器` : "读取中…"}）`
                : `Architecture & Kernel (${piSnap ? `${contextPluginCount} Context · ${piSnap.mcpServers.length} MCP · ${providerCount} Providers` : "Loading…"})`}
            </span>
          </button>
        </div>

        {tab === "pi" && (
          <button
            type="button"
            disabled={loadingPi}
            onClick={() => void loadPi()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loadingPi ? "animate-spin" : ""}`} />
            <span>{isZh ? "刷新扫描" : "Rescan"}</span>
          </button>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
        {tab === "ui" ? (
          <div className="space-y-2.5">
            {BUILTIN_UI_PLUGINS.map((plugin) => {
              const enabled = pluginStates[plugin.id];
              return (
                <div
                  key={plugin.id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {isZh ? plugin.nameZh : plugin.name}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                        v{plugin.version}
                      </span>
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                        {formatUiCategoryLabel(plugin.category)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
                      {isZh ? plugin.descriptionZh : plugin.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => onTogglePlugin(plugin.id)}
                    className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
                      enabled ? "bg-emerald-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${
                        enabled ? "translate-x-4.5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              );
            })}

            {/* External On-Demand Tool Plugins (Zero footprint when disabled / closed) */}
            <div className="pt-2">
              <div className="mb-2 flex items-center justify-between px-0.5">
                <span className="text-[11px] font-semibold tracking-wide text-slate-500">
                  {isZh
                    ? "外接按需工具插件（未启用 0 进程 / 0 Token 占用）"
                    : "External On-Demand Tool Plugins (0 Processes / 0 Token When Disabled)"}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                        <Smartphone className="h-3.5 w-3.5 text-sky-600" />
                        <span>{isZh ? "iOS 模拟器（外接工作台）" : "iOS Simulator (External Pane)"}</span>
                      </span>
                      <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">
                        Tedcub Add-on · MCP
                      </span>
                      {iosSimStatus?.commitSha && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                          @{iosSimStatus.commitSha}
                        </span>
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          iosSimStatus?.running
                            ? "bg-emerald-50 text-emerald-700"
                            : iosSimStatus?.installed
                              ? "bg-slate-100 text-slate-600"
                              : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {iosSimStatus?.running
                          ? isZh
                            ? "运行中"
                            : "Running"
                          : iosSimStatus?.installed
                            ? isZh
                              ? "已安装 · 0 进程休眠"
                              : "Installed · Idle (0 proc)"
                            : isZh
                              ? "未安装"
                              : "Not Installed"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
                      {isZh
                        ? "从 GitHub 按需拉取 hooosberg/antigravity-ios-simulator 并在本机编译：在右侧标签栏提供无头 iOS 模拟器画面与触摸交互，同时按需向 Tedcub MCP 桥动态挂载 3 个精简工具。关闭标签页即自动停服释放内存。"
                        : "Fetched on demand from github.com/hooosberg/antigravity-ios-simulator: embeds a live headless iOS Simulator tab in the right pane and dynamically mounts 3 compact tools onto Tedcub's MCP bridge only while enabled."}
                    </p>
                  </div>

                  {iosSimStatus?.installed && (
                    <button
                      type="button"
                      role="switch"
                      disabled={iosSimBusy}
                      aria-checked={Boolean(iosSimStatus.enabled)}
                      onClick={() => void handleToggleIosSim({ enabled: !iosSimStatus.enabled })}
                      className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
                        iosSimStatus.enabled ? "bg-emerald-600" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${
                          iosSimStatus.enabled ? "translate-x-4.5" : "translate-x-1"
                        }`}
                      />
                    </button>
                  )}
                </div>

                {iosSimStatus && !iosSimStatus.platformSupported && (
                  <div className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">
                    {isZh ? "仅支持 macOS（需本机 Xcode / CoreSimulator）" : "Requires macOS with Xcode / CoreSimulator"}
                  </div>
                )}

                {iosSimError && (
                  <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
                    {iosSimError}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  {iosSimStatus?.installed ? (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
                      <input
                        type="checkbox"
                        disabled={iosSimBusy}
                        checked={iosSimStatus.autoShutdownOnTabClose ?? true}
                        onChange={(e) =>
                          void handleToggleIosSim({ autoShutdownOnTabClose: e.target.checked })
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
                      />
                      <span>
                        {isZh
                          ? "关闭标签时自动关闭模拟器虚拟机（释放 2–4GB 内存）"
                          : "Auto-shut down simulator VM when closing tab"}
                      </span>
                    </label>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      {isZh
                        ? "安装后默认在关闭标签时自动关闭模拟器释放内存"
                        : "Auto-shuts down the VM on tab close once installed"}
                    </span>
                  )}

                  <div className="flex items-center gap-1.5">
                    {!iosSimStatus?.installed ? (
                      <button
                        type="button"
                        disabled={iosSimBusy || (iosSimStatus ? !iosSimStatus.platformSupported : false)}
                        onClick={() => void handleInstallIosSim(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
                      >
                        {iosSimBusy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        <span>
                          {iosSimBusy
                            ? isZh
                              ? "拉取与编译中…"
                              : "Installing…"
                            : isZh
                              ? "从 GitHub 安装"
                              : "Install from GitHub"}
                        </span>
                      </button>
                    ) : (
                      <>
                        {iosSimStatus.enabled && onOpenIosSimulatorTab && (
                          <button
                            type="button"
                            disabled={iosSimBusy}
                            onClick={() => {
                              onOpenChange(false);
                              onOpenIosSimulatorTab();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-sky-700 disabled:opacity-50"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>{isZh ? "打开模拟器" : "Open Tab"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={iosSimBusy}
                          onClick={() => void handleInstallIosSim(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
                        >
                          <RefreshCw className={`h-3 w-3 ${iosSimBusy ? "animate-spin" : ""}`} />
                          <span>{isZh ? "更新" : "Update"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={iosSimBusy}
                          onClick={() => void handleUninstallIosSim()}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>{isZh ? "卸载" : "Uninstall"}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : !pluginStates["pi-capabilities"] ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-center text-amber-800">
            {isZh
              ? "「Tedcub 架构与内核透视」UI 插件当前已关闭，请在左侧「UI 与外接插件」标签页中重新开启。"
              : "The Architecture & Runtime Inspector plugin is currently disabled. Enable it under UI & Add-ons."}
          </div>
        ) : loadingPi && !piSnap ? (
          <div className="py-10 text-center text-slate-400">
            {isZh ? "正在读取 Tedcub 分层架构与运行时状态…" : "Scanning Tedcub layers & runtime state…"}
          </div>
        ) : piSnap ? (
          <div className="space-y-4">
            {/* Runtime Engine & Six-Layer Boundary Banner */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 p-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono font-medium text-white">
                  {isZh ? "当前运行器：" : "Active Provider: "}
                  {engineMode || "-"}
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 font-medium ${
                    isHostCliMode
                      ? "bg-indigo-50 text-indigo-700"
                      : "bg-emerald-50 text-emerald-700"
                  }`}
                >
                  {isHostCliMode
                    ? isZh
                      ? "外接运行器模式 (external-agent)"
                      : "External Agent (external-agent)"
                    : isZh
                      ? "Pi Harness 直连模式 (model-api)"
                      : "Pi Direct Mode (model-api)"}
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 font-mono text-slate-500 ring-1 ring-slate-200/70">
                  pi-agent-core v{piSnap.piSdkVersion}
                </span>
                {shellInfo && (
                  <span className="rounded-md bg-white px-2 py-0.5 text-slate-500 ring-1 ring-slate-200/70">
                    {shellInfo.isNativeDesktop
                      ? isZh
                        ? `Layer 4 桌面壳 (${shellInfo.platform})`
                        : `Layer 4 Shell (${shellInfo.platform})`
                      : isZh
                        ? "Web 浏览器端"
                        : "Web Browser"}
                  </span>
                )}
                <span className="ml-auto text-[10.5px] text-slate-400">
                  {isZh ? "扫描：" : "Scanned: "}
                  {piSnap.scannedAt.slice(11, 19)}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                {isHostCliMode
                  ? isZh
                    ? `当前会话由 Layer 3 外接运行器（${engineMode}）执行：Tedcub 通过 Layer 2C 注入分段记忆/上下文插件与 tedcub-memory MCP 桥，并通过 Layer 2B 统一授权闸门拦截权限回调；外接运行器自身内部扩展不归 Tedcub 管辖。`
                    : `Turn runs via Layer 3 external-agent (${engineMode}): Tedcub injects segmented memory, context plugins, and the tedcub-memory MCP bridge (Layer 2C), and governs permissions via Layer 2B. External runner internals remain outside Tedcub.`
                  : isZh
                    ? `当前会话由 Layer 2C 自研 Pi Harness 直连驱动：启用下方 ${piSnap.tools.length} 个 Pi 内置工具、上下文插件与 Skills，不受任何外部运行器锁定。`
                    : `Turn runs directly via Tedcub's Layer 2C Pi Harness: uses the ${piSnap.tools.length} built-in Pi tools, context plugins, and Skills below with zero external runner lock-in.`}
              </p>
            </div>

            {/* 1. Layer 1 · UI & Composer Plugins */}
            <section>
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <Blocks className="h-3.5 w-3.5 text-blue-600" />
                  <span>
                    {isZh
                      ? `Layer 1 · UI 表现层与编辑器插件（${enabledUiCount}/${BUILTIN_UI_PLUGINS.length} 启用 · ${composerPlugins.length} 编辑器触发器）`
                      : `Layer 1 · UI & Composer Plugins (${enabledUiCount}/${BUILTIN_UI_PLUGINS.length} on · ${composerPlugins.length} triggers)`}
                  </span>
                </div>
                <span className="text-[10.5px] text-slate-400">packages/web-chat</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {BUILTIN_UI_PLUGINS.map((plg) => {
                  const enabled = pluginStates[plg.id];
                  return (
                    <div
                      key={plg.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-medium text-slate-800">
                          {isZh ? plg.nameZh : plg.name}
                        </div>
                        <div className="truncate font-mono text-[10px] text-slate-400">
                          {plg.id} · {plg.category}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          enabled
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {enabled ? (isZh ? "已启用" : "On") : isZh ? "已关闭" : "Off"}
                      </span>
                    </div>
                  );
                })}
                {composerPlugins.map((cp) => {
                  const mentionEnabled =
                    cp.id === "persona-mention" ? pluginStates["persona-mention"] : true;
                  return (
                    <div
                      key={`composer-${cp.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-medium text-slate-800">
                          {isZh ? `编辑器触发器「${cp.trigger}」` : `Composer Trigger "${cp.trigger}"`}
                        </div>
                        <div className="truncate font-mono text-[10px] text-slate-400">
                          ComposerPluginRegistry · {cp.id}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          mentionEnabled
                            ? "bg-blue-50 text-blue-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {mentionEnabled ? (isZh ? "已挂载" : "Mounted") : isZh ? "已关闭" : "Off"}
                      </span>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-[11.5px] font-medium text-slate-800">
                      {isZh
                        ? "右侧统一单宿主 (RightPaneHost)"
                        : "Unified RightPaneHost"}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-400">
                      artifact-preview · chat-info · plugin tabs
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    {isZh ? "核心宿主" : "Core Host"}
                  </span>
                </div>
              </div>
            </section>

            {/* 2. Layer 2C · Turn Context Plugins */}
            {piSnap.contextPlugins && piSnap.contextPlugins.length > 0 && (
              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Layers className="h-3.5 w-3.5 text-violet-600" />
                    <span>
                      {isZh
                        ? `Layer 2C · Pi 内核上下文注入插件（${piSnap.contextPlugins.length}）`
                        : `Layer 2C · Pi Turn Context Plugins (${piSnap.contextPlugins.length})`}
                    </span>
                  </div>
                  <span className="text-[10.5px] text-slate-400">TurnContextPluginRegistry</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {piSnap.contextPlugins.map((cp) => {
                    const linkedUiId = cp.linkedUiPluginId as UiPluginId | undefined;
                    const mutedByUi = linkedUiId ? !pluginStates[linkedUiId] : false;
                    return (
                      <div
                        key={cp.id}
                        className="rounded-xl border border-slate-200/80 bg-white px-3 py-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[11.5px] font-medium text-slate-800">
                            {cp.name}
                          </span>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              mutedByUi
                                ? "bg-amber-50 text-amber-700"
                                : "bg-violet-50 text-violet-700"
                            }`}
                          >
                            {mutedByUi
                              ? isZh
                                ? "UI 已静音"
                                : "Muted by UI"
                              : isZh
                                ? "已挂载"
                                : "Mounted"}
                          </span>
                        </div>
                        <code className="font-mono text-[10px] text-slate-400">{cp.id}</code>
                        {cp.description && (
                          <p className="mt-1 line-clamp-2 text-[10.5px] leading-snug text-slate-500">
                            {cp.description}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 3. Layer 2C · Tedcub MCP Bridge & Local MCP Configs */}
            <section>
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <Server className="h-3.5 w-3.5 text-indigo-600" />
                  <span>
                    {isZh
                      ? `Layer 2C · Tedcub MCP 桥接与本地 MCP（${piSnap.mcpServers.length}）`
                      : `Layer 2C · Tedcub MCP Bridge & Local MCPs (${piSnap.mcpServers.length})`}
                  </span>
                </div>
                <span className="text-[10.5px] text-slate-400">
                  {isZh ? "Tedcub 桥接 + 本机配置发现" : "Tedcub bridge + passive local discovery"}
                </span>
              </div>
              <div className="space-y-1.5">
                {piSnap.mcpServers.map((srv) => {
                  const key = `${srv.source}-${srv.name}`;
                  const expanded = Boolean(expandedMcps[key]);
                  const isTedcub = srv.source === "tedcub";
                  return (
                    <div
                      key={key}
                      className="rounded-xl border border-slate-200/80 bg-white px-3 py-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                srv.disabled
                                  ? "bg-slate-300"
                                  : isTedcub
                                    ? "bg-emerald-500"
                                    : "bg-slate-400"
                              }`}
                            />
                            <span className="font-mono font-semibold text-slate-800">
                              {srv.name}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                              {srv.transport}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] ${
                                isTedcub
                                  ? "bg-emerald-50 font-medium text-emerald-700"
                                  : srv.source === "pi"
                                    ? "bg-indigo-50 text-indigo-700"
                                    : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {isTedcub
                                ? isZh
                                  ? "Tedcub 自研运行时桥"
                                  : "Tedcub Runtime Bridge"
                                : srv.source === "pi"
                                  ? "Pi MCP"
                                  : isZh
                                    ? "外部配置发现"
                                    : "External Config"}
                            </span>
                            {typeof srv.toolCount === "number" && srv.toolCount > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedMcps((prev) => ({
                                    ...prev,
                                    [key]: !prev[key],
                                  }))
                                }
                                className="inline-flex items-center gap-0.5 rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-700 hover:bg-sky-100"
                              >
                                <span>
                                  {srv.toolCount} {isZh ? "工具" : "tools"}
                                </span>
                                {expanded ? (
                                  <ChevronDown className="h-2.5 w-2.5" />
                                ) : (
                                  <ChevronRight className="h-2.5 w-2.5" />
                                )}
                              </button>
                            )}
                          </div>
                          {srv.description && (
                            <p className="mt-1 text-[11px] leading-snug text-slate-600">
                              {srv.description}
                            </p>
                          )}
                          <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                            {srv.commandOrUrl} · {srv.configPath}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            srv.disabled
                              ? "bg-slate-100 text-slate-500"
                              : isTedcub
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {srv.disabled
                            ? isZh
                              ? "已禁用"
                              : "Disabled"
                            : isTedcub
                              ? isZh
                                ? "Tedcub 托管"
                                : "Tedcub Managed"
                              : isZh
                                ? "非 Tedcub 托管"
                                : "External"}
                        </span>
                      </div>
                      {expanded && srv.toolNames && srv.toolNames.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1 border-t border-slate-100 pt-2">
                          {srv.toolNames.map((tn) => (
                            <code
                              key={tn}
                              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                            >
                              {tn}
                            </code>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 4. Layer 2C · Builtin Pi Tools (collapsible when running external-agent) */}
            <section>
              <button
                type="button"
                onClick={() => setShowPiToolsOverride(!showPiTools)}
                className="mb-2 flex w-full items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <Wrench className="h-3.5 w-3.5 text-emerald-600" />
                  <span>
                    {isZh
                      ? `Layer 2C · Pi 直连内核内置工具（${piSnap.tools.length}）`
                      : `Layer 2C · Pi Built-in Tools (${piSnap.tools.length})`}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-normal ${
                      isHostCliMode
                        ? "bg-slate-100 text-slate-500"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {isHostCliMode
                      ? isZh
                        ? "model-api 模式启用 · 当前由外接运行器+tedcub-memory承接"
                        : "model-api only · external-agent active"
                      : isZh
                        ? "当前生效"
                        : "Active"}
                  </span>
                </div>
                <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-400">
                  <span>{showPiTools ? (isZh ? "收起" : "Collapse") : (isZh ? "展开" : "Expand")}</span>
                  {showPiTools ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </span>
              </button>
              {showPiTools && (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {piSnap.tools.map((t) => (
                    <div
                      key={t.name}
                      className="rounded-xl border border-slate-200/80 bg-white px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <code className="font-mono text-[11px] font-semibold text-slate-800">
                          {t.name}
                        </code>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            t.capability === "edit"
                              ? "bg-amber-50 text-amber-700"
                              : t.capability === "web"
                                ? "bg-blue-50 text-blue-700"
                                : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {t.capability}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">{t.label}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 5. Layer 2C · Skills */}
            <section>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  <span>
                    {isZh
                      ? `Skills 技能索引（${filteredSkills.length}/${piSnap.skills.length}）`
                      : `Skills Index (${filteredSkills.length}/${piSnap.skills.length})`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1">
                  <Search className="h-3 w-3 text-slate-400" />
                  <input
                    type="text"
                    value={skillQuery}
                    onChange={(e) => setSkillQuery(e.target.value)}
                    placeholder={isZh ? "筛选技能…" : "Filter skills…"}
                    className="w-32 bg-transparent text-[11px] outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>
              <div className="mb-2 flex flex-wrap gap-1">
                {(
                  [
                    ["all", isZh ? "全部" : "All"],
                    ["builtin", isZh ? "Tedcub 内置" : "Tedcub Builtin"],
                    ["sop-hub", isZh ? "SOP 中枢" : "SOP Hub"],
                    ["pi", isZh ? "Pi 本地" : "Pi Local"],
                    ["local", isZh ? "本机通用" : "Local"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSkillSourceFilter(id)}
                    className={`rounded-md px-2 py-0.5 text-[10.5px] transition ${
                      skillSourceFilter === id
                        ? "bg-slate-900 font-medium text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {filteredSkills.map((sk) => (
                  <div
                    key={sk.id}
                    className="rounded-xl border border-slate-200/80 bg-white px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11.5px] font-semibold text-slate-800">
                        {sk.name}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          sk.source === "builtin"
                            ? "bg-emerald-50 font-medium text-emerald-700"
                            : sk.source === "sop-hub"
                              ? "bg-violet-50 font-medium text-violet-700"
                              : sk.source === "pi"
                                ? "bg-sky-50 text-sky-700"
                                : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {formatSkillSourceLabel(sk.source)}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                      {sk.description}
                    </p>
                  </div>
                ))}
                {filteredSkills.length === 0 && (
                  <div className="py-4 text-center text-[11px] text-slate-400">
                    {isZh ? "没有匹配的技能" : "No matching skills"}
                  </div>
                )}
              </div>
            </section>

            {/* 6. Layer 3 · Provider Plugins */}
            {piSnap.providerPlugins && piSnap.providerPlugins.length > 0 && (
              <section>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Plug className="h-3.5 w-3.5 text-teal-600" />
                    <span>
                      {isZh
                        ? `Layer 3 · 模型与运行器插件（${piSnap.providerPlugins.length}）`
                        : `Layer 3 · Provider Plugins (${piSnap.providerPlugins.length})`}
                    </span>
                  </div>
                  <span className="text-[10.5px] text-slate-400">ProviderPluginRegistry</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {piSnap.providerPlugins.map((pp) => (
                    <div
                      key={pp.id}
                      className={`rounded-xl border px-3 py-2 ${
                        pp.active
                          ? "border-emerald-300 bg-emerald-50/40"
                          : "border-slate-200/80 bg-white"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-semibold text-slate-800">
                            {isZh ? pp.shortNameZh || pp.shortName : pp.shortName}
                          </span>
                          <code className="font-mono text-[10px] text-slate-400">{pp.id}</code>
                        </div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                            pp.active
                              ? "bg-emerald-600 text-white"
                              : pp.kind === "external-agent"
                                ? "bg-indigo-50 text-indigo-700"
                                : "bg-teal-50 text-teal-700"
                          }`}
                        >
                          {pp.active
                            ? isZh
                              ? "当前激活"
                              : "Active"
                            : pp.kind}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-slate-500">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                          {pp.kind}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                          {pp.capabilities.ownsHarnessTools
                            ? isZh
                              ? "Pi 工具驱动"
                              : "Pi tools"
                            : isZh
                              ? "外接运行器工具"
                              : "Runner tools"}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                          {pp.capabilities.usageSemantics}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : null}
      </div>
    </>
  );

  if (embedded) {
    return <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{innerContent}</div>;
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="tedcub-dialog-overlay fixed inset-0 z-40 bg-slate-900/28" />
        <Dialog.Content className="tedcub-dialog-content fixed left-1/2 top-1/2 z-50 flex max-h-[86vh] w-[94vw] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
                <Puzzle className="h-4 w-4" />
              </span>
              <div>
                <Dialog.Title className="text-base font-semibold text-slate-900">
                  {isZh ? "Tedcub 插件与架构透视" : "Tedcub Plugins & Architecture"}
                </Dialog.Title>
                <p className="text-[11px] text-slate-500">
                  {isZh
                    ? "UI 表现层插件、Pi 内核上下文与工具、MCP 桥接与 Layer 3 模型运行器分层透视"
                    : "Modular inspection across Tedcub Layer 1 UI, Layer 2C Pi Kernel & MCP, and Layer 3 Providers"}
                </p>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          {innerContent}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
