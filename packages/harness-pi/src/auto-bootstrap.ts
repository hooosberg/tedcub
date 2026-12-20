import type { ExternalCliPluginId, ProviderPluginId } from "@chat-sop/provider-plugins";
import { probeExternalCliHealth } from "./external-cli.js";
import {
  installNineRouterGateway,
  installZenGateGateway,
} from "./gateway-installer.js";
import { ensureNineRouterRunning, type NineRouterRuntimeInfo } from "./ninerouter.js";
import { ensureOllamaRunning, type OllamaRuntimeInfo } from "./ollama.js";
import { ensureZenGateRunning, type ZenGateRuntimeInfo } from "./zengate.js";

export type BootstrapNodeId = "cli" | "zengate" | "ninerouter" | "ollama";
export type BootstrapNodeStatus =
  | "pending"
  | "checking"
  | "installing"
  | "ready"
  | "skipped"
  | "error";

export interface AutoBootstrapSummary {
  ready: boolean;
  activeMode: ProviderPluginId;
  activeModel: string;
  enabledModules: ProviderPluginId[];
  detectedClis: Array<{
    id: ExternalCliPluginId;
    label: string;
    version?: string;
  }>;
  freeFallbackChain: Array<"zengate" | "ninerouter">;
  fallbackModule: ProviderPluginId | null;
  nineRouter: NineRouterRuntimeInfo | null;
  zenGate: ZenGateRuntimeInfo | null;
  ollama: OllamaRuntimeInfo | null;
  installedZenGateNow: boolean;
  installedNineRouterNow: boolean;
  durationMs: number;
}

export type AutoBootstrapEvent =
  | {
      type: "progress";
      percent: number;
      stage: string;
      message: string;
    }
  | {
      type: "log";
      level: "cmd" | "info" | "ok" | "warn" | "error";
      tag: string;
      text: string;
      ts: number;
    }
  | {
      type: "node";
      nodeId: BootstrapNodeId;
      status: BootstrapNodeStatus;
      detail: string;
      modelsCount?: number;
    }
  | {
      type: "done";
      summary: AutoBootstrapSummary;
    };

export interface AutoBootstrapOptions {
  allowAutoInstall?: boolean;
  preserveActiveMode?: boolean;
  lang?: "zh" | "en";
  signal?: AbortSignal;
}

const CLI_SCAN_ORDER: Array<{ id: ExternalCliPluginId; label: string; bin: string }> = [
  { id: "gemini-cli", label: "Antigravity CLI", bin: "agy" },
  { id: "claude-cli", label: "Claude Code CLI", bin: "claude" },
  { id: "codex-cli", label: "Codex CLI", bin: "codex" },
  { id: "opencode-cli", label: "OpenCode CLI", bin: "opencode" },
];

export interface AutoBootstrapRawResult {
  detectedClis: Array<{
    id: ExternalCliPluginId;
    label: string;
    version?: string;
  }>;
  nineRouter: NineRouterRuntimeInfo | null;
  zenGate: ZenGateRuntimeInfo | null;
  ollama: OllamaRuntimeInfo | null;
  freeFallbackChain: Array<"zengate" | "ninerouter">;
  installedZenGateNow: boolean;
  installedNineRouterNow: boolean;
  durationMs: number;
}

/**
 * Runs the self-driving zero-friction onboarding & environment probe pipeline:
 * 1) Scans local external CLIs (Antigravity / Claude Code / Codex / OpenCode)
 * 2) Bootstraps #1 ZenGate (zero-dep Go single binary; auto-installs if missing and allowed)
 * 3) Probes #2 9Router (attaches if already installed; auto-installs only if #1 ZenGate failed so first-run stays fast and UAC-free; users can also one-click install either gateway anytime in Settings)
 * 4) Probes local Ollama CLI (zero-power offline model option; never auto-installed)
 */
