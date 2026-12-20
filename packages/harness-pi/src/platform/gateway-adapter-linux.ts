import os from "node:os";
import path from "node:path";
import type {
  GatewayDownloadCandidate,
  GatewayPlatformAdapter,
  GatewayPrerequisiteContext,
  GatewayPrerequisiteInstallResult,
  GatewayPrerequisiteStatus,
} from "./gateway-adapter.js";

/**
 * Linux Gateway Packaging & Runtime Adapter
 *
 * Platform-isolated behaviors:
 * - ZenGate binary: `~/bin/zen-gate` (built from MIT Go source when `go` is installed),
 *   config under `${XDG_CONFIG_HOME:-~/.config}/zen-gate`.
 * - 9Router runtime: data under `~/.9router`, standard POSIX `npm`, 16s cold-start poll window.
 */
export const linuxGatewayPlatformAdapter: GatewayPlatformAdapter = {
  platform: "linux",
  label: "Linux",
  binaryExt: "",
  npmExecutableName: "npm",
  chmodExecutable: true,
  unlinkBeforeAtomicRename: false,
  allowZenGateGoSourceFallback: true,
  nineRouterColdStartMaxTicks: 40,
  nineRouterPollIntervalMs: 400,
  zenGateStartMaxTicks: 20,
  zenGatePollIntervalMs: 400,

  getZenGateHomeDir(): string {
    if (process.env.ZEN_GATE_HOME?.trim()) return process.env.ZEN_GATE_HOME.trim();
    const xdgConfig = process.env.XDG_CONFIG_HOME?.trim() || path.join(os.homedir(), ".config");
    return path.join(xdgConfig, "zen-gate");
  },

  getZenGateDefaultBinPath(): string {
    return path.join(os.homedir(), "bin", "zen-gate");
  },

  getZenGateDownloadCandidates(): GatewayDownloadCandidate[] {
    return [];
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
