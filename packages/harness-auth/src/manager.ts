import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  createPresetPolicy,
  evaluatePolicy,
  migrateLegacyCommandRules,
  normalizeDirPath,
  normalizeWorkspaceGovernance,
} from "./policy.js";
import type {
  ApprovalDecision,
  AuthAuditEntry,
  AuthorizationResult,
  HarnessAuthPolicy,
  PendingApprovalRequest,
  PermissionCheckInput,
  PermissionProfilePreset,
  SecondarySecurityReviewerFn,
  SecuritySecondaryReview,
  ToolCapability,
} from "./types.js";

export interface RoomAuthResolution {
  policy: HarnessAuthPolicy;
  sessionGrants?: Iterable<string>;
}

export type RoomAuthResolver = (roomId: string) => RoomAuthResolution | null | undefined;

export type RoomAuthGrantHandler = (params: {
  roomId: string;
  decision: "allow_session" | "allow_always";
  grantKey: string;
  capability: ToolCapability;
  targetPaths: string[];
}) => void;

interface PendingEntry {
  request: PendingApprovalRequest;
  grantKey: string;
  targetPaths: string[];
  resolve: (decision: ApprovalDecision | "timeout" | "aborted") => void;
  timer: NodeJS.Timeout;
  cleanupAbort?: () => void;
}

export type AuthEvent =
  | { type: "permission_request"; request: PendingApprovalRequest }
  | {
      type: "permission_resolved";
      requestId: string;
      roomId?: string;
      allowed: boolean;
      decision: AuthorizationResult["decision"];
      reason: string;
    };

export type AuthEventListener = (ev: AuthEvent) => void;

export interface HarnessAuthManagerOptions {
  dataDir: string;
  defaultAllowedDirectories?: string[];
  /** Runtime read-only directories (e.g. bundled skills) auto-allowed for read without persisting into writable allowedDirectories. */
  readOnlyAllowedDirectories?: string[];
  approvalTimeoutMs?: number;
  /** Optional per-room effective policy & persisted grant resolver (Layer 2A/2C hook). */
  resolveRoomAuth?: RoomAuthResolver;
  /** Optional persistence hook when user clicks allow_session / allow_always inside a specific room. */
  onRoomAuthGrant?: RoomAuthGrantHandler;
  /** Optional read-only secondary security reviewer invoked ONLY when `action === "ask"`. Advisory only. */
  secondaryReviewer?: SecondarySecurityReviewerFn;
  /** Hard timeout cap (ms) for secondary security review before falling back without blocking approval. Default 6500ms. */
  secondaryReviewTimeoutMs?: number;
}

/**
 * Cross-platform Harness Authorization Manager (Layer 2B).
 * Combines Codex-style sandbox/approval modes with OpenCode-style capability rules
 * and an async interactive ApprovalGate shared by BOTH our own Pi Harness tools
 * AND external CLI/IDE runner plugins (like `agy acp`).
 */
export class HarnessAuthManager {
  private readonly policyFilePath: string;
  private readonly approvalTimeoutMs: number;
  private readonly readOnlyAllowedDirectories: string[];
  private policy: HarnessAuthPolicy;
  private readonly sessionGrants = new Map<string, Set<string>>();
  private readonly pending = new Map<string, PendingEntry>();
  private readonly auditLog: AuthAuditEntry[] = [];
  private readonly listeners = new Set<AuthEventListener>();
  private resolveRoomAuth?: RoomAuthResolver;
  private onRoomAuthGrant?: RoomAuthGrantHandler;
  private secondaryReviewer?: SecondarySecurityReviewerFn;
  private secondaryReviewTimeoutMs: number;

  constructor(opts: HarnessAuthManagerOptions) {
    this.policyFilePath = path.join(opts.dataDir, "permissions.json");
    this.approvalTimeoutMs = opts.approvalTimeoutMs ?? 5 * 60 * 1000;
    this.readOnlyAllowedDirectories = Array.from(
      new Set((opts.readOnlyAllowedDirectories || []).map((d) => d.trim()).filter(Boolean)),
    );
    this.resolveRoomAuth = opts.resolveRoomAuth;
    this.onRoomAuthGrant = opts.onRoomAuthGrant;
    this.secondaryReviewer = opts.secondaryReviewer;
    this.secondaryReviewTimeoutMs = opts.secondaryReviewTimeoutMs ?? 6_500;
    this.policy = this.loadOrInitPolicy(opts.defaultAllowedDirectories || []);
  }

