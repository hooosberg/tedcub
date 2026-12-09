import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  Sparkles,
  Terminal,
  Wrench,
} from "lucide-react";
import type { HealthInfo } from "../api";
import { useAppPreferences } from "../preferences";

type HostAiToolId =
  | "antigravity"
  | "claude-code"
  | "codex"
  | "opencode"
  | "workbuddy"
  | "cursor"
  | "doubao"
  | "qwen"
  | "other";

type ConnectionRoute = "cli" | "api" | "zengate";

interface HostAiToolOption {
  id: HostAiToolId;
  labelZh: string;
  labelEn: string;
  hasCli: boolean;
  cliMode?: "gemini-cli" | "claude-cli" | "codex-cli" | "opencode-cli";
  cliBinary?: string;
  defaultModel?: string;
  descZh: string;
  descEn: string;
}

const HOST_AI_TOOLS: HostAiToolOption[] = [
  {
    id: "antigravity",
    labelZh: "Antigravity",
    labelEn: "Antigravity",
    hasCli: true,
    cliMode: "gemini-cli",
    cliBinary: "agy",
    defaultModel: "gemini-4-hydrogen-high",
    descZh: "自带 CLI 端口，免配 API 密钥",
    descEn: "Native CLI bridge, zero API key needed",
  },
  {
    id: "claude-code",
    labelZh: "Claude Code",
    labelEn: "Claude Code",
    hasCli: true,
    cliMode: "claude-cli",
    cliBinary: "claude",
    defaultModel: "claude-sonnet-4-5",
    descZh: "直连本机已登录 Claude Code CLI",
    descEn: "Bridges local signed-in Claude Code CLI",
  },
  {
    id: "codex",
    labelZh: "Codex",
    labelEn: "Codex",
    hasCli: true,
    cliMode: "codex-cli",
    cliBinary: "codex",
    defaultModel: "gpt-5.3-codex",
    descZh: "直连 OpenAI Codex CLI",
    descEn: "Bridges local OpenAI Codex CLI",
  },
  {
    id: "opencode",
    labelZh: "OpenCode",
    labelEn: "OpenCode",
    hasCli: true,
    cliMode: "opencode-cli",
    cliBinary: "opencode",
    defaultModel: "default",
    descZh: "复用 OpenCode 已配置好的模型",
    descEn: "Reuses your configured OpenCode models",
  },
  {
    id: "workbuddy",
    labelZh: "WorkBuddy",
    labelEn: "WorkBuddy",
    hasCli: false,
    descZh: "无 CLI 端口 · 支持 API 或 ZenGate 保底",
    descEn: "No CLI port · uses API or ZenGate fallback",
  },
  {
    id: "cursor",
    labelZh: "Cursor / Windsurf",
    labelEn: "Cursor / Windsurf",
    hasCli: false,
    descZh: "无 CLI 端口 · 支持 API 或 ZenGate 保底",
    descEn: "No CLI port · uses API or ZenGate fallback",
  },
  {
    id: "doubao",
    labelZh: "豆包 (Doubao)",
    labelEn: "Doubao",
    hasCli: false,
    descZh: "无 CLI 端口 · 支持火山方舟 API 或 ZenGate 保底",
    descEn: "No CLI port · uses API or ZenGate fallback",
  },
  {
    id: "qwen",
    labelZh: "通义千问 (Qwen)",
    labelEn: "Qwen",
    hasCli: false,
    descZh: "无 CLI 端口 · 支持百炼 API 或 ZenGate 保底",
    descEn: "No CLI port · uses API or ZenGate fallback",
  },
  {
    id: "other",
    labelZh: "其他桌面/云端 AI",
    labelEn: "Other Desktop / Cloud AI",
    hasCli: false,
    descZh: "自动判断本机环境，保底接入 ZenGate",
    descEn: "Auto-detects environment with ZenGate fallback",
  },
];

function getCurrentApiBase(): string {
  if (typeof window !== "undefined" && /^https?:\/\//i.test(window.location.origin)) {
    return window.location.origin.replace(/\/$/, "");
  }
  return "http://127.0.0.1:3789";
}

