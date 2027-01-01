import fs from "node:fs";
import path from "node:path";
import {
  CORE_CAPABILITIES_MANIFEST,
  type AppDomRuntimeValidationResult,
  type CapabilitiesPlatformAdapter,
  type CuaBundleValidationResult,
  type ShellSpawnSpec,
} from "./capabilities-adapter.js";

const WIN32_CUA_COMPANION_FILES: readonly string[] =
  CORE_CAPABILITIES_MANIFEST.cuaDriver.artifacts.win32.companionFiles;

/**
 * Windows (win32) Core Capabilities & Shell Runtime Adapter
 *
 * Isolates all Windows-specific packaging, discovery, and runtime quirks so
 * core orchestration and macOS mainline stay completely untouched:
 * - Extension stable dir: %APPDATA%\Tedcub\extensions\agentlimb-chrome
 * - AgentLimb fallback: %USERPROFILE%\.agentlimb (matches `node bin/agentlimb.mjs install`)
 * - cua-driver bundle completeness: requires `cua-driver.exe` + companion runtime files
 *   (`cua-driver-uia.exe`, `cua-cursor-theme.exe`, `cua_driver_sdk.dll`)
 * - cua-driver fallback discovery: %LOCALAPPDATA%\cua-driver, %LOCALAPPDATA%\Programs\cua-driver,
 *   %USERPROFILE%\.local\bin, and %PATH% entries
 * - Child stdio MCP processes always spawn with `windowsHide: true` (no console window flash)
 * - Shell execution switches cmd.exe to UTF-8 codepage (`chcp 65001>nul`) and sets
 *   `PYTHONUTF8=1` / `PYTHONIOENCODING=utf-8` so Chinese paths & output never garble as GBK
 */
export const win32CapabilitiesPlatformAdapter: CapabilitiesPlatformAdapter = {
  platform: "win32",
  label: "Windows",
  cuaExecutableName: "cua-driver.exe",
  cuaCompanionFiles: WIN32_CUA_COMPANION_FILES,
  appdomSupported: true,
  hideChildConsoleWindow: true,
  defaultBrowserHint: {
    zh: "Microsoft Edge（edge://extensions）或 Chrome（chrome://extensions）",
    en: "Microsoft Edge (edge://extensions) or Chrome (chrome://extensions)",
  },

  getUserExtensionStableDir(homeDir: string, env: NodeJS.ProcessEnv = process.env): string {
    const appData = env.APPDATA?.trim() || path.join(homeDir, "AppData", "Roaming");
    return path.join(appData, "Tedcub", "extensions", "agentlimb-chrome");
  },

  getAgentLimbFallbackDirs(homeDir: string): string[] {
    return [path.join(homeDir, ".agentlimb")];
  },

  getCuaDriverFallbackCandidates(homeDir: string, env: NodeJS.ProcessEnv = process.env): string[] {
    const localAppData = env.LOCALAPPDATA?.trim() || path.join(homeDir, "AppData", "Local");
    const candidates = [
      path.join(localAppData, "cua-driver", "cua-driver.exe"),
      path.join(localAppData, "Programs", "cua-driver", "cua-driver.exe"),
      path.join(homeDir, ".local", "bin", "cua-driver.exe"),
    ];
    const rawPath = env.PATH || env.Path || "";
    if (rawPath) {
      for (const entry of rawPath.split(";")) {
        const trimmed = entry.trim().replace(/^"|"$/g, "");
        if (!trimmed) continue;
        candidates.push(path.join(trimmed, "cua-driver.exe"));
      }
    }
    return Array.from(new Set(candidates));
  },

  getCuaMcpArgs(): string[] {
    return ["mcp"];
  },

  validateCuaBundleDir(dir: string): CuaBundleValidationResult {
    const required = ["cua-driver.exe", ...WIN32_CUA_COMPANION_FILES];
    const missing = required.filter((name) => !fs.existsSync(path.join(dir, name)));
    return { ok: missing.length === 0, missing };
  },

  getAppDomExtensionDirs(homeDir: string, env: NodeJS.ProcessEnv = process.env): string[] {
    const custom = env.TEDCUB_APPDOM_DIR?.trim();
    const localAppData = env.LOCALAPPDATA?.trim() || path.join(homeDir, "AppData", "Local");
    const candidates = [
      custom || "",
      path.join(homeDir, ".appdom-driver"),
      path.join(localAppData, "Tedcub", "extensions", "appdom-driver"),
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
          path.join(dir, "runtime", "native", "win32", "bin", "appdom-probe.exe"),
          path.join(dir, "native", "win32", "bin", "appdom-probe.exe"),
          path.join(dir, "bin", "appdom-probe.exe"),
        ];
    const mcpScriptPath = mcpCandidates.find((p) => fs.existsSync(p)) || null;
    const probeBinaryPath = probeCandidates.find((p) => fs.existsSync(p)) || null;
    const missing: string[] = [];
    if (!mcpScriptPath) missing.push("mcp-server.mjs");
    if (!probeBinaryPath) missing.push("appdom-probe.exe");
    return {
      ok: missing.length === 0,
      mcpScriptPath,
      probeBinaryPath,
      missing,
    };
  },

  buildShellSpawnSpec(command: string): ShellSpawnSpec {
    const trimmed = command.trimStart();
    const alreadySetsCodePage = /^chcp\s+65001\b/i.test(trimmed);
    const wrappedCommand = alreadySetsCodePage ? command : `chcp 65001>nul & ${command}`;
    return {
      command: "cmd.exe",
      args: ["/d", "/s", "/c", wrappedCommand],
      detached: false,
      windowsHide: true,
      extraEnv: {
        PYTHONUTF8: "1",
        PYTHONIOENCODING: "utf-8",
      },
    };
  },
};