  setRoomAuthHooks(hooks: {
    resolveRoomAuth?: RoomAuthResolver;
    onRoomAuthGrant?: RoomAuthGrantHandler;
  }): void {
    this.resolveRoomAuth = hooks.resolveRoomAuth;
    this.onRoomAuthGrant = hooks.onRoomAuthGrant;
  }

  setSecondaryReviewer(
    reviewer?: SecondarySecurityReviewerFn,
    options?: { timeoutMs?: number },
  ): void {
    this.secondaryReviewer = reviewer;
    if (typeof options?.timeoutMs === "number" && options.timeoutMs > 0) {
      this.secondaryReviewTimeoutMs = options.timeoutMs;
    }
  }

  private loadOrInitPolicy(defaultAllowedDirs: string[]): HarnessAuthPolicy {
    try {
      if (fs.existsSync(this.policyFilePath)) {
        const raw = fs.readFileSync(this.policyFilePath, "utf-8");
        const parsed = JSON.parse(raw) as Partial<HarnessAuthPolicy>;
        const activePreset = parsed.preset || "readonly";
        const base = createPresetPolicy(activePreset, defaultAllowedDirs);
        const rawCommandRules = Array.isArray(parsed.commandRules)
          ? parsed.commandRules
          : base.commandRules;
        const migratedCommandRules = migrateLegacyCommandRules(rawCommandRules, activePreset);
        const didMigrateRules =
          Array.isArray(parsed.commandRules) &&
          (migratedCommandRules.length !== rawCommandRules.length ||
            migratedCommandRules.some(
              (r, idx) =>
                r.action !== rawCommandRules[idx]?.action ||
                r.pattern !== rawCommandRules[idx]?.pattern,
            ));
        const loaded: HarnessAuthPolicy = {
          ...base,
          ...parsed,
          capabilities: {
            ...base.capabilities,
            ...(parsed.capabilities || {}),
          },
          allowedDirectories: Array.isArray(parsed.allowedDirectories)
            ? parsed.allowedDirectories
            : base.allowedDirectories,
          commandRules: migratedCommandRules,
          deniedPaths: Array.isArray(parsed.deniedPaths)
            ? parsed.deniedPaths
            : base.deniedPaths,
          governance: normalizeWorkspaceGovernance(parsed.governance),
        };
        if (didMigrateRules) {
          this.savePolicy(loaded);
        }
        return loaded;
      }
    } catch {
      // Fall through to clean default policy
    }
    // Fresh installs always start in the safest read-only baseline; users opt-in to write/full-auto.
    const fresh = createPresetPolicy("readonly", defaultAllowedDirs);
    this.savePolicy(fresh);
    return fresh;
  }

  private savePolicy(next: HarnessAuthPolicy): void {
    try {
      fs.mkdirSync(path.dirname(this.policyFilePath), { recursive: true });
      fs.writeFileSync(this.policyFilePath, `${JSON.stringify(next, null, 2)}\n`, "utf-8");
    } catch {
      // Ignore write failures in read-only test contexts
    }
  }

  private emit(ev: AuthEvent): void {
    for (const fn of Array.from(this.listeners)) {
      try {
        fn(ev);
      } catch {
        // Ignore subscriber error
      }
    }
  }

