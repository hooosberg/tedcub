import type { ProviderPluginDescriptor, ProviderPluginId } from "./types.js";

export const GEMINI_ROBOTICS_PRESET_MODELS = [
  "gemini-robotics-er-2-preview",
  "gemini-2.5-flash",
];

export const AGY_PLUGIN_PRESET_MODELS = [
  "gemini-helium-xhigh",
  "gemini-helium-high",
  "gemini-helium-medium",
  "gemini-helium-low",
  "gemini-4-hydrogen-xhigh",
  "gemini-4-hydrogen-high",
  "gemini-4-hydrogen-medium",
  "gemini-4-hydrogen-low",
  "gemini-4-neon-xhigh",
  "gemini-4-neon-high",
  "gemini-4-neon-medium",
  "gemini-4-neon-low",
  "gemini-4-carbon-high",
  "gemini-4-carbon-medium",
  "gemini-4-carbon-low",
  "gemini-pro-orchestrator",
  "gemini-pro-orchestrator-neon",
  "claude-opus-5-5-high",
  "claude-opus-5-5-medium",
  "claude-opus-5-5-low",
  "claude-sonnet-5-5-high",
  "claude-sonnet-5-5-medium",
  "claude-sonnet-5-5-low",
];

export const CLAUDE_CLI_PRESET_MODELS = [
  "claude-opus-5-5",
  "claude-sonnet-5-5",
  "claude-haiku-5-5",
  "claude-fable-5-1[1m]",
  "claude-sonnet-4-5",
  "claude-opus-4-1",
  "claude-haiku-4-5",
];

export const CODEX_CLI_PRESET_MODELS = [
  "gpt-6-luna",
  "gpt-6.2-sol",
  "gpt-6.1-sol",
  "gpt-5.6-luna",
  "gpt-5.3-codex",
  "gpt-5.2-codex",
  "o4-mini",
];

export const OPENCODE_CLI_PRESET_MODELS = [
  "default",
  "anthropic/claude-sonnet-4-5",
  "openai/gpt-5.3-codex",
];

/**
 * Verified zero-cost, tool-capable OpenCode Free models via 9Router, ordered by live
 * mainland-China reachability, reasoning quality, JSON adherence, and streaming tool-call speed.
 * Note: `oc/muse-ember-1.1-free` returns HTTP 403 RegionError on mainland China IPs, so it is
 * placed at the end for overseas/proxy users; `oc/seaglass-alpha-free` (HTTP 410 deprecated) removed.
 */
export const NINEROUTER_FREE_MODELS_INTEL_ORDER = [
  "oc/deepseek-v4.1-flash-free",
  "oc/nemotron-3.5-super-vl-free",
  "oc/subq-savant-1.4-free",
  "oc/hy4-flash-free",
  "oc/nemotron-3.5-lightning-free",
  "oc/iceman-free",
  "oc/big-pickle",
  "oc/muse-ember-1.1-free",
];

/**
 * Verified ZenGate free models ordered by live reasoning quality and direct-hit stability
 * (deprioritizing/excluding weak 1.7B/30B and high-truncation models).
 */
