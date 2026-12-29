import fs from "node:fs";
import path from "node:path";
import type {
  AppDomRuntimeValidationResult,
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
 * - External drop-in AppDOM slot: ~/.appdom-driver or ~/Library/Application Support/Tedcub/extensions/appdom-driver
 * - Shell spawn: `/bin/sh -c <command>` (native UTF-8)
 */
export const darwinCapabilitiesPlatformAdapter: CapabilitiesPlatformAdapter = {
  platform: "darwin",
  label: "macOS",
  cuaExecutableName: "cua-driver",
  cuaCompanionFiles: [],
  appdomSupported: true,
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

  getAppDomExtensionDirs(homeDir: string, env?: NodeJS.ProcessEnv): string[] {
    const custom = env?.TEDCUB_APPDOM_DIR?.trim();
    const candidates = [
      custom || "",
      path.join(homeDir, ".appdom-driver"),
      path.join(
        homeDir,
        "Library",
        "Application Support",
        "Tedcub",
        "extensions",
        "appdom-driver",
      ),
    ].filter(Boolean);
    return Array.from(new Set(candidates));
  },

  validateAppDomRuntimeDir(
    dir: string,
    manifestOverrides?: { mcpEntry?: string; probeBinary?: string },
  ): AppDomRuntimeValidationResult {
    const mcpCandidates = manifestOverrides?.mcpEntry
      ? [path.join(dir, manifestOverrides.mcpEntry)]
      : [
          path.join(dir, "runtime", "src", "mcp-server.mjs"),
          path.join(dir, "src", "mcp-server.mjs"),
        ];
    const probeCandidates = manifestOverrides?.probeBinary
      ? [path.join(dir, manifestOverrides.probeBinary)]
      : [
          path.join(dir, "runtime", "native", "macos", ".build", "appdom-probe"),
          path.join(dir, "native", "macos", ".build", "appdom-probe"),
          path.join(dir, "bin", "appdom-probe"),
        ];

    const mcpScriptPath = mcpCandidates.find((p) => fs.existsSync(p)) || null;
    const probeBinaryPath = probeCandidates.find((p) => fs.existsSync(p)) || null;
    const missing: string[] = [];
    if (!mcpScriptPath) missing.push("mcp-server.mjs");
    if (!probeBinaryPath) missing.push("appdom-probe");
    return {
      ok: missing.length === 0,
      mcpScriptPath,
      probeBinaryPath,
      missing,
    };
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