  subscribe(listener: AuthEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getPolicy(): HarnessAuthPolicy {
    return structuredClone(this.policy);
  }

  getEffectivePolicy(roomId?: string): HarnessAuthPolicy {
    if (roomId && this.resolveRoomAuth) {
      const resolved = this.resolveRoomAuth(roomId);
      if (resolved?.policy) {
        return structuredClone(resolved.policy);
      }
    }
    return this.getPolicy();
  }

  applyPreset(preset: PermissionProfilePreset): HarnessAuthPolicy {
    const PRESET_RANK: Record<PermissionProfilePreset, number> = {
      readonly: 0,
      workspace: 1,
      "full-auto": 2,
    };
    const prevRank = PRESET_RANK[this.policy.preset];
    const next = createPresetPolicy(preset, this.policy.allowedDirectories);
    next.governance = normalizeWorkspaceGovernance(this.policy.governance);
    this.policy = next;
    this.savePolicy(next);
    if (PRESET_RANK[preset] >= prevRank) {
      this.reconcilePendingForRoom();
    }
    return this.getPolicy();
  }

  updatePolicy(patch: Partial<HarnessAuthPolicy>): HarnessAuthPolicy {
    const PRESET_RANK: Record<PermissionProfilePreset, number> = {
      readonly: 0,
      workspace: 1,
      "full-auto": 2,
    };
    const prevPreset = this.policy.preset;
    const prevGovernance = normalizeWorkspaceGovernance(this.policy.governance);
    const base = patch.preset && patch.preset !== this.policy.preset
      ? createPresetPolicy(patch.preset, patch.allowedDirectories ?? this.policy.allowedDirectories)
      : this.policy;

    const targetPreset = patch.preset ?? base.preset;
    const next: HarnessAuthPolicy = {
      ...base,
      ...patch,
      capabilities: {
        ...base.capabilities,
        ...(patch.capabilities || {}),
      },
      allowedDirectories: Array.isArray(patch.allowedDirectories)
        ? Array.from(new Set(patch.allowedDirectories.map((d) => d.trim()).filter(Boolean)))
        : base.allowedDirectories,
      commandRules: migrateLegacyCommandRules(
        Array.isArray(patch.commandRules) ? patch.commandRules : base.commandRules,
        targetPreset,
      ),
      deniedPaths: Array.isArray(patch.deniedPaths) ? patch.deniedPaths : base.deniedPaths,
      governance: normalizeWorkspaceGovernance(patch.governance, prevGovernance),
      updatedAt: new Date().toISOString(),
    };
    this.policy = next;
    this.savePolicy(next);
    if (PRESET_RANK[next.preset] >= PRESET_RANK[prevPreset]) {
      this.reconcilePendingForRoom();
    }
    return this.getPolicy();
  }

  addAllowedDirectory(dirPath: string): HarnessAuthPolicy {
    const trimmed = dirPath.trim();
    if (!trimmed) return this.getPolicy();
    const norm = normalizeDirPath(trimmed);
    const exists = this.policy.allowedDirectories.some((d) => normalizeDirPath(d) === norm);
    if (!exists) {
      this.policy = {
        ...this.policy,
        allowedDirectories: [...this.policy.allowedDirectories, trimmed],
        updatedAt: new Date().toISOString(),
      };
      this.savePolicy(this.policy);
      this.reconcilePendingForRoom();
    }
    return this.getPolicy();
  }

  removeAllowedDirectory(dirPath: string): HarnessAuthPolicy {
    const norm = normalizeDirPath(dirPath);
    this.policy = {
      ...this.policy,
      allowedDirectories: this.policy.allowedDirectories.filter(
        (d) => d !== dirPath && normalizeDirPath(d) !== norm,
      ),
      updatedAt: new Date().toISOString(),
    };
    this.savePolicy(this.policy);
    return this.getPolicy();
  }

  clearSessionGrants(roomId?: string): void {
    if (roomId) {
      this.sessionGrants.delete(roomId);
    } else {
      this.sessionGrants.clear();
    }
  }

  /** Lists live in-memory session grants (including ephemeral remote_host:* and sensitive_path:* leases) for a room. */
  listSessionGrants(roomId: string): string[] {
    const set = this.sessionGrants.get(roomId);
    return set ? Array.from(set) : [];
  }

  /** Revokes a single in-memory session grant (e.g. remote_host:192.168.50.34) for a room immediately. */
  revokeSessionGrant(roomId: string, grantKey: string): boolean {
    const set = this.sessionGrants.get(roomId);
    if (!set) return false;
    const removed = set.delete(grantKey);
    if (set.size === 0) {
      this.sessionGrants.delete(roomId);
    }
    return removed;
  }

  listPending(roomId?: string): PendingApprovalRequest[] {
    const all = Array.from(this.pending.values()).map((e) => e.request);
    return roomId ? all.filter((r) => !r.roomId || r.roomId === roomId) : all;
  }

  /**
   * Immediately cancels and rejects all pending interactive approval requests belonging to a room
   * (e.g. when the room is deleted, cleared, hidden, or terminated by the process whitelist reaper).
   */
  cancelPendingForRoom(
    roomId: string,
    options?: { clearSessionGrants?: boolean },
  ): number {
    let cancelled = 0;
    for (const [requestId, entry] of Array.from(this.pending.entries())) {
      if (entry.request.roomId !== roomId) continue;
      clearTimeout(entry.timer);
      entry.cleanupAbort?.();
      this.pending.delete(requestId);
      entry.resolve("aborted");
      cancelled += 1;
    }
    if (options?.clearSessionGrants) {
      this.sessionGrants.delete(roomId);
    }
    return cancelled;
  }

  /**
   * Re-evaluates in-flight pending interactive approvals after a policy/preset upgrade
   * (e.g. user switches a paused `workspace` room to `full-auto` while an approval card is open).
   * - Requests now permitted (`action === "allow"`) auto-resolve as `allow_once` in 0ms so the
   *   waiting turn continues seamlessly without requiring a second click;
   * - Requests now hard-blocked (`action === "deny"`) auto-resolve as `deny`;
   * - Requests still requiring confirmation (`action === "ask"`) remain pending untouched.
   */
  reconcilePendingForRoom(roomId?: string): { autoApproved: number; autoDenied: number } {
    let autoApproved = 0;
    let autoDenied = 0;
    for (const [requestId, entry] of Array.from(this.pending.entries())) {
      if (roomId && entry.request.roomId !== roomId) continue;
      // Skip non-policy cross-room manager orchestration one-shot prompts (`tedcub_workspace.*`)
      if (entry.request.capability === "orchestrate") continue;
      const reEval = this.evaluateStatic({
        roomId: entry.request.roomId,
        source: entry.request.source,
        toolName: entry.request.toolName,
        capability: entry.request.capability,
        title: entry.request.title,
        detail: entry.request.detail,
        command: entry.request.command,
        targetPaths: entry.request.targetPaths,
      });
      if (reEval.action === "allow") {
        if (this.resolveRequest(requestId, "allow_once")) {
          autoApproved += 1;
        }
      } else if (reEval.action === "deny") {
        if (this.resolveRequest(requestId, "deny")) {
          autoDenied += 1;
        }
      }
    }
    return { autoApproved, autoDenied };
  }

  getAuditLog(limit = 30, roomId?: string): AuthAuditEntry[] {
    const filtered = roomId ? this.auditLog.filter((a) => a.roomId === roomId) : this.auditLog;
    return filtered.slice(-limit).reverse();
  }

  private recordAudit(
    input: PermissionCheckInput,
    result: AuthorizationResult,
  ): void {
    this.auditLog.push({
      id: `aud_${crypto.randomBytes(4).toString("hex")}`,
      timestamp: new Date().toISOString(),
      roomId: input.roomId,
      source: input.source,
      toolName: input.toolName,
      capability: result.capability,
      title: input.title,
      detail: input.command || input.detail,
      allowed: result.allowed,
      decision: result.decision,
      reason: result.reason,
    });
    if (this.auditLog.length > 200) {
      this.auditLog.splice(0, this.auditLog.length - 200);
    }
  }

  resolveRequest(requestId: string, decisionIn: ApprovalDecision): boolean {
    const entry = this.pending.get(requestId);
    if (!entry) return false;
    let decision: ApprovalDecision = decisionIn;
    if (entry.request.rememberable === false && decision !== "deny") {
      decision = "allow_once";
    } else if (entry.request.ephemeralSessionGrant === true && decision === "allow_always") {
      decision = "allow_session";
    }
    clearTimeout(entry.timer);
    entry.cleanupAbort?.();
    this.pending.delete(requestId);

    const roomId = entry.request.roomId;
    const roomKey = roomId || "__global__";
    if (decision === "allow_session") {
      let set = this.sessionGrants.get(roomKey);
      if (!set) {
        set = new Set<string>();
        this.sessionGrants.set(roomKey, set);
      }
      set.add(entry.grantKey);
      // Ephemeral sensitive-path grants stay strictly in memory (auto-revoked on restart/clear)
      if (roomId && this.onRoomAuthGrant && entry.request.ephemeralSessionGrant !== true) {
        this.onRoomAuthGrant({
          roomId,
          decision: "allow_session",
          grantKey: entry.grantKey,
          capability: entry.request.capability,
          targetPaths: entry.targetPaths,
        });
      }
    } else if (decision === "allow_always") {
      if (roomId && this.onRoomAuthGrant) {
        this.onRoomAuthGrant({
          roomId,
          decision: "allow_always",
          grantKey: entry.grantKey,
          capability: entry.request.capability,
          targetPaths: entry.targetPaths,
        });
      } else if (entry.request.capability === "external_directory" && entry.targetPaths.length > 0) {
        for (const tp of entry.targetPaths) {
          this.addAllowedDirectory(tp);
        }
      } else {
        this.updatePolicy({
          capabilities: {
            ...this.policy.capabilities,
            [entry.request.capability]: "allow",
          },
        });
      }
    }

    entry.resolve(decision);
    return true;
  }

  private awaitUserDecision(
    request: PendingApprovalRequest,
    grantKey: string,
    targetPaths: string[],
    options?: { signal?: AbortSignal; onPending?: (request: PendingApprovalRequest) => void },
  ): Promise<ApprovalDecision | "timeout" | "aborted"> {
    const requestId = request.requestId;
    return new Promise<ApprovalDecision | "timeout" | "aborted">((resolve) => {
      if (options?.signal?.aborted) {
        resolve("aborted");
        return;
      }

      const timer = setTimeout(() => {
        const existing = this.pending.get(requestId);
        if (existing) {
          existing.cleanupAbort?.();
          this.pending.delete(requestId);
          resolve("timeout");
        }
      }, this.approvalTimeoutMs);
      timer.unref();

      let cleanupAbort: (() => void) | undefined;
      if (options?.signal) {
        const onAbort = () => {
          const existing = this.pending.get(requestId);
          if (existing) {
            clearTimeout(existing.timer);
            this.pending.delete(requestId);
            resolve("aborted");
          }
        };
        options.signal.addEventListener("abort", onAbort, { once: true });
        cleanupAbort = () => options.signal?.removeEventListener("abort", onAbort);
      }

      this.pending.set(requestId, {
        request,
        grantKey,
        targetPaths,
        resolve,
        timer,
        cleanupAbort,
      });

      options?.onPending?.(request);
      this.emit({ type: "permission_request", request });
    });
  }

  /**
   * One-shot, non-rememberable human approval for cross-room orchestration (Layer 2B).
   * Resolves with the user's outcome; never persists any grant (see PendingApprovalRequest.rememberable).
   */
  async requestOneShotApproval(input: {
    roomId?: string;
    toolName: string;
    title: string;
    detail?: string;
    reason: string;
    capability?: ToolCapability;
    onPending?: (request: PendingApprovalRequest) => void;
  }): Promise<{ allowed: boolean; decision: "allow_once" | "deny_user" | "deny_timeout"; requestId: string }> {
    const requestId = `perm_${crypto.randomBytes(5).toString("hex")}`;
    const request: PendingApprovalRequest = {
      requestId,
      roomId: input.roomId,
      source: "mcp",
      toolName: input.toolName,
      capability: input.capability ?? "orchestrate",
      title: input.title,
      detail: input.detail,
      reason: input.reason,
      createdAt: new Date().toISOString(),
      rememberable: false,
    };
    const outcome = await this.awaitUserDecision(request, `mcp:${input.toolName}`, [], {
      onPending: input.onPending,
    });
    const allowed = outcome === "allow_once" || outcome === "allow_session" || outcome === "allow_always";
    this.emit({
      type: "permission_resolved",
      requestId,
      roomId: input.roomId,
      allowed,
      decision: allowed ? "allow_once" : outcome === "timeout" ? "deny_timeout" : "deny_user",
      reason: allowed ? "用户已批准本次执行" : outcome === "timeout" ? "等待用户确认超时，已自动拒绝" : "用户拒绝了本次操作",
    });
    return {
      allowed,
      decision: allowed ? "allow_once" : outcome === "timeout" ? "deny_timeout" : "deny_user",
      requestId,
    };
  }

  /**
   * Synchronous zero-IO policy evaluation for observational circuit-breakers (`onRawToolCall`),
   * using the exact same per-room effective policy & in-memory grant snapshot as `authorize()`.
   */
  evaluateStatic(input: PermissionCheckInput): ReturnType<typeof evaluatePolicy> {
    const roomKey = input.roomId || "__global__";
    const roomResolved = input.roomId ? this.resolveRoomAuth?.(input.roomId) : undefined;
    const effectivePolicy = roomResolved?.policy ?? this.policy;
    const grants = new Set<string>(this.sessionGrants.get(roomKey) || []);
    if (roomResolved?.sessionGrants) {
      for (const g of roomResolved.sessionGrants) {
        grants.add(g);
      }
    }
    return evaluatePolicy(
      effectivePolicy,
      input,
      grants,
      this.readOnlyAllowedDirectories,
    );
  }

  async authorize(
    input: PermissionCheckInput,
    options?: {
      signal?: AbortSignal;
      onReviewing?: (draftRequest: PendingApprovalRequest) => void;
      onPending?: (request: PendingApprovalRequest) => void;
      secondaryReviewer?: SecondarySecurityReviewerFn;
      reviewTimeoutMs?: number;
      skipSecondaryReview?: boolean;
    },
  ): Promise<AuthorizationResult> {
    const roomKey = input.roomId || "__global__";
    const roomResolved = input.roomId ? this.resolveRoomAuth?.(input.roomId) : undefined;
    const effectivePolicy = roomResolved?.policy ?? this.policy;
    const grants = new Set<string>(this.sessionGrants.get(roomKey) || []);
    if (roomResolved?.sessionGrants) {
      for (const g of roomResolved.sessionGrants) {
        grants.add(g);
      }
    }
    const evaluated = evaluatePolicy(
      effectivePolicy,
      input,
      grants,
      this.readOnlyAllowedDirectories,
    );

    if (evaluated.action === "allow") {
      const res: AuthorizationResult = {
        allowed: true,
        decision: grants?.has(evaluated.grantKey)
          ? "allow_session_grant"
          : "allow_policy",
        reason: evaluated.reason,
        capability: evaluated.capability,
      };
      this.recordAudit(input, res);
      return res;
    }

    if (evaluated.action === "deny") {
      const res: AuthorizationResult = {
        allowed: false,
        decision: "deny_policy",
        reason: evaluated.reason,
        capability: evaluated.capability,
      };
      this.recordAudit(input, res);
      return res;
    }

    // Action === "ask": optionally run read-only secondary security review BEFORE presenting the approval card.
    // SECURITY INVARIANT: Secondary review is strictly advisory (fills `request.secondaryReview` only)
    // and can NEVER convert `ask` into `allow` or bypass human confirmation.
    const requestId = `perm_${crypto.randomBytes(5).toString("hex")}`;
    const request: PendingApprovalRequest = {
      requestId,
      roomId: input.roomId,
      source: input.source,
      toolName: input.toolName,
      capability: evaluated.capability,
      title: input.title,
      detail: input.detail,
      command: input.command,
      targetPaths: evaluated.targetPaths.length > 0 ? evaluated.targetPaths : undefined,
      reason: evaluated.reason,
      createdAt: new Date().toISOString(),
      ...(evaluated.riskLevel ? { riskLevel: evaluated.riskLevel } : {}),
      ...(evaluated.matchedRule ? { matchedRule: evaluated.matchedRule } : {}),
      ...(evaluated.rememberable !== undefined ? { rememberable: evaluated.rememberable } : {}),
      ...(evaluated.ephemeralSessionGrant
        ? { ephemeralSessionGrant: evaluated.ephemeralSessionGrant }
        : {}),
      ...(evaluated.remoteHost ? { remoteHost: evaluated.remoteHost } : {}),
    };

    const activeReviewer = options?.skipSecondaryReview
      ? undefined
      : (options?.secondaryReviewer ?? this.secondaryReviewer);
    if (activeReviewer && !options?.signal?.aborted) {
      options?.onReviewing?.(request);
      const timeoutMs = Math.max(500, options?.reviewTimeoutMs ?? this.secondaryReviewTimeoutMs);
      const reviewCtrl = new AbortController();
      const onParentAbort = () => reviewCtrl.abort();
      options?.signal?.addEventListener("abort", onParentAbort, { once: true });
      let reviewTimer: NodeJS.Timeout | undefined;
      try {
        const review = await Promise.race<SecuritySecondaryReview | null>([
          activeReviewer({
            request,
            userIntent: input.userIntent,
            signal: reviewCtrl.signal,
          }).catch(() => null),
          new Promise<null>((resolve) => {
            reviewTimer = setTimeout(() => {
              reviewCtrl.abort();
              resolve(null);
            }, timeoutMs);
            reviewTimer.unref();
          }),
        ]);
        if (review && typeof review === "object" && typeof review.plainSummary === "string") {
          request.secondaryReview = review;
        }
      } finally {
        if (reviewTimer) clearTimeout(reviewTimer);
        options?.signal?.removeEventListener("abort", onParentAbort);
      }
      if (options?.signal?.aborted) {
        const abortedRes: AuthorizationResult = {
          allowed: false,
          decision: "deny_aborted",
          reason: "对话已中止，取消授权请求",
          capability: evaluated.capability,
          requestId,
        };
        this.recordAudit(input, abortedRes);
        return abortedRes;
      }
    }

    const userOutcome = await this.awaitUserDecision(
      request,
      evaluated.grantKey,
      evaluated.targetPaths,
      options,
    );

    let result: AuthorizationResult;
    if (
      userOutcome === "allow_once" ||
      userOutcome === "allow_session" ||
      userOutcome === "allow_always"
    ) {
      const reasonMap: Record<ApprovalDecision, string> = {
        allow_once: "用户已批准本次执行",
        allow_session: request.remoteHost
          ? `用户已批准本聊天临时授权远程主机 ${request.remoteHost} 高危运维（仅内存生效、重启自动回收）`
          : request.ephemeralSessionGrant
            ? `用户已批准本聊天临时放行敏感规则（${request.matchedRule || "受保护路径"}，仅内存生效、重启自动回收）`
            : "用户已批准本会话同类操作放行",
        allow_always: "用户已设为持久放行策略",
        deny: "用户拒绝了本次操作",
      };
      result = {
        allowed: true,
        decision: userOutcome,
        reason: reasonMap[userOutcome],
        capability: evaluated.capability,
        requestId,
        ...(request.ephemeralSessionGrant ? { ephemeralSessionGrant: true } : {}),
      };
    } else if (userOutcome === "timeout") {
      result = {
        allowed: false,
        decision: "deny_timeout",
        reason: "等待用户授权超时，已自动安全拒绝",
        capability: evaluated.capability,
        requestId,
      };
    } else if (userOutcome === "aborted") {
      result = {
        allowed: false,
        decision: "deny_aborted",
        reason: "对话已中止，取消授权请求",
        capability: evaluated.capability,
        requestId,
      };
    } else {
      result = {
        allowed: false,
        decision: "deny_user",
        reason: "用户拒绝了本次操作",
        capability: evaluated.capability,
        requestId,
      };
    }

    this.recordAudit(input, result);
    this.emit({
      type: "permission_resolved",
      requestId,
      roomId: input.roomId,
      allowed: result.allowed,
      decision: result.decision,
      reason: result.reason,
    });
    return result;
  }
}
