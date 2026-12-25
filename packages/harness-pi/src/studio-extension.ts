import type { McpToolDefinition } from "./mcp-bridge.js";
import type { RuntimeHost } from "./host-tools.js";

export interface StudioOpenPaneEvent {
  pluginId: string;
  reason?: string;
}

export interface StudioCapabilityEntry {
  id: string;
  name: string;
  nameZh?: string;
  kind?: string;
  enabled: boolean;
  available?: boolean;
  summary?: string;
  summaryZh?: string;
  configPath?: string;
}

export interface StudioServerRouteContext {
  // Hono app instance (typed loosely so harness-pi never depends on hono)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  app: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  engine: any;
  prototypeRoot: string;
  serverStartedAtMs: number;
  isDevPrototype: boolean;
  coreShellSupervised: boolean;
  coreRestartExitCode: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  isLocalDesktopRequest: (c: any) => boolean;
  getActiveTurnCount: () => number;
  isBackendCodeStale: () => boolean;
  runServerPrebuild: () => Promise<{ ok: boolean; output: string }>;
  requestGracefulShutdown: (reason: string, exitCode: number) => void;
}

/**
 * Thin, opt-in extension runtime contract for downstream Tedcub studios
 * (e.g. Tedcub Robot, Tedcub LAN, or custom domain workbenches).
 *
 * Mainline Tedcub ships with an empty extension list (`[]`) so everyday behavior
 * and token budgets stay 100% unchanged.
 */
export interface StudioExtensionRuntime {
  readonly id: string;
  readonly name?: string;
  isEnabled(): boolean;
  /** Dynamic MCP tools exposed through the unified Tedcub tool surface (both CLI MCP & API Pi runtime). */
  getMcpTools?(): McpToolDefinition[];
  /** Handle a tool call from the unified tool surface; return null if this extension does not own `name`. */
  handleMcpToolCall?(
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ ok: boolean; text: string } | null>;
  /** Optional turn-level system prompt hint (e.g. spatial reasoning guide when an embodied model is active). */
  buildTurnSystemHint?(ctx: { llmMode: string }): string | null;
  /** Subscribe to right-pane reveal events emitted when a tool wants the UI to focus its tab. */
  subscribeOpenPane?(cb: (ev: StudioOpenPaneEvent) => void): () => void;
  /** Optional read-only capability rows shown in Architecture / Capabilities Inspector. */
  getCapabilityEntries?(): StudioCapabilityEntry[];
  /** Mount extension-specific HTTP routes (e.g. /api/plugins/<id>/*) on the Hono server. */
  registerServerRoutes?(ctx: StudioServerRouteContext): void;
  /** Optionally provide an enhanced RuntimeHost (e.g. dual-engine supervisor self-restart). */
  createCustomRuntimeHost?(ctx: StudioServerRouteContext): RuntimeHost | null;
  /** Cleanup hook invoked on graceful shutdown. */
  disposeSync?(): void;
}
