import fs from "node:fs";
import path from "node:path";
import type {
  CapabilitiesPlatformAdapter,
  CuaBundleValidationResult,
  ShellSpawnSpec,
} from "./capabilities-adapter.js";

/**
 * Linux Core Capabilities Adapter
 */
export const linuxCapabilitiesPlatformAdapter: CapabilitiesPlatformAdapter = {
  platform: "linux",
  label: "Linux",
  cuaExecutableName: "cua-driver",
  cuaCompanionFiles: [],
  hideChildConsoleWindow: false,
  defaultBrowserHint: {
    zh: "Chrome / Chromium（chrome://extensions）",
    en: "Chrome / Chromium (chrome://extensions)",
  },

  getUserExtensionStableDir(homeDir: string): string {
    return path.join(homeDir, ".local", "share", "tedcub", "extensions", "agentlimb-chrome");
  },

  getAgentLimbFallbackDirs(homeDir: string): string[] {
    return [path.join(homeDir, ".agentlimb")];
  },

  getCuaDriverFallbackCandidates(homeDir: string): string[] {
    return [
      path.join(homeDir, ".local", "bin", "cua-driver"),
      "/usr/local/bin/cua-driver",
    ];
  },

  getCuaMcpArgs(): string[] {
    return ["mcp"];
  },

  validateCuaBundleDir(dir: string): CuaBundleValidationResult {
    const bin = path.join(dir, "cua-driver");
    return fs.existsSync(bin) ? { ok: true, missing: [] } : { ok: false, missing: ["cua-driver"] };
  },

  buildShellSpawnSpec(command: string): ShellSpawnSpec {
    return {
      command: "/bin/sh",
      args: ["-c", command],
      detached: true,
      windowsHide: false,
      extraEnv: {},
    };
  },
};
