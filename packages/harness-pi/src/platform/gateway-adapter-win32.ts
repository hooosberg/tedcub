import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ZENGATE_MIRROR_BASE_URL,
  ZENGATE_RELEASE_VERSION,
  ZENGATE_WIN_X64_SHA256,
  type GatewayDownloadCandidate,
  type GatewayPlatformAdapter,
  type GatewayPrerequisiteContext,
  type GatewayPrerequisiteInstallResult,
  type GatewayPrerequisiteStatus,
} from "./gateway-adapter.js";

const VC_REDIST_X64_URL = "https://aka.ms/vs/17/release/vc_redist.x64.exe";

export const WIN32_ZENGATE_CANDIDATES: GatewayDownloadCandidate[] = [
  {
    label: "Hooosberg Mirror",
    url: `${ZENGATE_MIRROR_BASE_URL}/zen-gate-windows-x64.exe`,
    sha256: ZENGATE_WIN_X64_SHA256,
    connectTimeoutMs: 6_000,
  },
  {
    label: "GitHub Release",
    url: `https://github.com/LAGcomcom/zen-gate/releases/download/v${ZENGATE_RELEASE_VERSION}/zen-gate.exe`,
    sha256: ZENGATE_WIN_X64_SHA256,
    connectTimeoutMs: 15_000,
  },
];

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isWindowsVcRuntimePresent(): boolean {
  if (process.platform !== "win32") return true;
  const sysRoot = process.env.SystemRoot || "C:\\Windows";
  return fs.existsSync(path.join(sysRoot, "System32", "vcruntime140.dll"));
}

/**
 * Windows (win32) Gateway Packaging & Runtime Adapter
 *
 * Platform-isolated behaviors:
 * - ZenGate binary: `zen-gate-windows-x64.exe` (mirror + GitHub Release fallback) at
 *   `~/bin/zen-gate.exe`, config under `%APPDATA%\zen-gate`, unlink before atomic rename.
 * - 9Router runtime: data under `%APPDATA%\9router`, `npm.cmd` executable,
 *   12s cold-start poll window (30 * 400ms; Windows skips systray self-heal),
 *   auto-checks `System32\vcruntime140.dll` and passively installs Microsoft `vc_redist.x64.exe`
 *   when missing so `@wreq-js/binding-win32-x64-msvc` loads cleanly.
 */
