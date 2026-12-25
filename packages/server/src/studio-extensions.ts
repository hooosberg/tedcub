import type { StudioExtensionRuntime } from "@chat-sop/harness-pi";

/**
 * Default mainline Tedcub extension registry (empty).
 * Downstream studios (e.g. Tedcub Robot) mount their extensions by replacing only this single
 * hook file during core sync, keeping all mainline server files byte-for-byte identical.
 */
export function createStudioExtensions(): StudioExtensionRuntime[] {
  return [];
}
