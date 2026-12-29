/**
 * Platform-isolated Core Capabilities Packaging & Runtime Adapter Contract (Layer 2C)
 *
 * Single source of truth for cross-platform differences between macOS, Windows, and Linux
 * when locating, validating, and spawning Tedcub's built-in core capabilities:
 *   1. Browser Control (AgentLimb host + unpacked extension sync)
 *   2. Desktop Control (cua-driver native driver + companion binaries/DLLs)
 *   3. Interactive Shell spawn conventions (UTF-8 codepage on Windows vs /bin/sh on POSIX)
 *
 * Core orchestration (`core-capabilities.ts`) stays platform-agnostic and delegates all
 * OS-specific paths, companion-file completeness checks, MCP CLI flags, and child-window
 * hiding flags to `capabilities-adapter-{darwin,win32,linux}.ts`.
 */

import capabilitiesManifestJson from "./capabilities-manifest.json" with { type: "json" };

export type CapabilitiesPlatformId = "darwin" | "win32" | "linux";

export interface CuaBundleValidationResult {
  ok: boolean;
  missing: string[];
}

export interface AppDomRuntimeValidationResult {
  ok: boolean;
  mcpScriptPath: string | null;
  probeBinaryPath: string | null;
  missing: string[];
}

export interface ShellSpawnSpec {
  command: string;
  args: string[];
  detached: boolean;
  windowsHide: boolean;
  extraEnv: Record<string, string>;
}

export interface CapabilitiesPlatformAdapter {
  readonly platform: CapabilitiesPlatformId;
  readonly label: string;
  readonly cuaExecutableName: string;
  readonly cuaCompanionFiles: readonly string[];
  readonly appdomSupported: boolean;
  readonly hideChildConsoleWindow: boolean;
  readonly defaultBrowserHint: {
    zh: string;
    en: string;
  };

  getUserExtensionStableDir(homeDir: string, env?: NodeJS.ProcessEnv): string;
  getAgentLimbFallbackDirs(homeDir: string, env?: NodeJS.ProcessEnv): string[];
  getCuaDriverFallbackCandidates(homeDir: string, env?: NodeJS.ProcessEnv): string[];
  getCuaMcpArgs(): string[];
  validateCuaBundleDir(dir: string): CuaBundleValidationResult;
  getAppDomExtensionDirs(homeDir: string, env?: NodeJS.ProcessEnv): string[];
  validateAppDomRuntimeDir(
    dir: string,
    manifestOverrides?: { mcpEntry?: string; probeBinary?: string },
  ): AppDomRuntimeValidationResult;
  buildShellSpawnSpec(command: string): ShellSpawnSpec;
}

export const CORE_CAPABILITIES_MANIFEST = capabilitiesManifestJson;