export const win32GatewayPlatformAdapter: GatewayPlatformAdapter = {
  platform: "win32",
  label: "Windows",
  binaryExt: ".exe",
  npmExecutableName: "npm.cmd",
  chmodExecutable: false,
  unlinkBeforeAtomicRename: true,
  allowZenGateGoSourceFallback: false,
  nineRouterColdStartMaxTicks: 30,
  nineRouterPollIntervalMs: 400,
  zenGateStartMaxTicks: 20,
  zenGatePollIntervalMs: 400,

  getZenGateHomeDir(): string {
    if (process.env.ZEN_GATE_HOME?.trim()) return process.env.ZEN_GATE_HOME.trim();
    return path.join(
      process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "zen-gate",
    );
  },

  getZenGateDefaultBinPath(): string {
    return path.join(os.homedir(), "bin", "zen-gate.exe");
  },

  getZenGateDownloadCandidates(): GatewayDownloadCandidate[] {
    return [...WIN32_ZENGATE_CANDIDATES];
  },

  getNineRouterDataDir(): string {
    if (process.env.NINEROUTER_DATA_DIR?.trim()) return process.env.NINEROUTER_DATA_DIR.trim();
    if (process.env.DATA_DIR?.trim()) return process.env.DATA_DIR.trim();
    return path.join(
      process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
      "9router",
    );
  },

  checkNineRouterPrerequisites(): GatewayPrerequisiteStatus {
    if (isWindowsVcRuntimePresent()) {
      return { satisfied: true };
    }
    return {
      satisfied: false,
      missingLabel: "Microsoft Visual C++ Redistributable (vcruntime140.dll)",
    };
  },

  async ensureNineRouterPrerequisites(
    ctx: GatewayPrerequisiteContext,
  ): Promise<GatewayPrerequisiteInstallResult> {
    const { isZh, emitProgress, emitLog, signal, downloadFile, runCommand } = ctx;

    if (isWindowsVcRuntimePresent()) {
      emitLog(
        "ok",
        "VCRT",
        isZh
          ? "已检测到微软 VC++ 运行库（vcruntime140.dll）"
          : "Microsoft VC++ runtime present (vcruntime140.dll)",
      );
      return { ok: true, installedNow: false };
    }

    emitProgress(
      60,
      "vcredist_download",
      isZh
        ? "检测到系统缺少 VC++ 运行库，正在从微软官方源下载 vc_redist.x64.exe…"
        : "VC++ runtime missing; downloading Microsoft vc_redist.x64.exe…",
    );
    emitLog(
      "info",
      "VCRT",
      isZh
        ? "未检测到 System32\\vcruntime140.dll（9Router 的 wreq-js 原生组件依赖微软 VC++ 运行库），正在自动下载…"
        : "System32\\vcruntime140.dll missing (required by 9Router wreq-js); downloading Microsoft VC++ Redistributable…",
    );

    const installerPath = path.join(os.tmpdir(), `tedcub-vc_redist-x64-${Date.now()}.exe`);
    const dl = await downloadFile({
      url: VC_REDIST_X64_URL,
      destPath: installerPath,
      minBytes: 10 * 1024 * 1024,
      connectTimeoutMs: 15_000,
      totalTimeoutMs: 120_000,
      signal,
      onProgress: (done, total) => {
        const pct = total ? Math.min(70, 60 + Math.round((done / total) * 10)) : 65;
        emitProgress(
          pct,
          "vcredist_download",
          isZh
            ? `正在下载微软 VC++ 运行库（${formatMb(done)}${total ? ` / ${formatMb(total)}` : ""}）…`
            : `Downloading Microsoft VC++ runtime (${formatMb(done)}${total ? ` / ${formatMb(total)}` : ""})…`,
        );
      },
    });

    if (!dl.ok) {
      emitLog(
        "warn",
        "VCRT",
        isZh
          ? `下载 vc_redist.x64.exe 失败：${dl.error || "网络错误"}`
          : `Failed to download vc_redist.x64.exe: ${dl.error || "network error"}`,
      );
      return { ok: false, installedNow: false, error: dl.error };
    }

    emitProgress(
      71,
      "vcredist_install",
      isZh
        ? "正在安装微软 VC++ 运行库（如弹出系统管理员授权框请点「是」）…"
        : "Installing Microsoft VC++ runtime (accept UAC prompt if shown)…",
    );
    emitLog(
      "info",
      "VCRT",
      isZh
        ? "已下载 vc_redist.x64.exe，正在拉起静默安装（不会重启电脑；若系统弹出 UAC 权限确认请点击「是」）…"
        : "Downloaded vc_redist.x64.exe; launching passive installer (no reboot; click Yes if Windows prompts for UAC)…",
    );

    const escapedPath = installerPath.replace(/'/g, "''");
    const psScript = `$p = Start-Process -FilePath '${escapedPath}' -ArgumentList '/install','/passive','/norestart' -Verb RunAs -PassThru -Wait; if ($p.ExitCode -eq 0 -or $p.ExitCode -eq 3010 -or $p.ExitCode -eq 1638) { exit 0 } else { exit $p.ExitCode }`;

    const runRes = await runCommand({
      bin: "powershell.exe",
      args: ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psScript],
      displayCmd: "vc_redist.x64.exe /install /passive /norestart",
      logTag: "VCRT",
      timeoutMs: 120_000,
      emitLog,
      signal,
    });

    try {
      if (fs.existsSync(installerPath)) fs.unlinkSync(installerPath);
    } catch {
      // ignore cleanup error
    }

    if (isWindowsVcRuntimePresent()) {
      emitLog(
        "ok",
        "VCRT",
        isZh
          ? "微软 VC++ 运行库安装完成（vcruntime140.dll 已就绪）"
          : "Microsoft VC++ runtime installed successfully",
      );
      return { ok: true, installedNow: true };
    }

    return {
      ok: false,
      installedNow: false,
      error:
        runRes.error ||
        (isZh
          ? "未完成 VC++ 运行库安装（可能取消了系统管理员授权弹窗）"
          : "VC++ runtime installation did not complete (UAC may have been declined)"),
    };
  },
};
