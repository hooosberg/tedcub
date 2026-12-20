import os from "node:os";
import path from "node:path";
import {
  ZENGATE_DARWIN_UNIVERSAL_SHA256,
  ZENGATE_MIRROR_BASE_URL,
  type GatewayDownloadCandidate,
  type GatewayPlatformAdapter,
  type GatewayPrerequisiteContext,
  type GatewayPrerequisiteInstallResult,
  type GatewayPrerequisiteStatus,
} from "./gateway-adapter.js";

export const DARWIN_ZENGATE_CANDIDATES: GatewayDownloadCandidate[] = [
  {
    label: "Hooosberg Mirror",
    url: `${ZENGATE_MIRROR_BASE_URL}/zen-gate-darwin-universal`,
    sha256: ZENGATE_DARWIN_UNIVERSAL_SHA256,
    connectTimeoutMs: 6_000,
  },
];

/**
 * macOS (Darwin) Gateway Packaging & Runtime Adapter
 *
 * Platform-isolated behaviors:
 * - ZenGate binary: signed Universal (arm64 + x86_64) binary at `~/bin/zen-gate`,
 *   config under `~/Library/Application Support/zen-gate`, chmod 0755, Go source fallback allowed.
 * - 9Router runtime: data under `~/.9router`, zero VC++ runtime dependency,
 *   30s cold-start poll window (75 * 400ms) because first-ever launch on clean macOS
 *   self-heals sqlite + systray runtime (~15–20s; warm starts finish on tick 1).
 */
export const darwinGatewayPlatformAdapter: GatewayPlatformAdapter = {
  platform: "darwin",
  label: "macOS",
  binaryExt: "",
  npmExecutableName: "npm",
  chmodExecutable: true,
  unlinkBeforeAtomicRename: false,
  allowZenGateGoSourceFallback: true,
  nineRouterColdStartMaxTicks: 75,
  nineRouterPollIntervalMs: 400,
  zenGateStartMaxTicks: 20,
  zenGatePollIntervalMs: 400,

  getZenGateHomeDir(): string {
    if (process.env.ZEN_GATE_HOME?.trim()) return process.env.ZEN_GATE_HOME.trim();
    return path.join(os.homedir(), "Library", "Application Support", "zen-gate");
  },

  getZenGateDefaultBinPath(): string {
    return path.join(os.homedir(), "bin", "zen-gate");
  },

  getZenGateDownloadCandidates(): GatewayDownloadCandidate[] {
    return [...DARWIN_ZENGATE_CANDIDATES];
  },

  getNineRouterDataDir(): string {
    if (process.env.NINEROUTER_DATA_DIR?.trim()) return process.env.NINEROUTER_DATA_DIR.trim();
    if (process.env.DATA_DIR?.trim()) return process.env.DATA_DIR.trim();
    return path.join(os.homedir(), ".9router");
  },

  checkNineRouterPrerequisites(): GatewayPrerequisiteStatus {
    return { satisfied: true };
  },

  async ensureNineRouterPrerequisites(
    _ctx: GatewayPrerequisiteContext,
  ): Promise<GatewayPrerequisiteInstallResult> {
    return { ok: true, installedNow: false };
  },
};
