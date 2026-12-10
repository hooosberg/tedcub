export type ExternalCliPluginId =
  | "gemini-cli"
  | "claude-cli"
  | "codex-cli"
  | "opencode-cli";

export type ProviderPluginId =
  | ExternalCliPluginId
  | "zengate"
  | "openai-compatible"
  | "demo";

export function isExternalCliMode(mode: string | undefined | null): mode is ExternalCliPluginId {
  return (
    mode === "gemini-cli" ||
    mode === "claude-cli" ||
    mode === "codex-cli" ||
    mode === "opencode-cli"
  );
}

/**
 * Architectural boundary between two fundamentally different provider classes:
 * - "model-api": Pure LLM API feeding Tedcub's own Pi-derived Harness (tools/MCP/Skills owned 100% by Tedcub).
 * - "external-agent": External CLI/IDE agent runtime (Antigravity `agy` ACP, Claude Code `claude`,
 *   OpenAI `codex`, OpenCode `opencode`) bridged into Tedcub's segmented memory and authorization layer.
 */
export type ProviderPluginKind = "model-api" | "external-agent";

export type ProviderUsageSemantics = "per-step" | "turn-cumulative";

export interface ProviderPluginCapabilities {
  streamingThought: boolean;
  permissionBridge: boolean;
  ownsHarnessTools: boolean;
  supportsCustomBaseUrl: boolean;
  supportsApiKey: boolean;
  /**
   * Declares whether the provider's reported usage tokens represent a single LLM step's live
   * context window ("per-step", e.g. direct Model APIs) or a cumulative multi-tool sum across
   * an entire agent turn ("turn-cumulative", e.g. external black-box CLIs).
   */
  usageSemantics: ProviderUsageSemantics;
}

export interface ProviderPluginDescriptor {
  id: ProviderPluginId;
  name: string;
  nameZh?: string;
  shortName: string;
  shortNameZh?: string;
  kind: ProviderPluginKind;
  description: string;
  descriptionZh?: string;
  defaultModel: string;
  presetModels?: string[];
  capabilities: ProviderPluginCapabilities;
  requiresBinary?: string;
}
