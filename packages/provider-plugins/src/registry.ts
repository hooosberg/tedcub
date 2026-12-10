import type { ProviderPluginDescriptor, ProviderPluginId } from "./types.js";

export const AGY_PLUGIN_PRESET_MODELS = [
  "gemini-4-hydrogen-high",
  "gemini-4-hydrogen-medium",
  "gemini-4-hydrogen-low",
  "gemini-4-neon-high",
  "gemini-4-neon-medium",
  "gemini-4-carbon-high",
  "gemini-4-carbon-medium",
  "claude-sonnet-5-5-medium",
  "claude-opus-5-5-medium",
];

export const CLAUDE_CLI_PRESET_MODELS = [
  "claude-sonnet-4-5",
  "claude-opus-4-1",
  "claude-haiku-4-5",
];

export const CODEX_CLI_PRESET_MODELS = [
  "gpt-5.3-codex",
  "gpt-5.2-codex",
  "o4-mini",
];

export const OPENCODE_CLI_PRESET_MODELS = [
  "default",
  "anthropic/claude-sonnet-4-5",
  "openai/gpt-5.3-codex",
];

export const BUILTIN_PROVIDER_PLUGINS: ProviderPluginDescriptor[] = [
  {
    id: "gemini-cli",
    name: "External CLI Runner (Antigravity / agy)",
    nameZh: "外接 CLI 运行器 (Antigravity / agy)",
    shortName: "Antigravity CLI",
    shortNameZh: "Antigravity CLI",
    kind: "external-agent",
    description:
      "Bridges the local Antigravity `agy` ACP runner with live thinking streams and unified Tedcub tool authorization.",
    descriptionZh:
      "以外接插件形式桥接本地 agy ACP 运行器，复用实时思考流与模型能力，并将工具权限回调统一接入 Tedcub 授权闸门。",
    defaultModel: "gemini-4-hydrogen-high",
    presetModels: AGY_PLUGIN_PRESET_MODELS,
    capabilities: {
      streamingThought: true,
      permissionBridge: true,
      ownsHarnessTools: false,
      supportsCustomBaseUrl: false,
      supportsApiKey: false,
      usageSemantics: "turn-cumulative",
    },
    requiresBinary: "agy",
  },
  {
    id: "claude-cli",
    name: "External CLI Runner (Claude Code / claude)",
    nameZh: "外接 CLI 运行器 (Claude Code / claude)",
    shortName: "Claude Code CLI",
    shortNameZh: "Claude Code CLI",
    kind: "external-agent",
    description:
      "Bridges your signed-in local Claude Code CLI (`stream-json`) with zero extra API keys and seamless segment session resume.",
    descriptionZh:
      "直接桥接本机已登录的 Claude Code CLI（stream-json 流式模式），零额外 API 密钥，自动同步 Tedcub 分段会话接力。",
    defaultModel: "claude-sonnet-4-5",
    presetModels: CLAUDE_CLI_PRESET_MODELS,
    capabilities: {
      streamingThought: true,
      permissionBridge: false,
      ownsHarnessTools: false,
      supportsCustomBaseUrl: false,
      supportsApiKey: false,
      usageSemantics: "turn-cumulative",
    },
    requiresBinary: "claude",
  },
  {
    id: "codex-cli",
    name: "External CLI Runner (Codex / codex)",
    nameZh: "外接 CLI 运行器 (Codex / codex)",
    shortName: "Codex CLI",
    shortNameZh: "Codex CLI",
    kind: "external-agent",
    description:
      "Bridges your local OpenAI Codex CLI (`codex exec --json`) with live step streaming and thread resume per segment.",
    descriptionZh:
      "直接桥接本机已登录的 OpenAI Codex CLI（codex exec --json），支持实时步骤流与段内 thread 续接。",
    defaultModel: "gpt-5.3-codex",
    presetModels: CODEX_CLI_PRESET_MODELS,
    capabilities: {
      streamingThought: true,
      permissionBridge: false,
      ownsHarnessTools: false,
      supportsCustomBaseUrl: false,
      supportsApiKey: false,
      usageSemantics: "turn-cumulative",
    },
    requiresBinary: "codex",
  },
  {
    id: "opencode-cli",
    name: "External CLI Runner (OpenCode / opencode)",
    nameZh: "外接 CLI 运行器 (OpenCode / opencode)",
    shortName: "OpenCode CLI",
    shortNameZh: "OpenCode CLI",
    kind: "external-agent",
    description:
      "Bridges your local OpenCode CLI (`opencode run --format json`), reusing any models and toolchains you already configured.",
    descriptionZh:
      "直接桥接本机 OpenCode CLI（opencode run --format json），复用你在 OpenCode 中已配置好的任意模型与工具链。",
    defaultModel: "default",
    presetModels: OPENCODE_CLI_PRESET_MODELS,
    capabilities: {
      streamingThought: false,
      permissionBridge: false,
      ownsHarnessTools: false,
      supportsCustomBaseUrl: false,
      supportsApiKey: false,
      usageSemantics: "turn-cumulative",
    },
    requiresBinary: "opencode",
  },
  {
    id: "openai-compatible",
    name: "Custom Model API (OpenAI-Compatible)",
    nameZh: "独立模型 API (OpenAI 兼容)",
    shortName: "Custom API",
    shortNameZh: "独立 API",
    kind: "model-api",
    description:
      "Connects any OpenAI-compatible API (OpenAI, DeepSeek, Qwen, Doubao Ark, Ollama, etc.) driven by Tedcub's Pi Harness.",
    descriptionZh:
      "直连独立大模型 API（OpenAI / DeepSeek / 通义千问 / 豆包火山方舟 / Ollama / 任意兼容端点），由 Tedcub 自研 Pi Harness 全权调度工具与 MCP。",
    defaultModel: "gpt-4.1",
    capabilities: {
      streamingThought: true,
      permissionBridge: true,
      ownsHarnessTools: true,
      supportsCustomBaseUrl: true,
      supportsApiKey: true,
      usageSemantics: "per-step",
    },
  },
  {
    id: "zengate",
    name: "Local Free Router Fallback (ZenGate)",
    nameZh: "本地免费路由保底 (ZenGate)",
    shortName: "ZenGate",
    shortNameZh: "ZenGate",
    kind: "model-api",
    description:
      "Zero-cost local fallback gateway when your host AI has no CLI port or custom API key, powered by Tedcub's Pi Harness.",
    descriptionZh:
      "无 CLI 端口且无独立 API 时的开箱保底方案：对接本机 ZenGate 统一路由，由 Tedcub Pi Harness 驱动完整对话与工具循环。",
    defaultModel: "mimo-v2.6-flash-free",
    capabilities: {
      streamingThought: true,
      permissionBridge: true,
      ownsHarnessTools: true,
      supportsCustomBaseUrl: false,
      supportsApiKey: false,
      usageSemantics: "per-step",
    },
  },
  {
    id: "demo",
    name: "Offline Demo Mode",
    nameZh: "离线演示模式",
    shortName: "Demo",
    shortNameZh: "离线演示",
    kind: "model-api",
    description:
      "Zero-key local simulation for previewing UI interactions, approval prompts, and segmented memory offline.",
    descriptionZh:
      "零密钥本地模拟流式输出，便于离线验证界面交互、授权弹窗与分段记忆机制。",
    defaultModel: "demo-local",
    capabilities: {
      streamingThought: false,
      permissionBridge: true,
      ownsHarnessTools: true,
      supportsCustomBaseUrl: false,
      supportsApiKey: false,
      usageSemantics: "per-step",
    },
  },
];

export class ProviderPluginRegistry {
  private readonly plugins = new Map<string, ProviderPluginDescriptor>();

  constructor(initial: ProviderPluginDescriptor[] = BUILTIN_PROVIDER_PLUGINS) {
    for (const p of initial) {
      this.register(p);
    }
  }

  register(plugin: ProviderPluginDescriptor): void {
    this.plugins.set(plugin.id, plugin);
  }

  get(id: ProviderPluginId | string): ProviderPluginDescriptor | undefined {
    return this.plugins.get(id);
  }

  list(): ProviderPluginDescriptor[] {
    return Array.from(this.plugins.values());
  }
}

export function createDefaultProviderRegistry(): ProviderPluginRegistry {
  return new ProviderPluginRegistry(BUILTIN_PROVIDER_PLUGINS);
}
