export type SandboxMode = "read-only" | "workspace-write" | "full-access";

export type ApprovalPolicy = "on-request" | "auto-safe" | "never";

export type PermissionAction = "allow" | "ask" | "deny";

export type ApprovalRiskLevel = "normal" | "sensitive" | "high";

export type SecurityReviewRiskTier = "low" | "medium" | "high" | "critical";
export type SecurityReviewRecommendation = "approve" | "caution" | "reject";
export type SecurityReviewTargetScope = "local" | "remote" | "mixed" | "unknown";

export interface SecuritySecondaryReview {
  /** 1 (minimal) to 10 (catastrophic) risk score. */
  riskScore: number;
  riskTier: SecurityReviewRiskTier;
  /** Whether this action affects the local host, a remote host, or both. */
  targetScope: SecurityReviewTargetScope;
  /** Concrete target label, e.g. "远程主机 192.168.50.34" or "本机 macOS". */
  targetLabel?: string;
  /** True if purely read-only inspection (no writes/deletes/formats). */
  readOnly: boolean;
  /** True if effects can be undone cleanly without data loss. */
  reversible: boolean;
  /** Plain-language 1-2 sentence explanation of what the command actually does. */
  plainSummary: string;
  /** Concrete affected objects (disks, directories, services, credentials). */
  impactScope: string;
  /** Alignment with user's latest stated intent + hidden side-effect/smuggling check. */
  intentAlignment: string;
  /** Explicit warnings if suspicious local smuggling, scope creep, or irreversible destruction is spotted. */
  warnings?: string[];
  /** Advisory recommendation (AI NEVER auto-approves; human always decides). */
  recommendation: SecurityReviewRecommendation;
  /** Reviewer source: "ai" when analyzed by secondary LLM, "heuristic_fallback" on timeout/offline. */
  source: "ai" | "heuristic_fallback";
  /** Model used for secondary review (if AI). */
  modelUsed?: string;
  /** Wall-clock milliseconds spent on secondary review. */
  durationMs: number;
}

export type SecondarySecurityReviewerFn = (ctx: {
  request: PendingApprovalRequest;
  userIntent?: string;
  signal?: AbortSignal;
}) => Promise<SecuritySecondaryReview | null>;

export type ToolCapability =
  | "read"
  | "edit"
  | "bash"
  | "web"
  | "mcp"
  | "external_directory"
  | "orchestrate";

export type PermissionProfilePreset = "readonly" | "workspace" | "full-auto";

export type ManagerDispatchMode = "allow" | "ask";

export type CreatedEmployeePresetPolicy = "inherit" | PermissionProfilePreset;

export interface WorkspaceGovernanceConfig {
  /** Daily auto-approved dispatch budget per manager (0 = disabled; exceeding triggers one-shot daily unlock card). */
  dispatchDailyBudget: number;
  /** Default orchestrate mode when promoting a partner to manager ("allow" = auto within budget, "ask" = confirm each). */
  defaultManagerMode: ManagerDispatchMode;
  /** Default permission preset for new employees created by a manager via tedcub_workspace.create. */
  createdEmployeeDefaultPreset: CreatedEmployeePresetPolicy;
}

export interface CommandRule {
  pattern: string;
  action: PermissionAction;
  note?: string;
}

export interface HarnessAuthPolicy {
  version: number;
  preset: PermissionProfilePreset;
  sandboxMode: SandboxMode;
  approvalPolicy: ApprovalPolicy;
  allowedDirectories: string[];
  capabilities: Record<ToolCapability, PermissionAction>;
  commandRules: CommandRule[];
  deniedPaths: string[];
  governance?: WorkspaceGovernanceConfig;
  updatedAt: string;
}

export type PermissionSource = "harness-pi" | "agy-acp" | "mcp" | "external-agent";

export interface PermissionOptionMeta {
  optionId: string;
  name?: string;
  kind?: string;
}

export interface PermissionCheckInput {
  roomId?: string;
  source: PermissionSource;
  toolName: string;
  capability?: ToolCapability;
  title: string;
  detail?: string;
  command?: string;
  targetPaths?: string[];
  rawOptions?: PermissionOptionMeta[];
  /** Latest user task intent (optional context for AI secondary security review). */
  userIntent?: string;
}

export interface TaskLeaseGrant {
  roomId: string;
  grantedAt: string;
  lastActiveAt: string;
  expiresAt: string;
  idleTtlMs: number;
  maxDurationMs: number;
  activeTurnCount: number;
  scopeLabel?: string;
}

export interface PendingApprovalRequest {
  requestId: string;
  roomId?: string;
  source: PermissionSource;
  toolName: string;
  capability: ToolCapability;
  title: string;
  detail?: string;
  command?: string;
  targetPaths?: string[];
  reason: string;
  createdAt: string;
  /** Security risk tier for UI emphasis & confirmation semantics ("sensitive" = protected path, "high" = high-risk command). */
  riskLevel?: ApprovalRiskLevel;
  /** Matched security rule pattern (e.g. `~/.ssh`, `.env`, `sudo *`) displayed in the confirmation card. */
  matchedRule?: string;
  /** When false, allow_session / allow_always are demoted to allow_once and nothing is persisted. */
  rememberable?: boolean;
  /** When true, allow_session stays strictly in-memory for the current process (never persisted to SQLite/disk) and allow_always is forbidden. */
  ephemeralSessionGrant?: boolean;
  /**
   * When true, the user may grant an in-memory, room-scoped Task Lease ("本段任务临时通行")
   * that auto-approves routine non-core gates for the current task (with idle auto-expiry &
   * one-click revocation) while STILL hard-blocking catastrophic core redlines and prompting
   * one-shot on irreversible disk formatting / block writes / secret credentials.
   */
  taskLeaseEligible?: boolean;
  /** Normalized remote host/IP when this confirmation targets an external machine over SSH/SCP/Expect (never local host). */
  remoteHost?: string;
  /** Structured secondary risk assessment produced before presenting the approval card (advisory only). */
  secondaryReview?: SecuritySecondaryReview;
}

export type ApprovalDecision =
  | "allow_once"
  | "allow_session"
  | "allow_task_lease"
  | "allow_always"
  | "deny";

export interface AuthorizationResult {
  allowed: boolean;
  decision:
    | "allow_policy"
    | "allow_session_grant"
    | "allow_task_lease_grant"
    | "allow_once"
    | "allow_session"
    | "allow_task_lease"
    | "allow_always"
    | "deny_policy"
    | "deny_user"
    | "deny_timeout"
    | "deny_aborted";
  reason: string;
  capability: ToolCapability;
  requestId?: string;
  /** True when approval was granted via an in-memory-only sensitive-path grant (downstream CLIs must receive allow_once so Tedcub stays in the loop). */
  ephemeralSessionGrant?: boolean;
  /** True when denied specifically by a SOP trails `[x]` guardrail (eligible for single-item skip & auto-continue). */
  sopGuardBlocked?: boolean;
  /** True when deferred by host compute traffic-light gate (eligible for auto-continue / timer wakeup). */
  resourceDeferred?: boolean;
  /** Host compute slot kind associated with `resourceDeferred`. */
  resourceKind?: "heavy" | "scan";
}

export interface AuthAuditEntry {
  id: string;
  timestamp: string;
  roomId?: string;
  source: PermissionSource;
  toolName: string;
  capability: ToolCapability;
  title: string;
  detail?: string;
  allowed: boolean;
  decision: AuthorizationResult["decision"];
  reason: string;
}
