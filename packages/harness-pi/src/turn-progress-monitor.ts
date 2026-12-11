/**
 * Universal Black-Box Turn Progress & Loop Guard (`TurnProgressMonitor`)
 *
 * Provider-agnostic runtime sentinel that answers three operational questions in real time:
 * 1. Is the turn stuck in a repeated-error loop (same tool + normalized error failing N times in a row)?
 * 2. Is the turn spinning in a no-progress polling loop (e.g. `javascript_eval` <-> `wait` 20 times with zero writes/navigation)?
 * 3. Is a long-running turn still making genuine forward progress near `maxTimeoutMs` (deserving a bounded grace extension instead of abrupt termination)?
 */

export type LoopBreakerKind = "repeated_error_loop" | "polling_spin_loop";

export interface LoopBreakerTripped {
  kind: LoopBreakerKind;
  reason: string;
  signature: string;
  count: number;
}

export interface TurnProgressMonitorOptions {
  /** Consecutive identical normalized tool errors before tripping. Default 5. */
  maxConsecutiveSameError?: number;
  /** Sliding window length for pure polling/wait spin detection. Default 18. */
  pollingSpinWindow?: number;
  /** Maximum bounded grace extensions when genuine progress is active near maxTimeoutMs. Default 2. */
  maxGraceExtensions?: number;
  /** Consider progress "fresh" if last real progress happened within this window (ms). Default 60s. */
  recentProgressWindowMs?: number;
}

const PURE_POLLING_OR_WAIT_RE =
  /^(?:wait|sleep|ping|tabs_context|read_page|javascript_eval|read_console_messages|read_network_requests|get_window_state|get_desktop_state|list_windows|list_apps|manage_task)$/i;

const WRITE_OR_ADVANCE_TOOL_RE =
  /^(?:write_file|write_to_file|edit_file|replace_file_content|multi_replace_file_content|patch|save|run_command|bash|shell|execute|navigate|tab_new|form_input|upload_file|tedcub_schedule|tedcub_update_sop_state|tedcub_append_trail|tedcub_sop_backprop|tedcub_sop_update_run|tedcub_register_asset)$/i;

