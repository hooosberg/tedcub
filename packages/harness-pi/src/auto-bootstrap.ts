import { spawn } from "node:child_process";
import type { ExternalCliPluginId, ProviderPluginId } from "@chat-sop/provider-plugins";
import { findExecutableInPath, probeExternalCliHealth } from "./external-cli.js";
import { ensureNineRouterRunning, type NineRouterRuntimeInfo } from "./ninerouter.js";
import { ensureOllamaRunning, type OllamaRuntimeInfo } from "./ollama.js";
import { ensureZenGateRunning, type ZenGateRuntimeInfo } from "./zengate.js";

export type BootstrapNodeId = "cli" | "ninerouter" | "zengate" | "ollama";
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
  freeFallbackChain: Array<"ninerouter" | "zengate" | "ollama">;
  fallbackModule: ProviderPluginId | null;
  nineRouter: NineRouterRuntimeInfo | null;
  zenGate: ZenGateRuntimeInfo | null;
  ollama: OllamaRuntimeInfo | null;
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

async function runStreamingCliInstall(options: {
  bin: string;
  args: string[];
  displayCmd: string;
  logTag: string;
  timeoutMs: number;
  extraEnv?: Record<string, string>;
  emitLog: (level: "cmd" | "info" | "ok" | "warn" | "error", tag: string, text: string) => void;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; error?: string }> {
  const { bin, args, displayCmd, logTag, timeoutMs, extraEnv, emitLog, signal } = options;
  emitLog("cmd", "INSTALL", `$ ${displayCmd}`);

  return await new Promise((resolve) => {
    const child = spawn(bin, args, {
      env: { ...process.env, NO_COLOR: "1", CI: "1", ...(extraEnv || {}) },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let finished = false;
    let lastErrorLine = "";
    let lineCount = 0;

    const finish = (res: { ok: boolean; error?: string }) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve(res);
    };

    const onAbort = () => {
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
      finish({ ok: false, error: "aborted" });
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    const timer = setTimeout(() => {
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
      finish({ ok: false, error: `install timeout (${Math.round(timeoutMs / 1000)}s)` });
    }, timeoutMs);

    const handleChunk = (buf: Buffer, isErr: boolean) => {
      const lines = buf
        .toString("utf8")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        if (isErr) lastErrorLine = line.slice(0, 140);
        if (/^npm (notice|http)/i.test(line)) continue;
        lineCount += 1;
        if (lineCount <= 18 || /added \d+|changed \d+|Pouring|Summary|ERR!|Error:/i.test(line)) {
          emitLog(
            /ERR!|Error:/i.test(line) ? "warn" : "info",
            logTag,
            line.slice(0, 160),
          );
        }
      }
    };

    child.stdout?.on("data", (buf: Buffer) => handleChunk(buf, false));
    child.stderr?.on("data", (buf: Buffer) => handleChunk(buf, true));
    child.on("error", (err) => finish({ ok: false, error: err.message }));
    child.on("close", (code) => {
      if (code === 0) {
        finish({ ok: true });
      } else {
        finish({ ok: false, error: lastErrorLine || `exit code ${code}` });
      }
    });
  });
}

async function installNineRouterViaNpm(
  emitLog: (level: "cmd" | "info" | "ok" | "warn" | "error", tag: string, text: string) => void,
  signal?: AbortSignal,
): Promise<{ ok: boolean; error?: string }> {
  const npmBin = findExecutableInPath(process.platform === "win32" ? "npm.cmd" : "npm");
  if (!npmBin) {
    return { ok: false, error: "npm not found" };
  }
  return runStreamingCliInstall({
    bin: npmBin,
    args: ["install", "-g", "9router", "--no-audit", "--no-fund"],
    displayCmd: "npm install -g 9router --no-audit --no-fund",
    logTag: "NPM",
    timeoutMs: 90_000,
    emitLog,
    signal,
  });
}

async function installOllamaCliViaBrew(
  emitLog: (level: "cmd" | "info" | "ok" | "warn" | "error", tag: string, text: string) => void,
  signal?: AbortSignal,
): Promise<{ ok: boolean; error?: string }> {
  const brewBin = findExecutableInPath("brew");
  if (!brewBin) {
    return { ok: false, error: "brew not found" };
  }
  return runStreamingCliInstall({
    bin: brewBin,
    args: ["install", "ollama"],
    displayCmd: "HOMEBREW_NO_AUTO_UPDATE=1 brew install ollama",
    logTag: "BREW",
    timeoutMs: 120_000,
    extraEnv: { HOMEBREW_NO_AUTO_UPDATE: "1", HOMEBREW_NO_ENV_HINTS: "1" },
    emitLog,
    signal,
  });
}

export interface AutoBootstrapRawResult {
  detectedClis: Array<{
    id: ExternalCliPluginId;
    label: string;
    version?: string;
  }>;
  nineRouter: NineRouterRuntimeInfo | null;
  zenGate: ZenGateRuntimeInfo | null;
  ollama: OllamaRuntimeInfo | null;
  freeFallbackChain: Array<"ninerouter" | "zengate" | "ollama">;
  installedNineRouterNow: boolean;
  durationMs: number;
}

/**
 * Runs the self-driving zero-friction onboarding & environment probe pipeline:
 * 1) Scans local external CLIs (Antigravity / Claude Code / Codex / OpenCode)
 * 2) Bootstraps #1 9Router (auto-installs via npm if missing and allowed)
 * 3) Bootstraps #2 ZenGate (optional second free gateway)
 * 4) Bootstraps #3 Ollama (local offline models + free `:cloud` models)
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
      ? "Tedcub 自驱动初始化启动 · 将自动扫描本机 AI 工具并串联 9Router → ZenGate → Ollama 三层免费保底链"
      : "Tedcub self-driving bootstrap started · scanning local AI CLIs & 9Router → ZenGate → Ollama free fallback chain",
  );

  // Initialize node strip
  node("cli", "pending", isZh ? "待扫描" : "Queued");
  node("ninerouter", "pending", isZh ? "第 1 顺位免费首选" : "#1 Primary Free Router");
  node("zengate", "pending", isZh ? "第 2 顺位免费保底" : "#2 Secondary Free Router");
  node("ollama", "pending", isZh ? "第 3 顺位本地/云端保底" : "#3 Local / Cloud Fallback");

  // ---------------------------------------------------------------------------
  // Stage 1: Scan local external AI CLIs
  // ---------------------------------------------------------------------------
  progress(
    12,
    "scan_cli",
    isZh ? "扫描本机已有 AI CLI 工具（Antigravity / Claude / Codex / OpenCode）…" : "Scanning local AI CLIs…",
  );
  node("cli", "checking", isZh ? "探测本机 CLI 中…" : "Probing local CLIs…");
  log("cmd", "SCAN", "$ which agy claude codex opencode && --version");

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
      isZh ? "无外部 CLI · 由免费保底链驱动" : "No host CLI · using free chain",
      0,
    );
  }

  // ---------------------------------------------------------------------------
  // Stage 2: #1 Primary Free Gateway — 9Router
  // ---------------------------------------------------------------------------
  progress(
    32,
    "ninerouter",
    isZh ? "检测第 1 顺位免费首选网关：9Router…" : "Checking #1 primary free gateway: 9Router…",
  );
  node("ninerouter", "checking", isZh ? "探测服务与模型池…" : "Probing daemon & models…");
  log("cmd", "FREE#1", "$ probe 9router (http://127.0.0.1:20128/v1)");

  let installedNineRouterNow = false;
  let nrInfo: NineRouterRuntimeInfo | null = null;
  try {
    nrInfo = await ensureNineRouterRunning();
  } catch {
    nrInfo = null;
  }

  if ((!nrInfo || (!nrInfo.running && !nrInfo.detected)) && allowAutoInstall && !options.signal?.aborted) {
    log(
      "info",
      "FREE#1",
      isZh
        ? "本机尚未安装 9Router，尝试通过 npm 自动安装第 1 顺位免费网关…"
        : "9Router not found locally; attempting automatic install via npm…",
    );
    progress(
      42,
      "ninerouter_install",
      isZh ? "正在自动安装 9Router 免费聚合网关…" : "Installing 9Router free gateway…",
    );
    node("ninerouter", "installing", isZh ? "正在安装 npm -g 9router…" : "Installing via npm…");
    const installRes = await installNineRouterViaNpm(log, options.signal);
    if (installRes.ok) {
      installedNineRouterNow = true;
      log(
        "ok",
        "FREE#1",
        isZh ? "9Router 安装完成，正在后台拉起服务并签发本地密钥…" : "9Router installed; starting daemon & provisioning key…",
      );
      progress(
        54,
        "ninerouter_start",
        isZh ? "正在启动 9Router 服务…" : "Starting 9Router daemon…",
      );
      try {
        nrInfo = await ensureNineRouterRunning();
      } catch {
        nrInfo = null;
      }
    } else {
      log(
        "warn",
        "FREE#1",
        isZh
          ? `自动安装 9Router 未成功（${installRes.error || "未知原因"}），将继续检测第 2/3 保底通道`
          : `9Router auto-install skipped (${installRes.error || "failed"}); continuing to fallback #2/#3`,
      );
    }
  }

  const freeFallbackChain: Array<"ninerouter" | "zengate" | "ollama"> = [];
  if (nrInfo && nrInfo.running && nrInfo.apiKey) {
    freeFallbackChain.push("ninerouter");
    log(
      "ok",
      "FREE#1",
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
  } else {
    log(
      "warn",
      "FREE#1",
      isZh
        ? "9Router 暂未就绪，自动流转检测第 2 顺位保底 ZenGate…"
        : "9Router unavailable; probing #2 fallback ZenGate…",
    );
    node("ninerouter", "skipped", isZh ? "未就绪（可稍后安装）" : "Not ready");
  }

  // ---------------------------------------------------------------------------
  // Stage 3: #2 Secondary Free Gateway — ZenGate
  // ---------------------------------------------------------------------------
  progress(
    64,
    "zengate",
    isZh ? "检测第 2 顺位免费保底网关：ZenGate…" : "Checking #2 fallback free gateway: ZenGate…",
  );
  node("zengate", "checking", isZh ? "探测本机 ZenGate…" : "Probing local ZenGate…");
  log("cmd", "FREE#2", "$ probe zen-gate (http://127.0.0.1:8787/health)");

  let zgInfo: ZenGateRuntimeInfo | null = null;
  try {
    zgInfo = await ensureZenGateRunning();
  } catch {
    zgInfo = null;
  }

  if (zgInfo && zgInfo.running && zgInfo.apiKey) {
    freeFallbackChain.push("zengate");
    log(
      "ok",
      "FREE#2",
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
    log(
      "info",
      "FREE#2",
      isZh
        ? "未检测到本机 ZenGate 服务（可选第 2 保底），继续检查第 3 保底 Ollama…"
        : "ZenGate not detected (optional #2 fallback); continuing to #3 Ollama…",
    );
    node("zengate", "skipped", isZh ? "未安装（可选）" : "Not installed");
  }

  // ---------------------------------------------------------------------------
  // Stage 4: #3 Local Offline / Free Cloud Fallback — Pure Ollama CLI (lazy)
  // ---------------------------------------------------------------------------
  progress(
    80,
    "ollama",
    isZh
      ? "检测第 3 顺位本地/云端兜底：Ollama 纯 CLI…"
      : "Checking #3 local/cloud fallback: Ollama CLI…",
  );
  node("ollama", "checking", isZh ? "零功耗探测 Ollama CLI 与模型…" : "Probing Ollama CLI & models…");
  log("cmd", "FREE#3", "$ probe ollama cli & ~/.ollama/models/manifests (zero-daemon)");

  let ollamaInfo: OllamaRuntimeInfo | null = null;
  try {
    ollamaInfo = await ensureOllamaRunning({ autoStart: false });
  } catch {
    ollamaInfo = null;
  }

  if (
    (!ollamaInfo || !ollamaInfo.detected) &&
    allowAutoInstall &&
    !options.signal?.aborted &&
    findExecutableInPath("brew")
  ) {
    log(
      "info",
      "FREE#3",
      isZh
        ? "未检测到本机 Ollama，尝试通过 Homebrew 自动安装纯净 CLI 版（无桌面端壳，按需懒启停）…"
        : "Ollama not found locally; installing lightweight CLI via Homebrew (no desktop app)…",
    );
    progress(
      85,
      "ollama_install",
      isZh ? "正在安装 Ollama 纯净 CLI 版…" : "Installing pure Ollama CLI…",
    );
    node("ollama", "installing", isZh ? "正在安装 brew ollama…" : "Installing via brew…");
    const installRes = await installOllamaCliViaBrew(log, options.signal);
    if (installRes.ok) {
      log(
        "ok",
        "FREE#3",
        isZh
          ? "Ollama 纯净 CLI 安装完成（按需懒启停，闲置零功耗）"
          : "Ollama pure CLI installed (lazy on-demand start/stop)",
      );
      try {
        ollamaInfo = await ensureOllamaRunning({ autoStart: false });
      } catch {
        ollamaInfo = null;
      }
    } else {
      log(
        "info",
        "FREE#3",
        isZh
          ? `自动安装 Ollama CLI 跳过（${installRes.error || "未知原因"}），可稍后手动执行 brew install ollama`
          : `Ollama CLI auto-install skipped (${installRes.error || "failed"}); run \`brew install ollama\` anytime`,
      );
    }
  }

  if (ollamaInfo && ollamaInfo.detected && ollamaInfo.models.length > 0) {
    freeFallbackChain.push("ollama");
    const partsZh: string[] = [];
    const partsEn: string[] = [];
    if (ollamaInfo.localModelCount > 0) {
      partsZh.push(`${ollamaInfo.localModelCount} 个本地离线模型`);
      partsEn.push(`${ollamaInfo.localModelCount} local`);
    }
    if (ollamaInfo.cloudModelCount > 0) {
      partsZh.push(`${ollamaInfo.cloudModelCount} 个免费云端模型`);
      partsEn.push(`${ollamaInfo.cloudModelCount} free cloud`);
    }
    const countDesc = isZh
      ? partsZh.join(" + ") || `${ollamaInfo.models.length} 个模型`
      : partsEn.join(" + ") || `${ollamaInfo.models.length} models`;
    const modeSuffixZh = ollamaInfo.running
      ? "运行中"
      : "休眠待命 · 按需自动启停（零功耗）";
    const modeSuffixEn = ollamaInfo.running
      ? "running"
      : "standby · lazy on-demand";
    log(
      "ok",
      "FREE#3",
      isZh
        ? `Ollama 纯 CLI 已就绪 · ${countDesc}（默认 ${ollamaInfo.defaultModel} · ${modeSuffixZh}）`
        : `Ollama CLI ready · ${countDesc} (default ${ollamaInfo.defaultModel} · ${modeSuffixEn})`,
    );
    node(
      "ollama",
      "ready",
      isZh
        ? `${ollamaInfo.running ? "运行中" : "休眠待命"} · ${countDesc}`
        : `${ollamaInfo.running ? "Running" : "Standby"} · ${countDesc}`,
      ollamaInfo.models.length,
    );
  } else if (ollamaInfo && ollamaInfo.detected) {
    log(
      "info",
      "FREE#3",
      isZh
        ? "Ollama 纯 CLI 已就绪（按需懒启停，闲置零功耗），暂未拉取模型（可执行 `ollama pull qwen3:8b` 或在设置页拉取）"
        : "Ollama CLI installed (zero-power standby) with 0 models (run `ollama pull qwen3:8b` or pull in Settings)",
    );
    node("ollama", "skipped", isZh ? "CLI 已装 · 暂无模型" : "CLI ready · 0 models", 0);
  } else {
    log(
      "info",
      "FREE#3",
      isZh
        ? "未检测到本机 Ollama CLI（可选第 3 离线保底；macOS 可执行 `brew install ollama`）"
        : "Ollama CLI not detected (optional #3 offline fallback; macOS: `brew install ollama`)",
    );
    node("ollama", "skipped", isZh ? "未安装（可选）" : "Not installed", 0);
  }

  progress(
    94,
    "finalize",
    isZh ? "正在串联多跳循环保底路由并持久化配置…" : "Wiring multi-hop fallback routing & saving config…",
  );

  return {
    detectedClis,
    nineRouter: nrInfo,
    zenGate: zgInfo,
    ollama: ollamaInfo,
    freeFallbackChain,
    installedNineRouterNow,
    durationMs: Date.now() - startedAt,
  };
}