export async function executeAutoBootstrapProbe(
  options: AutoBootstrapOptions = {},
  emit?: (event: AutoBootstrapEvent) => void,
): Promise<AutoBootstrapRawResult> {
  const startedAt = Date.now();
  const isZh = options.lang !== "en";
  const allowAutoInstall = options.allowAutoInstall !== false;

  const log = (
    level: "cmd" | "info" | "ok" | "warn" | "error",
    tag: string,
    text: string,
  ) => {
    emit?.({ type: "log", level, tag, text, ts: Date.now() });
  };
  const progress = (percent: number, stage: string, message: string) => {
    emit?.({ type: "progress", percent, stage, message });
  };
  const node = (
    nodeId: BootstrapNodeId,
    status: BootstrapNodeStatus,
    detail: string,
    modelsCount?: number,
  ) => {
    emit?.({ type: "node", nodeId, status, detail, modelsCount });
  };

  progress(
    4,
    "init",
    isZh ? "正在初始化本机环境自动配置引擎…" : "Initializing local environment bootstrapper…",
  );
  log(
    "info",
    "BOOT",
    isZh
      ? "Tedcub 自驱动初始化启动 · 自动扫描本机 AI 工具，并优先配置零依赖免费网关 ZenGate（失败自动回退 9Router，同时零功耗探测本机 Ollama）"
      : "Tedcub self-driving bootstrap started · scanning local AI CLIs & provisioning zero-dep ZenGate (with 9Router fallback and zero-power Ollama probe)",
  );

  // Initialize node strip
  node("cli", "pending", isZh ? "待扫描" : "Queued");
  node("zengate", "pending", isZh ? "#1 零依赖免费" : "#1 Zero-Dep Free");
  node("ninerouter", "pending", isZh ? "#2 免费聚合" : "#2 Free Gateway");
  node("ollama", "pending", isZh ? "离线模型（可选）" : "Offline AI (Optional)");

  // ---------------------------------------------------------------------------
  // Stage 1: Scan local external AI CLIs
  // ---------------------------------------------------------------------------
  progress(
    10,
    "scan_cli",
    isZh ? "扫描本机已有 AI CLI 工具（Antigravity / Claude / Codex / OpenCode）…" : "Scanning local AI CLIs…",
  );
  node("cli", "checking", isZh ? "探测本机 CLI 中…" : "Probing local CLIs…");
  log(
    "cmd",
    "SCAN",
    process.platform === "win32"
      ? "> where agy claude codex opencode && --version"
      : "$ which agy claude codex opencode && --version",
  );

  const cliProbes = await Promise.all(
    CLI_SCAN_ORDER.map(async (item) => ({
      item,
      probe: await probeExternalCliHealth(item.id),
    })),
  );

  const detectedClis: AutoBootstrapRawResult["detectedClis"] = [];
  const missingCliBins: string[] = [];

  for (const { item, probe } of cliProbes) {
    if (probe.ok) {
      detectedClis.push({
        id: item.id,
        label: item.label,
        version: probe.version,
      });
      log(
        "ok",
        "CLI",
        isZh
          ? `检测到 ${item.label}${probe.version ? ` (${probe.version})` : ""} → 自动加入可用模块`
          : `Detected ${item.label}${probe.version ? ` (${probe.version})` : ""} → auto-enabled`,
      );
    } else {
      missingCliBins.push(item.bin);
    }
  }

  if (missingCliBins.length > 0) {
    log(
      "info",
      "CLI",
      isZh
        ? `未检测到 ${missingCliBins.join(" / ")}（已跳过，后续可随时在设置中补装）`
        : `Not installed: ${missingCliBins.join(" / ")} (skipped; install anytime in Settings)`,
    );
  }

  if (detectedClis.length > 0) {
    node(
      "cli",
      "ready",
      detectedClis.map((c) => c.label.replace(/ CLI$/, "")).join(" · "),
      detectedClis.length,
    );
  } else {
    node(
      "cli",
      "skipped",
      isZh ? "无外部 CLI · 由内置免费网关驱动" : "No host CLI · using free gateway",
      0,
    );
  }

  const freeFallbackChain: Array<"zengate" | "ninerouter"> = [];

  // ---------------------------------------------------------------------------
  // Stage 2: #1 Primary Free Gateway — ZenGate (Zero-Dependency Single Binary)
  // ---------------------------------------------------------------------------
  progress(
    24,
    "zengate",
    isZh ? "检测第 1 顺位零依赖免费网关：ZenGate…" : "Checking #1 zero-dependency free gateway: ZenGate…",
  );
  node("zengate", "checking", isZh ? "探测本机 ZenGate…" : "Probing local ZenGate…");
  log("cmd", "FREE#1", "$ probe zen-gate (http://127.0.0.1:8787/health)");

  let installedZenGateNow = false;
  let zgInfo: ZenGateRuntimeInfo | null = null;
  try {
    zgInfo = await ensureZenGateRunning({ autoStart: true });
  } catch {
    zgInfo = null;
  }

  if ((!zgInfo || !zgInfo.running || !zgInfo.apiKey) && allowAutoInstall && !options.signal?.aborted) {
    log(
      "info",
      "FREE#1",
      isZh
        ? "本机尚未就绪 ZenGate，开始一键下载单文件零依赖网关（免 Node/npm/运行库）…"
        : "ZenGate not ready locally; downloading zero-dependency single binary…",
    );
    node("zengate", "installing", isZh ? "正在下载并校验 ZenGate…" : "Downloading & verifying ZenGate…");

    const zgInstall = await installZenGateGateway(
      { lang: options.lang, signal: options.signal },
      (ev) => {
        if (ev.type === "progress") {
          const mapped = 28 + Math.round((ev.percent / 100) * 32);
          progress(mapped, ev.stage, ev.message);
        } else {
          log(ev.level, ev.tag, ev.text);
        }
      },
    );

    if (zgInstall.ok && zgInstall.zenGate) {
      installedZenGateNow = zgInstall.installedNow;
      zgInfo = zgInstall.zenGate;
    } else {
      log(
        "warn",
        "FREE#1",
        isZh
          ? `自动安装 ZenGate 未完成（${zgInstall.error || "未知原因"}），将自动回退安装第 2 通道 9Router`
          : `ZenGate auto-install unavailable (${zgInstall.error || "failed"}); falling back to #2 gateway 9Router`,
      );
    }
  }

  if (zgInfo && zgInfo.running && zgInfo.apiKey) {
    freeFallbackChain.push("zengate");
    log(
      "ok",
      "FREE#1",
      isZh
        ? `ZenGate 已就绪 · 免费模型 ${zgInfo.models.length} 个（默认 ${zgInfo.defaultModel}）`
        : `ZenGate ready · ${zgInfo.models.length} free models (default ${zgInfo.defaultModel})`,
    );
    node(
      "zengate",
      "ready",
      isZh ? `已就绪 · ${zgInfo.models.length} 个免费模型` : `Ready · ${zgInfo.models.length} free models`,
      zgInfo.models.length,
    );
  } else {
    node("zengate", "skipped", isZh ? "未就绪（可在设置页一键安装）" : "Not ready (1-click in Settings)");
  }

  // ---------------------------------------------------------------------------
  // Stage 3: #2 Secondary Free Gateway — 9Router
  // - If already installed locally: start & attach it
  // - If not installed AND #1 ZenGate failed: auto-install via npm + VC++ runtime check + wreq-js pre-warm
  // - If #1 ZenGate is already ready: skip auto-install during onboarding to keep first-run instant & UAC-free
  // ---------------------------------------------------------------------------
  progress(
    64,
    "ninerouter",
    isZh ? "检测第 2 免费网关：9Router…" : "Checking #2 free gateway: 9Router…",
  );
  node("ninerouter", "checking", isZh ? "探测本机 9Router…" : "Probing local 9Router…");
  log("cmd", "FREE#2", "$ probe 9router (http://127.0.0.1:20128/v1)");

  let installedNineRouterNow = false;
  let nrInfo: NineRouterRuntimeInfo | null = null;
  try {
    nrInfo = await ensureNineRouterRunning({ autoStart: true });
  } catch {
    nrInfo = null;
  }

  const needFallbackNineRouterInstall =
    (!nrInfo || !nrInfo.running || !nrInfo.apiKey) &&
    freeFallbackChain.length === 0 &&
    allowAutoInstall &&
    !options.signal?.aborted;

  if (needFallbackNineRouterInstall) {
    log(
      "info",
      "FREE#2",
      isZh
        ? "第 1 通道未就绪，自动启动 9Router 一键脚本安装（自动测速选源 + 依赖预热）…"
        : "#1 gateway unavailable; starting automatic 9Router install (mirror select + runtime setup)…",
    );
    node("ninerouter", "installing", isZh ? "正在安装 9Router 与运行库…" : "Installing 9Router & runtime…");

    const nrInstall = await installNineRouterGateway(
      { lang: options.lang, signal: options.signal },
      (ev) => {
        if (ev.type === "progress") {
          const mapped = 66 + Math.round((ev.percent / 100) * 16);
          progress(mapped, ev.stage, ev.message);
        } else {
          log(ev.level, ev.tag, ev.text);
        }
      },
    );

    if (nrInstall.ok && nrInstall.nineRouter) {
      installedNineRouterNow = nrInstall.installedNow;
      nrInfo = nrInstall.nineRouter;
    } else {
      log(
        "warn",
        "FREE#2",
        isZh
          ? `自动安装 9Router 未完成（${nrInstall.error || "未知原因"}）`
          : `9Router auto-install skipped (${nrInstall.error || "failed"})`,
      );
    }
  }

  if (nrInfo && nrInfo.running && nrInfo.apiKey) {
    freeFallbackChain.push("ninerouter");
    log(
      "ok",
      "FREE#2",
      isZh
        ? `9Router 已就绪 · 免费模型池 ${nrInfo.models.length} 个（默认 ${nrInfo.defaultModel}）`
        : `9Router ready · ${nrInfo.models.length} free models (default ${nrInfo.defaultModel})`,
    );
    node(
      "ninerouter",
      "ready",
      isZh ? `已就绪 · ${nrInfo.models.length} 个免费模型` : `Ready · ${nrInfo.models.length} free models`,
      nrInfo.models.length,
    );
  } else if (freeFallbackChain.includes("zengate")) {
    log(
      "info",
      "FREE#2",
      isZh
        ? "ZenGate 已就绪，首次引导跳过 9Router 安装（随时可在「设置 → 模型渠道」一键安装启用）"
        : "ZenGate is ready; skipping 9Router install during onboarding (1-click install available anytime in Settings)",
    );
    node("ninerouter", "skipped", isZh ? "未安装（设置页可一键装）" : "Optional (1-click in Settings)");
  } else {
    node("ninerouter", "skipped", isZh ? "未就绪（可在设置页一键装）" : "Not ready (1-click in Settings)");
  }

  // ---------------------------------------------------------------------------
  // Stage 4: Optional Offline Local Models — Pure Ollama CLI (zero auto-install)
  // ---------------------------------------------------------------------------
  progress(
    84,
    "ollama",
    isZh
      ? "零功耗探测本机离线模型环境：Ollama CLI…"
      : "Probing optional offline AI: Ollama CLI…",
  );
  node("ollama", "checking", isZh ? "零功耗探测离线模型…" : "Probing offline models…");
  log("cmd", "OFFLINE", "$ probe ollama cli & ~/.ollama/models/manifests (zero-daemon)");

  let ollamaInfo: OllamaRuntimeInfo | null = null;
  try {
    ollamaInfo = await ensureOllamaRunning({ autoStart: false });
  } catch {
    ollamaInfo = null;
  }

  if (ollamaInfo && ollamaInfo.detected && ollamaInfo.models.length > 0) {
    const countDesc = isZh
      ? `${ollamaInfo.models.length} 个本地离线模型`
      : `${ollamaInfo.models.length} local offline models`;
    const modeSuffixZh = ollamaInfo.running ? "运行中" : "休眠待命 · 断网可用";
    const modeSuffixEn = ollamaInfo.running ? "running" : "standby · offline-ready";
    log(
      "ok",
      "OFFLINE",
      isZh
        ? `Ollama 离线模型已就绪 · ${countDesc}（默认 ${ollamaInfo.defaultModel} · ${modeSuffixZh}）`
        : `Ollama offline AI ready · ${countDesc} (default ${ollamaInfo.defaultModel} · ${modeSuffixEn})`,
    );
    node(
      "ollama",
      "ready",
      isZh ? `离线可用 · ${countDesc}` : `Offline ready · ${countDesc}`,
      ollamaInfo.models.length,
    );
  } else if (ollamaInfo && ollamaInfo.detected) {
    log(
      "info",
      "OFFLINE",
      isZh
        ? "检测到 Ollama CLI（离线可用，暂无本地模型；仅在需要断网使用时再拉取即可）"
        : "Ollama CLI detected (0 local models; pull anytime if you need offline AI)",
    );
    node("ollama", "skipped", isZh ? "CLI 已装 · 暂无模型" : "CLI ready · 0 models", 0);
  } else {
    log(
      "info",
      "OFFLINE",
      isZh
        ? "未安装 Ollama（仅在需要纯断网离线使用时才需选装，不影响在线渠道）"
        : "Ollama not installed (optional for air-gapped offline use only)",
    );
    node("ollama", "skipped", isZh ? "未安装（离线选装）" : "Not installed (offline only)", 0);
  }

  progress(
    95,
    "finalize",
    isZh ? "正在保存已就绪的模型渠道配置…" : "Saving ready model channels configuration…",
  );

  return {
    detectedClis,
    nineRouter: nrInfo,
    zenGate: zgInfo,
    ollama: ollamaInfo,
    freeFallbackChain,
    installedZenGateNow,
    installedNineRouterNow,
    durationMs: Date.now() - startedAt,
  };
}