export const ZENGATE_FREE_MODELS_INTEL_ORDER = [
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "meta/muse-ember-1.1:free",
  "kilo-auto/free",
  "reflection/beam-contributor",
  "stealth/glyph-cluster",
  "nvidia/nemotron-3.5-super-vl:free",
  "nvidia/nemotron-3.5-lightning:free",
  "openrouter/free",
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
    defaultModel: "gemini-helium-high",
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
    loginCommand: "agy login",
    setupHint: "Install Antigravity CLI (`agy`) and sign in before enabling this module.",
    setupHintZh: "请先安装 Antigravity CLI（`agy`）并完成登录，再开启本模块。",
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
    installCommand: "npm install -g @anthropic-ai/claude-code",
    loginCommand: "claude login",
    setupHint: "Install Claude Code CLI and run `claude login` in terminal before enabling.",
    setupHintZh: "请先安装 Claude Code CLI 并在终端执行 `claude login` 登录后再开启。",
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
    installCommand: "npm install -g @openai/codex",
    loginCommand: "codex login",
    setupHint: "Install OpenAI Codex CLI and sign in via `codex login` before enabling.",
    setupHintZh: "请先安装 OpenAI Codex CLI 并执行 `codex login` 登录后再开启。",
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
    installCommand: "npm install -g opencode-ai",
    loginCommand: "opencode auth login",
    setupHint: "Install OpenCode CLI and configure at least one model provider before enabling.",
    setupHintZh: "请先安装 OpenCode CLI 并配置好模型提供方后再开启。",
  },
  {
    id: "gemini-robotics",
    name: "Google Gemini Robotics-ER (Native Direct API)",
    nameZh: "Google Gemini Robotics-ER (原生直连 API)",
    shortName: "Gemini Robotics-ER",
    shortNameZh: "Gemini Robotics-ER",
    kind: "model-api",
    description:
      "Direct native Google Gemini API v1beta adapter for Gemini Robotics-ER & multimodal models with dynamic thinking_level, Context Caching, and 2D spatial pointing alignment.",
    descriptionZh:
      "直连 Google Gemini API v1beta，原生支持 Gemini Robotics-ER 具身推理模型：内置动态 thinking_level 分级思考、Context Caching 前缀缓存与 2D 空间指向对齐。",
    defaultModel: "gemini-robotics-er-2-preview",
    presetModels: GEMINI_ROBOTICS_PRESET_MODELS,
    capabilities: {
      streamingThought: true,
      permissionBridge: true,
      ownsHarnessTools: true,
      supportsCustomBaseUrl: true,
      supportsApiKey: true,
      usageSemantics: "per-step",
    },
    setupHint: "Set GEMINI_API_KEY env var or paste your Google AI Studio API Key in settings.",
    setupHintZh: "设置环境变量 GEMINI_API_KEY 或在设置中填入 Google AI Studio API Key 即可一键直连。",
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
    id: "ninerouter",
    name: "Local Free Gateway (9Router)",
    nameZh: "本地免费网关 (9Router)",
    shortName: "9Router",
    shortNameZh: "9Router",
    kind: "model-api",
    description:
      "Zero-cost local Node.js AI gateway (OpenCode Free pool + RTK token compression), ranked by live reachability & tool-call stability.",
    descriptionZh:
      "免密钥本地免费聚合网关（直通 OpenCode Free 池 + RTK 压缩省 Token），支持设置页一键脚本安装（含国内镜像与运行库检测）。",
    defaultModel: "oc/deepseek-v4.1-flash-free",
    presetModels: NINEROUTER_FREE_MODELS_INTEL_ORDER,
    capabilities: {
      streamingThought: true,
      permissionBridge: true,
      ownsHarnessTools: true,
      supportsCustomBaseUrl: false,
      supportsApiKey: false,
      usageSemantics: "per-step",
    },
    requiresBinary: "9router",
    installCommand: "npm install -g 9router",
    loginCommand: "9router",
    setupHint: "Click One-Click Install below to automatically install 9Router, runtime dependencies, and start the local gateway.",
    setupHintZh: "点击下方「一键自动安装并启动」，Tedcub 会自动选择最快镜像安装 9Router、补齐运行库并拉起本地服务。",
  },
  {
    id: "zengate",
    name: "Local Free Gateway (ZenGate)",
    nameZh: "本地免费网关 (ZenGate · 零依赖首选)",
    shortName: "ZenGate",
    shortNameZh: "ZenGate",
    kind: "model-api",
    description:
      "Zero-dependency Go single-binary free gateway (23+ free models, works out of the box without Node/npm/VC++ runtime), powered by Tedcub's Pi Harness.",
    descriptionZh:
      "纯 Go 单文件零依赖免费网关（免 Node/npm/运行库、国内直连可用 23+ 免费模型），支持一键下载即开即用。",
    defaultModel: "nvidia/nemotron-3-ultra-550b-a55b:free",
    presetModels: ZENGATE_FREE_MODELS_INTEL_ORDER,
    capabilities: {
      streamingThought: true,
      permissionBridge: true,
      ownsHarnessTools: true,
      supportsCustomBaseUrl: false,
      supportsApiKey: false,
      usageSemantics: "per-step",
    },
    requiresBinary: "zen-gate",
    setupHint: "Click One-Click Install below to download and launch the zero-dependency ZenGate binary automatically.",
    setupHintZh: "点击下方「一键自动安装并启动」，Tedcub 会自动下载单文件 ZenGate、校验完整性并拉起本地网关。",
  },
  {
    id: "ollama",
    name: "Offline Local Models (Ollama CLI)",
    nameZh: "离线本地模型 (Ollama CLI)",
    shortName: "Ollama",
    shortNameZh: "Ollama 离线",
    kind: "model-api",
    description:
      "Dedicated offline local AI bridge via pure Ollama CLI (127.0.0.1:11434/v1) with lazy on-demand start/stop for air-gapped use. Not used as an automatic online fallback.",
    descriptionZh:
      "专为离线/断网场景打造的本地模型通道（127.0.0.1:11434/v1）：按需懒启停、闲置零功耗，支持原生 `ollama pull`，不混入在线保底链路。",
    defaultModel: "",
    presetModels: [],
    capabilities: {
      streamingThought: true,
      permissionBridge: true,
      ownsHarnessTools: true,
      supportsCustomBaseUrl: false,
      supportsApiKey: false,
      usageSemantics: "per-step",
    },
    requiresBinary: "ollama",
    installCommand: "brew install ollama && ollama pull qwen3:8b",
    loginCommand: "ollama serve",
    setupHint:
      "Optional for offline use: install pure Ollama CLI (`brew install ollama` on macOS) and pull a model (`ollama pull qwen3:8b`). Tedcub starts/stops it on demand.",
    setupHintZh:
      "仅在需要完全断网/离线使用 AI 时选装：推荐纯净 CLI 版（macOS 执行 `brew install ollama`）并拉取模型（如 `ollama pull qwen3:8b`），由 Tedcub 按需启停。",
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
