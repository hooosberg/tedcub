import fs from "node:fs";
import path from "node:path";
import type {
  CapabilitiesPlatformAdapter,
  CuaBundleValidationResult,
  ShellSpawnSpec,
} from "./capabilities-adapter.js";

/**
 * macOS (darwin) Core Capabilities Adapter
 *
 * Preserves the exact macOS mainline behavior:
 * - Extension stable dir: ~/Library/Application Support/Tedcub/extensions/agentlimb-chrome
 * - cua-driver: single Universal Mach-O binary spawned with `--direct --embedded --host-bundle-id`
 * - Fallback discovery: CuaDriver.app, ~/.local/bin, /usr/local/bin, /opt/homebrew/bin
 * - Shell spawn: `/bin/sh -c <command>` (native UTF-8)
 */
export const darwinCapabilitiesPlatformAdapter: CapabilitiesPlatformAdapter = {
  platform: "darwin",
  label: "macOS",
  cuaExecutableName: "cua-driver",
  cuaCompanionFiles: [],
  hideChildConsoleWindow: false,
  defaultBrowserHint: {
    zh: "Chrome（chrome://extensions）",
    en: "Chrome (chrome://extensions)",
  },

  getUserExtensionStableDir(homeDir: string): string {
    return path.join(
      homeDir,
      "Library",
      "Application Support",
      "Tedcub",
      "extensions",
      "agentlimb-chrome",
    );
  },

  getAgentLimbFallbackDirs(homeDir: string): string[] {
    return [path.join(homeDir, ".agentlimb")];
  },

  getCuaDriverFallbackCandidates(homeDir: string): string[] {
    return [
      "/Applications/CuaDriver.app/Contents/MacOS/cua-driver",
      path.join(homeDir, ".local", "bin", "cua-driver"),
      "/usr/local/bin/cua-driver",
      "/opt/homebrew/bin/cua-driver",
    ];
  },

  getCuaMcpArgs(): string[] {
    return ["mcp", "--direct", "--embedded", "--host-bundle-id", "com.hooosberg.tedcub"];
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
