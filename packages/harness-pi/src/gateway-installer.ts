import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { findExecutableInPath } from "./external-cli.js";
import {
  ensureNineRouterRunning,
  findNineRouterBinary,
  getNineRouterDataDir,
  stopNineRouterService,
  type NineRouterRuntimeInfo,
} from "./ninerouter.js";
import {
  ZENGATE_DARWIN_UNIVERSAL_SHA256,
  ZENGATE_DOWNLOAD_CANDIDATES,
  ZENGATE_RELEASE_VERSION,
  ZENGATE_TOOL_MANIFEST,
  ZENGATE_WIN_X64_SHA256,
  getGatewayPlatformAdapter,
  isWindowsVcRuntimePresent,
  type GatewayDownloadCandidate,
  type GatewayEmitLogFn,
  type GatewayEmitProgressFn,
} from "./platform/index.js";
import { killProcessTree, resolvePlatformSpawn } from "./process-guard.js";
import {
  ensureZenGateRunning,
  findZenBinary,
  stopZenGateService,
  type ZenGateRuntimeInfo,
} from "./zengate.js";

export {
  ZENGATE_DARWIN_UNIVERSAL_SHA256,
  ZENGATE_DOWNLOAD_CANDIDATES,
  ZENGATE_RELEASE_VERSION,
  ZENGATE_TOOL_MANIFEST,
  ZENGATE_WIN_X64_SHA256,
  getGatewayPlatformAdapter,
  isWindowsVcRuntimePresent,
};

export type InstallableGatewayId = "zengate" | "ninerouter";

export type GatewayInstallEvent =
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
    };

export interface GatewayInstallOptions {
  lang?: "zh" | "en";
  forceReinstall?: boolean;
  signal?: AbortSignal;
}

export interface GatewayInstallResult {
  ok: boolean;
  gateway: InstallableGatewayId;
  installedNow: boolean;
  binaryPath?: string;
  warning?: string;
  error?: string;
  vcRedistNeeded?: boolean;
  vcRedistInstalled?: boolean;
  zenGate?: ZenGateRuntimeInfo | null;
  nineRouter?: NineRouterRuntimeInfo | null;
}

const NPM_REGISTRY_MIRROR = "https://registry.npmmirror.com";
const NPM_REGISTRY_OFFICIAL = "https://registry.npmjs.org";

type EmitLogFn = GatewayEmitLogFn;
type EmitProgressFn = GatewayEmitProgressFn;

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function createAbortSignal(parent?: AbortSignal, timeoutMs?: number): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort(parent?.reason || new Error("aborted"));
  if (parent) {
    if (parent.aborted) {
      controller.abort(parent.reason || new Error("aborted"));
    } else {
      parent.addEventListener("abort", onParentAbort, { once: true });
    }
  }
  const timer =
    timeoutMs && timeoutMs > 0
      ? setTimeout(() => controller.abort(new Error(`timeout (${Math.round(timeoutMs / 1000)}s)`)), timeoutMs)
      : null;

  return {
    signal: controller.signal,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      parent?.removeEventListener("abort", onParentAbort);
    },
  };
}

/**
 * Streams an HTTP(S) download to `destPath` atomically with optional SHA-256 verification
 * and real-time progress reporting.
 */
