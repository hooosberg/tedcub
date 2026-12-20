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
import { darwinCapabilitiesPlatformAdapter } from "./capabilities-adapter-darwin.js";
import { linuxCapabilitiesPlatformAdapter } from "./capabilities-adapter-linux.js";
import { win32CapabilitiesPlatformAdapter } from "./capabilities-adapter-win32.js";
import type {
  CapabilitiesPlatformAdapter,
  CapabilitiesPlatformId,
} from "./capabilities-adapter.js";

export * from "./gateway-adapter.js";
export * from "./capabilities-adapter.js";
export {
  DARWIN_ZENGATE_CANDIDATES,
  darwinGatewayPlatformAdapter,
  WIN32_ZENGATE_CANDIDATES,
  isWindowsVcRuntimePresent,
  win32GatewayPlatformAdapter,
  linuxGatewayPlatformAdapter,
  darwinCapabilitiesPlatformAdapter,
  win32CapabilitiesPlatformAdapter,
  linuxCapabilitiesPlatformAdapter,
};

export const ALL_GATEWAY_PLATFORM_ADAPTERS: Record<GatewayPlatformId, GatewayPlatformAdapter> = {
  darwin: darwinGatewayPlatformAdapter,
  win32: win32GatewayPlatformAdapter,
  linux: linuxGatewayPlatformAdapter,
};

export const ALL_CAPABILITIES_PLATFORM_ADAPTERS: Record<
  CapabilitiesPlatformId,
  CapabilitiesPlatformAdapter
> = {
  darwin: darwinCapabilitiesPlatformAdapter,
  win32: win32CapabilitiesPlatformAdapter,
  linux: linuxCapabilitiesPlatformAdapter,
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

/**
 * Returns the platform-isolated core capabilities & shell adapter for the given OS
 * (defaults to `process.platform`).
 */
export function getCapabilitiesPlatformAdapter(
  platform: NodeJS.Platform = process.platform,
): CapabilitiesPlatformAdapter {
  if (platform === "win32") return win32CapabilitiesPlatformAdapter;
  if (platform === "darwin") return darwinCapabilitiesPlatformAdapter;
  return linuxCapabilitiesPlatformAdapter;
}
