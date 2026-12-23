import type { SopKernel } from "@chat-sop/sop-kernel";
import { tedcubGoalHostTool } from "./goal-plugin.js";

/**
 * Tedcub Host Tool Registry — single source of truth for tools whose capability lives in the
 * Tedcub HOST (server/runtime), not in any particular model.
 *
 * Why: Tedcub is a black box that can drive any brain (external agents like agy/claude/codex via
 * the local MCP bridge, or model APIs via the in-process pi runtime). Host capabilities used to be
 * hand-written twice (mcp-bridge.ts + tools.ts) and new ones silently landed on only one channel
 * (e.g. `tedcub_restart_core` existed for agy but not for direct model APIs). Every host tool is now
 * declared ONCE here; both adapters enumerate this list automatically.
 *
 * Contract: a spec only describes + executes. Channel adapters own transport (JSON-RPC vs AgentTool).
 */

export interface RuntimeHost {
  /** Pre-build the core bundle (refuse on errors) and restart once every room is idle. */
  requestRestartWhenIdle(requestedByRoomId?: string): Promise<{ ok: boolean; text: string }>;
}

export interface HostToolContext {
  kernel: SopKernel;
  roomId?: string;
  personaId?: string;
  runtimeHost?: RuntimeHost | null;
}

export interface HostToolResult {
  ok: boolean;
  text: string;
}

export interface HostToolSpec {
  name: string;
  /** Short Chinese label for timelines / capability panels. */
  label: string;
  description: string;
  /** Plain JSON Schema (shared verbatim by MCP `inputSchema` and pi `Type.Unsafe`). */
  inputSchema: Record<string, unknown>;
  /** Lowest pi tool profile that should carry this tool ("chat" < "work" < "full"). */
  minProfile: "chat" | "work" | "full";
  /** Hidden (zero tokens) when false. */
  isAvailable(ctx: HostToolContext): boolean;
  /** Message returned when a caller invokes the tool while unavailable. */
  unavailableText: string;
  execute(ctx: HostToolContext, args: Record<string, unknown>): Promise<HostToolResult>;
}

const restartCoreTool: HostToolSpec = {
  name: "tedcub_restart_core",
  label: "安全重启内核（自我迭代）",
  description:
    "Apply edits to Tedcub's own backend source safely (self-iteration). Pre-builds the server bundle first and REFUSES (returning the build error) if it fails, so the app can never be bricked; otherwise queues a core restart that happens automatically only after every room is idle (~5s after your turn ends). Call it as the LAST step after typecheck/tests pass, then give your final summary and end the turn. Never kill or relaunch Tedcub yourself.",
  inputSchema: {
    type: "object",
    properties: {
      reason: { type: "string", description: "One-line reason, e.g. which fix needs to go live" },
    },
  },
  minProfile: "work",
  isAvailable: (ctx) => Boolean(ctx.runtimeHost),
  unavailableText:
    "当前核心不是由 Tedcub 桌面壳托管启动（例如 npm run dev），无法自动重启；请告知老板手动重启服务。",
  execute: async (ctx) => ctx.runtimeHost!.requestRestartWhenIdle(ctx.roomId),
};

export const HOST_TOOLS: readonly HostToolSpec[] = [restartCoreTool, tedcubGoalHostTool];

const PROFILE_RANK = { chat: 0, work: 1, full: 2 } as const;

export function listHostTools(ctx: HostToolContext, profile: "chat" | "work" | "full" = "full"): HostToolSpec[] {
  return HOST_TOOLS.filter(
    (t) => PROFILE_RANK[t.minProfile] <= PROFILE_RANK[profile] && t.isAvailable(ctx),
  );
}

/** Returns null when `name` is not a host tool (caller falls through to its own tools). */
export async function executeHostTool(
  name: string,
  ctx: HostToolContext,
  args: Record<string, unknown>,
): Promise<HostToolResult | null> {
  const spec = HOST_TOOLS.find((t) => t.name === name);
  if (!spec) return null;
  if (!spec.isAvailable(ctx)) return { ok: false, text: spec.unavailableText };
  try {
    return await spec.execute(ctx, args);
  } catch (err) {
    return { ok: false, text: (err as Error).message || String(err) };
  }
}
