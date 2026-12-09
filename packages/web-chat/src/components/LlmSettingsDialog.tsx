import React, { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { FolderOpen, SlidersHorizontal, Sparkles, X } from "lucide-react";
import type { HealthInfo, LlmProviderMode } from "../api";
import { useAppPreferences } from "../preferences";
import { shellBridge } from "../shell-bridge";
import { AiSetupGuidePanel } from "./AiSetupGuidePanel";

export function LlmSettingsDialog({
  open,
  onOpenChange,
  health,
  onSave,
  onRefreshHealth,
  embedded = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  health: HealthInfo | null;
  onSave: (payload: {
    mode: LlmProviderMode;
    baseUrl?: string;
    apiKey?: string;
    model?: string;
    context?: {
      rolloverSoftTokenLimit: number;
      autoRolloverBaton: boolean;
      rolloverCarryoverTurns: number;
      sopHubDir?: string | null;
      workspaceRootDir?: string | null;
    };
  }) => Promise<void>;
  onRefreshHealth?: () => Promise<void> | void;
  embedded?: boolean;
}) {
  const { language } = useAppPreferences();
  const isZh = language === "zh-CN";

  const [viewMode, setViewMode] = useState<"ai_setup" | "manual">(
    !health || health.llm.mode === "demo" ? "ai_setup" : "manual",
  );
  const [mode, setMode] = useState<LlmProviderMode>("gemini-cli");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gemini-4-hydrogen-high");
  const [softTokenLimit, setSoftTokenLimit] = useState(12000);
  const [autoRolloverBaton, setAutoRolloverBaton] = useState(true);
  const [carryoverTurns, setCarryoverTurns] = useState(2);
  const [sopHubDir, setSopHubDir] = useState("");
  const [workspaceRootDir, setWorkspaceRootDir] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && health) {
      setMode(health.llm.mode);
      setBaseUrl(health.llm.baseUrl || "");
      setModel(health.llm.model || "gemini-4-hydrogen-high");
      setApiKey("");
      setSoftTokenLimit(health.kernelConfig?.rolloverSoftTokenLimit || 12000);
      setAutoRolloverBaton(health.kernelConfig?.autoRolloverBaton !== false);
      setCarryoverTurns(health.kernelConfig?.rolloverCarryoverTurns ?? 2);
      setSopHubDir(health.kernelConfig?.sopHubDir || "");
      setWorkspaceRootDir(health.kernelConfig?.workspaceRootDir || "");
    }
  }, [open, health]);

  const activeProviderPresetModels =
    mode === "gemini-cli"
      ? health?.llm.geminiCliModels || [
          "gemini-4-hydrogen-high",
          "gemini-4-hydrogen-medium",
          "gemini-4-hydrogen-low",
          "gemini-4-neon-high",
          "gemini-4-carbon-high",
        ]
      : health?.providers?.find((p) => p.id === mode)?.presetModels || [];
  const isExternalCli =
    mode === "gemini-cli" ||
    mode === "claude-cli" ||
    mode === "codex-cli" ||
    mode === "opencode-cli";

  const activeProviderMeta = health?.providers?.find((p) => p.id === mode);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        mode,
        baseUrl,
        apiKey: apiKey || undefined,
        model,
        context: {
          rolloverSoftTokenLimit: softTokenLimit,
          autoRolloverBaton,
          rolloverCarryoverTurns: carryoverTurns,
          sopHubDir: sopHubDir.trim() || null,
          workspaceRootDir: workspaceRootDir.trim() || null,
        },
      });
      if (!embedded) {
        onOpenChange(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const formContent = (
    <div className="space-y-4">
      {/* Mode Switch: Zero-Friction AI Prompt Pairing vs Manual Config */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs">
        <button
          type="button"
          onClick={() => setViewMode("ai_setup")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
            viewMode === "ai_setup"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{isZh ? "AI 一键配对与运维" : "AI Setup & Maintenance"}</span>
        </button>
        <button
          type="button"
          onClick={() => setViewMode("manual")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
            viewMode === "manual"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{isZh ? "手动参数与上下文" : "Manual & Context"}</span>
        </button>
      </div>

      {viewMode === "ai_setup" ? (
        <AiSetupGuidePanel health={health} onRefreshHealth={onRefreshHealth} />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-600">
              {isZh ? "模型通道（Layer 3）" : "Provider Plugin (Layer 3)"}
            </label>
            <select
              value={mode}
              onChange={(e) => {
                const next = e.target.value as typeof mode;
                setMode(next);
                const matched = health?.providers?.find((p) => p.id === next);
                if (matched?.defaultModel) setModel(matched.defaultModel);
                else if (next === "gemini-cli") setModel("gemini-4-hydrogen-high");
                else if (next === "zengate") setModel("mimo-v2.6-flash-free");
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
            >
              {health?.providers && health.providers.length > 0 ? (
                health.providers.map((p) => {
                  const displayName = isZh ? p.nameZh || p.name : p.name;
                  const kindLabel =
                    p.kind === "external-agent"
                      ? isZh
                        ? "外接运行器"
                        : "External CLI"
                      : isZh
                        ? "纯模型 API"
                        : "Model API";
                  return (
                    <option key={p.id} value={p.id}>
                      {displayName} · {kindLabel}
                    </option>
                  );
                })
              ) : (
                <>
                  <option value="gemini-cli">
                    {isZh
                      ? "外接 CLI 运行器 (Antigravity / agy)"
                      : "External CLI Runner (Antigravity / agy)"}
                  </option>
                  <option value="claude-cli">
                    {isZh
                      ? "外接 CLI 运行器 (Claude Code / claude)"
                      : "External CLI Runner (Claude Code / claude)"}
                  </option>
                  <option value="codex-cli">
                    {isZh
                      ? "外接 CLI 运行器 (Codex / codex)"
                      : "External CLI Runner (Codex / codex)"}
                  </option>
                  <option value="opencode-cli">
                    {isZh
                      ? "外接 CLI 运行器 (OpenCode / opencode)"
                      : "External CLI Runner (OpenCode / opencode)"}
                  </option>
                  <option value="openai-compatible">
                    {isZh
                      ? "独立模型 API (OpenAI 兼容)"
                      : "Custom Model API (OpenAI-Compatible)"}
                  </option>
                  <option value="zengate">
                    {isZh
                      ? "本地免费路由保底 (ZenGate)"
                      : "Local Free Router Fallback (ZenGate)"}
                  </option>
                  <option value="demo">{isZh ? "离线演示模式" : "Offline Demo Mode"}</option>
                </>
              )}
            </select>
            {activeProviderMeta && (
              <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-500">
                {isZh
                  ? activeProviderMeta.descriptionZh || activeProviderMeta.description
                  : activeProviderMeta.description}
              </p>
            )}
          </div>

          {isExternalCli && (
            <>
              {activeProviderPresetModels.length > 0 && (
                <div>
                  <label className="mb-1 block font-medium text-slate-600">
                    {isZh ? "预设模型" : "Preset Model"}
                  </label>
                  <select
                    value={activeProviderPresetModels.includes(model) ? model : "__custom__"}
                    onChange={(e) => {
                      if (e.target.value !== "__custom__") setModel(e.target.value);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
                  >
                    {activeProviderPresetModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value="__custom__">
                      {isZh ? "自定义模型 ID…" : "Custom model ID…"}
                    </option>
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block font-medium text-slate-600">
                  {isZh ? "模型 ID" : "Model ID"}
                </label>
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs outline-none focus:border-blue-500"
                />
              </div>
            </>
          )}

          {mode === "zengate" && (
            <div>
              <label className="mb-1 block font-medium text-slate-600">
                {isZh ? "ZenGate 模型" : "ZenGate Model"}
              </label>
              {health?.llm.availableModels && health.llm.availableModels.length > 0 ? (
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
                >
                  {!health.llm.availableModels.some((m) => m.id === model) && (
                    <option value={model}>{model}</option>
                  )}
                  {health.llm.availableModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              )}
            </div>
          )}

          {mode === "openai-compatible" && (
            <>
              <div>
                <label className="mb-1 block font-medium text-slate-600">Base URL</label>
                <input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600">API Key</label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  required={!health?.llm.hasApiKey}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-600">Model ID</label>
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500"
                />
              </div>
            </>
          )}

          <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">
                {isZh ? "上下文分段与防失忆" : "Segmented Context & Memory"}
              </span>
              <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                {isZh ? "段内只追加 · 保缓存" : "Append-only · Cache-safe"}
              </span>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-500">
                {isZh
                  ? "单段上限（达到后再自动切段）"
                  : "Soft segment token limit (auto-rollover threshold)"}
              </label>
              <div className="grid grid-cols-5 gap-1">
                {[
                  { value: 8000, label: "8K" },
                  { value: 12000, label: isZh ? "12K 推荐" : "12K Rec" },
                  { value: 16000, label: "16K" },
                  { value: 24000, label: "24K" },
                  { value: 32000, label: "32K" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSoftTokenLimit(opt.value)}
                    className={`rounded-lg border px-1.5 py-1.5 text-[11px] font-medium transition ${
                      softTokenLimit === opt.value
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <div>
                <div className="font-medium text-slate-700">
                  {isZh
                    ? "切段自动生成接力摘要 (Baton)"
                    : "Auto-generate Rollover Baton Summary"}
                </div>
                <div className="text-[10px] text-slate-500">
                  {isZh
                    ? "仅在切段瞬间压缩关键细节，平时零压缩不破缓存"
                    : "Compresses key context only at rollover boundaries to keep KV cache intact"}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoRolloverBaton}
                onClick={() => setAutoRolloverBaton((v) => !v)}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition ${
                  autoRolloverBaton ? "bg-emerald-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${
                    autoRolloverBaton ? "translate-x-4.5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {isZh
                  ? "切段顺带衔接原话（固定前缀）"
                  : "Verbatim carryover turns on rollover"}
              </span>
              <select
                value={carryoverTurns}
                onChange={(e) => setCarryoverTurns(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] outline-none focus:border-blue-500"
              >
                <option value={0}>
                  {isZh ? "0 轮（纯摘要接力）" : "0 turns (Baton only)"}
                </option>
                <option value={1}>{isZh ? "1 轮原话" : "1 turn"}</option>
                <option value={2}>{isZh ? "2 轮原话（推荐）" : "2 turns (Recommended)"}</option>
                <option value={4}>{isZh ? "4 轮原话" : "4 turns"}</option>
              </select>
            </div>

            <div className="space-y-2 border-t border-slate-200/70 pt-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  {isZh
                    ? "SOP 个人中枢目录（持久化 · 免改 .env）"
                    : "SOP Hub Directory (Persisted, optional)"}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={sopHubDir}
                    onChange={(e) => setSopHubDir(e.target.value)}
                    placeholder={
                      isZh
                        ? "例如：~/Projects/sop-hub（留空按默认环境变量）"
                        : "e.g. ~/Projects/sop-hub (leave empty for default)"
                    }
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-700 outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const picked = await shellBridge.pickDirectory(
                        isZh ? "选择 SOP 个人中枢目录" : "Select SOP Hub Directory",
                      );
                      if (picked) setSopHubDir(picked);
                    }}
                    title={isZh ? "选择目录" : "Choose folder"}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  {isZh
                    ? "常用工作大本营根目录（默认寻路起点）"
                    : "Default Workspace Root Directory"}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={workspaceRootDir}
                    onChange={(e) => setWorkspaceRootDir(e.target.value)}
                    placeholder={
                      isZh
                        ? "例如：~/Projects（留空自动取默认目录）"
                        : "e.g. ~/Projects (auto-resolved if empty)"
                    }
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-700 outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const picked = await shellBridge.pickDirectory(
                        isZh ? "选择常用工作大本营根目录" : "Select Workspace Root Directory",
                      );
                      if (picked) setWorkspaceRootDir(picked);
                    }}
                    title={isZh ? "选择目录" : "Choose folder"}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            {!embedded && (
              <Dialog.Close asChild>
                <button
                  type="button"
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  {isZh ? "取消" : "Cancel"}
                </button>
              </Dialog.Close>
            )}
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {saving
                ? isZh
                  ? "保存中…"
                  : "Saving…"
                : isZh
                  ? "保存并应用"
                  : "Save & Apply"}
            </button>
          </div>
        </form>
      )}
    </div>
  );

  if (embedded) {
    return <div className="max-w-2xl px-6 py-5">{formContent}</div>;
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="tedcub-dialog-overlay fixed inset-0 z-40 bg-slate-900/28" />
        <Dialog.Content className="tedcub-dialog-content fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="text-base font-semibold text-slate-900">
              {isZh ? "模型与插件设置" : "Models & Provider Settings"}
            </Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          {formContent}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
