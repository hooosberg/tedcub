/**
 * Platform-isolated Gateway Packaging & Runtime Adapter Contract (Layer 2C)
 *
 * Single source of truth for cross-platform differences between macOS, Windows, and Linux
 * when installing, locating, and starting local free model gateways (ZenGate / 9Router).
 *
 * Core orchestration (`gateway-installer.ts`, `zengate.ts`, `ninerouter.ts`) stays 100%
 * platform-agnostic and delegates all OS-specific paths, binary manifests, atomic-replace
 * semantics, cold-start budgets, and OS runtime prerequisites (e.g. Windows VC++ runtime)
 * to the corresponding adapter file (`gateway-adapter-{darwin,win32,linux}.ts`).
 */

export type GatewayPlatformId = "darwin" | "win32" | "linux";

export interface GatewayDownloadCandidate {
  label: string;
  url: string;
  sha256?: string;
  connectTimeoutMs?: number;
}

export type GatewayEmitLogFn = (
  level: "cmd" | "info" | "ok" | "warn" | "error",
  tag: string,
  text: string,
) => void;

export type GatewayEmitProgressFn = (
  percent: number,
  stage: string,
  message: string,
) => void;

export interface GatewayPrerequisiteStatus {
  satisfied: boolean;
  missingLabel?: string;
}

export interface GatewayPrerequisiteInstallResult {
  ok: boolean;
  installedNow: boolean;
  error?: string;
}

export interface GatewayPrerequisiteContext {
  isZh: boolean;
  emitProgress: GatewayEmitProgressFn;
  emitLog: GatewayEmitLogFn;
  signal?: AbortSignal;
  downloadFile: (options: {
    url: string;
    destPath: string;
    expectedSha256?: string;
    minBytes?: number;
    connectTimeoutMs?: number;
    totalTimeoutMs?: number;
    signal?: AbortSignal;
    onProgress?: (downloadedBytes: number, totalBytes: number | null) => void;
  }) => Promise<{ ok: boolean; bytes: number; sha256?: string; error?: string }>;
  runCommand: (options: {
    bin: string;
    args: string[];
    displayCmd: string;
    logTag: string;
    timeoutMs: number;
    cwd?: string;
    extraEnv?: Record<string, string>;
    emitLog: GatewayEmitLogFn;
    signal?: AbortSignal;
  }) => Promise<{ ok: boolean; code: number | null; error?: string }>;
}

export interface GatewayPlatformAdapter {
  readonly platform: GatewayPlatformId;
  readonly label: string;
  readonly binaryExt: string;
  readonly npmExecutableName: string;
  readonly chmodExecutable: boolean;
  readonly unlinkBeforeAtomicRename: boolean;
  readonly allowZenGateGoSourceFallback: boolean;
  readonly nineRouterColdStartMaxTicks: number;
  readonly nineRouterPollIntervalMs: number;
  readonly zenGateStartMaxTicks: number;
  readonly zenGatePollIntervalMs: number;

  getZenGateHomeDir(): string;
  getZenGateDefaultBinPath(): string;
  getZenGateDownloadCandidates(): GatewayDownloadCandidate[];
  getNineRouterDataDir(): string;
  checkNineRouterPrerequisites(): GatewayPrerequisiteStatus;
  ensureNineRouterPrerequisites(
    ctx: GatewayPrerequisiteContext,
  ): Promise<GatewayPrerequisiteInstallResult>;
}

/**
 * Single manifest for packaged/mirrored ZenGate release binaries across platforms.
 * Verified automatically during release packaging so macOS & Windows stay in lockstep.
 */
export const ZENGATE_RELEASE_VERSION = "1.10.0";
export const ZENGATE_MIRROR_BASE_URL = `https://hooosberg.com/downloads/tools/zen-gate/v${ZENGATE_RELEASE_VERSION}`;
export const ZENGATE_WIN_X64_SHA256 =
  "2af52a3bdc20ef187b7e131b068e4405010a6ce7dedb1b899c468ed998500759";
export const ZENGATE_DARWIN_UNIVERSAL_SHA256 =
  "cbb21fdb1892f394f006afb7b1c1bd98c886ae2ea6b69f848bc978fef7bb5df4";

export const ZENGATE_TOOL_MANIFEST = {
  version: ZENGATE_RELEASE_VERSION,
  license: "MIT",
  upstreamRepo: "https://github.com/LAGcomcom/zen-gate",
  mirrorBaseUrl: ZENGATE_MIRROR_BASE_URL,
  artifacts: {
    darwin: {
      filename: "zen-gate-darwin-universal",
      arch: "arm64+x86_64",
      sha256: ZENGATE_DARWIN_UNIVERSAL_SHA256,
    },
    win32: {
      filename: "zen-gate-windows-x64.exe",
      arch: "x64",
      sha256: ZENGATE_WIN_X64_SHA256,
    },
  },
} as const;
