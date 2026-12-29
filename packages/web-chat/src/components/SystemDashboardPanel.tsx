import React, { useCallback, useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Activity,
  AlertTriangle,
  Brain,
  ChevronDown,
  ChevronRight,
  Cpu,
  FolderSync,
  GitBranch,
  Layers,
  Maximize2,
  RefreshCw,
  Server,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  api,
  type HealthInfo,
  type PiCapabilitiesSnapshot,
  type SopHubSnapshot,
  type ToolErrorLogEntry,
  type TrailEntry,
  type TurnTrace,
  type VirtualRoom,
} from "../api";
import { useAppPreferences } from "../preferences";
import type { UiPluginId, UiPluginStateMap } from "../plugins";
import { shellBridge, type OsShellInfo } from "../shell-bridge";
import { MemoryRulesView } from "./MemoryRulesView";
import { SopTopologyTab } from "./SopTopologyTab";
import { useProgressiveList } from "../utils/progressive-list";
import { ProgressiveListFooter } from "./ProgressiveListFooter";

export type DashboardSubTab = "overview" | "memory" | "kernel" | "topology";

const OVERLAPPING_EXTERNAL_MCPS = new Set([
  "sop-md",
  "chrome-devtools",
  "playwright",
  "ios-simulator",
]);

export function SystemDashboardPanel({
  open,
  activeSubTab,
  onSubTabChange,
  room,
  health,
  hub,
  trails,
  traces,
  pluginStates,
  onRefreshAll,
  onForceRollover,
  onClearTraces,
  onSynced,
  onStartAiGuide,
  onOpenSopMemoryFullscreen,
}: {
  open: boolean;
  activeSubTab: DashboardSubTab;
  onSubTabChange: (next: DashboardSubTab) => void;
  room: VirtualRoom | null;
  health: HealthInfo | null;
  hub: SopHubSnapshot | null;
  trails: TrailEntry[];
  traces: TurnTrace[];
  pluginStates: UiPluginStateMap;
  onRefreshAll: () => Promise<void>;
  onForceRollover: () => Promise<void>;
  onClearTraces: () => Promise<void>;
  onSynced: (msg: string, ok: boolean) => void;
  onStartAiGuide?: (prompt: string, title?: string, targetPersonaId?: string | null) => void;
  onOpenSopMemoryFullscreen?: (tab: "memory" | "topology") => void;
}) {
  const { language } = useAppPreferences();
  const isZh = language !== "en";

  const [toolErrors, setToolErrors] = useState<ToolErrorLogEntry[]>([]);
  const [diagOnlyErrors, setDiagOnlyErrors] = useState(false);
  const [confirmClearTraces, setConfirmClearTraces] = useState(false);
  const [clearingTraces, setClearingTraces] = useState(false);

  const [inlineNotice, setInlineNotice] = useState<string | null>(null);

  const [piSnap, setPiSnap] = useState<PiCapabilitiesSnapshot | null>(null);
  const [engineMode, setEngineMode] = useState("");
  const [shellInfo, setShellInfo] = useState<OsShellInfo | null>(null);
  const [loadingPi, setLoadingPi] = useState(false);
  const [expandedMcps, setExpandedMcps] = useState<Record<string, boolean>>({});
  const [showSkillsList, setShowSkillsList] = useState(false);
  const [showLocalDevSync, setShowLocalDevSync] = useState(false);
  const [syncingLocal, setSyncingLocal] = useState(false);

  useEffect(() => {
    setInlineNotice(null);
  }, [activeSubTab, open]);

  useEffect(() => {
    if (!open || activeSubTab !== "overview") return;
    let cancelled = false;
    void api
      .listTraces()
      .then((res) => {
        if (!cancelled) {
          setToolErrors(Array.isArray(res.toolErrors) ? res.toolErrors : []);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, activeSubTab, traces.length]);

  const loadKernelSnapshot = useCallback(async () => {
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
    if (!open || activeSubTab !== "kernel") return;
    void loadKernelSnapshot();
  }, [open, activeSubTab, loadKernelSnapshot]);

  const activeProvider = useMemo(
    () => piSnap?.providerPlugins?.find((p) => p.active || p.id === engineMode) ?? null,
    [piSnap, engineMode],
  );

  const visibleTracesAll = useMemo(
    () =>
      diagOnlyErrors
        ? traces.filter(
            (tr) =>
              tr.status === "error" ||
              Boolean(tr.error) ||
              tr.toolEvents.some((te) => te.status === "error" || te.status === "blocked"),
          )
        : traces,
    [traces, diagOnlyErrors],
  );

  const progressiveTraces = useProgressiveList(visibleTracesAll, {
    initialCount: 15,
    step: 20,
    resetKey: `${diagOnlyErrors}|${open}|${activeSubTab}`,
  });

  const progressiveToolErrors = useProgressiveList(toolErrors, {
    initialCount: 10,
    step: 20,
    resetKey: `${open}|${activeSubTab}`,
  });

  const progressiveSkills = useProgressiveList(piSnap?.skills ?? [], {
    initialCount: 20,
    step: 30,
    resetKey: `${showSkillsList}|${open}`,
  });
  const isHostCliMode = activeProvider
    ? activeProvider.kind === "external-agent"
    : ["gemini-cli", "claude-cli", "codex-cli", "opencode-cli"].includes(engineMode);

  const handleSyncLocalDev = async () => {
    setSyncingLocal(true);
    setInlineNotice(null);
    try {
      const res = await api.syncSopCore("local");
      await onRefreshAll();
      if (!res.ok && res.message) setInlineNotice(res.message);
      onSynced(res.message, res.ok);
    } catch (err) {
      const msg = (err as Error).message || "同步失败";
      setInlineNotice(msg);
      onSynced(msg, false);
    } finally {
      setSyncingLocal(false);
    }
  };

  const sopTopologyEnabled = pluginStates["sop-consolidation"] !== false;

  useEffect(() => {
    if (!sopTopologyEnabled && activeSubTab === "topology") {
      onSubTabChange("overview");
    }
  }, [sopTopologyEnabled, activeSubTab, onSubTabChange]);

  const subTabs: Array<{
    id: DashboardSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: "overview",
      label: isZh ? "运行概览" : "Overview",
      icon: Activity,
    },
    {
      id: "memory",
      label: isZh
        ? `记忆与规则 (${(hub?.nodes.length ?? 0) + trails.length})`
        : `Memory & Rules (${(hub?.nodes.length ?? 0) + trails.length})`,
      icon: Brain,
    },
    {
      id: "kernel",
      label: isZh ? "内核骨架" : "Kernel",
      icon: Cpu,
    },
    ...(sopTopologyEnabled
      ? [
          {
            id: "topology" as DashboardSubTab,
            label: isZh ? "SOP 图谱" : "SOP Graph",
            icon: GitBranch,
          },
        ]
      : []),
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Compact Secondary Tab Strip */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2 md:px-6">
        <div className="flex flex-wrap items-center gap-1.5">
          {subTabs.map((item) => {
            const Icon = item.icon;
            const active = activeSubTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSubTabChange(item.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition ${
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {(activeSubTab === "memory" || activeSubTab === "topology") &&
            onOpenSopMemoryFullscreen && (
              <button
                type="button"
                onClick={() =>
                  onOpenSopMemoryFullscreen(activeSubTab === "topology" ? "topology" : "memory")
                }
                title={
                  isZh
                    ? "在左侧「SOP 中枢神经系统」全屏打开"
                    : "Open in SOP Central Nervous System"
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <Maximize2 className="h-3 w-3" />
                <span>{isZh ? "全屏视图" : "Full View"}</span>
              </button>
            )}

          {activeSubTab === "kernel" && (
            <button
              type="button"
              disabled={loadingPi}
              onClick={() => void loadKernelSnapshot()}
              title={isZh ? "刷新内核状态" : "Refresh kernel status"}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingPi ? "animate-spin" : ""}`} />
            </button>
          )}
        </div>
      </div>

      {inlineNotice && (
        <div
          role="status"
          className="mx-4 mt-3 rounded-lg bg-slate-100/90 px-3 py-1.5 text-[11.5px] leading-relaxed text-slate-600 md:mx-6"
        >
          {inlineNotice}
        </div>
      )}

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 text-xs md:px-6 md:py-5">
        {/* Sub-Tab 1: Runtime Overview & Traces */}
        {activeSubTab === "overview" && (
          <>
            {traces.length > 0 &&
              (() => {
                const totalInput = traces.reduce(
                  (sum, tr) => sum + (tr.contextStats.inputTokens || 0),
                  0,
                );
                const totalCacheRead = traces.reduce(
                  (sum, tr) => sum + (tr.contextStats.cacheReadTokens || 0),
                  0,
                );
                const cacheDenom = totalInput + totalCacheRead;
                const cacheHitPct =
                  cacheDenom > 0 && totalCacheRead > 0
                    ? `${((totalCacheRead / cacheDenom) * 100).toFixed(1)}%`
                    : "-";
                const ttftValues = traces
                  .map((tr) => tr.timings.ttftMs)
                  .filter((v): v is number => typeof v === "number" && v >= 0);
                const avgTtftLabel =
                  ttftValues.length > 0
                    ? `${(
                        ttftValues.reduce((sum, v) => sum + v, 0) /
                        ttftValues.length /
                        1000
                      ).toFixed(1)}s`
                    : "-";
                const rolloverCount = traces.filter((tr) => tr.rolloverTriggered).length;
                const rolloverPct = `${Math.round((rolloverCount / traces.length) * 100)}%`;
                const errorTraces = traces.filter(
                  (tr) => tr.status === "error" || Boolean(tr.error),
                ).length;

                return (
                  <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {isZh
                          ? `近期运行概览（近 ${traces.length} 轮）`
                          : `Recent Overview (last ${traces.length} turns)`}
                      </span>
                      <span className="font-mono text-[10.5px] text-slate-400">
                        {isZh ? `工具异常 ${toolErrors.length}` : `Tool errors ${toolErrors.length}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div className="rounded-lg bg-slate-50/80 px-2.5 py-2">
                        <div className="text-[10.5px] text-slate-500">
                          {isZh ? "KV 缓存命中" : "KV Cache"}
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-700">
                          {cacheHitPct}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50/80 px-2.5 py-2">
                        <div className="text-[10.5px] text-slate-500">
                          {isZh ? "平均首字" : "Avg TTFT"}
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                          {avgTtftLabel}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50/80 px-2.5 py-2">
                        <div className="text-[10.5px] text-slate-500">
                          {isZh ? "切段触发" : "Rollover"}
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                          {rolloverPct}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50/80 px-2.5 py-2">
                        <div className="text-[10.5px] text-slate-500">
                          {isZh ? "异常轮次" : "Errors"}
                        </div>
                        <div
                          className={`mt-0.5 font-mono text-sm font-semibold ${
                            errorTraces > 0 ? "text-rose-700" : "text-emerald-700"
                          }`}
                        >
                          {errorTraces} / {traces.length}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

            {toolErrors.length > 0 && (
              <div className="space-y-2 rounded-xl border border-rose-200/80 bg-rose-50/45 p-3.5">
                <div className="font-semibold text-rose-800">
                  {isZh
                    ? `工具与 MCP 异常（${toolErrors.length}）`
                    : `Tool & MCP Errors (${toolErrors.length})`}
                </div>
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                  {progressiveToolErrors.visibleItems.map((te, idx) => (
                    <div
                      key={`${te.timestamp}-${te.toolName}-${idx}`}
                      className="tedcub-cv-row rounded-lg border border-rose-100 bg-white px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono font-semibold text-rose-700">
                          [{te.source}] {te.toolName}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-400">
                          {te.timestamp.replace("T", " ").slice(5, 19)}
                        </span>
                      </div>
                      <div className="mt-0.5 break-all text-slate-700">{te.error}</div>
                    </div>
                  ))}
                  <ProgressiveListFooter
                    visibleCount={progressiveToolErrors.visibleCount}
                    totalCount={progressiveToolErrors.totalCount}
                    hiddenCount={progressiveToolErrors.hiddenCount}
                    nextStepCount={progressiveToolErrors.nextStepCount}
                    isExpanded={progressiveToolErrors.isExpanded}
                    isZh={isZh}
                    onShowMore={progressiveToolErrors.showMore}
                    onShowAll={progressiveToolErrors.showAll}
                    onCollapse={progressiveToolErrors.collapse}
                    compact
                  />
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-700">
                  {isZh ? `运行轨迹（${traces.length}）` : `Turn Traces (${traces.length})`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDiagOnlyErrors((v) => !v)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      diagOnlyErrors
                        ? "bg-rose-100 text-rose-700"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    {diagOnlyErrors
                      ? isZh
                        ? "仅看异常中"
                        : "Errors Only"
                      : isZh
                        ? "仅看异常"
                        : "Filter Errors"}
                  </button>
                  <button
                    type="button"
                    disabled={traces.length === 0 && toolErrors.length === 0}
                    onClick={() => setConfirmClearTraces(true)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{isZh ? "清空记录" : "Clear"}</span>
                  </button>
                </div>
              </div>

              {(() => {
                if (visibleTracesAll.length === 0) {
                  return (
                    <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-slate-400">
                      {diagOnlyErrors
                        ? isZh
                          ? "暂无异常记录"
                          : "No error traces"
                        : isZh
                          ? "暂无运行轨迹"
                          : "No traces yet"}
                    </div>
                  );
                }
                return (
                  <>
                    {progressiveTraces.visibleItems.map((tr) => {
                      const abnormalTools = tr.toolEvents.filter(
                        (te) => te.status === "error" || te.status === "blocked",
                      );
                      return (
                        <div
                          key={tr.traceId}
                          className="tedcub-cv-card space-y-1 rounded-xl border border-slate-200/80 bg-white p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-slate-900">{tr.model}</span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-semibold ${
                                tr.status === "error" || abnormalTools.length > 0
                                  ? "bg-rose-100 text-rose-700"
                                  : tr.status === "slow"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {(tr.timings.totalMs / 1000).toFixed(2)}s
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            SOP {tr.timings.preTurnMs}ms · {isZh ? "首字" : "TTFT"}{" "}
                            {tr.timings.ttftMs ?? "-"}ms · {isZh ? "模型" : "LLM"}{" "}
                            {tr.timings.llmTotalMs}ms
                          </div>
                          {tr.error && (
                            <div className="rounded-md bg-rose-50 px-2 py-1 text-[11px] text-rose-700">
                              {tr.error}
                            </div>
                          )}
                          {abnormalTools.length > 0 && (
                            <div className="space-y-1 pt-0.5">
                              {abnormalTools.map((te, idx) => (
                                <div
                                  key={`${tr.traceId}-te-${idx}`}
                                  className="rounded-md border border-rose-100 bg-rose-50/70 px-2 py-1 text-[10.5px] text-rose-700"
                                >
                                  <span className="font-semibold">
                                    [{te.status === "blocked" ? (isZh ? "拦截" : "Blocked") : isZh ? "异常" : "Error"}]{" "}
                                    {te.name}
                                  </span>
                                  {te.summary ? <span className="ml-1.5 break-all">{te.summary}</span> : null}
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="truncate text-[10.5px] text-slate-400">
                            「{tr.userPreview}」 · in:{tr.contextStats.inputTokens} out:
                            {tr.contextStats.outputTokens}
                          </div>
                        </div>
                      );
                    })}
                    <ProgressiveListFooter
                      visibleCount={progressiveTraces.visibleCount}
                      totalCount={progressiveTraces.totalCount}
                      hiddenCount={progressiveTraces.hiddenCount}
                      nextStepCount={progressiveTraces.nextStepCount}
                      isExpanded={progressiveTraces.isExpanded}
                      isZh={isZh}
                      onShowMore={progressiveTraces.showMore}
                      onShowAll={progressiveTraces.showAll}
                      onCollapse={progressiveTraces.collapse}
                      compact
                    />
                  </>
                );
              })()}
            </div>
          </>
        )}

        {/* Sub-Tab 2: Read-Only Memory, Trails & SOP Rules */}
        {activeSubTab === "memory" && (
          <MemoryRulesView
            room={room}
            health={health}
            hub={hub}
            trails={trails}
            isZh={isZh}
            variant="embedded"
            onForceRollover={onForceRollover}
            onNotice={(msg) => setInlineNotice(msg)}
          />
        )}

        {/* Sub-Tab 3: Read-Only Kernel Skeleton & External Overlap */}
        {activeSubTab === "kernel" && (
          <>
            {/* Compact Engine & Core Strip */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-2.5 text-[11px] text-slate-600">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono font-medium text-white">
                {engineMode || health?.llm.mode || "-"}
              </span>
              <span
                className={`rounded-md px-2 py-0.5 font-medium ${
                  isHostCliMode
                    ? "bg-indigo-50 text-indigo-700"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {isHostCliMode ? "external-agent" : "model-api"}
              </span>
              {piSnap?.piSdkVersion && (
                <span className="rounded-md bg-white px-2 py-0.5 font-mono text-slate-500 ring-1 ring-slate-200/70">
                  pi-core v{piSnap.piSdkVersion}
                </span>
              )}
              {health?.sopCore.version && (
                <span className="rounded-md bg-white px-2 py-0.5 font-mono text-slate-500 ring-1 ring-slate-200/70">
                  SOP.md v{health.sopCore.version}
                </span>
              )}
              {shellInfo && (
                <span className="rounded-md bg-white px-2 py-0.5 text-slate-500 ring-1 ring-slate-200/70">
                  {shellInfo.isNativeDesktop ? shellInfo.platform : "web"}
                </span>
              )}
            </div>

            {loadingPi && !piSnap ? (
              <div className="py-10 text-center text-slate-400">
                {isZh ? "正在读取内核骨架状态…" : "Loading kernel snapshot…"}
              </div>
            ) : piSnap ? (
              <>
                {/* Built-in Context Plugins */}
                {piSnap.contextPlugins && piSnap.contextPlugins.length > 0 && (
                  <section className="space-y-2">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <Layers className="h-3.5 w-3.5 text-violet-600" />
                      <span>
                        {isZh
                          ? `内置上下文管道 (${piSnap.contextPlugins.length})`
                          : `Context Pipeline (${piSnap.contextPlugins.length})`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {piSnap.contextPlugins.map((cp) => {
                        const linkedUiId = cp.linkedUiPluginId as UiPluginId | undefined;
                        const mutedByUi = linkedUiId ? !pluginStates[linkedUiId] : false;
                        return (
                          <div
                            key={cp.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[11.5px] font-medium text-slate-800">
                                {cp.name}
                              </div>
                              <code className="block truncate font-mono text-[10px] text-slate-400">
                                {cp.id}
                              </code>
                            </div>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                mutedByUi
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-violet-50 text-violet-700"
                              }`}
                            >
                              {mutedByUi ? (isZh ? "已关" : "Off") : isZh ? "运行" : "On"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* MCP Services with External Overlap De-emphasis */}
                <section className="space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Server className="h-3.5 w-3.5 text-indigo-600" />
                    <span>
                      {isZh
                        ? `MCP 服务 (${piSnap.mcpServers.length})`
                        : `MCP Servers (${piSnap.mcpServers.length})`}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {piSnap.mcpServers.map((srv) => {
                      const key = `${srv.source}-${srv.name}`;
                      const expanded = Boolean(expandedMcps[key]);
                      const isTedcub = srv.source === "tedcub";
                      const isOverlapping =
                        !isTedcub && OVERLAPPING_EXTERNAL_MCPS.has(srv.name.toLowerCase());
                      return (
                        <div
                          key={key}
                          className={`rounded-xl border px-3 py-2 ${
                            isOverlapping
                              ? "border-slate-200/60 bg-slate-50/70 opacity-75"
                              : "border-slate-200/80 bg-white"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  srv.disabled || isOverlapping
                                    ? "bg-slate-300"
                                    : isTedcub
                                      ? "bg-emerald-500"
                                      : "bg-slate-400"
                                }`}
                              />
                              <span className="truncate font-mono font-semibold text-slate-800">
                                {srv.name}
                              </span>
                              {srv.version && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                  v{srv.version}
                                </span>
                              )}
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
                              {isOverlapping && (
                                <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-500">
                                  {isZh ? "已与内置能力重叠" : "Overlaps built-in"}
                                </span>
                              )}
                            </div>
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                isTedcub
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {isTedcub ? "Tedcub" : isZh ? "外部" : "External"}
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

                {/* Collapsible Skills Summary */}
                {piSnap.skills.length > 0 && (
                  <section className="rounded-xl border border-slate-200/80 bg-white">
                    <button
                      type="button"
                      onClick={() => setShowSkillsList((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                    >
                      <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                        <span>
                          {isZh
                            ? `已发现 Skills (${piSnap.skills.length})`
                            : `Discovered Skills (${piSnap.skills.length})`}
                        </span>
                      </span>
                      {showSkillsList ? (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      )}
                    </button>
                    {showSkillsList && (
                      <div className="max-h-64 space-y-1 overflow-y-auto border-t border-slate-100 p-2.5">
                        {progressiveSkills.visibleItems.map((s) => (
                          <div
                            key={`${s.source}-${s.name}`}
                            className="tedcub-cv-row flex items-center justify-between gap-2 rounded-lg px-2 py-1 hover:bg-slate-50"
                          >
                            <span className="truncate font-mono text-[11px] font-medium text-slate-800">
                              {s.name}
                            </span>
                            <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                              {s.source}
                            </span>
                          </div>
                        ))}
                        <ProgressiveListFooter
                          visibleCount={progressiveSkills.visibleCount}
                          totalCount={progressiveSkills.totalCount}
                          hiddenCount={progressiveSkills.hiddenCount}
                          nextStepCount={progressiveSkills.nextStepCount}
                          isExpanded={progressiveSkills.isExpanded}
                          isZh={isZh}
                          onShowMore={progressiveSkills.showMore}
                          onShowAll={progressiveSkills.showAll}
                          onCollapse={progressiveSkills.collapse}
                          compact
                          className="mt-1.5"
                        />
                      </div>
                    )}
                  </section>
                )}
              </>
            ) : null}

            {/* Developer-Only Local SOP.md Sync (strictly hidden in production builds) */}
            {health?.sopCore.mode === "local-dev" && (
              <section className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                <button
                  type="button"
                  onClick={() => setShowLocalDevSync((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[11px] font-medium text-slate-500"
                >
                  <span>
                    {isZh ? "开发者本地 SOP.md 热同步" : "Local SOP.md Dev Sync"}
                    {health.sopCore.commitSha ? ` · ${health.sopCore.commitSha}` : ""}
                  </span>
                  {showLocalDevSync ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
                {showLocalDevSync && (
                  <div className="flex items-center justify-between gap-2 border-t border-slate-200/70 px-3.5 py-2.5">
                    <span className="text-[11px] text-slate-500">
                      {health.sopCore.driftDetected
                        ? isZh
                          ? "本地源码有未同步变动"
                          : "Local drift detected"
                        : isZh
                          ? "本地镜像已同步"
                          : "Local mirror in sync"}
                    </span>
                    <button
                      type="button"
                      disabled={syncingLocal}
                      onClick={() => void handleSyncLocalDev()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <FolderSync className={`h-3 w-3 ${syncingLocal ? "animate-spin" : ""}`} />
                      <span>{isZh ? "同步本地内核" : "Sync Local Core"}</span>
                    </button>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {/* Sub-Tab 4: Lazy SOP Slow-Consolidation Graph & Maintenance */}
        {activeSubTab === "topology" && sopTopologyEnabled && (
          <SopTopologyTab
            active={open && activeSubTab === "topology"}
            isZh={isZh}
            variant="embedded"
            onStartAiGuide={onStartAiGuide}
            onNotify={onSynced}
          />
        )}
      </div>

      {/* Clear Traces Confirmation Modal */}
      <Dialog.Root open={confirmClearTraces} onOpenChange={setConfirmClearTraces}>
        <Dialog.Portal>
          <Dialog.Overlay className="tedcub-dialog-overlay fixed inset-0 z-50 bg-slate-900/35" />
          <Dialog.Content className="tedcub-dialog-content fixed left-1/2 top-1/2 z-50 w-[90vw] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <AlertTriangle className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <Dialog.Title className="text-sm font-semibold text-slate-900">
                  {isZh ? "清空运行轨迹与异常记录？" : "Clear all traces & error logs?"}
                </Dialog.Title>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {isZh
                    ? "仅清除近期性能与异常诊断记录，不影响聊天记录与记忆。"
                    : "Only removes recent diagnostic traces. Your chats and memory are unaffected."}
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  {isZh ? "取消" : "Cancel"}
                </button>
              </Dialog.Close>
              <button
                type="button"
                disabled={clearingTraces}
                onClick={async () => {
                  setClearingTraces(true);
                  try {
                    await onClearTraces();
                    setToolErrors([]);
                    setConfirmClearTraces(false);
                  } finally {
                    setClearingTraces(false);
                  }
                }}
                className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {clearingTraces
                  ? isZh
                    ? "清空中…"
                    : "Clearing…"
                  : isZh
                    ? "确认清空"
                    : "Clear All"}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
