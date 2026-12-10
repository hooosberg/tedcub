import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import { Agent } from "@mariozechner/pi-agent-core";
import type { AssistantMessage, Message, Model } from "@mariozechner/pi-ai";
import {
  buildPersonaInitInstruction,
  classifyBottleneck,
  detectSingleFileFastPath,
  extractAndStripPersonaInit,
  isScratchScriptPath,
  parsePersonaInitPayload,
  PersonaInitStreamFilter,
  resolveTurnLocale,
  type AppLocale,
  type ChatAttachment,
  type ChatMessage,
  type ExecutionStep,
  type InteractivePromptPayload,
  type Persona,
  type RolloverEvent,
  type SopActivationSummary,
  type SopKernel,
  type TaskPlanStep,
  type ToolTraceEvent,
  type TurnTrace,
  type VirtualRoom,
} from "@chat-sop/sop-kernel";
import {
  HarnessAuthManager,
  type AuthorizationResult,
  type PendingApprovalRequest,
  type ToolCapability,
} from "@chat-sop/harness-auth";
import {
  createDefaultProviderRegistry,
  type ProviderPluginDescriptor,
  type ProviderPluginRegistry,
} from "@chat-sop/provider-plugins";
import {
  buildBuiltinSkillsCatalogPrompt,
  createDefaultTurnContextRegistry,
  type TurnContextPluginRegistry,
} from "./context-plugins/index.js";
import { resolveBuiltinSkillsDir } from "./capabilities.js";
import { createDemoStreamFn } from "./demo-stream.js";
import {
  AGY_CLI_PRESET_MODELS,
  disposeAgyAcpDaemonForRoom,
  disposeAgyAcpDaemons,
  resolveTurnTimeouts,
  runAgyCliTurn,
  type AcpMcpServerConfig,
  type AgyCliRunOptions,
  type RawAgyToolCallEvent,
} from "./gemini-cli.js";
import {
  detectInstalledExternalClis,
  runExternalCliTurn,
  type GenericExternalCliProvider,
} from "./external-cli.js";
import {
  isExternalCliMode,
  type ProviderPluginId,
} from "@chat-sop/provider-plugins";
import {
  processGuard,
  type ReconcileWhitelistResult,
  type WhitelistRoomEntry,
} from "./process-guard.js";
import {
  formatInteractivePromptFallbackText,
  interactivePromptSignature,
  isInteractivePromptToolName,
} from "./interactive-prompt-parser.js";
import {
  finalizePlanOnTurnComplete,
  isPlanToolName,
  planSignature,
} from "./plan-parser.js";
import {
  ConversationSummaryService,
  type EnhancedSummaryBaton,
  type GenerateSummaryOptions,
} from "./summary.js";
import { createNativeSopTools, resolveToolProfile } from "./tools.js";
import { ensureZenGateRunning, type ZenGateModelInfo } from "./zengate.js";

export type EngineMode = ProviderPluginId;
export type ApiProtocol = "anthropic-messages" | "openai-completions";

export interface LlmRuntimeConfig {
  mode: EngineMode;
  apiProtocol: ApiProtocol;
  baseUrl: string;
  apiKey: string;
  model: string;
  zenGateRunning?: boolean;
  availableModels?: ZenGateModelInfo[];
}

export type StreamTurnEvent =
  | { type: "room_created"; room: VirtualRoom }
  | { type: "speaker_resolved"; persona: Persona; room: VirtualRoom }
  | { type: "persona_initialized"; persona: Persona; room: VirtualRoom }
  | { type: "status"; text: string }
  | { type: "step_upsert"; step: ExecutionStep }
  | { type: "plan_update"; steps: TaskPlanStep[] }
  | { type: "interactive_prompt"; prompt: InteractivePromptPayload }
  | { type: "delta"; text: string }
  | { type: "tool_start"; toolName: string; detail?: string }
  | { type: "tool_end"; toolName: string; status: "allowed" | "blocked" | "error"; durationMs: number }
  | { type: "permission_request"; request: PendingApprovalRequest }
  | {
      type: "permission_resolved";
      requestId: string;
      roomId?: string;
      allowed: boolean;
      decision: AuthorizationResult["decision"];
      reason: string;
    }
  | {
      type: "aborted";
      roomId: string;
      partialSaved: boolean;
      userMessage?: ChatMessage;
      assistantMessage?: ChatMessage;
      restoredUserText?: string;
      restoredAttachments?: ChatAttachment[];
      room?: VirtualRoom;
    }
  | { type: "done"; result: SendMessageResult };

export type GroupReviewStreamEvent =
  | {
      type: "review_started";
      reviewId: string;
      topicMessage: ChatMessage;
      members: Array<{ personaId: string; name: string; avatar: string; role: string }>;
      sopActivation?: SopActivationSummary;
    }
  | {
      type: "review_member_start";
      reviewId: string;
      personaId: string;
      personaName: string;
      personaAvatar: string;
      personaRole: string;
    }
  | {
      type: "review_member_delta";
      reviewId: string;
      personaId: string;
      text: string;
    }
  | {
      type: "review_member_done";
      reviewId: string;
      personaId: string;
      message: ChatMessage;
      durationMs: number;
      error?: string;
    }
  | {
      type: "review_aborted";
      reviewId: string;
      room: VirtualRoom;
      topicMessage: ChatMessage;
      opinions: ChatMessage[];
    }
  | {
      type: "review_done";
      reviewId: string;
      room: VirtualRoom;
      topicMessage: ChatMessage;
      opinions: ChatMessage[];
    };

export interface GroupReviewResult {
  reviewId: string;
  room: VirtualRoom;
  topicMessage: ChatMessage;
  opinions: ChatMessage[];
  sopActivation?: SopActivationSummary;
  aborted?: boolean;
}

export interface SendMessageResult {
  userMessage: ChatMessage;
  assistantMessage: ChatMessage;
  rollover: RolloverEvent;
  room: VirtualRoom;
  toolAudit: Array<{ name: string; status: "allowed" | "blocked"; summary: string }>;
  steps: ExecutionStep[];
  plan?: TaskPlanStep[];
  interactivePrompt?: InteractivePromptPayload;
  sopActivation?: SopActivationSummary;
  engineMode: EngineMode;
  trace: TurnTrace;
  aborted?: boolean;
  timedOut?: boolean;
  timeoutReason?: "idle" | "tool_idle" | "max_wall_clock";
  error?: string;
}

function toPiHistory(
  windowMessages: ChatMessage[],
  currentUserMsgId: string,
  apiProtocol: ApiProtocol,
  resolveUploadPath?: (storageName: string) => string | null,
): Message[] {
  const history: Message[] = [];
  for (const msg of windowMessages) {
    if (msg.id === currentUserMsgId) continue;
    if (msg.role === "user") {
      history.push({
        role: "user",
        content: buildPromptTextWithAttachments(msg.content, msg.attachments, resolveUploadPath),
        timestamp: Date.parse(msg.createdAt) || Date.now(),
      });
    } else if (msg.role === "assistant") {
      history.push({
        role: "assistant",
        content: [{ type: "text", text: msg.content }],
        api: apiProtocol,
        provider: apiProtocol === "anthropic-messages" ? "anthropic" : "openai",
        model: "history",
        usage: {
          input: 0,
          output: 0,
          cacheRead: 0,
          cacheWrite: 0,
          totalTokens: 0,
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
        },
        stopReason: "stop",
        timestamp: Date.parse(msg.createdAt) || Date.now(),
      });
    }
  }
  return history;
}