function normalizeErrorSignature(rawErr: string): string {
  return rawErr
    .toLowerCase()
    .replace(/\b\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds|kb|mb|bytes?)\b/g, "<num>")
    .replace(/\b0x[0-9a-f]+\b/g, "<hex>")
    .replace(/\b\d{2,}\b/g, "<n>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

function normalizeToolKey(toolName: string, detail?: string): string {
  const cleanTool = toolName.trim().toLowerCase();
  if (cleanTool === "call_mcp_tool" && detail) {
    // Extract e.g. `agentlimb:javascript_eval` or `agentlimb:click`
    const m = detail.match(/([a-z0-9_-]+:[a-z0-9_.-]+)/i);
    if (m?.[1]) return m[1].toLowerCase();
  }
  return cleanTool;
}

function extractMcpSubtool(toolKey: string): string {
  const idx = toolKey.indexOf(":");
  return idx >= 0 ? toolKey.slice(idx + 1) : toolKey;
}

export class TurnProgressMonitor {
  private readonly maxConsecutiveSameError: number;
  private readonly pollingSpinWindow: number;
  private readonly maxGraceExtensions: number;
  private readonly recentProgressWindowMs: number;

  private lastRealProgressAt: number;
  private graceExtensionsUsed = 0;
  private totalToolsObserved = 0;
  private effectiveToolsCount = 0;

  private lastErrorSig = "";
  private consecutiveSameErrorCount = 0;

  private readonly recentToolWindow: Array<{
    toolKey: string;
    subtool: string;
    isPollingLike: boolean;
    isAdvance: boolean;
    isError: boolean;
    detailSig: string;
  }> = [];

  private tripped: LoopBreakerTripped | null = null;

  constructor(opts: TurnProgressMonitorOptions = {}, now = Date.now()) {
    this.maxConsecutiveSameError = Math.max(3, opts.maxConsecutiveSameError ?? 5);
    this.pollingSpinWindow = Math.max(8, opts.pollingSpinWindow ?? 18);
    this.maxGraceExtensions = Math.max(0, opts.maxGraceExtensions ?? 2);
    this.recentProgressWindowMs = Math.max(5_000, opts.recentProgressWindowMs ?? 60_000);
    this.lastRealProgressAt = now;
  }

  /** Record meaningful assistant output text (counts as genuine progress). */
  recordAssistantText(deltaLen: number, now = Date.now()): void {
    if (deltaLen > 0) {
      this.lastRealProgressAt = now;
    }
  }

  /**
   * Record a completed/failed tool step and evaluate loop-breaker invariants.
   * Returns a LoopBreakerTripped descriptor immediately if a runaway loop is detected.
   */
  recordToolResult(
    params: {
      toolName: string;
      detail?: string;
      outputPreview?: string;
      isError: boolean;
      /** True even when `isBenignToolProbeMiss` downgraded display state, if the raw tool actually failed. */
      rawError?: boolean;
    },
    now = Date.now(),
  ): LoopBreakerTripped | null {
    if (this.tripped) return this.tripped;

    this.totalToolsObserved += 1;
    const toolKey = normalizeToolKey(params.toolName, params.detail);
    const subtool = extractMcpSubtool(toolKey);
    const failed = Boolean(params.isError || params.rawError);
    const isPollingLike = PURE_POLLING_OR_WAIT_RE.test(subtool);
    const isAdvance = !failed && WRITE_OR_ADVANCE_TOOL_RE.test(subtool);
    const detailSig = `${toolKey}|${(params.detail || "").slice(0, 60).toLowerCase()}`;

    if (failed) {
      const errSig = `${toolKey}::${normalizeErrorSignature(params.outputPreview || params.detail || "error")}`;
      if (errSig === this.lastErrorSig) {
        this.consecutiveSameErrorCount += 1;
      } else {
        this.lastErrorSig = errSig;
        this.consecutiveSameErrorCount = 1;
      }

      if (this.consecutiveSameErrorCount >= this.maxConsecutiveSameError) {
        const sampleErr = (params.outputPreview || params.detail || "重复报错").slice(0, 120);
        this.tripped = {
          kind: "repeated_error_loop",
          signature: errSig,
          count: this.consecutiveSameErrorCount,
          reason: `检测到重复报错死循环：工具「${toolKey}」连续 ${this.consecutiveSameErrorCount} 次出现相同失败（${sampleErr}），已自动熔断止损（已完成 ${this.effectiveToolsCount} 次有效操作），请调整调用方式或跳过该步后继续。`,
        };
        return this.tripped;
      }
    } else {
      // Genuine non-wait success resets repeated-error streak
      if (subtool !== "wait" && subtool !== "sleep") {
        this.lastErrorSig = "";
        this.consecutiveSameErrorCount = 0;
      }
      if (!isPollingLike) {
        this.effectiveToolsCount += 1;
        this.lastRealProgressAt = now;
      }
    }

    this.recentToolWindow.push({
      toolKey,
      subtool,
      isPollingLike,
      isAdvance,
      isError: failed,
      detailSig,
    });
    if (this.recentToolWindow.length > this.pollingSpinWindow) {
      this.recentToolWindow.shift();
    }

    // Detect pure polling/wait spin loop: window is full, zero write/advance tools, >=85% polling-like, and low tool diversity (<=3 unique tools)
    if (this.recentToolWindow.length >= this.pollingSpinWindow) {
      const hasAdvance = this.recentToolWindow.some((item) => item.isAdvance);
      if (!hasAdvance) {
        const pollingCount = this.recentToolWindow.filter((item) => item.isPollingLike).length;
        const uniqueTools = new Set(this.recentToolWindow.map((item) => item.toolKey));
        if (pollingCount >= Math.ceil(this.pollingSpinWindow * 0.85) && uniqueTools.size <= 3) {
          const toolsLabel = Array.from(uniqueTools).join(" / ");
          this.tripped = {
            kind: "polling_spin_loop",
            signature: `spin:${toolsLabel}`,
            count: this.recentToolWindow.length,
            reason: `检测到无进展轮询死循环：最近连续 ${this.recentToolWindow.length} 次工具调用仅在「${toolsLabel}」间反复空转且无实质写入/推进，已自动熔断止损。若需等待长耗时后台任务，请改用后台执行 + tedcub_schedule(purpose="self_check") 定时复查。`,
          };
          return this.tripped;
        }
      }
    }

    return null;
  }

  /**
   * Called when `maxTimeoutMs` expires: grants a bounded grace extension if genuine forward
   * progress occurred recently, preventing abrupt mid-wrapup termination of healthy long tasks.
   */
  tryGrantGraceExtension(now = Date.now()): { granted: boolean; used: number; max: number } {
    if (this.tripped) {
      return { granted: false, used: this.graceExtensionsUsed, max: this.maxGraceExtensions };
    }
    const freshProgress = now - this.lastRealProgressAt <= this.recentProgressWindowMs;
    if (freshProgress && this.graceExtensionsUsed < this.maxGraceExtensions) {
      this.graceExtensionsUsed += 1;
      return { granted: true, used: this.graceExtensionsUsed, max: this.maxGraceExtensions };
    }
    return { granted: false, used: this.graceExtensionsUsed, max: this.maxGraceExtensions };
  }

  getSnapshot(now = Date.now()) {
    return {
      tripped: this.tripped,
      totalToolsObserved: this.totalToolsObserved,
      effectiveToolsCount: this.effectiveToolsCount,
      consecutiveSameErrorCount: this.consecutiveSameErrorCount,
      graceExtensionsUsed: this.graceExtensionsUsed,
      msSinceLastRealProgress: Math.max(0, now - this.lastRealProgressAt),
    };
  }
}
