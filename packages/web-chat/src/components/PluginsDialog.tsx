import React, { useCallback, useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Blocks,
  Cpu,
  Layers,
  Puzzle,
  RefreshCw,
  Search,
  Server,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { api, type PiCapabilitiesSnapshot } from "../api";
import { useAppPreferences } from "../preferences";
import {
  BUILTIN_UI_PLUGINS,
  type UiPluginId,
  type UiPluginStateMap,
} from "../plugins";

export function PluginsDialog({
  open,
  onOpenChange,
  pluginStates,
  onTogglePlugin,
  embedded = false,
  activeTab: controlledTab,
  onTabChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pluginStates: UiPluginStateMap;
  onTogglePlugin: (id: UiPluginId) => void;
  embedded?: boolean;
  activeTab?: "ui" | "pi";
  onTabChange?: (tab: "ui" | "pi") => void;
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
  const [loadingPi, setLoadingPi] = useState(false);
  const [skillQuery, setSkillQuery] = useState("");

  const loadPi = useCallback(async () => {
    setLoadingPi(true);
    try {
      const res = await api.getPiCapabilities();
      setPiSnap(res.capabilities);
      setEngineMode(res.engineMode);
    } catch {
      // ignore
    } finally {
      setLoadingPi(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadPi();
  }, [open, loadPi]);

  const filteredSkills = useMemo(() => {
    if (!piSnap) return [];
    const q = skillQuery.trim().toLowerCase();
    if (!q) return piSnap.skills;
    return piSnap.skills.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q),
    );
  }, [piSnap, skillQuery]);

  const enabledUiCount = BUILTIN_UI_PLUGINS.filter((p) => pluginStates[p.id]).length;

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
                    ? `UI 界面插件（${enabledUiCount}/${BUILTIN_UI_PLUGINS.length}）`
                    : `UI Plugins (${enabledUiCount}/${BUILTIN_UI_PLUGINS.length})`}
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
                    ? `Pi 底层能力（${piSnap ? `${piSnap.counts.tools} 工具 · ${piSnap.counts.skills} Skills · ${piSnap.counts.mcpServers} MCP` : "读取中…"}）`
                    : `Pi Runtime (${piSnap ? `${piSnap.counts.tools} Tools · ${piSnap.counts.skills} Skills · ${piSnap.counts.mcpServers} MCP` : "Loading…"})`}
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
            {/* Layer Boundary Banner */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-[11px] leading-relaxed text-slate-600">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Layers className="h-3.5 w-3.5 text-slate-500" />
                <span>
                  {isZh
                    ? "职责边界：UI 层只做表现与预览，能力执行全归 Pi 内核层"
                    : "Layer Boundary: UI handles presentation; Pi runtime owns execution"}
                </span>
              </div>
              <div className="mt-1 space-y-0.5">
                <div>
                  <strong className="text-slate-700">Layer 1 (UI)</strong>
                  {isZh
                    ? "：右侧文件/HTML/图片预览栏、输入框 `@` 触发器、插件启停开关——不碰底层文件执行与协议逻辑。"
                    : ": Artifact preview drawer, composer @ mentions, and UI toggles — zero low-level execution."}
                </div>
                <div>
                  <strong className="text-slate-700">Layer 2C (Pi Core)</strong>
                  {isZh
                    ? "：统一管理 Tools、Skills、MCP Servers 扫描与安全读写门禁，通过只读 API 透传给 UI，不重复开发。"
                    : ": Manages Tools, Skills, MCP server discovery, and guarded execution via read-only inspection APIs."}
                </div>
              </div>
            </div>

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
                            Layer 1 · UI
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
              </div>
            ) : !pluginStates["pi-capabilities"] ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-center text-amber-800">
                {isZh
                  ? "「Pi 底层能力透视」UI 插件当前已关闭，请在左侧「UI 界面插件」标签页中重新开启。"
                  : "The Pi Capabilities inspector plugin is currently disabled. Enable it under UI Plugins."}
              </div>
            ) : loadingPi && !piSnap ? (
              <div className="py-10 text-center text-slate-400">
                {isZh ? "正在从底层 Pi 内核读取能力现状…" : "Scanning Pi runtime capabilities…"}
              </div>
            ) : piSnap ? (
              <div className="space-y-4">
                {/* Summary Bar */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                    pi-agent-core v{piSnap.piSdkVersion}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-slate-700">
                    {isZh ? "当前引擎：" : "Engine: "}
                    {engineMode || "-"}
                  </span>
                  <span>
                    {isZh ? "扫描时间：" : "Scanned: "}
                    {piSnap.scannedAt.slice(11, 19)}
                  </span>
                </div>

                {/* 1. MCP Servers */}
                <section>
                  <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
                    <Server className="h-3.5 w-3.5 text-indigo-600" />
                    <span>MCP Servers ({piSnap.mcpServers.length})</span>
                  </div>
                  {piSnap.mcpServers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-[11px] text-slate-400">
                      {isZh
                        ? "未检测到本机 MCP 配置（支持 `~/.pi/agent/mcp.json` 或 `~/.gemini/config/mcp_config.json`）"
                        : "No local MCP servers configured yet (supports `~/.pi/agent/mcp.json` or host MCP config)."}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {piSnap.mcpServers.map((srv) => (
                        <div
                          key={`${srv.source}-${srv.name}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`h-2 w-2 rounded-full ${
                                  srv.disabled ? "bg-slate-300" : "bg-emerald-500"
                                }`}
                              />
                              <span className="font-mono font-semibold text-slate-800">{srv.name}</span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                                {srv.transport}
                              </span>
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-indigo-700">
                                {srv.source}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[10.5px] text-slate-400">
                              {srv.commandOrUrl} · {srv.configPath}
                            </div>
                          </div>
                          <span className="shrink-0 text-[10.5px] text-slate-500">
                            {srv.disabled
                              ? isZh
                                ? "已禁用"
                                : "Disabled"
                              : isZh
                                ? "已配置"
                                : "Configured"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* 2. Builtin Pi Tools */}
                <section>
                  <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-800">
                    <Wrench className="h-3.5 w-3.5 text-emerald-600" />
                    <span>
                      {isZh
                        ? `Pi 内核内置工具（${piSnap.tools.length}）`
                        : `Built-in Pi Tools (${piSnap.tools.length})`}
                    </span>
                  </div>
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
                </section>

                {/* 3. Skills */}
                <section>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                      <span>
                        {isZh
                          ? `本机 Skills 技能库（${piSnap.skills.length}）`
                          : `Local Skills (${piSnap.skills.length})`}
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
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {sk.source === "builtin" ? (isZh ? "内置" : "builtin") : sk.source}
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
                  {isZh ? "插件与 Pi 底层能力" : "Plugins & Pi Capabilities"}
                </Dialog.Title>
                <p className="text-[11px] text-slate-500">
                  {isZh
                    ? "界面表现层（UI 插件）与底层运行层（Pi Tools / Skills / MCP）严格解耦"
                    : "UI presentation plugins strictly decoupled from Pi runtime Tools, Skills & MCP"}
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