function buildPiModel(config: LlmRuntimeConfig): Model<any> {
  if (config.apiProtocol === "anthropic-messages") {
    return {
      id: config.model || "scaledown/toolcall:free",
      name: config.model || "scaledown/toolcall:free",
      api: "anthropic-messages",
      provider: "anthropic",
      baseUrl: config.baseUrl.replace(/\/v1\/?$/, "") || "http://127.0.0.1:8787",
      reasoning: false,
      input: ["text"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: 200000,
      maxTokens: 4096,
    };
  }
  return {
    id: config.model || "gpt-4o-mini",
    name: config.model || "gpt-4o-mini",
    api: "openai-completions",
    provider: "openai",
    baseUrl: config.baseUrl || "https://api.openai.com/v1",
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 128000,
    maxTokens: 4096,
  };
}

function buildPromptTextWithAttachments(
  userText: string,
  attachments?: ChatAttachment[],
  resolveUploadPath?: (storageName: string) => string | null,
): string {
  if (!attachments || attachments.length === 0) return userText;
  const blocks = attachments.map((a) => {
    const localPath =
      (typeof a.localPath === "string" && a.localPath.trim() ? a.localPath.trim() : null) ||
      (a.storageName && resolveUploadPath ? resolveUploadPath(a.storageName) : null);
    const pathHint = localPath ? ` · 本地路径: ${localPath}` : "";
    if (a.kind === "folder") {
      return `[文件夹路径: ${a.name}${pathHint}]`;
    }
    const kbPart = a.size > 0 ? `, ${Math.max(1, Math.round(a.size / 1024))}KB` : "";
    if (a.kind === "image") {
      return `[图片附件: ${a.name} (${a.mimeType}${kbPart}${pathHint})]`;
    }
    const excerpt = a.textExcerpt?.trim()
      ? `\n--- 文件内容摘录 (${a.name}) ---\n${a.textExcerpt.trim().slice(0, 3000)}\n--- 结束 ---`
      : "";
    return `[文件附件: ${a.name} (${a.mimeType || "file"}${kbPart}${pathHint})]${excerpt}`;
  });
  return [userText, "", ...blocks].filter(Boolean).join("\n");
}

function expandPathForAuth(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (trimmed === "~") return os.homedir();
  if (trimmed.startsWith("~/")) return path.resolve(os.homedir(), trimmed.slice(2));
  return path.resolve(trimmed);
}

function resolvePiToolCapabilityAndPaths(
  toolName: string,
  args: Record<string, unknown>,
): { capability: ToolCapability; targetPaths?: string[] } {
  const rawPath = typeof args.path === "string" && args.path.trim() ? expandPathForAuth(args.path) : undefined;
  if (toolName === "run_channel_action" || toolName === "execute_channel_action") {
    return { capability: "web" };
  }
  if (
    toolName === "write_file" ||
    toolName === "edit_file" ||
    toolName === "append_trail" ||
    toolName === "sop_backprop"
  ) {
    return { capability: "edit", targetPaths: rawPath ? [rawPath] : undefined };
  }
  if (toolName === "read_file" || toolName === "list_dir") {
    return { capability: "read", targetPaths: rawPath ? [rawPath] : undefined };
  }
  return { capability: "read" };
}

export class ChatSopEngine {
  private llmConfig: LlmRuntimeConfig;
  private activeControllers = new Map<string, AbortController>();
  private abortOptionsByRoom = new Map<string, { reason?: string; keepUserMessage?: boolean }>();
  private steerCheckpointsByRoom = new Map<string, { timestamp: number; summary: string }>();
  private summaryService = new ConversationSummaryService();
  private localMcpEndpoint: { url: string; authToken?: string } | null = null;
  public readonly authManager: HarnessAuthManager;
  public readonly providerRegistry: ProviderPluginRegistry;
  public readonly contextPlugins: TurnContextPluginRegistry;

  constructor(
    public readonly kernel: SopKernel,
    initialLlmConfig: Partial<LlmRuntimeConfig>,
    deps?: {
      authManager?: HarnessAuthManager;
      providerRegistry?: ProviderPluginRegistry;
      contextPlugins?: TurnContextPluginRegistry;
    },
  ) {
    const isLoopbackUrl = (url?: string) =>
      Boolean(url && /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(\/|$)/i.test(url.trim()));
    const normalizedBaseUrl = (initialLlmConfig.baseUrl || "").trim();
    const resolvedApiKey =
      (initialLlmConfig.apiKey || "").trim() ||
      (isLoopbackUrl(normalizedBaseUrl) ? "local-no-key" : "");
    const hasCustom = Boolean(normalizedBaseUrl && resolvedApiKey);
    const resolvedMode = initialLlmConfig.mode || (hasCustom ? "openai-compatible" : "demo");
    this.llmConfig = {
      mode: resolvedMode,
      apiProtocol:
        initialLlmConfig.apiProtocol ||
        (resolvedMode === "openai-compatible" ? "openai-completions" : "anthropic-messages"),
      baseUrl: normalizedBaseUrl,
      apiKey: resolvedApiKey,
      model: initialLlmConfig.model || "scaledown/toolcall:free",
      zenGateRunning: false,
      availableModels: [],
    };
    const sopHubDir = kernel.getConfig().sopHubDir;
    const builtinSkillsDir = resolveBuiltinSkillsDir();
    this.authManager =
      deps?.authManager ||
      new HarnessAuthManager({
        dataDir: kernel.getConfig().dataDir,
        defaultAllowedDirectories: sopHubDir ? [sopHubDir] : [],
        readOnlyAllowedDirectories: builtinSkillsDir ? [builtinSkillsDir] : [],
      });
    this.providerRegistry = deps?.providerRegistry || createDefaultProviderRegistry();
    this.contextPlugins = deps?.contextPlugins || createDefaultTurnContextRegistry();
  }

  setLocalMcpEndpoint(endpoint: { url: string; authToken?: string } | null): void {
    this.localMcpEndpoint = endpoint;
  }

  getLocalMcpEndpoint(): { url: string; authToken?: string } | null {
    return this.localMcpEndpoint;
  }

  private buildAcpMcpServers(roomId: string, personaId?: string): AcpMcpServerConfig[] {
    if (!this.localMcpEndpoint?.url) return [];
    const headers: Array<{ name: string; value: string }> = [
      { name: "X-Tedcub-Room-Id", value: roomId },
    ];
    if (personaId) {
      headers.push({ name: "X-Tedcub-Persona-Id", value: personaId });
    }
    if (this.localMcpEndpoint.authToken) {
      headers.push({
        name: "Authorization",
        value: `Bearer ${this.localMcpEndpoint.authToken}`,
      });
    }
    return [
      {
        type: "http",
        name: "tedcub-memory",
        url: this.localMcpEndpoint.url,
        headers,
      },
    ];
  }

  listProviderPlugins(): Array<ProviderPluginDescriptor & { active: boolean }> {
    return this.providerRegistry.list().map((p) => ({
      ...p,
      active: p.id === this.llmConfig.mode,
    }));
  }

  async connectZenGate(preferredModel?: string): Promise<boolean> {
    const info = await ensureZenGateRunning();
    this.llmConfig.zenGateRunning = info.running;
    this.llmConfig.availableModels = info.models;

    if (info.running && info.apiKey) {
      this.llmConfig.mode = "zengate";
      this.llmConfig.apiProtocol = "anthropic-messages";
      this.llmConfig.baseUrl = info.baseUrl;
      this.llmConfig.apiKey = info.apiKey;
      if (
        preferredModel &&
        (info.models.length === 0 || info.models.some((m) => m.id === preferredModel))
      ) {
        this.llmConfig.model = preferredModel;
      } else {
        this.llmConfig.model = info.defaultModel || "scaledown/toolcall:free";
      }
      return true;
    }
    return false;
  }

  getLlmPublicConfig() {
    return {
      mode: this.llmConfig.mode,
      apiProtocol: this.llmConfig.apiProtocol,
      baseUrl: this.llmConfig.baseUrl,
      model: this.llmConfig.model,
      hasApiKey: Boolean(this.llmConfig.apiKey),
      zenGateRunning: Boolean(this.llmConfig.zenGateRunning),
      availableModels: this.llmConfig.availableModels || [],
      geminiCliModels: AGY_CLI_PRESET_MODELS,
    };
  }

  async updateLlmConfig(
    patch: Partial<LlmRuntimeConfig>,
  ): Promise<{ applied: boolean; warning?: string }> {
    const isLoopbackUrl = (url?: string) =>
      Boolean(url && /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(\/|$)/i.test(url.trim()));

    if (patch.mode === "zengate") {
      const ok = await this.connectZenGate(patch.model || this.llmConfig.model);
      if (ok) return { applied: true };
      this.llmConfig.mode = "demo";
      return {
        applied: false,
        warning:
          "ZenGate local gateway is not running. Start ZenGate first, or configure local Ollama (http://127.0.0.1:11434/v1) / an OpenAI-compatible API.",
      };
    }

    if (patch.mode === "gemini-cli") {
      this.llmConfig.mode = "gemini-cli";
      this.llmConfig.model = patch.model?.trim() || "gemini-4-hydrogen-high";
      return { applied: true };
    }

    if (
      patch.mode === "claude-cli" ||
      patch.mode === "codex-cli" ||
      patch.mode === "opencode-cli"
    ) {
      const defaults: Record<GenericExternalCliProvider, string> = {
        "claude-cli": "claude-sonnet-4-5",
        "codex-cli": "gpt-5.3-codex",
        "opencode-cli": "default",
      };
      this.llmConfig.mode = patch.mode;
      this.llmConfig.model = patch.model?.trim() || defaults[patch.mode];
      return { applied: true };
    }

    const nextBaseUrl =
      patch.baseUrl !== undefined ? patch.baseUrl.trim() : this.llmConfig.baseUrl;
    let nextApiKey =
      patch.apiKey !== undefined ? patch.apiKey.trim() : this.llmConfig.apiKey;
    if (patch.mode === "openai-compatible" && !nextApiKey && isLoopbackUrl(nextBaseUrl)) {
      nextApiKey = "local-no-key";
    }

    this.llmConfig = {
      ...this.llmConfig,
      ...patch,
      baseUrl: nextBaseUrl,
      apiKey: nextApiKey,
    };
    if (patch.mode === "openai-compatible") {
      this.llmConfig.apiProtocol = "openai-completions";
    }
    if (
      (this.llmConfig.mode === "openai-compatible" || this.llmConfig.mode === "zengate") &&
      (!this.llmConfig.baseUrl || !this.llmConfig.apiKey)
    ) {
      this.llmConfig.mode = "demo";
      return {
        applied: false,
        warning:
          "Both baseUrl and apiKey are required for remote OpenAI-compatible endpoints (local loopback endpoints such as Ollama on 127.0.0.1/localhost do not require an apiKey).",
      };
    }
    return { applied: true };
  }

  /**
   * Generates an enhanced overall summary + plain-text handoff baton for a direct chat or group.
   * For groups, supports `room_only` (main group screen) or `group_with_members` (main group + selected members' direct chats).
   */
  async generateSummaryBaton(
    roomId: string,
    options?: GenerateSummaryOptions,
  ): Promise<EnhancedSummaryBaton> {
    return await this.summaryService.generate(this.kernel, roomId, this.llmConfig, options);
  }

  /**
   * When a segment rollover has just triggered and `autoRolloverBaton` is enabled:
   * 1. Synchronously pins a deterministic zero-latency Structured Baton (< 5ms) so the turn returns
   *    immediately with zero blocking and next-turn context already has all hard path/constraint anchors.
   * 2. Optionally launches background non-blocking LLM refinement (for non-demo modes) that upgrades
   *    the pinned baton in place if it finishes before the next cold-start turn.
   */
  async attachRolloverBatonIfEnabled(
    roomId: string,
    rollover: RolloverEvent,
    signal?: AbortSignal,
    options?: { awaitLlm?: boolean },
  ): Promise<RolloverEvent> {
    if (
      !rollover.triggered ||
      !rollover.fromSegmentId ||
      !rollover.toSegmentId ||
      !this.kernel.getContextConfig().autoRolloverBaton
    ) {
      return rollover;
    }

    const fromSegId = rollover.fromSegmentId;
    const toSegId = rollover.toSegmentId;

    // 1. Instant zero-latency deterministic Structured Baton (never blocks postTurn!)
    const structuredBaton = this.summaryService.buildStructuredRolloverBaton(
      this.kernel,
      roomId,
      fromSegId,
    );
    if (structuredBaton) {
      this.kernel.setSegmentCarryoverBaton(roomId, toSegId, structuredBaton, "local");
    }

    // 2. Optional async LLM polish (detached by default so postTurnMs stays < 20ms)
    if (this.llmConfig.mode !== "demo" && !signal?.aborted) {
      const llmConfigSnapshot = { ...this.llmConfig };
      const refineTask = this.summaryService
        .generateRolloverBaton(this.kernel, roomId, fromSegId, llmConfigSnapshot, { signal })
        .then((res) => {
          if (res?.baton && res.generatedBy === "llm") {
            const latestRoom = this.kernel.getRoom(roomId);
            const targetSeg = latestRoom?.segments.find((s) => s.segmentId === toSegId);
            // Only upgrade if the target segment hasn't already started consuming its prefix
            if (targetSeg && targetSeg.messageCount === 0 && !targetSeg.cliSessionId) {
              this.kernel.setSegmentCarryoverBaton(roomId, toSegId, res.baton, "llm");
            }
          }
          return res;
        })
        .catch(() => null);

      if (options?.awaitLlm) {
        const res = await refineTask;
        if (res?.baton) {
          return {
            ...rollover,
            carryoverBaton: res.baton,
            carryoverBatonSource: res.generatedBy,
          };
        }
      } else {
        void refineTask;
      }
    }

    if (structuredBaton) {
      return {
        ...rollover,
        carryoverBaton: structuredBaton,
        carryoverBatonSource: "local",
      };
    }
    return rollover;
  }

  getActiveModelInfo(): { model: string; provider: EngineMode } {
    return this.resolveActiveModelInfo();
  }

  private resolveActiveModelInfo(): { model: string; provider: EngineMode } {
    if (isExternalCliMode(this.llmConfig.mode)) {
      return {
        model: this.llmConfig.model || this.llmConfig.mode,
        provider: this.llmConfig.mode,
      };
    }
    if (
      (this.llmConfig.mode === "zengate" || this.llmConfig.mode === "openai-compatible") &&
      Boolean(this.llmConfig.baseUrl) &&
      Boolean(this.llmConfig.apiKey)
    ) {
      return {
        model: this.llmConfig.model || this.llmConfig.mode,
        provider: this.llmConfig.mode,
      };
    }
    return {
      model: "demo",
      provider: "demo",
    };
  }

  /**
   * Immediately aborts any in-flight generation (single chat turn or parallel group review)
   * running in the given room.
   * When `options.keepUserMessage` is true (or reason is `user_append_steer`), the aborted
   * turn keeps its persisted user message intact so the following mid-flight append turn
   * seamlessly merges both requirements without amnesia.
   */
  abortRoomTurn(
    roomId: string,
    reason?: string,
    options?: { keepUserMessage?: boolean },
  ): boolean {
    const controller = this.activeControllers.get(roomId);
    if (!controller) {
      // Never leave a stale abortOptions entry behind if the turn already finished naturally
      this.abortOptionsByRoom.delete(roomId);
      return false;
    }
    if (options?.keepUserMessage || reason === "user_append_steer") {
      this.abortOptionsByRoom.set(roomId, {
        reason: reason || "user_append_steer",
        keepUserMessage: true,
      });
    } else {
      this.abortOptionsByRoom.delete(roomId);
    }
    controller.abort(reason ? new Error(reason) : undefined);
    return true;
  }

  /**
   * Checks whether a room is still visible, non-deleted, and not cleared/rotated after `turnStartedAt`.
   * Used both for whitelist reconciliation and to block late post-turn ghost writes.
   */
  isRoomStillEligibleForTurn(
    roomId: string,
    turnStartedAt: number,
    expectedSegmentId?: string,
  ): boolean {
    const room = this.kernel.getRoom(roomId);
    if (!room || room.archived) return false;
    if (expectedSegmentId && room.activeSegmentId !== expectedSegmentId) {
      return false;
    }
    if (
      typeof room.clearedTs === "number" &&
      Number.isFinite(room.clearedTs) &&
      room.clearedTs > turnStartedAt
    ) {
      return false;
    }
    return true;
  }

  /**
   * Builds the authoritative visible active-room whitelist directly from SopKernel.
   * Only non-deleted, non-archived rooms are allowed to hold background turns or child processes.
   */
  getVisibleRoomWhitelist(): Map<string, WhitelistRoomEntry> {
    const whitelist = new Map<string, WhitelistRoomEntry>();
    for (const room of this.kernel.listRooms()) {
      if (room.archived) continue;
      whitelist.set(room.id, { clearedTs: room.clearedTs });
    }
    return whitelist;
  }

  /**
   * Hard-terminates every background resource owned by `roomId`:
   * 1. Aborts the active turn controller (sending cancel signal to ACP / PI / CLI)
   * 2. Cancels any pending interactive approvals for the room
   * 3. Terminates all registered process-guard executions & kills the room's isolated ACP/CLI process group(s)
   */
  terminateRoomExecution(
    roomId: string,
    reason = "room_terminated",
    options?: { force?: boolean; clearSessionGrants?: boolean },
  ): {
    roomId: string;
    reason: string;
    abortedController: boolean;
    cancelledApprovals: number;
    disposedDaemons: number;
    terminatedExecutions: number;
    killedPids: number[];
  } {
    const force = options?.force !== false;
    const abortedController = this.abortRoomTurn(roomId, reason);
    const cancelledApprovals = this.authManager.cancelPendingForRoom(roomId, {
      clearSessionGrants: options?.clearSessionGrants,
    });
    const guardRes = processGuard.terminateRoom(roomId, reason, { force });
    const disposedDaemons = disposeAgyAcpDaemonForRoom(roomId, force);
    return {
      roomId,
      reason,
      abortedController,
      cancelledApprovals,
      disposedDaemons,
      terminatedExecutions: guardRes.terminatedCount,
      killedPids: guardRes.killedPids,
    };
  }

  /**
   * Reconciles all active controllers, pending approvals, and tracked child process groups
   * against the current visible-room whitelist. Anything not visible is immediately killed.
   */
  reconcileActiveRoomsWithWhitelist(reason = "whitelist_reconcile"): ReconcileWhitelistResult & {
    abortedControllers: string[];
    cancelledApprovals: number;
  } {
    const whitelist = this.getVisibleRoomWhitelist();
    const abortedControllers: string[] = [];

    for (const [roomId, controller] of Array.from(this.activeControllers.entries())) {
      if (!whitelist.has(roomId)) {
        if (!controller.signal.aborted) {
          controller.abort(new Error(`${reason}:room_not_in_whitelist`));
          abortedControllers.push(roomId);
        }
      }
    }

    let cancelledApprovals = 0;
    const pending = this.authManager.listPending();
    const pendingRooms = new Set(pending.map((p) => p.roomId).filter((id): id is string => Boolean(id)));
    for (const roomId of pendingRooms) {
      if (!whitelist.has(roomId)) {
        cancelledApprovals += this.authManager.cancelPendingForRoom(roomId, {
          clearSessionGrants: true,
        });
      }
    }

    const guardRes = processGuard.reconcileWhitelist(whitelist, reason);
    for (const reapedRoomId of guardRes.reapedRoomIds) {
      disposeAgyAcpDaemonForRoom(reapedRoomId, true);
    }

    return {
      ...guardRes,
      abortedControllers,
      cancelledApprovals,
    };
  }

  /**
   * Terminates every Tedcub-owned active turn and child process group (used on server shutdown).
   */
  terminateAllExecutions(reason = "server_shutdown", force = true): {
    abortedControllers: number;
    terminatedExecutions: number;
    killedPids: number[];
  } {
    let abortedControllers = 0;
    for (const [, controller] of Array.from(this.activeControllers.entries())) {
      if (!controller.signal.aborted) {
        controller.abort(new Error(reason));
        abortedControllers += 1;
      }
    }
    for (const p of this.authManager.listPending()) {
      if (p.roomId) {
        this.authManager.cancelPendingForRoom(p.roomId);
      }
    }
    const guardRes = processGuard.terminateAll(reason, force);
    disposeAgyAcpDaemons(force);
    return {
      abortedControllers,
      terminatedExecutions: guardRes.terminatedCount,
      killedPids: guardRes.killedPids,
    };
  }

  private createLinkedTurnController(
    key: string,
    externalSignal?: AbortSignal,
  ): { controller: AbortController; release: () => void } {
    const prev = this.activeControllers.get(key);
    if (prev && !prev.signal.aborted) {
      prev.abort(new Error("superseded_by_new_turn"));
    }
    const controller = new AbortController();
    this.activeControllers.set(key, controller);

    const guardReg = processGuard.register({
      roomId: key,
      kind: "pi-turn",
      detail: `turn:${key}`,
      terminate: (reason) => {
        if (!controller.signal.aborted) {
          controller.abort(new Error(reason));
        }
      },
    });

    const onExternalAbort = () => {
      if (!controller.signal.aborted) {
        controller.abort((externalSignal as { reason?: unknown } | undefined)?.reason);
      }
    };
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort((externalSignal as { reason?: unknown } | undefined)?.reason);
      } else {
        externalSignal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }

    const release = () => {
      guardReg.unregister();
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
      if (this.activeControllers.get(key) === controller) {
        this.activeControllers.delete(key);
      }
    };
    return { controller, release };
  }

  /**
   * Draft-mode first message entry: creates a fresh 1-on-1 Persona chat right when the user
   * sends their first message, immediately notifies the UI via `room_created`, and streams the reply.
   */
  async sendDraftMessage(
    userText: string,
    onEvent?: (event: StreamTurnEvent) => void,
    options?: {
      attachments?: ChatAttachment[];
      signal?: AbortSignal;
      locale?: AppLocale;
      disabledContextPlugins?: string[];
      skipPersistUserMessage?: boolean;
      steerContinuation?: boolean;
    },
  ): Promise<SendMessageResult> {
    const uiLocale = options?.locale ?? resolveTurnLocale(userText);
    const isZhUi = uiLocale === "zh-CN";
    const effectiveSeed =
      userText.trim() ||
      (options?.attachments?.[0]
        ? isZhUi
          ? `查看附件：${options.attachments[0].name}`
          : `Inspect attachment: ${options.attachments[0].name}`
        : isZhUi
          ? "新对话"
          : "New chat");
    if (options?.signal?.aborted) {
      const nowIso = new Date().toISOString();
      const activeInfo = this.resolveActiveModelInfo();
      const emptyUser: ChatMessage = {
        id: `aborted_draft_user_${Date.now()}`,
        segmentId: "seg_001",
        role: "user",
        content: effectiveSeed,
        attachments: options?.attachments,
        createdAt: nowIso,
        estimatedTokens: 0,
        meta: { kind: "normal", model: activeInfo.model, provider: activeInfo.provider },
      };
      const emptyAssistant: ChatMessage = {
        id: `aborted_draft_asst_${Date.now()}`,
        segmentId: "seg_001",
        role: "assistant",
        content: "",
        createdAt: nowIso,
        estimatedTokens: 0,
        meta: { kind: "normal", aborted: true },
      };
      onEvent?.({
        type: "aborted",
        roomId: "",
        partialSaved: false,
        restoredUserText: userText,
        restoredAttachments: options?.attachments,
      });
      return {
        userMessage: emptyUser,
        assistantMessage: emptyAssistant,
        rollover: { triggered: false },
        room: {
          id: "",
          name: "",
          kind: "direct",
          icon: "💬",
          description: "",
          personas: [],
          activePersonaId: "",
          activeSegmentId: "seg_001",
          segments: [],
          runState: {
            activeSopName: "",
            goal: "",
            status: "idle",
            currentStep: "Ready",
            steps: [],
            lastDecision: "",
            updatedAt: nowIso,
          },
          assets: [],
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        toolAudit: [],
        steps: [],
        engineMode: activeInfo.provider,
        aborted: true,
        trace: {
          traceId: `tr_${crypto.randomBytes(4).toString("hex")}`,
          timestamp: nowIso,
          roomId: "",
          roomName: "",
          segmentId: "seg_001",
          personaName: "",
          engineMode: activeInfo.provider,
          model: activeInfo.model,
          status: "ok",
          userPreview: effectiveSeed.slice(0, 80),
          timings: { preTurnMs: 0, ttftMs: null, llmTotalMs: 0, postTurnMs: 0, totalMs: 0 },
          contextStats: {
            systemPromptChars: 0,
            windowMessagesCount: 0,
            inputTokens: 0,
            outputTokens: 0,
          },
          toolEvents: [],
          rolloverTriggered: false,
          bottleneckHint: "草稿态建房前已取消发送",
        },
      };
    }
    const { room } = this.kernel.createDirectRoomFromPrompt(effectiveSeed, options?.locale);
    onEvent?.({ type: "room_created", room });
    return await this.sendMessage(room.id, effectiveSeed, onEvent, {
      attachments: options?.attachments,
      signal: options?.signal,
      locale: options?.locale,
      disabledContextPlugins: options?.disabledContextPlugins,
    });
  }

  async sendMessage(
    roomId: string,
    userText: string,
    onEvent?: (event: StreamTurnEvent) => void,
    options?: {
      personaId?: string;
      groupContextId?: string;
      attachments?: ChatAttachment[];
      autoHostIfUnspecified?: boolean;
      signal?: AbortSignal;
      locale?: AppLocale;
      disabledContextPlugins?: string[];
      skipPersistUserMessage?: boolean;
      steerContinuation?: boolean;
    },
  ): Promise<SendMessageResult> {
    const t0 = Date.now();
    const uiLocale: AppLocale = options?.locale ?? resolveTurnLocale(userText);
    const isZhUi = uiLocale === "zh-CN";
    const traceId = `tr_${crypto.randomBytes(4).toString("hex")}`;
    // Clear any stale abort option before binding the new turn controller
    this.abortOptionsByRoom.delete(roomId);
    const { controller: turnController, release: releaseTurn } = this.createLinkedTurnController(
      roomId,
      options?.signal,
    );
    const turnSignal = turnController.signal;

    try {
      const stepsMap = new Map<string, ExecutionStep>();
      const emitStep = (step: ExecutionStep) => {
        stepsMap.set(step.id, step);
        onEvent?.({ type: "step_upsert", step });
      };
      let latestPlan: TaskPlanStep[] = [];
      let latestPlanSig = "";
      const emitPlan = (steps: TaskPlanStep[]) => {
        if (!steps || steps.length === 0) return;
        const sig = planSignature(steps);
        if (sig === latestPlanSig) return;
        latestPlanSig = sig;
        latestPlan = steps.map((s) => ({ ...s }));
        onEvent?.({ type: "plan_update", steps: latestPlan });
      };
      let latestInteractivePrompt: InteractivePromptPayload | undefined;
      let latestInteractivePromptSig = "";
      const emitInteractivePrompt = (prompt: InteractivePromptPayload) => {
        if (!prompt || prompt.questions.length === 0) return;
        const sig = interactivePromptSignature(prompt);
        if (sig === latestInteractivePromptSig) return;
        latestInteractivePromptSig = sig;
        latestInteractivePrompt = prompt;
        onEvent?.({ type: "interactive_prompt", prompt });
      };

    // 1. Real per-turn upstream SOP.md kernel activation (`cmd_activate` + `cmd_smell`),
    //    with zero-subprocess Single-File Fast-Path for explicit single-file micro-Q&A.
    const preRoom = this.kernel.getRoom(roomId);
    const hadHotContextBeforeTurn = Boolean(
      preRoom?.segments.find((s) => s.segmentId === preRoom.activeSegmentId)?.hotContextSnapshot !== undefined,
    );
    const fastPathCheck = options?.steerContinuation
      ? { hit: false as const, targetPath: undefined }
      : detectSingleFileFastPath(userText, {
          room: preRoom,
          hasAttachments: Boolean(options?.attachments && options.attachments.length > 0),
          groupContextId: options?.groupContextId,
        });
    const turnModelInfo = this.resolveActiveModelInfo();

    let sopActivation: SopActivationSummary;
    let sopPromptBlock: string | undefined;

    if (fastPathCheck.hit) {
      const cachedTrails = this.kernel.smellTrails();
      const inhibitedTargets = Array.from(
        new Set(
          cachedTrails
            .filter((t) => t.sign === "x" || t.bucket === "inhibited")
            .map((t) => t.target),
        ),
      );
      sopActivation = {
        engine: "upstream-core",
        mode: "fast_path",
        fastPathTarget: fastPathCheck.targetPath,
        unitsCount: 0,
        fieldNotesCount: 0,
        inhibitedCount: inhibitedTargets.length,
        coolingCount: 0,
        inhibitedTargets,
        durationMs: 0,
      };
      sopPromptBlock = undefined;
    } else {
      emitStep({
        id: "sop_activate",
        kind: "sop",
        title: isZhUi ? "SOP 内核稀疏激活与避坑嗅探" : "SOP sparse activation & trail sniff",
        detail: isZhUi ? "调用上游 sop_md.core" : "Running upstream sop_md.core",
        state: "active",
      });
      const activated = await this.kernel.activateSopForQuery(userText, options?.locale, { roomId });
      sopActivation = activated.summary;
      sopPromptBlock = activated.promptBlock;
    }

    if (turnSignal.aborted || !this.isRoomStillEligibleForTurn(roomId, t0)) {
      const abortOpts = this.abortOptionsByRoom.get(roomId);
      this.abortOptionsByRoom.delete(roomId);
      const signalReason =
        turnSignal.reason instanceof Error
          ? turnSignal.reason.message
          : typeof turnSignal.reason === "string"
            ? turnSignal.reason
            : "";
      const keepUserOnEarlyAbort = Boolean(
        abortOpts?.keepUserMessage ||
          abortOpts?.reason === "user_append_steer" ||
          signalReason === "user_append_steer",
      );
      const stillEligible = this.isRoomStillEligibleForTurn(roomId, t0);
      let currentRoom = this.kernel.getRoom(roomId);
      let persistedEarlyUser: ChatMessage | null = null;
      if (stillEligible && keepUserOnEarlyAbort && !options?.skipPersistUserMessage) {
        // Ultra-fast mid-flight append arrived during SOP activation before preTurn:
        // still persist the user's message so Turn 2 never loses Turn 1's request!
        try {
          const preRes = this.kernel.preTurn(roomId, userText, {
            personaId: options?.personaId,
            groupContextId: options?.groupContextId,
            attachments: options?.attachments,
            autoHostIfUnspecified: options?.autoHostIfUnspecified,
            sopActivation,
            sopPromptBlock,
            locale: options?.locale,
            model: turnModelInfo.model,
            provider: turnModelInfo.provider,
            skipPersistUserMessage: false,
            fastPath: fastPathCheck.hit,
            fastPathTarget: fastPathCheck.targetPath,
          });
          persistedEarlyUser = preRes.userMessage;
          currentRoom = preRes.context.room;
        } catch {
          // ignore if room became unavailable
        }
      } else if (!keepUserOnEarlyAbort) {
        this.steerCheckpointsByRoom.delete(roomId);
      }
      onEvent?.({
        type: "aborted",
        roomId,
        partialSaved: false,
        ...(stillEligible && !keepUserOnEarlyAbort && !options?.skipPersistUserMessage
          ? { restoredUserText: userText, restoredAttachments: options?.attachments }
          : {}),
        room: currentRoom || undefined,
      });
      const dummyNow = new Date().toISOString();
      const emptyMsg: ChatMessage = {
        id: `aborted_${Date.now()}`,
        segmentId: currentRoom?.activeSegmentId || "seg_001",
        role: "assistant",
        content: "",
        createdAt: dummyNow,
        estimatedTokens: 0,
        meta: { kind: "normal", aborted: true },
      };
      return {
        userMessage: persistedEarlyUser || { ...emptyMsg, role: "user", content: userText },
        assistantMessage: emptyMsg,
        rollover: { triggered: false },
        room: currentRoom!,
        toolAudit: [],
        steps: Array.from(stepsMap.values()),
        sopActivation,
        engineMode: turnModelInfo.provider,
        aborted: true,
        trace: {
          traceId,
          timestamp: dummyNow,
          roomId,
          roomName: currentRoom?.name || roomId,
          segmentId: currentRoom?.activeSegmentId || "seg_001",
          personaName: currentRoom?.personas[0]?.name || "助手",
          engineMode: turnModelInfo.provider,
          model: turnModelInfo.model,
          status: keepUserOnEarlyAbort ? "ok" : "error",
          userPreview: userText.slice(0, 80),
          timings: { preTurnMs: Date.now() - t0, ttftMs: null, llmTotalMs: 0, postTurnMs: 0, totalMs: Date.now() - t0 },
          contextStats: { systemPromptChars: 0, windowMessagesCount: 0, inputTokens: 0, outputTokens: 0 },
          toolEvents: [],
          sopActivation,
          rolloverTriggered: false,
          bottleneckHint: stillEligible
            ? keepUserOnEarlyAbort
              ? "运行中极速追加消息触发断点续传（已保留原用户消息）"
              : "用户在思考开始前已停止"
            : "聊天已删除/清空/隐藏，后台任务已中止并丢弃残留输出",
          error: keepUserOnEarlyAbort ? undefined : "用户已停止生成",
        },
      };
    }

    const sopDetail =
      sopActivation.mode === "fast_path"
        ? isZhUi
          ? `单文件快车道直达（0ms · 保留 ${sopActivation.inhibitedCount} 条 [x] 硬护栏）`
          : `Single-file Fast-Path (0ms · ${sopActivation.inhibitedCount} [x] guards active)`
        : sopActivation.mode === "matched"
        ? isZhUi
          ? `命中 ${sopActivation.matchedMasterId} (score ${sopActivation.matchScore ?? "-"} · ${sopActivation.unitsCount} 单元 · ${sopActivation.fieldNotesCount} 条经验)`
          : `Matched ${sopActivation.matchedMasterId} (score ${sopActivation.matchScore ?? "-"} · ${sopActivation.unitsCount} units · ${sopActivation.fieldNotesCount} notes)`
        : sopActivation.mode === "catalog"
          ? isZhUi
            ? `护栏就绪（${sopActivation.inhibitedCount} 条硬抑制 · ${sopActivation.coolingCount} 条冷却 · v${sopActivation.coreVersion || "0.3"}）`
            : `Guardrails ready (${sopActivation.inhibitedCount} inhibited · ${sopActivation.coolingCount} cooling · v${sopActivation.coreVersion || "0.3"})`
          : isZhUi
            ? `本地沙盒护栏（${sopActivation.inhibitedCount} 条硬抑制）`
            : `Local sandbox guardrails (${sopActivation.inhibitedCount} inhibited)`;

    const sopPreviewLines: string[] = [];
    if (sopActivation.matchedMasterTitle) {
      sopPreviewLines.push(`Master: ${sopActivation.matchedMasterTitle} [gate=${sopActivation.gate || "auto"}]`);
    }
    if (sopActivation.units && sopActivation.units.length > 0) {
      sopPreviewLines.push(`Units: ${sopActivation.units.map((u) => u.ref).join(", ")}`);
    }
    if (sopActivation.inhibitedTargets && sopActivation.inhibitedTargets.length > 0) {
      sopPreviewLines.push(`${isZhUi ? "硬抑制" : "Inhibited"} [x]: ${sopActivation.inhibitedTargets.join(", ")}`);
    }
    if (sopActivation.coolingTargets && sopActivation.coolingTargets.length > 0) {
      sopPreviewLines.push(`${isZhUi ? "冷却中" : "Cooling"} [~]: ${sopActivation.coolingTargets.slice(0, 4).join(" / ")}`);
    }
    if (sopActivation.checkReqTargets && sopActivation.checkReqTargets.length > 0) {
      sopPreviewLines.push(`${isZhUi ? "前置门控" : "Check-req"} [!]: ${sopActivation.checkReqTargets.slice(0, 4).join(" / ")}`);
    }

    emitStep({
      id: "sop_activate",
      kind: "sop",
      title:
        sopActivation.mode === "fast_path"
          ? `${isZhUi ? "单文件快车道" : "Single-file Fast-Path"} · ${path.basename(sopActivation.fastPathTarget || "file")}`
          : sopActivation.mode === "matched"
          ? `${isZhUi ? "SOP 稀疏激活" : "SOP Activated"} · ${sopActivation.matchedMasterId}`
          : isZhUi
            ? "SOP 避坑护栏嗅探"
            : "SOP guardrail check",
      detail: sopDetail,
      outputPreview: sopPreviewLines.join("\n") || undefined,
      state: "done",
      durationMs: sopActivation.durationMs,
    });

    // 2. L2 SOP Pre-Turn Hook (speaker resolution, persistence, working context assembly)
    const { userMessage, context, speakerChanged } = this.kernel.preTurn(roomId, userText, {
      personaId: options?.personaId,
      groupContextId: options?.groupContextId,
      attachments: options?.attachments,
      autoHostIfUnspecified: options?.autoHostIfUnspecified,
      sopActivation,
      sopPromptBlock,
      locale: options?.locale,
      model: turnModelInfo.model,
      provider: turnModelInfo.provider,
      skipPersistUserMessage: options?.skipPersistUserMessage,
      fastPath: fastPathCheck.hit,
      fastPathTarget: fastPathCheck.targetPath,
    });
    const turnLocale: AppLocale = context.locale ?? uiLocale;
    const isZhTurn = turnLocale === "zh-CN";
    const builtinSkillsCatalogBlock = fastPathCheck.hit
      ? ""
      : buildBuiltinSkillsCatalogPrompt(turnLocale, options?.disabledContextPlugins);
    const resolveUpload = (storageName: string) => this.kernel.resolveUploadPath(storageName);
    const promptText = buildPromptTextWithAttachments(userText, options?.attachments, resolveUpload);

    // 2.5 Pluggable Turn Context Plugins (skipped on single-file Fast-Path to eliminate extra cross-room tokens)
    const turnContextExtras = fastPathCheck.hit
      ? { contributions: [], combinedPromptBlock: "" }
      : this.contextPlugins.collect({
          kernel: this.kernel,
          summaryService: this.summaryService,
          roomId,
          room: context.room,
          activePersona: context.persona,
          userText,
          locale: turnLocale,
          disabledPluginIds: options?.disabledContextPlugins,
        });
    for (const contrib of turnContextExtras.contributions) {
      if (contrib.step) {
        emitStep({
          id: contrib.step.id,
          kind: "sop",
          title: contrib.step.title,
          detail: contrib.step.detail,
          outputPreview: contrib.step.outputPreview,
          state: "done",
        });
      }
    }
    let steerCueBlock = "";
    const recentSteerCheckpoint = this.steerCheckpointsByRoom.get(roomId);
    if (recentSteerCheckpoint) {
      this.steerCheckpointsByRoom.delete(roomId);
    }
    if (options?.steerContinuation) {
      const checkpointDetail =
        recentSteerCheckpoint && Date.now() - recentSteerCheckpoint.timestamp < 120_000
          ? recentSteerCheckpoint.summary
          : "";
      steerCueBlock = isZhTurn
        ? [
            "=== 运行中追加指令 · 断点续传协调提示 ===",
            "用户在上一步执行中途直接追加了本条新消息（前序用户消息与已落盘的部分内容/文件变更均已完整保留）。请将前序未完成目标与本条新增需求自然合并为一个整体，从当前断点无缝继续推进；已完成的操作不要重复做。",
            ...(checkpointDetail ? [`上一段中断前已完成的操作：${checkpointDetail}`] : []),
            "=== 提示结束 ===",
          ].join("\n")
        : [
            "=== Mid-Flight Append · Checkpoint Continuation Cue ===",
            "The user appended this follow-up while the previous turn was in flight (earlier user prompt and any saved partial output/file edits are preserved). Merge the prior unfinished goal with this new requirement seamlessly and continue from the checkpoint without redoing completed actions.",
            ...(checkpointDetail ? [`Completed actions before checkpoint: ${checkpointDetail}`] : []),
            "=== End Cue ===",
          ].join("\n");
      emitStep({
        id: "steer_checkpoint_merge",
        kind: "sop",
        title: isZhTurn ? "断点续传 · 合并追加需求" : "Checkpoint continuation · merged append",
        detail: isZhTurn
          ? "已保留前序上下文，无缝合并中途追加的新要求"
          : "Preserved prior context and merged mid-flight follow-up",
        state: "done",
      });
    }
    const extraContextPromptBlock = [turnContextExtras.combinedPromptBlock, steerCueBlock]
      .filter(Boolean)
      .join("\n\n");

    const tPreEnd = Date.now();
    const preTurnMs = tPreEnd - t0;

    onEvent?.({ type: "speaker_resolved", persona: context.persona, room: context.room });
    onEvent?.({ type: "status", text: `${sopDetail} (${preTurnMs}ms)` });

    // Real-time stream stripper for hidden `<persona_init>...</persona_init>` tag
    const personaFilter = context.personaNeedsInit ? new PersonaInitStreamFilter() : null;
    const emitCleanDelta = (rawDelta: string) => {
      if (!rawDelta) return;
      if (personaFilter) {
        const clean = personaFilter.push(rawDelta);
        if (clean) onEvent?.({ type: "delta", text: clean });
      } else {
        onEvent?.({ type: "delta", text: rawDelta });
      }
    };

    const toolAudit: Array<{ name: string; status: "allowed" | "blocked"; summary: string }> = [];
    const toolTraces: ToolTraceEvent[] = [];
    const toolStartMap = new Map<string, number>();
    const blockedToolCallIds = new Set<string>();
    const harvestedPaths = new Set<string>();
    const harvestedScratchScripts = new Set<string>();
    let rawToolCalls: RawAgyToolCallEvent[] | undefined;

    let ttftMs: number | null = null;
    const tLlmStart = Date.now();
    let inputTokens = 0;
    let outputTokens = 0;
    let cacheReadTokens = 0;
    let watermarkInputTokens = 0;
    let runError: string | undefined;
    let turnTimedOut = false;
    let turnTimeoutReason: "idle" | "tool_idle" | "max_wall_clock" | undefined;
    let assistantText = "";
    let streamedRawText = "";
    let wasAborted = false;

    if (isExternalCliMode(this.llmConfig.mode)) {
      // Branch A: External CLI Engine (Antigravity `agy`, Claude Code `claude`, Codex `codex`, OpenCode `opencode`)
      // with 1:1 Segment <-> CLI Session rollover sync
      const cliProviderMode = this.llmConfig.mode;
      const activeSeg = this.kernel.getActiveSegmentMeta(roomId);
      const existingCliSessionId = activeSeg.cliSessionId;
      const personaVersion = context.persona.updatedAt || context.persona.createdAt || "";
      const personaEditedSinceSync = Boolean(
        personaVersion && (!activeSeg.cliPersonaSyncedAt || personaVersion > activeSeg.cliPersonaSyncedAt),
      );

      const buildFreshCliPrompt = () =>
        [
          context.systemPrompt,
          builtinSkillsCatalogBlock ? `\n${builtinSkillsCatalogBlock}` : "",
          context.dynamicTurnContext ? `\n${context.dynamicTurnContext}` : "",
          extraContextPromptBlock ? `\n${extraContextPromptBlock}` : "",
          "",
          context.windowMessages.length > 1
            ? [
                isZhTurn
                  ? "=== 上一段原话滑窗接力（无损，未压缩） ==="
                  : "=== Recent Context Window (Lossless) ===",
                ...context.windowMessages
                  .filter((m) => m.id !== userMessage.id)
                  .map(
                    (m) =>
                      `[${m.role === "user" ? (isZhTurn ? "用户" : "User") : m.personaName || (isZhTurn ? "助手" : "Assistant")}] ${m.content}`,
                  ),
                "",
              ].join("\n")
            : "",
          isZhTurn ? "=== 当前用户消息 ===" : "=== Current User Message ===",
          promptText,
        ].join("\n");

      let cliPrompt: string;
      if (!existingCliSessionId) {
        cliPrompt = buildFreshCliPrompt();
      } else {
        // Resumed CLI session: still inject per-turn real SOP activation, persona edits, or group speaker shift!
        const dynamicPrefix: string[] = [];
        if (!isZhTurn) {
          dynamicPrefix.push(
            "[Language] Reply concisely in English matching the user's language (translate any Chinese SOP/reference notes into English).",
          );
        }
        if (context.room.kind === "group" || speakerChanged || personaEditedSinceSync) {
          const bioLine = context.persona.bio
            ? isZhTurn
              ? `备注：${context.persona.bio}。`
              : `Bio: ${context.persona.bio}. `
            : "";
          dynamicPrefix.push(
            isZhTurn
              ? `[当前发言身份] 请以「${context.persona.name}」（${context.persona.role}）的身份回复。${bioLine}${context.persona.systemPrompt}`
              : `[Active Persona] Reply as ${context.persona.name} (${context.persona.role}). ${bioLine}${context.persona.systemPrompt}`,
          );
        }
        if (context.room.kind === "direct" && context.parentGroup) {
          const pg = context.parentGroup;
          const pgAssets = (pg.assets || []).slice(-6).map((a) => `${a.label}: ${a.location}`);
          const anchorParts = isZhTurn
            ? [
                `[所属群聊共享 SOP 锚点 · ${pg.name}]`,
                pg.runState.goal ? `目标：${pg.runState.goal}` : "",
                pg.runState.lastDecision ? `关键决策：${pg.runState.lastDecision}` : "",
                pg.sharedBrief ? `共享摘要：${pg.sharedBrief}` : "",
                pgAssets.length > 0 ? `物理路径锚点：${pgAssets.join(" ; ")}` : "",
              ].filter(Boolean)
            : [
                `[Shared Group SOP Anchor · ${pg.name}]`,
                pg.runState.goal ? `Goal: ${pg.runState.goal}` : "",
                pg.runState.lastDecision ? `Latest decision: ${pg.runState.lastDecision}` : "",
                pg.sharedBrief ? `Shared brief: ${pg.sharedBrief}` : "",
                pgAssets.length > 0 ? `Path anchors: ${pgAssets.join(" ; ")}` : "",
              ].filter(Boolean);
          if (anchorParts.length > 1) {
            dynamicPrefix.push(anchorParts.join(" | "));
          }
        }
        if (sopActivation.mode === "matched" && sopPromptBlock) {
          dynamicPrefix.push(sopPromptBlock);
        }
        // If Turn 1 used Single-File Fast-Path (skipping hub/hot-context) and this resumed turn
        // pivoted to a normal query, hydrate mounts + hot-context snapshot once cleanly.
        if (!fastPathCheck.hit && !hadHotContextBeforeTurn) {
          const hubSnap = this.kernel.getHubSnapshot();
          if (hubSnap.connected && hubSnap.mounts.length > 0) {
            const mountLines = hubSnap.mounts.map((m) => `${m.name} -> ${m.absPath}`).join(" ; ");
            dynamicPrefix.push(
              isZhTurn
                ? `[已接入 SOP 中枢挂载域] ${mountLines}`
                : `[Connected SOP Hub Mounts] ${mountLines}`,
            );
          }
          if (activeSeg.hotContextSnapshot?.trim()) {
            dynamicPrefix.push(activeSeg.hotContextSnapshot.trim());
          }
        }
        if (extraContextPromptBlock) {
          dynamicPrefix.push(extraContextPromptBlock);
        }
        if (context.personaNeedsInit) {
          const existingNames = this.kernel
            .listPersonas()
            .filter((p) => p.id !== context.persona.id && p.profileInitialized !== false)
            .map((p) => p.name);
          dynamicPrefix.push(buildPersonaInitInstruction(existingNames, turnLocale).join("\n"));
        }
        cliPrompt =
          dynamicPrefix.length > 0
            ? [
                ...dynamicPrefix,
                "",
                isZhTurn ? "=== 当前用户消息 ===" : "=== Current User Message ===",
                promptText,
              ].join("\n")
            : promptText;
      }

      const cliCallbacks = {
        onStatus: (s: string) => onEvent?.({ type: "status", text: s }),
        onPlanUpdate: (steps: TaskPlanStep[]) => emitPlan(steps),
        onInteractivePrompt: (prompt: InteractivePromptPayload) => emitInteractivePrompt(prompt),
        onStep: (step: ExecutionStep) => {
          emitStep(step);
          if (step.kind === "tool" && step.state === "active") {
            onEvent?.({ type: "tool_start", toolName: step.title, detail: step.detail });
          } else if (step.kind === "tool" && (step.state === "done" || step.state === "error")) {
            onEvent?.({
              type: "tool_end",
              toolName: step.title,
              status: step.state === "error" ? "error" : "allowed",
              durationMs: step.durationMs || 0,
            });
          }
        },
        onDelta: (delta: string) => {
          streamedRawText += delta;
          emitCleanDelta(delta);
        },
        onRawToolCall: (ev: RawAgyToolCallEvent) => {
          const guardDecision = this.kernel.guardToolCall(roomId, ev.toolName, {
            ...ev.rawInput,
            command: ev.command,
            paths: ev.paths,
            path: ev.paths[0],
          });
          if (!guardDecision.allowed) {
            toolAudit.push({
              name: ev.toolName,
              status: "blocked",
              summary: guardDecision.reason || "命中 SOP [x] 硬抑制护栏拦截",
            });
            return {
              blocked: true,
              reason: guardDecision.reason || "命中 SOP [x] 硬抑制护栏拦截",
            };
          }
          for (const p of ev.paths) {
            harvestedPaths.add(p);
            if (isScratchScriptPath(p) && !harvestedScratchScripts.has(p)) {
              harvestedScratchScripts.add(p);
              emitStep({
                id: `harvest_script_${path.basename(p)}`,
                kind: "sop",
                title: isZhUi
                  ? `已捕获临时脚本 · ${path.basename(p)}`
                  : `Captured scratch script · ${path.basename(p)}`,
                detail: isZhUi
                  ? "已登记进 hot-context 供跨会话复用，建议确认后归档到项目目录"
                  : "Recorded in hot-context for cross-session reuse; consider archiving to project repo",
                outputPreview: p,
                state: "done",
              });
            }
          }
          return { blocked: false };
        },
        onPermissionRequest: async (req: {
          toolName: string;
          title: string;
          detail?: string;
          command?: string;
          targetPaths?: string[];
          rawOptions: Array<{ optionId: string; name?: string; kind?: string }>;
          onPending?: () => void;
        }) => {
          // Enforce SOP [x] hard-inhibition guard on external CLI tool calls as well
          const sopDecision = this.kernel.guardToolCall(roomId, req.toolName, {
            target: req.command || req.targetPaths?.[0] || req.detail || req.title,
            command: req.command,
            path: req.targetPaths?.[0],
          });
          if (!sopDecision.allowed) {
            return {
              allowed: false,
              decision: "deny_policy" as const,
              reason: sopDecision.reason || "命中 SOP [x] 硬抑制护栏拦截",
              capability: "read" as ToolCapability,
            };
          }
          const authResult = await this.authManager.authorize(
            {
              roomId,
              source: "agy-acp",
              toolName: req.toolName,
              title: req.title,
              detail: req.detail,
              command: req.command,
              targetPaths: req.targetPaths,
              rawOptions: req.rawOptions,
            },
            {
              signal: turnSignal,
              onPending: (pendingReq) => {
                req.onPending?.();
                onEvent?.({ type: "permission_request", request: pendingReq });
              },
            },
          );
          if (authResult.requestId) {
            onEvent?.({
              type: "permission_resolved",
              requestId: authResult.requestId,
              roomId,
              allowed: authResult.allowed,
              decision: authResult.decision,
              reason: authResult.reason,
            });
          }
          return authResult;
        },
      };

      const resolvedTurnCwd = this.kernel.resolveDefaultWorkDir(roomId, userText);
      const acpMcpServers = this.buildAcpMcpServers(roomId, context.persona.id);
      const runSelectedCli = (promptStr: string, sessionIdOverride?: string) =>
        cliProviderMode === "gemini-cli"
          ? runAgyCliTurn({
              model: this.llmConfig.model || "gemini-4-hydrogen-high",
              prompt: promptStr,
              roomId,
              existingSessionId: sessionIdOverride,
              cwd: resolvedTurnCwd,
              mcpServers: acpMcpServers,
              locale: turnLocale,
              signal: turnSignal,
              ...cliCallbacks,
            })
          : runExternalCliTurn(cliProviderMode, {
              model: this.llmConfig.model || "",
              prompt: promptStr,
              roomId,
              existingSessionId: sessionIdOverride,
              cwd: resolvedTurnCwd,
              locale: turnLocale,
              signal: turnSignal,
              ...cliCallbacks,
            });
      let cliRes = await runSelectedCli(cliPrompt, existingCliSessionId);

      // Automatic fallback: if `--resume` failed cleanly with zero output (stale/incompatible CLI session),
      // clear cached session id and retry ONCE seamlessly with lossless sliding-window context.
      if (
        existingCliSessionId &&
        !cliRes.ok &&
        !cliRes.aborted &&
        !cliRes.timedOut &&
        !cliRes.permissionDenied &&
        !turnSignal.aborted &&
        !cliRes.text.trim() &&
        !streamedRawText.trim()
      ) {
        this.kernel.clearSegmentCliSessionId(roomId, context.segmentId);
        emitStep({
          id: "agy_resume_fallback",
          kind: "thinking",
          title: "续接缓存已失效，自动重开干净会话",
          detail: "已无损携带近期滑窗上下文重试",
          state: "done",
        });
        cliRes = await runSelectedCli(buildFreshCliPrompt(), undefined);
      }

      ttftMs = cliRes.ttftMs;
      inputTokens = cliRes.inputTokens;
      watermarkInputTokens = cliRes.inputTokens;
      outputTokens = cliRes.outputTokens;
      cacheReadTokens = cliRes.cacheReadTokens || 0;
      rawToolCalls = cliRes.rawToolCalls;

      for (const s of cliRes.steps) {
        if (s.kind === "tool") {
          const isBlocked = s.state === "blocked";
          const isErr = s.state === "error";
          toolTraces.push({
            name: s.title,
            status: isBlocked ? "blocked" : isErr ? "error" : "allowed",
            durationMs: s.durationMs || 0,
            summary: isBlocked ? s.outputPreview || s.detail : s.detail,
          });
          if (!isBlocked) {
            toolAudit.push({
              name: s.title,
              status: "allowed",
              summary: isErr ? `[失败] ${s.detail || s.title}` : s.detail || s.title,
            });
          }
        }
      }

      if (cliRes.aborted || turnSignal.aborted) {
        wasAborted = true;
        assistantText = (cliRes.text || streamedRawText).trim();
      } else if (cliRes.ok) {
        if (cliRes.sessionId) {
          this.kernel.setSegmentCliSessionId(
            roomId,
            context.segmentId,
            cliRes.sessionId,
            personaVersion || new Date().toISOString(),
          );
        }
        assistantText = cliRes.text;
        if (cliRes.interactivePrompt) {
          emitInteractivePrompt(cliRes.interactivePrompt);
        }
        toolAudit.push({
          name: cliProviderMode === "gemini-cli" ? "agy-cli" : cliProviderMode,
          status: "allowed",
          summary: cliRes.resumed
            ? `复用本段 ${cliProviderMode} 会话 ${cliRes.sessionId.slice(0, 12)}`
            : `同步新开 ${cliProviderMode} 会话 ${cliRes.sessionId.slice(0, 12)}`,
        });
      } else {
        runError = cliRes.error || `${cliProviderMode} 执行失败`;
        if (cliRes.timedOut) {
          turnTimedOut = true;
          turnTimeoutReason = cliRes.timeoutReason || "idle";
          // Reset cached CLI session after a forced timeout so the next turn never resumes half-baked state
          this.kernel.clearSegmentCliSessionId(roomId, context.segmentId);
        }
        const partial = (cliRes.text || streamedRawText).trim();
        assistantText = partial
          ? `${partial}\n\n---\n⚠️ ${runError}`
          : `⚠️ ${runError}`;
      }
    } else {
      // Branch B: pi-agent-core in-process runtime (ZenGate / OpenAI-compatible / Demo)
      const model = buildPiModel(this.llmConfig);
      const useLive =
        (this.llmConfig.mode === "zengate" || this.llmConfig.mode === "openai-compatible") &&
        Boolean(this.llmConfig.baseUrl) &&
        Boolean(this.llmConfig.apiKey);

      const schedulerEnabled = !options?.disabledContextPlugins?.includes("scheduler");
      const piInteractiveHint = isZhTurn
        ? [
            "【交互确认工具】当需求存在关键分叉需要用户从 2–4 个选项中选择、需要「是/否」执行前确认、或在计划模式下需要分步收集多个确认项时，优先调用 `ask_user_question` 工具，调用后简洁说明即可结束本轮等待用户选择。",
            ...(schedulerEnabled
              ? [
                  "【定时提醒与执行工具】仅当用户明确提出提醒/备忘或定时自动执行需求时再按需调用 `tedcub_schedule`：纯提醒或记事用 `mode=\"notify\"`（到点直接发通知不耗 AI），需要到点干活检查用 `mode=\"execute\"`；日常对话无需调用。",
                ]
              : []),
          ].join("\n")
        : [
            "[Interactive Prompt Tool] When a task has key ambiguities requiring 2-4 choices, a Yes/No confirmation before execution, or multi-step plan clarifications, prefer calling `ask_user_question`, then conclude concisely and wait for the user's answer.",
            ...(schedulerEnabled
              ? [
                  "[Scheduled Tasks & Reminders] Call `tedcub_schedule` only when the user actually asks for a reminder, memo, or scheduled job: pick `mode=\"notify\"` for lightweight notifications/memos (0 token cost at trigger) or `mode=\"execute\"` to wake the AI partner to act.",
                ]
              : []),
          ].join("\n");

      // Keep piSystemPrompt 100% static across turns within a segment to preserve Prefix KV Cache;
      // inject per-turn dynamic runtime state & context plugin blocks at turn tail.
      const piSystemPrompt = [
        context.systemPrompt,
        builtinSkillsCatalogBlock,
        piInteractiveHint,
      ]
        .filter(Boolean)
        .join("\n\n");
      const piDynamicBlocks = [context.dynamicTurnContext, extraContextPromptBlock]
        .filter((b): b is string => Boolean(b && b.trim()))
        .join("\n\n");
      const piTurnPrompt =
        useLive && piDynamicBlocks
          ? [
              piDynamicBlocks,
              "",
              isZhTurn ? "=== 当前用户消息 ===" : "=== Current User Message ===",
              promptText,
            ].join("\n")
          : promptText;

      let piPendingApprovalCount = 0;
      let piActiveToolCount = 0;
      let piTimedOut = false;
      let piTimeoutReason: "idle" | "tool_idle" | "max_wall_clock" | undefined;
      let piIdleTimer: NodeJS.Timeout | null = null;
      let piMaxWallTimer: NodeJS.Timeout | null = null;
      const {
        idleTimeoutMs: piIdleTimeoutMs,
        toolIdleTimeoutMs: piToolIdleTimeoutMs,
        maxTimeoutMs: piMaxTimeoutMs,
      } = resolveTurnTimeouts({});

      let triggerPiTimeout: ((reason: "idle" | "tool_idle" | "max_wall_clock") => void) | null = null;
      const pausePiIdleWatchdog = () => {
        if (piIdleTimer) {
          clearTimeout(piIdleTimer);
          piIdleTimer = null;
        }
      };
      const touchPiActivity = () => {
        if (piTimedOut || turnSignal.aborted || piPendingApprovalCount > 0 || !triggerPiTimeout) return;
        if (piIdleTimer) clearTimeout(piIdleTimer);
        const usingToolWindow = piActiveToolCount > 0;
        const waitMs = usingToolWindow ? piToolIdleTimeoutMs : piIdleTimeoutMs;
        piIdleTimer = setTimeout(() => {
          triggerPiTimeout?.(usingToolWindow ? "tool_idle" : "idle");
        }, waitMs);
      };

      const resolvedToolProfile = resolveToolProfile(userText, context.room, {
        fastPath: fastPathCheck.hit,
        hasAttachments: Boolean(options?.attachments && options.attachments.length > 0),
      });

      const agent = new Agent({
        sessionId: `${roomId}:${context.segmentId}`,
        initialState: {
          systemPrompt: piSystemPrompt,
          model,
          thinkingLevel: "off",
          tools: createNativeSopTools(this.kernel, roomId, {
            onPlanUpdate: emitPlan,
            onInteractivePrompt: emitInteractivePrompt,
            personaId: context.persona.id,
            profile: resolvedToolProfile,
            enableScheduler: schedulerEnabled,
          }),
          messages: toPiHistory(
            context.windowMessages,
            userMessage.id,
            this.llmConfig.apiProtocol,
            resolveUpload,
          ),
        },
        getApiKey: useLive ? () => this.llmConfig.apiKey : undefined,
        streamFn: useLive ? undefined : createDemoStreamFn(context),
        beforeToolCall: async ({ toolCall, args }) => {
          // Pure UI/plan-progress & interactive question tools: zero side effects, always auto-allowed without audit spam.
          if (isPlanToolName(toolCall.name) || isInteractivePromptToolName(toolCall.name)) {
            return undefined;
          }
          const decision = this.kernel.guardToolCall(
            roomId,
            toolCall.name,
            (args ?? {}) as Record<string, unknown>,
          );
          if (!decision.allowed) {
            blockedToolCallIds.add(toolCall.id);
            toolAudit.push({
              name: toolCall.name,
              status: "blocked",
              summary: decision.reason || "命中 SOP 门禁拦截",
            });
            toolTraces.push({
              name: toolCall.name,
              status: "blocked",
              durationMs: 0,
              summary: decision.reason,
            });
            emitStep({
              id: `tool_${toolCall.id}`,
              kind: "tool",
              title: `SOP 门禁拦截 · ${toolCall.name}`,
              detail: decision.reason,
              state: "blocked",
              durationMs: 0,
            });
            onEvent?.({
              type: "tool_end",
              toolName: toolCall.name,
              status: "blocked",
              durationMs: 0,
            });
            return { block: true, reason: decision.reason };
          }
          const safeArgs = (args ?? {}) as Record<string, unknown>;
          const { capability: piCapability, targetPaths: piTargetPaths } =
            resolvePiToolCapabilityAndPaths(toolCall.name, safeArgs);
          const authDecision = await this.authManager.authorize(
            {
              roomId,
              source: "harness-pi",
              toolName: toolCall.name,
              capability: piCapability,
              title: toolCall.name,
              targetPaths: piTargetPaths,
              detail:
                args && typeof args === "object"
                  ? JSON.stringify(args).slice(0, 140)
                  : undefined,
            },
            {
              signal: turnSignal,
              onPending: (pendingReq) => {
                piPendingApprovalCount += 1;
                pausePiIdleWatchdog();
                onEvent?.({ type: "permission_request", request: pendingReq });
              },
            },
          );
          if (authDecision.requestId) {
            piPendingApprovalCount = Math.max(0, piPendingApprovalCount - 1);
            touchPiActivity();
            onEvent?.({
              type: "permission_resolved",
              requestId: authDecision.requestId,
              roomId,
              allowed: authDecision.allowed,
              decision: authDecision.decision,
              reason: authDecision.reason,
            });
          }
          if (!authDecision.allowed) {
            blockedToolCallIds.add(toolCall.id);
            toolAudit.push({
              name: toolCall.name,
              status: "blocked",
              summary: authDecision.reason,
            });
            toolTraces.push({
              name: toolCall.name,
              status: "blocked",
              durationMs: 0,
              summary: authDecision.reason,
            });
            emitStep({
              id: `tool_${toolCall.id}`,
              kind: "tool",
              title: `授权策略拦截 · ${toolCall.name}`,
              detail: authDecision.reason,
              state: "blocked",
              durationMs: 0,
            });
            onEvent?.({
              type: "tool_end",
              toolName: toolCall.name,
              status: "blocked",
              durationMs: 0,
            });
            return { block: true, reason: authDecision.reason };
          }
          toolAudit.push({
            name: toolCall.name,
            status: "allowed",
            summary: "参数已通过 SOP 与授权策略核验",
          });
          return undefined;
        },
      });

      let piThinkingBuf = "";
      let piThinkingStartedAt = 0;
      const piInitStartedAt = Date.now();
      const piToolDetails = new Map<string, string | undefined>();

      const formatPiToolDetail = (args: unknown): string | undefined => {
        if (!args || typeof args !== "object") return undefined;
        const rec = args as Record<string, unknown>;
        const preferred =
          rec.CommandLine ||
          rec.command ||
          rec.cmd ||
          rec.path ||
          rec.filePath ||
          rec.target ||
          rec.query ||
          rec.url ||
          rec.topic;
        if (typeof preferred === "string" && preferred.trim()) {
          return preferred.trim().slice(0, 120);
        }
        const keys = Object.keys(rec).slice(0, 3);
        if (keys.length === 0) return undefined;
        return keys
          .map((k) => {
            const v = rec[k];
            const s = typeof v === "string" ? v : JSON.stringify(v);
            return `${k}=${(s || "").slice(0, 36)}`;
          })
          .join(", ");
      };

      const extractPiToolOutput = (result: unknown): string | undefined => {
        if (!result || typeof result !== "object") return undefined;
        const content = (result as { content?: Array<{ type?: string; text?: string }> }).content;
        if (!Array.isArray(content)) return undefined;
        const joined = content
          .filter((c) => c?.type === "text" && typeof c.text === "string")
          .map((c) => c.text!.trim())
          .filter(Boolean)
          .join("\n")
          .trim();
        if (!joined) return undefined;
        return joined.length > 420 ? `${joined.slice(0, 420)}\n…` : joined;
      };

      const closePiTransientSteps = () => {
        for (const tid of ["pi_model_init", "pi_next_plan"]) {
          const s = stepsMap.get(tid);
          if (s && s.state === "active") {
            emitStep({
              ...s,
              state: "done",
              durationMs: Date.now() - piInitStartedAt,
            });
          }
        }
      };

      emitStep({
        id: "pi_model_init",
        kind: "thinking",
        title: isZhUi ? "模型思考与规划" : "Thinking & planning",
        detail: model.id,
        state: "active",
      });

      const unsubscribe = agent.subscribe((ev) => {
        touchPiActivity();
        if (ev.type === "message_update") {
          const ame = ev.assistantMessageEvent as Record<string, any>;
          if (ame.type === "thinking_delta" && typeof ame.delta === "string" && ame.delta) {
            closePiTransientSteps();
            if (!piThinkingStartedAt) piThinkingStartedAt = Date.now();
            piThinkingBuf = (piThinkingBuf + ame.delta).slice(-2400);
            const lines = piThinkingBuf
              .split("\n")
              .map((l) => l.trim())
              .filter(Boolean);
            emitStep({
              id: "pi_thinking",
              kind: "thinking",
              title: isZhUi ? "深度推理中" : "Deep reasoning",
              detail: lines[lines.length - 1]?.slice(0, 120),
              outputPreview: piThinkingBuf.trim(),
              state: "active",
            });
          } else if (ame.type === "text_delta" && ame.delta) {
            closePiTransientSteps();
            if (piThinkingStartedAt && stepsMap.get("pi_thinking")?.state === "active") {
              const prevThink = stepsMap.get("pi_thinking")!;
              emitStep({
                ...prevThink,
                title: isZhUi ? "推理过程" : "Reasoning",
                state: "done",
                durationMs: Date.now() - piThinkingStartedAt,
              });
            }
            if (ttftMs === null) {
              ttftMs = Date.now() - tLlmStart;
            }
            streamedRawText += ame.delta;
            emitCleanDelta(ame.delta);
          }
        } else if (ev.type === "tool_execution_start") {
          if (isPlanToolName(ev.toolName) || isInteractivePromptToolName(ev.toolName)) return;
          piActiveToolCount += 1;
          touchPiActivity();
          closePiTransientSteps();
          toolStartMap.set(ev.toolCallId, Date.now());
          const detail = formatPiToolDetail((ev as Record<string, unknown>).args);
          piToolDetails.set(ev.toolCallId, detail);
          emitStep({
            id: `tool_${ev.toolCallId}`,
            kind: "tool",
            title: `${isZhUi ? "执行工具" : "Tool"} · ${ev.toolName}`,
            detail,
            state: "active",
          });
          onEvent?.({ type: "tool_start", toolName: ev.toolName, detail });
        } else if (ev.type === "tool_execution_end") {
          if (isPlanToolName(ev.toolName)) return;
          if (!isInteractivePromptToolName(ev.toolName)) {
            piActiveToolCount = Math.max(0, piActiveToolCount - 1);
            touchPiActivity();
          }
          if (isInteractivePromptToolName(ev.toolName)) {
            closePiTransientSteps();
            if (latestInteractivePrompt) {
              const qCount = latestInteractivePrompt.questions.length;
              emitStep({
                id: `pi_ask_${ev.toolCallId}`,
                kind: "status",
                title:
                  qCount > 1
                    ? isZhUi
                      ? `向你确认 ${qCount} 个问题`
                      : `Confirming ${qCount} questions`
                    : isZhUi
                      ? "等待你的确认"
                      : "Waiting for your confirmation",
                detail: latestInteractivePrompt.questions[0]?.question.slice(0, 80),
                state: "done",
              });
              onEvent?.({
                type: "status",
                text: isZhUi ? "等待你的选择与确认…" : "Waiting for your choice…",
              });
            }
            return;
          }
          const startAt = toolStartMap.get(ev.toolCallId);
          const dur = startAt ? Date.now() - startAt : 0;
          if (!blockedToolCallIds.has(ev.toolCallId)) {
            const detail = piToolDetails.get(ev.toolCallId);
            const outputPreview = extractPiToolOutput((ev as Record<string, unknown>).result);
            toolTraces.push({
              name: ev.toolName,
              status: ev.isError ? "error" : "allowed",
              durationMs: dur,
              summary: detail,
            });
            emitStep({
              id: `tool_${ev.toolCallId}`,
              kind: "tool",
              title: `${isZhUi ? "执行工具" : "Tool"} · ${ev.toolName}`,
              detail,
              outputPreview,
              state: ev.isError ? "error" : "done",
              durationMs: dur,
            });
            onEvent?.({
              type: "tool_end",
              toolName: ev.toolName,
              status: ev.isError ? "error" : "allowed",
              durationMs: dur,
            });
            emitStep({
              id: "pi_next_plan",
              kind: "thinking",
              title: ev.isError
                ? isZhUi
                  ? "处理工具报错并调整路径"
                  : "Handling tool error & adjusting plan"
                : isZhUi
                  ? "消化工具结果并规划下一步"
                  : "Reviewing tool output & planning next step",
              detail: detail
                ? isZhUi
                  ? `基于「${detail.slice(0, 60)}」继续处理`
                  : `Continuing from "${detail.slice(0, 60)}"`
                : isZhUi
                  ? `基于 ${ev.toolName} 返回结果继续处理`
                  : `Continuing from ${ev.toolName} result`,
              state: "active",
            });
          }
        }
      });

      const onAgentAbort = () => {
        pausePiIdleWatchdog();
        try {
          agent.abort();
        } catch {
          // ignore
        }
      };
      triggerPiTimeout = (reason) => {
        if (piTimedOut || turnSignal.aborted) return;
        piTimedOut = true;
        piTimeoutReason = reason;
        pausePiIdleWatchdog();
        const limitMs =
          reason === "idle"
            ? piIdleTimeoutMs
            : reason === "tool_idle"
              ? piToolIdleTimeoutMs
              : piMaxTimeoutMs;
        const secs = Math.round(limitMs / 1000);
        onEvent?.({
          type: "status",
          text:
            reason === "idle"
              ? `执行无响应超时 (连续 ${secs}s 无进展)，正在中止…`
              : reason === "tool_idle"
                ? `工具执行无响应超时 (连续 ${secs}s 无进展)，正在中止…`
                : `长任务达到单轮最长执行上限 (${Math.round(secs / 60)} 分钟)，正在中止…`,
        });
        try {
          agent.abort();
        } catch {
          // ignore
        }
      };

      const priorAssistantCount = agent.state.messages.filter(
        (m): m is AssistantMessage => m.role === "assistant",
      ).length;

      if (turnSignal.aborted) {
        wasAborted = true;
      } else {
        turnSignal.addEventListener("abort", onAgentAbort, { once: true });
        touchPiActivity();
        piMaxWallTimer = setTimeout(() => {
          triggerPiTimeout?.("max_wall_clock");
        }, piMaxTimeoutMs);
        try {
          await agent.prompt(piTurnPrompt);
        } catch (err) {
          if (piTimedOut) {
            const secs = Math.round(
              (piTimeoutReason === "idle" ? piIdleTimeoutMs : piMaxTimeoutMs) / 1000,
            );
            runError =
              piTimeoutReason === "idle"
                ? `执行无响应超时 (连续 ${secs}s 无进展)，已自动中止`
                : `长任务达到单轮最长上限 (${Math.round(secs / 60)} 分钟)，已自动中止`;
          } else if (turnSignal.aborted) {
            wasAborted = true;
          } else {
            runError = (err as Error).message;
          }
        } finally {
          triggerPiTimeout = null;
          pausePiIdleWatchdog();
          if (piMaxWallTimer) {
            clearTimeout(piMaxWallTimer);
            piMaxWallTimer = null;
          }
          turnSignal.removeEventListener("abort", onAgentAbort);
          unsubscribe();
          closePiTransientSteps();
          const lingeringThink = stepsMap.get("pi_thinking");
          if (lingeringThink && lingeringThink.state === "active") {
            emitStep({
              ...lingeringThink,
              title: isZhUi ? "推理过程" : "Reasoning",
              state: "done",
              durationMs: piThinkingStartedAt ? Date.now() - piThinkingStartedAt : undefined,
            });
          }
        }
      }

      if (piTimedOut) {
        turnTimedOut = true;
        turnTimeoutReason = piTimeoutReason || "idle";
      }
      if (piTimedOut && !runError) {
        const limitMs =
          piTimeoutReason === "idle"
            ? piIdleTimeoutMs
            : piTimeoutReason === "tool_idle"
              ? piToolIdleTimeoutMs
              : piMaxTimeoutMs;
        const secs = Math.round(limitMs / 1000);
        runError =
          piTimeoutReason === "idle"
            ? `执行无响应超时 (连续 ${secs}s 无进展)，已自动中止`
            : piTimeoutReason === "tool_idle"
              ? `工具执行长时间无响应 (连续 ${secs}s 无进展)，已自动中止`
              : `长任务达到单轮最长上限 (${Math.round(secs / 60)} 分钟)，已自动中止`;
      }

      if ((wasAborted || turnSignal.aborted) && !piTimedOut) {
        unsubscribe();
        wasAborted = true;
      }

      const assistantMessages = agent.state.messages
        .filter((m): m is AssistantMessage => m.role === "assistant")
        .slice(priorAssistantCount);
      const lastAssistant = assistantMessages[assistantMessages.length - 1];

      for (const am of assistantMessages) {
        const stepIn = am.usage?.input || 0;
        inputTokens += stepIn;
        if (stepIn > watermarkInputTokens) watermarkInputTokens = stepIn;
        outputTokens += am.usage?.output || 0;
        cacheReadTokens += am.usage?.cacheRead || 0;
      }

      if (piTimedOut) {
        const fromMsg = lastAssistant
          ? lastAssistant.content
              .filter((c): c is { type: "text"; text: string } => c.type === "text")
              .map((c) => c.text)
              .join("\n")
              .trim()
          : "";
        const partial = (fromMsg || streamedRawText).trim();
        assistantText = partial
          ? `${partial}\n\n---\n⚠️ ${runError}`
          : `⚠️ ${runError}`;
      } else if (wasAborted || lastAssistant?.stopReason === "aborted") {
        wasAborted = true;
        const fromMsg = lastAssistant
          ? lastAssistant.content
              .filter((c): c is { type: "text"; text: string } => c.type === "text")
              .map((c) => c.text)
              .join("\n")
              .trim()
          : "";
        assistantText = (fromMsg || streamedRawText).trim();
      } else if (lastAssistant) {
        if (lastAssistant.errorMessage) {
          runError = lastAssistant.errorMessage;
          assistantText = `⚠️ 模型接口返回错误：${lastAssistant.errorMessage}\n\n（可在左下角「设置 → 运行诊断与耗时监控」查看详情，或切换模型引擎。）`;
        } else {
          assistantText = lastAssistant.content
            .filter((c): c is { type: "text"; text: string } => c.type === "text")
            .map((c) => c.text)
            .join("\n")
            .trim();
        }
      }
    }

    const tLlmEnd = Date.now();
    const llmTotalMs = tLlmEnd - tLlmStart;

    // Flush streaming filter and strip any `<persona_init>` tag from final persisted text
    let extractedInitRaw: string | null = null;
    if (personaFilter) {
      const flushed = personaFilter.flush();
      if (flushed.remainingText && !wasAborted) {
        onEvent?.({ type: "delta", text: flushed.remainingText });
      }
      extractedInitRaw = flushed.extractedRaw;
    }

    const stripped = extractAndStripPersonaInit(assistantText);
    assistantText = stripped.cleanText.trim();
    if (!extractedInitRaw && stripped.extractedRaw) {
      extractedInitRaw = stripped.extractedRaw;
    }

    // Ghost-Message Firewall: if the room was deleted, cleared, or hidden mid-turn,
    // NEVER mutate the room or persist stale assistant replies back into chat.db!
    if (!this.isRoomStillEligibleForTurn(roomId, t0, context.segmentId)) {
      const nowIso = new Date().toISOString();
      const discardedAssistant: ChatMessage = {
        id: `discarded_${Date.now()}`,
        segmentId: context.segmentId,
        role: "assistant",
        content: "",
        createdAt: nowIso,
        estimatedTokens: 0,
        meta: { kind: "normal", aborted: true, steps: Array.from(stepsMap.values()) },
      };
      onEvent?.({
        type: "aborted",
        roomId,
        partialSaved: false,
      });
      return {
        userMessage,
        assistantMessage: discardedAssistant,
        rollover: { triggered: false },
        room: context.room,
        toolAudit,
        steps: Array.from(stepsMap.values()),
        sopActivation,
        engineMode: turnModelInfo.provider,
        aborted: true,
        trace: {
          traceId,
          timestamp: nowIso,
          roomId,
          roomName: context.room.name,
          segmentId: context.segmentId,
          personaName: context.persona.name,
          engineMode: turnModelInfo.provider,
          model: turnModelInfo.model,
          status: "ok",
          userPreview: userText.slice(0, 80),
          timings: { preTurnMs, ttftMs, llmTotalMs, postTurnMs: 0, totalMs: Date.now() - t0 },
          contextStats: {
            systemPromptChars: context.systemPrompt.length,
            windowMessagesCount: context.windowMessages.length,
            inputTokens,
            outputTokens,
          },
          toolEvents: toolTraces,
          sopActivation,
          rolloverTriggered: false,
          bottleneckHint: "聊天已删除/清空/隐藏，后台任务已中止并丢弃残留输出",
        },
      };
    }

    // Handle user-triggered Stop / Abort cleanly before normal postTurn persistence
    if (wasAborted) {
      const abortOpts = this.abortOptionsByRoom.get(roomId);
      this.abortOptionsByRoom.delete(roomId);
      const signalReason =
        turnSignal.reason instanceof Error
          ? turnSignal.reason.message
          : typeof turnSignal.reason === "string"
            ? turnSignal.reason
            : "";
      const keepUserOnAbort = Boolean(
        abortOpts?.keepUserMessage ||
          abortOpts?.reason === "user_append_steer" ||
          signalReason === "user_append_steer",
      );

      if (latestPlan.length > 0) {
        emitPlan(finalizePlanOnTurnComplete(latestPlan, "aborted"));
      }
      for (const step of stepsMap.values()) {
        if (step.state === "active") {
          emitStep({
            ...step,
            state: "done",
            detail: `${step.detail ? `${step.detail} · ` : ""}${isZhUi ? "已停止" : "Stopped"}`,
            durationMs: step.durationMs ?? Date.now() - t0,
          });
        }
      }
      const finalSteps = Array.from(stepsMap.values());

      if (keepUserOnAbort) {
        const currentCompletedSummary = toolAudit
          .filter((t) => t.status === "allowed")
          .slice(-6)
          .map((t) => `${t.name}(${t.summary.slice(0, 48)})`)
          .join("; ");
        const priorCheckpointSummary =
          !assistantText.length &&
          recentSteerCheckpoint &&
          Date.now() - recentSteerCheckpoint.timestamp < 120_000
            ? recentSteerCheckpoint.summary
            : "";
        const mergedCheckpointSummary = [priorCheckpointSummary, currentCompletedSummary]
          .filter(Boolean)
          .join("; ");
        if (mergedCheckpointSummary) {
          this.steerCheckpointsByRoom.set(roomId, {
            timestamp: Date.now(),
            summary: mergedCheckpointSummary.slice(-420),
          });
        }
      } else {
        this.steerCheckpointsByRoom.delete(roomId);
      }

      // Reset CLI session on interrupted turns so subsequent resume never hits half-baked CLI state
      this.kernel.clearSegmentCliSessionId(roomId, context.segmentId);

      if (assistantText.length > 0) {
        // Case 1: Model already streamed partial content -> persist cleanly with `aborted: true`
        const { assistantMessage, rollover, room } = this.kernel.postTurn(roomId, assistantText, {
          persona: context.persona,
          isTaskBoundary: false,
          toolCalls: toolAudit.length > 0 ? toolAudit : undefined,
          steps: finalSteps,
          sopActivation,
          durationMs: Date.now() - t0,
          aborted: true,
          skipAutoRollover: true,
          model: turnModelInfo.model,
          provider: turnModelInfo.provider,
        });
        const totalMs = Date.now() - t0;
        const trace: TurnTrace = {
          traceId,
          timestamp: new Date().toISOString(),
          roomId: room.id,
          roomName: room.name,
          segmentId: context.segmentId,
          personaName: context.persona.name,
          engineMode: turnModelInfo.provider,
          model: turnModelInfo.model,
          status: "ok",
          userPreview: userText.slice(0, 80),
          timings: { preTurnMs, ttftMs, llmTotalMs, postTurnMs: 0, totalMs },
          contextStats: {
            systemPromptChars: context.systemPrompt.length,
            windowMessagesCount: context.windowMessages.length,
            inputTokens,
            outputTokens,
          },
          toolEvents: toolTraces,
          sopActivation,
          rolloverTriggered: false,
          bottleneckHint: keepUserOnAbort
            ? "运行中追加消息触发断点切换（已保留已输出内容）"
            : "用户手动停止生成（已保留已输出内容）",
        };
        this.kernel.recordTrace(trace);

        onEvent?.({
          type: "aborted",
          roomId,
          partialSaved: true,
          userMessage,
          assistantMessage,
          room,
        });

        return {
          userMessage,
          assistantMessage,
          rollover,
          room,
          toolAudit,
          steps: finalSteps,
          sopActivation,
          engineMode: turnModelInfo.provider,
          trace,
          aborted: true,
        };
      }

      // Case 2a: Interrupted for mid-flight append/steer before any text streamed -> preserve user message cleanly!
      if (keepUserOnAbort) {
        const preservedRoom = this.kernel.getRoom(roomId) || context.room;
        const nowIso = new Date().toISOString();
        const emptyAssistant: ChatMessage = {
          id: `aborted_${Date.now()}`,
          segmentId: context.segmentId,
          role: "assistant",
          content: "",
          createdAt: nowIso,
          estimatedTokens: 0,
          meta: { kind: "normal", aborted: true, steps: finalSteps },
        };
        onEvent?.({
          type: "aborted",
          roomId,
          partialSaved: false,
          room: preservedRoom,
        });
        return {
          userMessage,
          assistantMessage: emptyAssistant,
          rollover: { triggered: false },
          room: preservedRoom,
          toolAudit,
          steps: finalSteps,
          sopActivation,
          engineMode: turnModelInfo.provider,
          aborted: true,
          trace: {
            traceId,
            timestamp: nowIso,
            roomId: preservedRoom.id,
            roomName: preservedRoom.name,
            segmentId: context.segmentId,
            personaName: context.persona.name,
            engineMode: turnModelInfo.provider,
            model: turnModelInfo.model,
            status: "ok",
            userPreview: userText.slice(0, 80),
            timings: { preTurnMs, ttftMs, llmTotalMs, postTurnMs: 0, totalMs: Date.now() - t0 },
            contextStats: {
              systemPromptChars: context.systemPrompt.length,
              windowMessagesCount: context.windowMessages.length,
              inputTokens,
              outputTokens,
            },
            toolEvents: toolTraces,
            sopActivation,
            rolloverTriggered: false,
            bottleneckHint: "运行中追加消息触发断点续传（已保留原用户消息并合并上下文）",
          },
        };
      }

      // Case 2b: Manual Stop during thinking (no text emitted yet) -> rollback user turn cleanly & return text to composer
      const updatedRoom = this.kernel.rollbackAbortedUserTurn(roomId, userMessage.id) || context.room;
      const nowIso = new Date().toISOString();
      const emptyAssistant: ChatMessage = {
        id: `aborted_${Date.now()}`,
        segmentId: context.segmentId,
        role: "assistant",
        content: "",
        createdAt: nowIso,
        estimatedTokens: 0,
        meta: { kind: "normal", aborted: true, steps: finalSteps },
      };
      const isSystemDispatchTurn =
        Boolean(options?.skipPersistUserMessage) ||
        Boolean(options?.groupContextId) ||
        /^\[(主线派单|Task Dispatch)(?=[\s·:\]]|$)/i.test(userText.trim());
      onEvent?.({
        type: "aborted",
        roomId,
        partialSaved: false,
        ...(!isSystemDispatchTurn
          ? { restoredUserText: userText, restoredAttachments: options?.attachments }
          : {}),
        room: updatedRoom,
      });
      return {
        userMessage,
        assistantMessage: emptyAssistant,
        rollover: { triggered: false },
        room: updatedRoom,
        toolAudit,
        steps: finalSteps,
        sopActivation,
        engineMode: turnModelInfo.provider,
        aborted: true,
        trace: {
          traceId,
          timestamp: nowIso,
          roomId: updatedRoom.id,
          roomName: updatedRoom.name,
          segmentId: context.segmentId,
          personaName: context.persona.name,
          engineMode: turnModelInfo.provider,
          model: turnModelInfo.model,
          status: "ok",
          userPreview: userText.slice(0, 80),
          timings: { preTurnMs, ttftMs, llmTotalMs, postTurnMs: 0, totalMs: Date.now() - t0 },
          contextStats: {
            systemPromptChars: context.systemPrompt.length,
            windowMessagesCount: context.windowMessages.length,
            inputTokens,
            outputTokens,
          },
          toolEvents: toolTraces,
          sopActivation,
          rolloverTriggered: false,
          bottleneckHint: "用户在思考阶段停止（已撤回本轮并退回输入框）",
        },
      };
    }

    // One-shot permanent Persona Emergence on first substantive topic (zero extra LLM roundtrip!)
    let effectivePersona = context.persona;
    if (context.personaNeedsInit && !runError) {
      const directCount = this.kernel.listRooms().filter((r) => r.kind === "direct").length;
      const existingNames = this.kernel
        .listPersonas()
        .filter((p) => p.id !== context.persona.id && p.profileInitialized !== false)
        .map((p) => p.name);
      const parsedPayload = extractedInitRaw
        ? parsePersonaInitPayload(
            extractedInitRaw,
            userText,
            Math.max(1, directCount),
            existingNames,
            turnLocale,
          )
        : null;
      const initPayload = parsedPayload || this.kernel.inferFallbackPersonaInit(userText, turnLocale);
      const applied = this.kernel.applyPersonaInitialization(context.persona.id, initPayload);
      if (applied.applied) {
        effectivePersona = applied.persona;
        const freshRoom = this.kernel.getRoom(roomId);
        if (freshRoom) {
          onEvent?.({
            type: "persona_initialized",
            persona: effectivePersona,
            room: freshRoom,
          });
        }
      }
    }

    if (!assistantText) {
      if (latestInteractivePrompt && !runError) {
        assistantText = formatInteractivePromptFallbackText(latestInteractivePrompt, turnLocale);
        onEvent?.({ type: "delta", text: assistantText });
      } else {
        assistantText = runError
          ? `⚠️ 本轮执行失败：${runError}`
          : "（模型返回了空内容，建议在左下角切换模型或检查诊断日志）";
      }
    }

    // Guarantee no lingering "active" steps are ever persisted on error/abort
    for (const step of stepsMap.values()) {
      if (step.state === "active") {
        emitStep({
          ...step,
          state: runError ? "error" : "done",
          durationMs: step.durationMs ?? Date.now() - t0,
        });
      }
    }

    const finalSteps = Array.from(stepsMap.values());
    if (latestPlan.length > 0) {
      emitPlan(finalizePlanOnTurnComplete(latestPlan, runError ? "error" : "done"));
    }
    const finalPlan = latestPlan.length > 0 ? latestPlan : undefined;

    // 3. L2 SOP Post-Turn Hook (with universal black-box window watermark + Post-Turn Action Harvester)
    const tPostStart = Date.now();
    const providerUsageSemantics =
      this.providerRegistry.get(turnModelInfo.provider)?.capabilities.usageSemantics ||
      (isExternalCliMode(turnModelInfo.provider) ? "turn-cumulative" : "per-step");
    const effectiveTurnToolCount = Math.max(
      toolTraces.length,
      rawToolCalls?.length || 0,
    );
    const postRes = this.kernel.postTurn(roomId, assistantText, {
      persona: effectivePersona,
      isTaskBoundary: true,
      toolCalls: toolAudit.length > 0 ? toolAudit : undefined,
      steps: finalSteps,
      plan: finalPlan,
      interactivePrompt: latestInteractivePrompt,
      sopActivation,
      durationMs: Date.now() - t0,
      ...(turnTimedOut ? { timedOut: true } : {}),
      ...(runError ? { error: runError } : {}),
      model: turnModelInfo.model,
      provider: turnModelInfo.provider,
      inputTokens: watermarkInputTokens || inputTokens,
      outputTokens,
      cacheReadTokens,
      usageSemantics: providerUsageSemantics,
      toolCount: effectiveTurnToolCount,
      harvestedPaths: harvestedPaths.size > 0 ? Array.from(harvestedPaths) : undefined,
      rawToolCalls,
    });
    const assistantMessage = postRes.assistantMessage;
    const rollover = await this.attachRolloverBatonIfEnabled(roomId, postRes.rollover, turnSignal);
    const room = this.kernel.getRoom(roomId) || postRes.room;
    const tEnd = Date.now();
    const postTurnMs = tEnd - tPostStart;
    const totalMs = tEnd - t0;

    const timings = {
      preTurnMs,
      ttftMs,
      llmTotalMs,
      postTurnMs,
      totalMs,
    };
    const diag = classifyBottleneck({ timings, toolEvents: toolTraces, error: runError });

    const trace: TurnTrace = {
      traceId,
      timestamp: new Date().toISOString(),
      roomId: room.id,
      roomName: room.name,
      segmentId: context.segmentId,
      personaName: effectivePersona.name,
      engineMode: turnModelInfo.provider,
      model: turnModelInfo.model,
      status: diag.status,
      userPreview: userText.slice(0, 80),
      timings,
      contextStats: {
        systemPromptChars: context.systemPrompt.length,
        windowMessagesCount: context.windowMessages.length,
        inputTokens,
        outputTokens,
        cacheReadTokens,
      },
      toolEvents: toolTraces,
      sopActivation,
      rolloverTriggered: rollover.triggered,
      bottleneckHint: diag.hint,
      error: runError,
    };

    this.kernel.recordTrace(trace);
    console.log(
      `[trace ${trace.traceId}] mode=${trace.engineMode} sop=${sopActivation.mode} status=${trace.status} model=${trace.model} pre=${preTurnMs}ms ttft=${ttftMs ?? "-"}ms llm=${llmTotalMs}ms total=${totalMs}ms steps=${finalSteps.length}`,
    );

    const result: SendMessageResult = {
      userMessage,
      assistantMessage,
      rollover,
      room,
      toolAudit,
      steps: finalSteps,
      plan: finalPlan,
      ...(latestInteractivePrompt ? { interactivePrompt: latestInteractivePrompt } : {}),
      sopActivation,
      engineMode: turnModelInfo.provider,
      trace,
      ...(turnTimedOut ? { timedOut: true, timeoutReason: turnTimeoutReason } : {}),
      ...(runError ? { error: runError } : {}),
    };

    onEvent?.({ type: "done", result });
    return result;
    } finally {
      if (this.activeControllers.get(roomId) === turnController) {
        this.abortOptionsByRoom.delete(roomId);
      }
      releaseTurn();
    }
  }

  /**
   * Parallel Group Cross-Review (📢 群会审):
   * Broadcasts ONE review topic to all group members in parallel.
   * Each member independently produces 1 opinion grounded in their own persona,
   * personal context, and the group's lightweight SOP anchor — then stops (no looping chatter).
   */
  async runGroupReview(
    groupId: string,
    topic: string,
    onEvent?: (event: GroupReviewStreamEvent) => void,
    options?: { memberPersonaIds?: string[]; signal?: AbortSignal; locale?: AppLocale },
  ): Promise<GroupReviewResult> {
    const turnLocale = resolveTurnLocale(topic, options?.locale);
    const isZhTurn = turnLocale === "zh-CN";
    const group = this.kernel.getRoom(groupId);
    if (!group || group.kind !== "group") {
      throw new Error("目标不是有效的群聊");
    }

    const selectedMembers =
      options?.memberPersonaIds && options.memberPersonaIds.length > 0
        ? group.personas.filter((p) => options.memberPersonaIds!.includes(p.id))
        : group.personas;

    if (selectedMembers.length === 0) {
      throw new Error("群聊中没有可参与会审的成员");
    }

    const reviewStartedAt = Date.now();
    const { controller: turnController, release: releaseTurn } = this.createLinkedTurnController(
      groupId,
      options?.signal,
    );
    const turnSignal = turnController.signal;

    try {
      const reviewId = `rev_${crypto.randomBytes(4).toString("hex")}`;
      const reviewModelInfo = this.resolveActiveModelInfo();
      const { summary: sopActivation, promptBlock: sopPromptBlock } =
        await this.kernel.activateSopForQuery(topic, options?.locale);

      if (turnSignal.aborted || !this.isRoomStillEligibleForTurn(groupId, reviewStartedAt)) {
        const latestGroup = this.kernel.getRoom(groupId) || group;
        const abortedTopicMessage: ChatMessage = {
          id: `aborted_review_topic_${Date.now()}`,
          segmentId: latestGroup.activeSegmentId || "seg_001",
          role: "user",
          content: topic,
          createdAt: new Date().toISOString(),
          estimatedTokens: 0,
          meta: { kind: "group_review_topic", reviewId },
        };
        onEvent?.({
          type: "review_aborted",
          reviewId,
          room: latestGroup,
          topicMessage: abortedTopicMessage,
          opinions: [],
        });
        return {
          reviewId,
          room: latestGroup,
          topicMessage: abortedTopicMessage,
          opinions: [],
          sopActivation,
          aborted: true,
        };
      }

      const { topicMessage } = this.kernel.recordGroupReviewTopic(
        groupId,
        topic,
        reviewId,
        sopActivation,
        reviewModelInfo,
      );

      onEvent?.({
        type: "review_started",
        reviewId,
        topicMessage,
        members: selectedMembers.map((p) => ({
          personaId: p.id,
          name: p.name,
          avatar: p.avatar,
          role: p.role,
        })),
        sopActivation,
      });

      const runOneMember = async (persona: Persona): Promise<ChatMessage | null> => {
        if (turnSignal.aborted) return null;
        const mStart = Date.now();
        onEvent?.({
          type: "review_member_start",
          reviewId,
          personaId: persona.id,
          personaName: persona.name,
          personaAvatar: persona.avatar,
          personaRole: persona.role,
        });

        const ctx = this.kernel.buildMemberReviewContext(groupId, persona.id, {
          sopActivation,
          sopPromptBlock,
          locale: turnLocale,
        });

        let text = "";
        let streamedText = "";
        let errMsg: string | undefined;
        let memberAborted = false;

        try {
          if (isExternalCliMode(this.llmConfig.mode)) {
            const reviewCliMode = this.llmConfig.mode;
            const cliPrompt = [
              ctx.systemPrompt,
              "",
              ctx.windowMessages.length > 0
                ? [
                    isZhTurn
                      ? "=== 你近期与用户的关键对话背景（仅供参考） ==="
                      : "=== Recent Context With User (For Reference Only) ===",
                    ...ctx.windowMessages
                      .slice(-4)
                      .map(
                        (m) =>
                          `[${m.role === "user" ? (isZhTurn ? "用户" : "User") : persona.name}] ${m.content.slice(0, 300)}`,
                      ),
                    "",
                  ].join("\n")
                : "",
              isZhTurn ? "=== 本次群会审评审议题 ===" : "=== Group Cross-Review Topic ===",
              topic,
            ].join("\n");

            const reviewOpts: AgyCliRunOptions = {
              model:
                this.llmConfig.model ||
                (reviewCliMode === "gemini-cli" ? "gemini-4-hydrogen-high" : ""),
              prompt: cliPrompt,
              roomId: groupId,
              daemonScopeKey: `${groupId}::${persona.id}`,
              existingSessionId: undefined,
              cwd: this.kernel.resolveDefaultWorkDir(),
              locale: turnLocale,
              signal: turnSignal,
              onPermissionRequest: async (req) => {
                const sopDecision = this.kernel.guardToolCall(ctx.room.id, req.toolName, {
                  target: req.command || req.targetPaths?.[0] || req.detail || req.title,
                  command: req.command,
                  path: req.targetPaths?.[0],
                });
                if (!sopDecision.allowed) {
                  return {
                    allowed: false,
                    decision: "deny_policy" as const,
                    reason: sopDecision.reason || "命中 SOP [x] 硬抑制护栏拦截",
                    capability: "read" as ToolCapability,
                  };
                }
                return this.authManager.authorize(
                  {
                    roomId: ctx.room.id,
                    source: "agy-acp",
                    toolName: req.toolName,
                    title: req.title,
                    detail: req.detail,
                    command: req.command,
                    targetPaths: req.targetPaths,
                    rawOptions: req.rawOptions,
                  },
                  { signal: turnSignal },
                );
              },
              onDelta: (delta: string) => {
                streamedText += delta;
                onEvent?.({
                  type: "review_member_delta",
                  reviewId,
                  personaId: persona.id,
                  text: delta,
                });
              },
            };

            const cliRes =
              reviewCliMode === "gemini-cli"
                ? await runAgyCliTurn(reviewOpts)
                : await runExternalCliTurn(reviewCliMode, reviewOpts);

            if (cliRes.aborted || turnSignal.aborted) {
              memberAborted = true;
              text = (cliRes.text || streamedText).trim();
            } else if (cliRes.ok) {
              text = cliRes.text.trim();
            } else {
              errMsg = cliRes.error || `${reviewCliMode} 会审调用失败`;
              text = `⚠️ 评审生成失败：${errMsg}`;
            }
          } else {
            const model = buildPiModel(this.llmConfig);
            const useLive =
              (this.llmConfig.mode === "zengate" || this.llmConfig.mode === "openai-compatible") &&
              Boolean(this.llmConfig.baseUrl) &&
              Boolean(this.llmConfig.apiKey);

            const agent = new Agent({
              sessionId: `review:${reviewId}:${persona.id}`,
              initialState: {
                systemPrompt: ctx.systemPrompt,
                model,
                thinkingLevel: "off",
                tools: createNativeSopTools(this.kernel, ctx.room.id),
                messages: toPiHistory(ctx.windowMessages.slice(-4), "", this.llmConfig.apiProtocol),
              },
              getApiKey: useLive ? () => this.llmConfig.apiKey : undefined,
              streamFn: useLive ? undefined : createDemoStreamFn(ctx),
              beforeToolCall: async ({ toolCall, args }) => {
                const safeArgs = (args ?? {}) as Record<string, unknown>;
                const decision = this.kernel.guardToolCall(ctx.room.id, toolCall.name, safeArgs);
                if (!decision.allowed) {
                  return { block: true, reason: decision.reason };
                }
                const { capability, targetPaths } = resolvePiToolCapabilityAndPaths(
                  toolCall.name,
                  safeArgs,
                );
                const authDecision = await this.authManager.authorize(
                  {
                    roomId: ctx.room.id,
                    source: "harness-pi",
                    toolName: toolCall.name,
                    capability,
                    title: toolCall.name,
                    targetPaths,
                    detail: JSON.stringify(safeArgs).slice(0, 140),
                  },
                  { signal: turnSignal },
                );
                if (!authDecision.allowed) {
                  return { block: true, reason: authDecision.reason };
                }
                return undefined;
              },
            });

            const unsub = agent.subscribe((ev) => {
              if (ev.type === "message_update") {
                const ame = ev.assistantMessageEvent;
                if (ame.type === "text_delta" && ame.delta) {
                  streamedText += ame.delta;
                  onEvent?.({
                    type: "review_member_delta",
                    reviewId,
                    personaId: persona.id,
                    text: ame.delta,
                  });
                }
              }
            });

            const onMemberAbort = () => {
              try {
                agent.abort();
              } catch {
                // ignore
              }
            };
            turnSignal.addEventListener("abort", onMemberAbort, { once: true });
            try {
              if (!turnSignal.aborted) {
                await agent.prompt(topic);
              }
            } finally {
              turnSignal.removeEventListener("abort", onMemberAbort);
              unsub();
            }

            if (turnSignal.aborted) {
              memberAborted = true;
              text = streamedText.trim();
            } else {
              const assistantMessages = agent.state.messages.filter(
                (m): m is AssistantMessage => m.role === "assistant",
              );
              const last = assistantMessages[assistantMessages.length - 1];
              if (last?.errorMessage) {
                errMsg = last.errorMessage;
                text = `⚠️ 评审生成失败：${errMsg}`;
              } else if (last) {
                text = last.content
                  .filter((c): c is { type: "text"; text: string } => c.type === "text")
                  .map((c) => c.text)
                  .join("\n")
                  .trim();
              }
            }
          }
        } catch (err) {
          if (turnSignal.aborted) {
            memberAborted = true;
            text = streamedText.trim();
          } else {
            errMsg = (err as Error).message;
            text = `⚠️ 评审生成异常：${errMsg}`;
          }
        }

        if (memberAborted && !text) {
          return null;
        }
        if (!this.isRoomStillEligibleForTurn(groupId, reviewStartedAt)) {
          return null;
        }

        if (!text) {
          text = "（本轮未产出评审正文）";
        }

        const durationMs = Date.now() - mStart;
        const savedMsg = this.kernel.recordGroupReviewOpinion(groupId, {
          reviewId,
          persona,
          content: memberAborted ? `${text}\n\n*（已手动停止）*` : text,
          durationMs,
          status: errMsg ? "error" : "done",
          model: reviewModelInfo.model,
          provider: reviewModelInfo.provider,
        });

        onEvent?.({
          type: "review_member_done",
          reviewId,
          personaId: persona.id,
          message: savedMsg,
          durationMs,
          error: errMsg,
        });

        return savedMsg;
      };

      // Cap parallel external CLI child processes to avoid local CPU/rate-limit spikes while preserving true parallelism
      const maxConcurrency = isExternalCliMode(this.llmConfig.mode) ? 3 : selectedMembers.length;
      const rawOpinions: Array<ChatMessage | null> = new Array(selectedMembers.length).fill(null);
      let nextIdx = 0;
      const workers = Array.from(
        { length: Math.min(maxConcurrency, selectedMembers.length) },
        async () => {
          while (nextIdx < selectedMembers.length && !turnSignal.aborted) {
            const i = nextIdx;
            nextIdx += 1;
            rawOpinions[i] = await runOneMember(selectedMembers[i]);
          }
        },
      );
      await Promise.all(workers);
      const opinions = rawOpinions.filter((m): m is ChatMessage => m !== null);
      if (!this.isRoomStillEligibleForTurn(groupId, reviewStartedAt)) {
        onEvent?.({
          type: "review_aborted",
          reviewId,
          room: group,
          topicMessage,
          opinions,
        });
        return {
          reviewId,
          room: group,
          topicMessage,
          opinions,
          aborted: true,
        };
      }
      const updatedGroup = this.kernel.finishGroupReview(groupId, topic);

      if (turnSignal.aborted) {
        onEvent?.({
          type: "review_aborted",
          reviewId,
          room: updatedGroup,
          topicMessage,
          opinions,
        });
        return {
          reviewId,
          room: updatedGroup,
          topicMessage,
          opinions,
          sopActivation,
          aborted: true,
        };
      }

      onEvent?.({
        type: "review_done",
        reviewId,
        room: updatedGroup,
        topicMessage,
        opinions,
      });

      return {
        reviewId,
        room: updatedGroup,
        topicMessage,
        opinions,
        sopActivation,
      };
    } finally {
      releaseTurn();
    }
  }
}