function buildSetupPrompt(params: {
  tool: HostAiToolOption;
  route: ConnectionRoute;
  includeMcps: boolean;
  isZh: boolean;
}): string {
  const { tool, route, includeMcps, isZh } = params;
  const apiBase = getCurrentApiBase();
  const endpoint = `${apiBase}/api/config/llm`;
  const healthUrl = `${apiBase}/api/health`;
  const diagUrl = `${apiBase}/api/setup/diagnostics`;

  const mcpBlockZh = includeMcps
    ? `\n3. **顺手配置推荐扩展工具（MCP）**：\n   - 请求 \`curl -s ${diagUrl}\` 查看 \`recommendedMcps\`，按需协助在外部配置浏览器操控（\`npx -y @playwright/mcp@latest\`）与 SOP 记忆（\`pip install sop-md\`），不要改动 Tedcub 源码。`
    : "";
  const mcpBlockEn = includeMcps
    ? `\n3. **Install Recommended MCP Tools (Optional)**:\n   - Check \`recommendedMcps\` from \`curl -s ${diagUrl}\` and optionally help configure browser automation (\`npx -y @playwright/mcp@latest\`) and SOP memory (\`pip install sop-md\`) externally without modifying Tedcub source.`
    : "";

  if (route === "cli" && tool.hasCli && tool.cliMode && tool.cliBinary) {
    if (isZh) {
      return [
        `请帮我自动完成本机 Tedcub 的模型配对与初始化（我当前使用的是 ${tool.labelZh}）：`,
        ``,
        `1. **检测环境**：运行 \`which ${tool.cliBinary}\` 确认 CLI 已安装且已登录；再访问 \`curl -s ${healthUrl}\` 确认 Tedcub 本地服务正常响应。`,
        `2. **一键写入 Tedcub 配对配置**：执行下面的本地接口请求（自动持久化到本机配置文件，重启不丢失）：`,
        "```bash",
        `curl -s -X POST ${endpoint} \\`,
        `  -H "Content-Type: application/json" \\`,
        `  -d '{"mode":"${tool.cliMode}","model":"${tool.defaultModel || "default"}"}'`,
        "```",
        mcpBlockZh,
        `${includeMcps ? "4" : "3"}. **连通性验收**：确认上面返回 \`"applied":true\`，且 \`curl -s ${healthUrl}\` 中 \`llm.mode\` 为 \`"${tool.cliMode}"\`，然后告诉我「已配对完成，可以回 Tedcub 直接开聊了」。`,
      ]
        .filter(Boolean)
        .join("\n");
    }
    return [
      `Please help me pair and configure my local Tedcub app automatically (I am using ${tool.labelEn}):`,
      ``,
      `1. **Verify CLI**: Run \`which ${tool.cliBinary}\` to confirm it is installed and signed in, and run \`curl -s ${healthUrl}\` to verify Tedcub is reachable.`,
      `2. **Apply Persistent Config**: Call Tedcub's local configuration endpoint:`,
      "```bash",
      `curl -s -X POST ${endpoint} \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '{"mode":"${tool.cliMode}","model":"${tool.defaultModel || "default"}"}'`,
      "```",
      mcpBlockEn,
      `${includeMcps ? "4" : "3"}. **Verify Ready**: Confirm the response has \`"applied":true\` and \`curl -s ${healthUrl}\` shows \`llm.mode === "${tool.cliMode}"\`, then let me know Tedcub is ready.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (route === "api") {
    const providerHintZh =
      tool.id === "doubao"
        ? "（如火山方舟 OpenAI 兼容端点）"
        : tool.id === "qwen"
          ? "（如阿里云百炼 compatible-mode/v1 端点）"
          : "（如 OpenAI / DeepSeek / OpenRouter / 本地 Ollama）";
    if (isZh) {
      return [
        `请帮我配置本机 Tedcub 接入独立大模型 API（我当前使用的是 ${tool.labelZh}）：`,
        ``,
        `> 说明：${tool.labelZh} 本身不提供标准 CLI 桥接端口，因此通过 OpenAI 兼容 API 直连 Tedcub 的 Pi 内核。`,
        ``,
        `1. **获取或询问 API 信息**：检查环境变量或向我确认我的 Base URL${providerHintZh}、API Key 和模型名。`,
        `2. **写入 Tedcub 持久化配置**：拿到参数后，执行下面的本地请求（替换尖括号内容）：`,
        "```bash",
        `curl -s -X POST ${endpoint} \\`,
        `  -H "Content-Type: application/json" \\`,
        `  -d '{"mode":"openai-compatible","baseUrl":"<你的BaseURL>","apiKey":"<你的API_KEY>","model":"<模型名>"}'`,
        "```",
        mcpBlockZh,
        `${includeMcps ? "4" : "3"}. **验收**：请求 \`curl -s ${healthUrl}\` 确认 \`llm.mode\` 为 \`"openai-compatible"\` 且 \`hasApiKey: true\`，完成后告诉我回 Tedcub 直接开始对话。`,
      ]
        .filter(Boolean)
        .join("\n");
    }
    return [
      `Please configure my local Tedcub app with an OpenAI-compatible API (I am using ${tool.labelEn}):`,
      ``,
      `> Note: ${tool.labelEn} does not expose a direct CLI bridge port, so Tedcub will connect via its built-in Pi Harness using an OpenAI-compatible API.`,
      ``,
      `1. **Collect API Details**: Ask me for (or detect from env) my Base URL, API Key, and preferred model ID.`,
      `2. **Apply Persistent Config**:`,
      "```bash",
      `curl -s -X POST ${endpoint} \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '{"mode":"openai-compatible","baseUrl":"<BASE_URL>","apiKey":"<API_KEY>","model":"<MODEL_ID>"}'`,
      "```",
      mcpBlockEn,
      `${includeMcps ? "4" : "3"}. **Verify**: Confirm \`curl -s ${healthUrl}\` shows \`llm.mode === "openai-compatible"\` and \`hasApiKey === true\`.`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  // Fallback route: ZenGate free local router guarantee
  if (isZh) {
    return [
      `请帮我给本机 Tedcub 配置「免费保底模型通道」（我当前使用的是 ${tool.labelZh}，手头暂无独立 API Key）：`,
      ``,
      `> 说明：${tool.labelZh} 没有可直接桥接的 CLI 端口；为了保证 Tedcub 装完立刻能用，请帮我接入本地免费路由保底（优先 ZenGate，若未启动则自动切到本机 Ollama 或免费 OpenAI 兼容模型）。`,
      ``,
      `1. **检测可用保底通道**：`,
      `   - 先运行 \`which zen-gate zengate ollama\` 检查本机环境。`,
      `   - 若有 ZenGate，请先确保其已启动，再执行：`,
      "```bash",
      `curl -s -X POST ${endpoint} \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '{"mode":"zengate"}'`,
      "```",
      `   - 若返回 \`"applied":false\` 或未安装 ZenGate，则改用本机 Ollama（本地回环免 API Key，先看 \`ollama list\` 选一个已装模型）：`,
      "```bash",
      `curl -s -X POST ${endpoint} \\`,
      `  -H "Content-Type: application/json" \\`,
      `  -d '{"mode":"openai-compatible","baseUrl":"http://127.0.0.1:11434/v1","model":"<你的本地模型名>"}'`,
      "```",
      mcpBlockZh,
      `${includeMcps ? "4" : "3"}. **连通性确认**：请求 \`curl -s ${healthUrl}\` 确认 \`llm.mode\` 不再是 \`"demo"\`，然后告诉我「保底通道已通，可以回 Tedcub 开聊了」。`,
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [
    `Please set up a working zero-cost fallback model route for my local Tedcub app (I use ${tool.labelEn} and don't have a paid API key yet):`,
    ``,
    `> Note: ${tool.labelEn} has no direct CLI bridge port. Please connect Tedcub via ZenGate local free router (or fallback to local Ollama / a free OpenAI-compatible model) so Tedcub works immediately.`,
    ``,
    `1. **Detect or Start Fallback**: Run \`which zen-gate zengate ollama\`. If ZenGate is running, call:`,
    "```bash",
    `curl -s -X POST ${endpoint} \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"mode":"zengate"}'`,
    "```",
    `   If \`"applied":false\` or ZenGate isn't installed, configure local Ollama (loopback endpoints need no API key; pick a model from \`ollama list\`):`,
    "```bash",
    `curl -s -X POST ${endpoint} \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '{"mode":"openai-compatible","baseUrl":"http://127.0.0.1:11434/v1","model":"<LOCAL_MODEL>"}'`,
    "```",
    mcpBlockEn,
    `${includeMcps ? "4" : "3"}. **Verify**: Confirm \`curl -s ${healthUrl}\` shows \`llm.mode\` is no longer \`"demo"\`.`,
  ]
    .filter(Boolean)
    .join("\n");
}

function buildMaintenancePrompt(kind: "switch_model" | "install_mcp" | "upgrade", isZh: boolean): string {
  const apiBase = getCurrentApiBase();
  if (kind === "switch_model") {
    return isZh
      ? `请帮我切换本机 Tedcub 的模型或通道：\n1. 先运行 \`curl -s ${apiBase}/api/setup/diagnostics\` 查看当前配置和本机已安装的 CLI。\n2. 问我想换成哪个 CLI（agy / claude / codex / opencode）、独立 API（或本地 Ollama）或 ZenGate，以及目标模型名。\n3. 调用 \`POST ${apiBase}/api/config/llm\` 完成切换并持久化，确认返回 \`"applied":true\`。`
      : `Help me switch Tedcub's model or provider:\n1. Inspect \`curl -s ${apiBase}/api/setup/diagnostics\`.\n2. Ask which CLI (agy/claude/codex/opencode), OpenAI-compatible API (or local Ollama), or ZenGate model I want.\n3. POST the update to \`${apiBase}/api/config/llm\` and confirm \`"applied":true\`.`;
  }
  if (kind === "install_mcp") {
    return isZh
      ? `请帮我给本机 Tedcub 配置外部能力插件（MCP 工具）：\n1. 查看 \`curl -s ${apiBase}/api/setup/diagnostics\` 中的 \`recommendedMcps\` 清单。\n2. 帮我安装并配置我需要的浏览器操控（Playwright）或 SOP 记忆（sop-md）MCP 服务。\n3. 完成后帮我验证工具可被 Tedcub 正常调用。`
      : `Help me install external MCP plugins for Tedcub:\n1. Check \`recommendedMcps\` from \`curl -s ${apiBase}/api/setup/diagnostics\`.\n2. Install and configure browser automation (Playwright) or sop-md MCP as requested.\n3. Verify Tedcub can reach them cleanly.`;
  }
  return isZh
    ? `请帮我检查并更新本机 Tedcub 与 SOP.md 内核：\n1. 查看 \`curl -s ${apiBase}/api/health\` 的当前版本号（\`app.displayVersion\` 与 \`sopCore.version\`）。\n2. 对比 GitHub 开源仓库 https://github.com/hooosberg/tedcub 最新 Release，提示我是否有新版本并协助下载安装或执行内核升级。`
    : `Help me check and update Tedcub & SOP.md core:\n1. Inspect \`curl -s ${apiBase}/api/health\` (\`app.displayVersion\` and \`sopCore.version\`).\n2. Compare against the latest release at https://github.com/hooosberg/tedcub and guide me through updating.`;
}

export function AiSetupGuidePanel({
  health,
  onRefreshHealth,
  compact = false,
}: {
  health: HealthInfo | null;
  onRefreshHealth?: () => Promise<void> | void;
  compact?: boolean;
}) {
  const { language } = useAppPreferences();
  const isZh = language !== "en";

  const detected = health?.detectedClis || [];
  const defaultTool: HostAiToolId = useMemo(() => {
    if (detected.some((c) => c.id === "gemini-cli" && c.installed)) return "antigravity";
    if (detected.some((c) => c.id === "claude-cli" && c.installed)) return "claude-code";
    if (detected.some((c) => c.id === "codex-cli" && c.installed)) return "codex";
    if (detected.some((c) => c.id === "opencode-cli" && c.installed)) return "opencode";
    return "workbuddy";
  }, [detected]);

  const [selectedToolId, setSelectedToolId] = useState<HostAiToolId>(defaultTool);
  const selectedTool = useMemo(
    () => HOST_AI_TOOLS.find((t) => t.id === selectedToolId) || HOST_AI_TOOLS[0],
    [selectedToolId],
  );
  const [route, setRoute] = useState<ConnectionRoute>(selectedTool.hasCli ? "cli" : "zengate");
  const [includeMcps, setIncludeMcps] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [polling, setPolling] = useState(false);

  // Keep route valid whenever tool switches between CLI and non-CLI host
  useEffect(() => {
    if (selectedTool.hasCli) {
      setRoute("cli");
    } else if (route === "cli") {
      setRoute("zengate");
    }
  }, [selectedTool.id, selectedTool.hasCli]);

  // Auto-poll health briefly after user copies prompt while still in demo mode
  useEffect(() => {
    if (!polling || !onRefreshHealth) return;
    if (health?.llm.mode && health.llm.mode !== "demo") {
      setPolling(false);
      return;
    }
    const timer = window.setInterval(() => {
      void onRefreshHealth();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [polling, health?.llm.mode, onRefreshHealth]);

  const generatedPrompt = useMemo(
    () => buildSetupPrompt({ tool: selectedTool, route, includeMcps, isZh }),
    [selectedTool, route, includeMcps, isZh],
  );

  const copyText = async (id: string, text: string, startAutoDetect = false) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedId(id);
    if (startAutoDetect && health?.llm.mode === "demo") {
      setPolling(true);
    }
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 2200);
  };

  const isConnected = Boolean(health?.llm.mode && health.llm.mode !== "demo");

  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      {/* Intro & Live Detection Bar */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <div>
              <div className="text-xs font-semibold text-slate-900">
                {isZh ? "零门槛配对：把提示词粘给你现有的 AI" : "Zero-Friction Setup via Your Existing AI"}
              </div>
              <div className="text-[11px] text-slate-500">
                {isZh
                  ? "Tedcub 本身不内置收费模型；复制下方提示词发给外部 AI，自动帮你配通模型与插件。"
                  : "Tedcub ships without locked-in models. Paste one prompt to your AI tool and let it configure everything."}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshHealth?.()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <RefreshCw className={`h-3 w-3 ${polling ? "animate-spin text-emerald-600" : ""}`} />
            <span>{isZh ? "刷新状态" : "Refresh"}</span>
          </button>
        </div>

        {/* Detected Local CLIs Pill Strip */}
        {detected.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2.5 text-[11px]">
            <span className="text-slate-400">{isZh ? "本机探测：" : "Detected:"}</span>
            {detected.map((item) => (
              <span
                key={item.id}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10.5px] ${
                  item.installed
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80"
                    : "bg-white text-slate-400 ring-1 ring-slate-200/70"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    item.installed ? "bg-emerald-500" : "bg-slate-300"
                  }`}
                />
                {item.binary}
              </span>
            ))}
            {isConnected && (
              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10.5px] font-medium text-white">
                <CheckCircle2 className="h-3 w-3" />
                {isZh
                  ? `已连通 · ${health?.llm.mode} (${health?.llm.model})`
                  : `Connected · ${health?.llm.mode}`}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Step 1: Select Host AI Tool */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-slate-800">
          {isZh ? "1. 你电脑上正在用哪个 AI 工具？" : "1. Which AI tool do you already use?"}
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {HOST_AI_TOOLS.map((tool) => {
            const active = tool.id === selectedToolId;
            const cliInstalled =
              tool.cliMode && detected.some((d) => d.id === tool.cliMode && d.installed);
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setSelectedToolId(tool.id)}
                className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="truncate text-[11.5px] font-medium">
                    {isZh ? tool.labelZh : tool.labelEn}
                  </span>
                  {cliInstalled && (
                    <span
                      className={`shrink-0 rounded px-1 py-0.5 text-[9.5px] font-semibold ${
                        active ? "bg-emerald-500/25 text-emerald-200" : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {isZh ? "已装" : "Found"}
                    </span>
                  )}
                </div>
                <span
                  className={`mt-0.5 line-clamp-1 text-[10px] ${
                    active ? "text-slate-300" : "text-slate-400"
                  }`}
                >
                  {tool.hasCli
                    ? isZh
                      ? `直连 CLI · ${tool.cliBinary}`
                      : `Direct CLI · ${tool.cliBinary}`
                    : isZh
                      ? "无 CLI · 走 API/保底"
                      : "API / Fallback"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2: Select Connection Strategy */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-slate-800">
          {isZh ? "2. 选择连接方式" : "2. Choose connection route"}
        </div>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          {selectedTool.hasCli && (
            <button
              type="button"
              onClick={() => setRoute("cli")}
              className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                route === "cli"
                  ? "border-slate-900 bg-slate-900/5 font-semibold text-slate-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <div>{isZh ? "直连本机 CLI（推荐）" : "Direct Local CLI (Recommended)"}</div>
              <div className="mt-0.5 text-[10.5px] font-normal text-slate-400">
                {isZh ? "免 API Key，自动复用登录态" : "No API key needed"}
              </div>
            </button>
          )}
          <button
            type="button"
            onClick={() => setRoute("api")}
            className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
              route === "api"
                ? "border-slate-900 bg-slate-900/5 font-semibold text-slate-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <div>{isZh ? "我有独立 API Key" : "I Have an API Key"}</div>
            <div className="mt-0.5 text-[10.5px] font-normal text-slate-400">
              {isZh ? "OpenAI / DeepSeek / 百炼 / 方舟" : "Any OpenAI-compatible API"}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setRoute("zengate")}
            className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
              route === "zengate"
                ? "border-slate-900 bg-slate-900/5 font-semibold text-slate-900"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            <div>
              {isZh
                ? selectedTool.hasCli
                  ? "使用 ZenGate 保底"
                  : "无 API · 用 ZenGate 保底（推荐）"
                : "No API · ZenGate Fallback"}
            </div>
            <div className="mt-0.5 text-[10.5px] font-normal text-slate-400">
              {isZh ? "免费路由 / Ollama，保证开箱能用" : "Zero-cost local fallback"}
            </div>
          </button>
        </div>
      </div>

      {/* Step 3: Generated Tailored Prompt + One-Click Copy */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-800">
            {isZh
              ? `3. 复制下面提示词，粘给「${selectedTool.labelZh}」执行`
              : `3. Copy & paste this prompt into ${selectedTool.labelEn}`}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
            <input
              type="checkbox"
              checked={includeMcps}
              onChange={(e) => setIncludeMcps(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>{isZh ? "同时让 AI 配置浏览器/桌面 MCP" : "Also configure browser/desktop MCP"}</span>
          </label>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-slate-100">
          <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Terminal className="h-3.5 w-3.5 text-emerald-400" />
              <span>{isZh ? "定向配置提示词" : "Tailored Setup Prompt"}</span>
            </span>
            <button
              type="button"
              onClick={() => void copyText("main_setup", generatedPrompt, true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1 text-[11px] font-semibold text-slate-900 transition hover:bg-slate-200"
            >
              {copiedId === "main_setup" ? (
                <>
                  <Check className="h-3 w-3 text-emerald-600" />
                  <span>{isZh ? "已复制！快去粘贴" : "Copied!"}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>{isZh ? "一键复制提示词" : "Copy Prompt"}</span>
                </>
              )}
            </button>
          </div>
          <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap break-words px-3.5 py-3 font-mono text-[11px] leading-relaxed text-slate-200">
            {generatedPrompt}
          </pre>
        </div>

        {polling && !isConnected && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-[11px] text-emerald-800">
            <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
            <span>
              {isZh
                ? "正在自动等待外部 AI 完成配对… 配通后本界面将自动亮绿灯。"
                : "Listening for your external AI to finish setup… This panel will turn green automatically."}
            </span>
          </div>
        )}
      </div>

      {/* Zero-Button External AI Maintenance Shortcuts */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5">
        <div className="mb-2 flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-700">
          <Wrench className="h-3.5 w-3.5 text-slate-400" />
          <span>{isZh ? "后期运维也交给外部 AI（复制即用）" : "Ongoing Maintenance Prompts"}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "switch_model" as const, zh: "复制：帮我换模型", en: "Copy: Switch Model" },
            { id: "install_mcp" as const, zh: "复制：帮我装插件 (MCP)", en: "Copy: Install MCP" },
            { id: "upgrade" as const, zh: "复制：帮我更新 Tedcub", en: "Copy: Update Tedcub" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void copyText(item.id, buildMaintenancePrompt(item.id, isZh))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
            >
              {copiedId === item.id ? (
                <Check className="h-3 w-3 text-emerald-600" />
              ) : (
                <Copy className="h-3 w-3 text-slate-400" />
              )}
              <span>{isZh ? item.zh : item.en}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
