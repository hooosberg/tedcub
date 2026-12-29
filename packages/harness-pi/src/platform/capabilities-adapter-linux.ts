import fs from "node:fs";
import path from "node:path";
import type {
  AppDomRuntimeValidationResult,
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
  appdomSupported: false,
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

  getAppDomExtensionDirs(homeDir: string, env?: NodeJS.ProcessEnv): string[] {
    const custom = env?.TEDCUB_APPDOM_DIR?.trim();
    const candidates = [
      custom || "",
      path.join(homeDir, ".appdom-driver"),
      path.join(homeDir, ".local", "share", "tedcub", "extensions", "appdom-driver"),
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
      : [path.join(dir, "bin", "appdom-probe")];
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