export async function downloadFileWithVerification(options: {
  url: string;
  destPath: string;
  expectedSha256?: string;
  minBytes?: number;
  connectTimeoutMs?: number;
  totalTimeoutMs?: number;
  signal?: AbortSignal;
  onProgress?: (downloadedBytes: number, totalBytes: number | null) => void;
}): Promise<{ ok: boolean; bytes: number; sha256?: string; error?: string }> {
  const {
    url,
    destPath,
    expectedSha256,
    minBytes = 1024 * 100,
    connectTimeoutMs = 15_000,
    totalTimeoutMs = 180_000,
    signal,
    onProgress,
  } = options;

  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${destPath}.tmp.${process.pid}.${Date.now()}`;

  const connectCtrl = createAbortSignal(signal, connectTimeoutMs);
  let res: Response;
  try {
    res = await fetch(url, {
      redirect: "follow",
      signal: connectCtrl.signal,
      headers: {
        "User-Agent": "Tedcub-Gateway-Installer/1.0",
      },
    });
  } catch (err) {
    connectCtrl.cleanup();
    return { ok: false, bytes: 0, error: err instanceof Error ? err.message : String(err) };
  }
  connectCtrl.cleanup();

  if (!res.ok || !res.body) {
    return { ok: false, bytes: 0, error: `HTTP ${res.status} ${res.statusText || ""}`.trim() };
  }

  const contentLengthRaw = res.headers.get("content-length");
  const totalBytes =
    contentLengthRaw && Number.isFinite(Number(contentLengthRaw)) && Number(contentLengthRaw) > 0
      ? Number(contentLengthRaw)
      : null;

  const totalCtrl = createAbortSignal(signal, totalTimeoutMs);
  const hash = crypto.createHash("sha256");
  const out = fs.createWriteStream(tmpPath);
  let downloadedBytes = 0;
  let lastProgressTs = 0;

  try {
    const reader = res.body.getReader();
    while (true) {
      if (totalCtrl.signal.aborted) {
        throw new Error(signal?.aborted ? "aborted" : "download timeout");
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      downloadedBytes += value.byteLength;
      hash.update(value);
      if (!out.write(value)) {
        await new Promise<void>((resolve, reject) => {
          out.once("drain", resolve);
          out.once("error", reject);
        });
      }
      const now = Date.now();
      if (now - lastProgressTs >= 180) {
        lastProgressTs = now;
        onProgress?.(downloadedBytes, totalBytes);
      }
    }
    onProgress?.(downloadedBytes, totalBytes);

    await new Promise<void>((resolve, reject) => {
      out.end(() => resolve());
      out.once("error", reject);
    });
  } catch (err) {
    totalCtrl.cleanup();
    try {
      out.destroy();
    } catch {
      // ignore
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    return {
      ok: false,
      bytes: downloadedBytes,
      error: err instanceof Error ? err.message : String(err),
    };
  }
  totalCtrl.cleanup();

  if (downloadedBytes < minBytes) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    return {
      ok: false,
      bytes: downloadedBytes,
      error: `downloaded file too small (${downloadedBytes} bytes)`,
    };
  }

  const actualSha256 = hash.digest("hex").toLowerCase();
  if (expectedSha256 && actualSha256 !== expectedSha256.toLowerCase()) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    return {
      ok: false,
      bytes: downloadedBytes,
      sha256: actualSha256,
      error: `SHA-256 mismatch (expected ${expectedSha256.slice(0, 12)}…, got ${actualSha256.slice(0, 12)}…)`,
    };
  }

  const platformAdapter = getGatewayPlatformAdapter();
  if (platformAdapter.chmodExecutable) {
    try {
      fs.chmodSync(tmpPath, 0o755);
    } catch {
      // ignore
    }
  }

  // Atomic replace (platform adapter governs unlink-before-rename semantics)
  let replaced = false;
  let lastMoveErr: unknown = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      if (platformAdapter.unlinkBeforeAtomicRename && fs.existsSync(destPath)) {
        fs.unlinkSync(destPath);
      }
      fs.renameSync(tmpPath, destPath);
      replaced = true;
      break;
    } catch (err) {
      lastMoveErr = err;
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  if (!replaced) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
    return {
      ok: false,
      bytes: downloadedBytes,
      sha256: actualSha256,
      error: `failed to place binary: ${lastMoveErr instanceof Error ? lastMoveErr.message : String(lastMoveErr)}`,
    };
  }

  return { ok: true, bytes: downloadedBytes, sha256: actualSha256 };
}

export async function runStreamingCommand(options: {
  bin: string;
  args: string[];
  displayCmd: string;
  logTag: string;
  timeoutMs: number;
  cwd?: string;
  extraEnv?: Record<string, string>;
  emitLog: EmitLogFn;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; code: number | null; error?: string }> {
  const { bin, args, displayCmd, logTag, timeoutMs, cwd, extraEnv, emitLog, signal } = options;
  emitLog("cmd", logTag, `$ ${displayCmd}`);

  return await new Promise((resolve) => {
    const launch = resolvePlatformSpawn(bin, args);
    const child = spawn(launch.command, launch.args, {
      cwd,
      env: { ...process.env, NO_COLOR: "1", CI: "1", ...(extraEnv || {}) },
      stdio: ["ignore", "pipe", "pipe"],
      shell: launch.shell,
      windowsVerbatimArguments: launch.windowsVerbatimArguments,
      windowsHide: true,
    });

    let finished = false;
    let lastErrorLine = "";
    let lineCount = 0;

    const finish = (res: { ok: boolean; code: number | null; error?: string }) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      resolve(res);
    };

    const onAbort = () => {
      if (child.pid) {
        void killProcessTree(child.pid, { graceMs: 300, detached: false });
      } else {
        try {
          child.kill("SIGTERM");
        } catch {
          // ignore
        }
      }
      finish({ ok: false, code: null, error: "aborted" });
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    const timer = setTimeout(() => {
      if (child.pid) {
        void killProcessTree(child.pid, { graceMs: 300, detached: false });
      } else {
        try {
          child.kill("SIGTERM");
        } catch {
          // ignore
        }
      }
      finish({ ok: false, code: null, error: `command timeout (${Math.round(timeoutMs / 1000)}s)` });
    }, timeoutMs);

    const handleChunk = (buf: Buffer, isErr: boolean) => {
      const lines = buf
        .toString("utf8")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      for (const line of lines) {
        if (isErr) lastErrorLine = line.slice(0, 160);
        if (/^npm (notice|http)/i.test(line)) continue;
        lineCount += 1;
        if (lineCount <= 22 || /added \d+|changed \d+|up to date|Pouring|Summary|ERR!|Error:/i.test(line)) {
          emitLog(/ERR!|Error:/i.test(line) ? "warn" : "info", logTag, line.slice(0, 180));
        }
      }
    };

    child.stdout?.on("data", (buf: Buffer) => handleChunk(buf, false));
    child.stderr?.on("data", (buf: Buffer) => handleChunk(buf, true));
    child.on("error", (err) => finish({ ok: false, code: null, error: err.message }));
    child.on("close", (code) => {
      if (code === 0) {
        finish({ ok: true, code: 0 });
      } else {
        finish({ ok: false, code, error: lastErrorLine || `exit code ${code}` });
      }
    });
  });
}

async function pickFastestNpmRegistry(
  signal?: AbortSignal,
): Promise<{ primary: string; fallback: string }> {
  const probe = async (registry: string): Promise<string> => {
    const ctrl = createAbortSignal(signal, 2_500);
    try {
      const res = await fetch(`${registry}/9router/latest`, {
        method: "GET",
        signal: ctrl.signal,
      });
      if (res.ok) return registry;
      throw new Error(`HTTP ${res.status}`);
    } finally {
      ctrl.cleanup();
    }
  };

  try {
    const winner = await Promise.any([
      probe(NPM_REGISTRY_MIRROR),
      probe(NPM_REGISTRY_OFFICIAL),
    ]);
    return {
      primary: winner,
      fallback: winner === NPM_REGISTRY_MIRROR ? NPM_REGISTRY_OFFICIAL : NPM_REGISTRY_MIRROR,
    };
  } catch {
    return { primary: NPM_REGISTRY_MIRROR, fallback: NPM_REGISTRY_OFFICIAL };
  }
}

/**
 * Native one-click installer/repair flow for ZenGate (pure Go single binary, zero Node/VC++ deps).
 * Platform-specific paths, mirrors, SHA-256 hashes, and source-build fallback are isolated in
 * `platform/gateway-adapter-{darwin,win32,linux}.ts`.
 */
export async function installZenGateGateway(
  options: GatewayInstallOptions = {},
  onEvent?: (event: GatewayInstallEvent) => void,
): Promise<GatewayInstallResult> {
  const adapter = getGatewayPlatformAdapter();
  const isZh = options.lang !== "en";
  const emitLog: EmitLogFn = (level, tag, text) =>
    onEvent?.({ type: "log", level, tag, text, ts: Date.now() });
  const emitProgress: EmitProgressFn = (percent, stage, message) =>
    onEvent?.({ type: "progress", percent, stage, message });

  emitProgress(
    5,
    "zengate_check",
    isZh ? "检查本机 ZenGate 安装状态…" : "Checking local ZenGate installation…",
  );

  const existingBin = findZenBinary();
  let installedNow = false;
  let binaryPath = existingBin || adapter.getZenGateDefaultBinPath();

  if (existingBin && !options.forceReinstall) {
    emitLog(
      "ok",
      "ZENGATE",
      isZh ? `已检测到本机 ZenGate：${existingBin}` : `Found existing ZenGate binary: ${existingBin}`,
    );
  } else {
    if (options.forceReinstall) {
      emitLog(
        "info",
        "ZENGATE",
        isZh ? "正在停止旧版托管 ZenGate 以便更新/修复…" : "Stopping managed ZenGate before reinstall…",
      );
      await stopZenGateService().catch(() => undefined);
    }

    const destPath = adapter.getZenGateDefaultBinPath();
    binaryPath = destPath;
    const candidates: GatewayDownloadCandidate[] = [];

    if (process.env.TEDCUB_ZENGATE_DOWNLOAD_URL?.trim()) {
      candidates.push({
        label: "Custom URL",
        url: process.env.TEDCUB_ZENGATE_DOWNLOAD_URL.trim(),
        connectTimeoutMs: 15_000,
      });
    } else {
      candidates.push(...adapter.getZenGateDownloadCandidates());
    }

    let downloaded = false;
    const errors: string[] = [];

    for (const candidate of candidates) {
      if (options.signal?.aborted) {
        return { ok: false, gateway: "zengate", installedNow: false, error: "aborted" };
      }
      emitProgress(
        15,
        "zengate_download",
        isZh
          ? `正在从 ${candidate.label} 下载 ZenGate v${ZENGATE_RELEASE_VERSION}…`
          : `Downloading ZenGate v${ZENGATE_RELEASE_VERSION} from ${candidate.label}…`,
      );
      emitLog("cmd", "ZENGATE", `GET ${candidate.url}`);

      const dl = await downloadFileWithVerification({
        url: candidate.url,
        destPath,
        expectedSha256: candidate.sha256,
        minBytes: 1024 * 1024,
        connectTimeoutMs: candidate.connectTimeoutMs,
        totalTimeoutMs: 180_000,
        signal: options.signal,
        onProgress: (done, total) => {
          const pct = total ? Math.min(82, 18 + Math.round((done / total) * 64)) : 45;
          emitProgress(
            pct,
            "zengate_download",
            isZh
              ? `正在下载 ZenGate（${formatMb(done)}${total ? ` / ${formatMb(total)}` : ""}）…`
              : `Downloading ZenGate (${formatMb(done)}${total ? ` / ${formatMb(total)}` : ""})…`,
          );
        },
      });

      if (dl.ok) {
        downloaded = true;
        installedNow = true;
        emitLog(
          "ok",
          "ZENGATE",
          isZh
            ? `ZenGate 下载并校验通过（${formatMb(dl.bytes)}${dl.sha256 ? ` · SHA256 ${dl.sha256.slice(0, 10)}…` : ""}）→ ${destPath}`
            : `ZenGate downloaded & verified (${formatMb(dl.bytes)}) → ${destPath}`,
        );
        break;
      }

      errors.push(`${candidate.label}: ${dl.error || "failed"}`);
      emitLog(
        "warn",
        "ZENGATE",
        isZh
          ? `${candidate.label} 未命中（${dl.error || "失败"}），尝试下一个源…`
          : `${candidate.label} failed (${dl.error || "error"}), trying next source…`,
      );
    }

    // POSIX fallback governed by platform adapter: build from MIT Go source when `go` is installed
    if (!downloaded && adapter.allowZenGateGoSourceFallback) {
      const goBin = findExecutableInPath("go");
      if (goBin) {
        emitProgress(
          45,
          "zengate_go_build",
          isZh ? "检测到本机 Go 环境，正在从开源仓库编译 ZenGate…" : "Local Go detected; building ZenGate from MIT source…",
        );
        const goBinDir = path.dirname(destPath);
        fs.mkdirSync(goBinDir, { recursive: true });
        const buildRes = await runStreamingCommand({
          bin: goBin,
          args: ["install", `github.com/LAGcomcom/zen-gate/cmd/zen-gate@v${ZENGATE_RELEASE_VERSION}`],
          displayCmd: `GOBIN="${goBinDir}" go install github.com/LAGcomcom/zen-gate/cmd/zen-gate@v${ZENGATE_RELEASE_VERSION}`,
          logTag: "GO",
          timeoutMs: 180_000,
          extraEnv: {
            GOBIN: goBinDir,
            GOPROXY: process.env.GOPROXY || "https://goproxy.cn,direct",
          },
          emitLog,
          signal: options.signal,
        });
        if (buildRes.ok && fs.existsSync(destPath)) {
          downloaded = true;
          installedNow = true;
          emitLog(
            "ok",
            "ZENGATE",
            isZh ? `ZenGate 已通过 Go 编译完成 → ${destPath}` : `ZenGate compiled via Go → ${destPath}`,
          );
        } else {
          errors.push(`go install: ${buildRes.error || "failed"}`);
        }
      }
    }

    if (!downloaded) {
      const detail = errors.join(" | ") || "no available download source";
      const msg = isZh
        ? `未能自动下载 ZenGate（${detail}）。你可以重试或改用下方 9Router 一键安装。`
        : `Could not download ZenGate automatically (${detail}). Retry or use 9Router one-click install.`;
      emitLog("error", "ZENGATE", msg);
      return { ok: false, gateway: "zengate", installedNow: false, error: msg };
    }
  }

  emitProgress(
    88,
    "zengate_start",
    isZh ? "正在后台启动 ZenGate 网关并同步免费模型列表…" : "Starting ZenGate daemon and loading free models…",
  );
  emitLog("cmd", "ZENGATE", "$ zen-gate -no-tray (http://127.0.0.1:8787)");

  const zgInfo = await ensureZenGateRunning({ autoStart: true }).catch(() => null);
  if (!zgInfo || !zgInfo.running || !zgInfo.apiKey) {
    const errMsg = isZh
      ? "ZenGate 已下载但后台启动或读取配置失败，请检查端口 8787 是否被占用后重试。"
      : "ZenGate binary is present but failed to start or initialize config on port 8787.";
    emitLog("error", "ZENGATE", errMsg);
    return {
      ok: false,
      gateway: "zengate",
      installedNow,
      binaryPath,
      zenGate: zgInfo,
      error: errMsg,
    };
  }

  emitProgress(
    100,
    "done",
    isZh
      ? `ZenGate 已就绪（${zgInfo.models.length} 个免费模型可用）`
      : `ZenGate ready (${zgInfo.models.length} free models available)`,
  );
  emitLog(
    "ok",
    "ZENGATE",
    isZh
      ? `ZenGate 启动成功 · ${zgInfo.models.length} 个免费模型已就绪（默认 ${zgInfo.defaultModel}）`
      : `ZenGate ready · ${zgInfo.models.length} free models (default ${zgInfo.defaultModel})`,
  );

  return {
    ok: true,
    gateway: "zengate",
    installedNow,
    binaryPath,
    zenGate: zgInfo,
  };
}

/**
 * Native one-click installer/repair flow for 9Router:
 * 1) Picks fastest npm registry (npmmirror vs official npmjs)
 * 2) Runs `npm install -g 9router` with fallback retry
 * 3) On Windows, ensures Microsoft VC++ runtime (`vcruntime140.dll`) for `wreq-js`
 * 4) Pre-warms `wreq-js` into `<9routerDataDir>/runtime` to eliminate first-turn stall
 * 5) Starts 9Router headless and provisions local API key
 */
export async function installNineRouterGateway(
  options: GatewayInstallOptions = {},
  onEvent?: (event: GatewayInstallEvent) => void,
): Promise<GatewayInstallResult> {
  const adapter = getGatewayPlatformAdapter();
  const isZh = options.lang !== "en";
  const emitLog: EmitLogFn = (level, tag, text) =>
    onEvent?.({ type: "log", level, tag, text, ts: Date.now() });
  const emitProgress: EmitProgressFn = (percent, stage, message) =>
    onEvent?.({ type: "progress", percent, stage, message });

  emitProgress(
    5,
    "ninerouter_check",
    isZh ? "检查 npm 环境与最快软件源…" : "Checking npm environment & fastest registry…",
  );

  const nodeBinDir = path.dirname(process.execPath);
  const npmBin = findExecutableInPath(adapter.npmExecutableName, [nodeBinDir]);
  if (!npmBin) {
    const errMsg = isZh
      ? "未在本机检测到 npm（需要 Node.js 22+）。建议优先使用零依赖的 ZenGate 免费通道。"
      : "npm not found on this machine (requires Node.js 22+). Consider using zero-dependency ZenGate instead.";
    emitLog("error", "NPM", errMsg);
    return { ok: false, gateway: "ninerouter", installedNow: false, error: errMsg };
  }

  const registries = await pickFastestNpmRegistry(options.signal);
  emitLog(
    "info",
    "NPM",
    isZh
      ? `已自动测速选定软件源：${registries.primary}`
      : `Selected fastest npm registry: ${registries.primary}`,
  );

  const existingBin = findNineRouterBinary();
  let installedNow = false;

  if (existingBin && !options.forceReinstall) {
    emitLog(
      "ok",
      "9ROUTER",
      isZh ? `已检测到本机 9Router：${existingBin}` : `Found existing 9Router binary: ${existingBin}`,
    );
  } else {
    if (options.forceReinstall) {
      await stopNineRouterService().catch(() => undefined);
    }

    emitProgress(
      18,
      "ninerouter_npm",
      isZh ? "正在通过 npm 安装 9Router 免费聚合网关…" : "Installing 9Router via npm…",
    );

    let installRes = await runStreamingCommand({
      bin: npmBin,
      args: [
        "install",
        "-g",
        "9router",
        "--no-audit",
        "--no-fund",
        `--registry=${registries.primary}`,
      ],
      displayCmd: `npm install -g 9router --registry=${registries.primary}`,
      logTag: "NPM",
      timeoutMs: 120_000,
      emitLog,
      signal: options.signal,
    });

    if (!installRes.ok && !options.signal?.aborted) {
      emitLog(
        "warn",
        "NPM",
        isZh
          ? `主源安装失败（${installRes.error || "错误"}），自动切换备用源 ${registries.fallback} 重试…`
          : `Primary registry failed (${installRes.error || "error"}); retrying with ${registries.fallback}…`,
      );
      emitProgress(
        35,
        "ninerouter_npm_retry",
        isZh ? "正在切换备用 npm 源重试安装 9Router…" : "Retrying 9Router install via fallback registry…",
      );
      installRes = await runStreamingCommand({
        bin: npmBin,
        args: [
          "install",
          "-g",
          "9router",
          "--no-audit",
          "--no-fund",
          `--registry=${registries.fallback}`,
        ],
        displayCmd: `npm install -g 9router --registry=${registries.fallback}`,
        logTag: "NPM",
        timeoutMs: 120_000,
        emitLog,
        signal: options.signal,
      });
    }

    if (!installRes.ok) {
      const errMsg = isZh
        ? `安装 9Router 失败（${installRes.error || "未知原因"}）。可重试或改用零依赖的 ZenGate。`
        : `Failed to install 9Router (${installRes.error || "unknown error"}). Retry or use ZenGate.`;
      emitLog("error", "NPM", errMsg);
      return { ok: false, gateway: "ninerouter", installedNow: false, error: errMsg };
    }
    installedNow = true;
    emitLog("ok", "NPM", isZh ? "9Router 全局包安装完成" : "9Router npm package installed");
  }

  let vcRedistNeeded = false;
  let vcRedistInstalled = false;
  let warning: string | undefined;

  // Platform-isolated OS runtime prerequisite hook (e.g. Windows VC++ runtime for wreq-js; no-op on macOS/Linux)
  if (!options.signal?.aborted) {
    const prereqRes = await adapter.ensureNineRouterPrerequisites({
      isZh,
      emitProgress,
      emitLog,
      signal: options.signal,
      downloadFile: downloadFileWithVerification,
      runCommand: runStreamingCommand,
    });
    if (prereqRes.installedNow) {
      vcRedistInstalled = true;
    } else if (!prereqRes.ok) {
      vcRedistNeeded = true;
      warning = isZh
        ? `9Router 已安装，但系统运行库未就绪（${prereqRes.error || "未授予安装权限"}），OpenCode 免费模型可能会报 502；请重新点击「修复」并允许管理员弹窗，或改用零依赖的 ZenGate。`
        : `9Router installed, but required OS runtime is missing (${prereqRes.error || "permission declined"}). Re-run Repair and accept UAC, or use zero-dep ZenGate.`;
      emitLog("warn", "VCRT", warning);
    }
  }

  // Pre-warm wreq-js into 9router runtime directory so first chat turn doesn't stall or fail
  if (!options.signal?.aborted) {
    const runtimeDir = path.join(getNineRouterDataDir(), "runtime");
    const wreqDir = path.join(runtimeDir, "node_modules", "wreq-js");
    if (!fs.existsSync(wreqDir) || options.forceReinstall) {
      emitProgress(
        78,
        "ninerouter_wreq",
        isZh ? "正在预装 wreq-js 运行时依赖（避免首句卡顿）…" : "Pre-installing wreq-js runtime dependency…",
      );
      try {
        fs.mkdirSync(runtimeDir, { recursive: true });
        const pkgPath = path.join(runtimeDir, "package.json");
        if (!fs.existsSync(pkgPath)) {
          fs.writeFileSync(
            pkgPath,
            `${JSON.stringify(
              {
                name: "9router-runtime",
                version: "1.0.0",
                private: true,
                description: "User-writable runtime deps for 9router",
              },
              null,
              2,
            )}\n`,
            "utf8",
          );
        }
        const wreqRes = await runStreamingCommand({
          bin: npmBin,
          args: [
            "install",
            "wreq-js",
            "--prefix",
            runtimeDir,
            "--no-audit",
            "--no-fund",
            `--registry=${registries.primary}`,
          ],
          displayCmd: `npm install wreq-js --prefix "${runtimeDir}" --registry=${registries.primary}`,
          logTag: "WREQ",
          timeoutMs: 90_000,
          emitLog,
          signal: options.signal,
        });
        if (wreqRes.ok) {
          emitLog("ok", "WREQ", isZh ? "wreq-js 运行时预装完成" : "wreq-js runtime ready");
        } else {
          emitLog(
            "warn",
            "WREQ",
            isZh
              ? `wreq-js 预装未完成（${wreqRes.error || "跳过"}），9Router 将在首次对话时按需拉取`
              : `wreq-js pre-warm skipped (${wreqRes.error || "failed"}); 9Router will fetch on first turn`,
          );
        }
      } catch (err) {
        emitLog(
          "warn",
          "WREQ",
          isZh
            ? `wreq-js 预装跳过：${err instanceof Error ? err.message : String(err)}`
            : `wreq-js pre-warm skipped: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } else {
      emitLog("ok", "WREQ", isZh ? "已检测到 wreq-js 运行时依赖" : "wreq-js runtime already installed");
    }
  }

  emitProgress(
    90,
    "ninerouter_start",
    isZh ? "正在后台启动 9Router 服务并签发本地密钥…" : "Starting 9Router daemon & provisioning local key…",
  );
  emitLog("cmd", "9ROUTER", "$ 9router --no-browser --skip-update --host 127.0.0.1 --port 20128");

  if (vcRedistInstalled) {
    // Restart daemon if it was already running before VC++ runtime was installed
    await stopNineRouterService().catch(() => undefined);
  }

  const nrInfo = await ensureNineRouterRunning({ autoStart: true }).catch(() => null);
  const resolvedBin = findNineRouterBinary() || undefined;

  if (!nrInfo || !nrInfo.running || !nrInfo.apiKey) {
    const errMsg = isZh
      ? "9Router 已安装，但后台服务启动或密钥签发未就绪，请检查端口 20128 后重试。"
      : "9Router is installed, but daemon startup or key provisioning failed on port 20128.";
    emitLog("error", "9ROUTER", errMsg);
    return {
      ok: false,
      gateway: "ninerouter",
      installedNow,
      binaryPath: resolvedBin,
      vcRedistNeeded,
      vcRedistInstalled,
      warning,
      nineRouter: nrInfo,
      error: errMsg,
    };
  }

  emitProgress(
    100,
    "done",
    isZh
      ? `9Router 已就绪（${nrInfo.models.length} 个免费模型可用，默认 ${nrInfo.defaultModel}）`
      : `9Router ready (${nrInfo.models.length} free models, default ${nrInfo.defaultModel})`,
  );
  emitLog(
    "ok",
    "9ROUTER",
    isZh
      ? `9Router 启动成功 · ${nrInfo.models.length} 个免费模型已就绪（默认 ${nrInfo.defaultModel}）`
      : `9Router ready · ${nrInfo.models.length} free models (default ${nrInfo.defaultModel})`,
  );

  return {
    ok: true,
    gateway: "ninerouter",
    installedNow,
    binaryPath: resolvedBin,
    vcRedistNeeded,
    vcRedistInstalled,
    warning,
    nineRouter: nrInfo,
  };
}
