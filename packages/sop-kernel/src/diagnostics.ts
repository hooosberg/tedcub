import fs from "node:fs";
import path from "node:path";
import type { SopActivationSummary } from "./types.js";

export interface ToolTraceEvent {
  name: string;
  status: "allowed" | "blocked" | "error";
  durationMs: number;
  summary?: string;
}

export interface ToolErrorLogEntry {
  timestamp: string;
  source: "mcp" | "tool";
  toolName: string;
  roomId?: string;
  argKeys?: string[];
  error: string;
}

export interface TurnTrace {
  traceId: string;
  timestamp: string;
  roomId: string;
  roomName: string;
  segmentId: string;
  personaName: string;
  engineMode: string;
  model: string;
  status: "ok" | "slow" | "error";
  userPreview: string;
  timings: {
    preTurnMs: number;
    ttftMs: number | null;
    llmTotalMs: number;
    postTurnMs: number;
    totalMs: number;
  };
  contextStats: {
    systemPromptChars: number;
    windowMessagesCount: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens?: number;
  };
  toolEvents: ToolTraceEvent[];
  sopActivation?: SopActivationSummary;
  rolloverTriggered: boolean;
  bottleneckHint: string;
  error?: string;
}

export function classifyBottleneck(trace: {
  timings: TurnTrace["timings"];
  toolEvents: ToolTraceEvent[];
  error?: string;
}): { status: TurnTrace["status"]; hint: string } {
  if (trace.error) {
    return { status: "error", hint: `请求异常：${trace.error.slice(0, 100)}` };
  }
  const { preTurnMs, ttftMs, llmTotalMs, totalMs } = trace.timings;
  const toolTotalMs = trace.toolEvents.reduce((sum, t) => sum + t.durationMs, 0);
  const toolErrorCount = trace.toolEvents.filter((t) => t.status === "error").length;
  const errSuffix = toolErrorCount > 0 ? ` · ${toolErrorCount} 项工具/MCP 异常` : "";

  if (preTurnMs > 800) {
    return { status: "slow", hint: `L2 SOP 内核激活偏慢 (${preTurnMs}ms)${errSuffix}` };
  }
  if (toolTotalMs > 5000) {
    return { status: "slow", hint: `工具调用累计耗时偏长 (${toolTotalMs}ms)${errSuffix}` };
  }
  if (ttftMs !== null && ttftMs > 8000) {
    return {
      status: "slow",
      hint: `上游模型首字延迟高 (TTFT ${(ttftMs / 1000).toFixed(1)}s)，可切换更轻量的模型${errSuffix}`,
    };
  }
  if (llmTotalMs > 20000 || totalMs > 22000) {
    return {
      status: "slow",
      hint: `上游模型整体生成偏慢 (${(llmTotalMs / 1000).toFixed(1)}s)，本地 SOP 内核耗时仅 ${preTurnMs}ms${errSuffix}`,
    };
  }
  return {
    status: "ok",
    hint: `健康流畅（SOP 内核 ${preTurnMs}ms · 首字 ${ttftMs ?? "-"}ms · 总耗时 ${(totalMs / 1000).toFixed(1)}s）${errSuffix}`,
  };
}

export class DiagnosticsLogger {
  private readonly tracesFile: string;
  private readonly toolErrorsFile: string;

  constructor(dataDir: string) {
    const diagDir = path.join(dataDir, "diagnostics");
    fs.mkdirSync(diagDir, { recursive: true });
    this.tracesFile = path.join(diagDir, "traces.jsonl");
    this.toolErrorsFile = path.join(diagDir, "tool-errors.jsonl");
  }

  record(trace: TurnTrace): void {
    fs.appendFileSync(this.tracesFile, JSON.stringify(trace) + "\n", "utf8");
  }

  recordToolError(entry: ToolErrorLogEntry): void {
    fs.appendFileSync(this.toolErrorsFile, JSON.stringify(entry) + "\n", "utf8");
  }

  listRecent(limit = 30): TurnTrace[] {
    if (!fs.existsSync(this.tracesFile)) return [];
    const raw = fs.readFileSync(this.tracesFile, "utf8").trim();
    if (!raw) return [];
    const lines = raw.split("\n");
    const out: TurnTrace[] = [];
    for (let i = lines.length - 1; i >= 0 && out.length < limit; i -= 1) {
      const line = lines[i].trim();
      if (!line) continue;
      try {
        out.push(JSON.parse(line) as TurnTrace);
      } catch {
        // skip malformed line
      }
    }
    return out;
  }

  listRecentToolErrors(limit = 40): ToolErrorLogEntry[] {
    if (!fs.existsSync(this.toolErrorsFile)) return [];
    const raw = fs.readFileSync(this.toolErrorsFile, "utf8").trim();
    if (!raw) return [];
    const lines = raw.split("\n");
    const out: ToolErrorLogEntry[] = [];
    for (let i = lines.length - 1; i >= 0 && out.length < limit; i -= 1) {
      const line = lines[i].trim();
      if (!line) continue;
      try {
        out.push(JSON.parse(line) as ToolErrorLogEntry);
      } catch {
        // skip malformed line
      }
    }
    return out;
  }

  clear(): void {
    if (fs.existsSync(this.tracesFile)) {
      fs.writeFileSync(this.tracesFile, "", "utf8");
    }
    if (fs.existsSync(this.toolErrorsFile)) {
      fs.writeFileSync(this.toolErrorsFile, "", "utf8");
    }
  }
}
