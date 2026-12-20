import {
  DARWIN_ZENGATE_CANDIDATES,
  darwinGatewayPlatformAdapter,
} from "./gateway-adapter-darwin.js";
import { linuxGatewayPlatformAdapter } from "./gateway-adapter-linux.js";
import {
  WIN32_ZENGATE_CANDIDATES,
  isWindowsVcRuntimePresent,
  win32GatewayPlatformAdapter,
} from "./gateway-adapter-win32.js";
import type {
  GatewayDownloadCandidate,
  GatewayPlatformAdapter,
  GatewayPlatformId,
} from "./gateway-adapter.js";

export * from "./gateway-adapter.js";
export {
  DARWIN_ZENGATE_CANDIDATES,
  darwinGatewayPlatformAdapter,
  WIN32_ZENGATE_CANDIDATES,
  isWindowsVcRuntimePresent,
  win32GatewayPlatformAdapter,
  linuxGatewayPlatformAdapter,
};

export const ALL_GATEWAY_PLATFORM_ADAPTERS: Record<GatewayPlatformId, GatewayPlatformAdapter> = {
  darwin: darwinGatewayPlatformAdapter,
  win32: win32GatewayPlatformAdapter,
  linux: linuxGatewayPlatformAdapter,
};

export const ZENGATE_DOWNLOAD_CANDIDATES: Record<"win32" | "darwin", GatewayDownloadCandidate[]> = {
  win32: WIN32_ZENGATE_CANDIDATES,
  darwin: DARWIN_ZENGATE_CANDIDATES,
};

/**
 * Returns the platform-isolated gateway adapter for the given OS (defaults to `process.platform`).
 */
export function getGatewayPlatformAdapter(
  platform: NodeJS.Platform = process.platform,
): GatewayPlatformAdapter {
  if (platform === "win32") return win32GatewayPlatformAdapter;
  if (platform === "darwin") return darwinGatewayPlatformAdapter;
  return linuxGatewayPlatformAdapter;
}
