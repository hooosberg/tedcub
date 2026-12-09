import { createRandomPixelAvatar, type VirtualRoom } from "../../api";
import type { SquadDelegateSpec, SquadPlanSpec, SquadRemoveSpec } from "./types";

const COMPLETE_FENCE_RE = /```tedcub-squad\s*([\s\S]*?)```/i;
const PARTIAL_FENCE_RE = /```tedcub-squad[\s\S]*$/i;

function sanitizeDelegate(raw: unknown, idx: number, isEn: boolean): SquadDelegateSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === "string" ? obj.name.trim() : "";
  const task = typeof obj.task === "string" ? obj.task.trim() : "";
  if (!name || !task) return null;
  const role =
    typeof obj.role === "string" && obj.role.trim()
      ? obj.role.trim()
      : name.includes("·")
        ? name.split("·").slice(1).join("·").trim()
        : isEn
          ? `Member ${idx + 1}`
          : `成员 ${idx + 1}`;
  const bio = typeof obj.bio === "string" && obj.bio.trim() ? obj.bio.trim() : role;
  const avatar =
    typeof obj.avatar === "string" && obj.avatar.trim()
      ? obj.avatar.trim()
      : createRandomPixelAvatar(name);
  return { name, role, bio, task, avatar };
}

function sanitizeRemove(raw: unknown): SquadRemoveSpec | null {
  if (typeof raw === "string" && raw.trim()) {
    return { name: raw.trim() };
  }
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === "string" ? obj.name.trim() : "";
  if (!name) return null;
  const reason = typeof obj.reason === "string" && obj.reason.trim() ? obj.reason.trim() : undefined;
  return { name, reason };
}

function tryParseSquadJson(rawJson: string, isEn: boolean): SquadPlanSpec | null {
  const cleaned = rawJson.trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const rawList = Array.isArray(parsed.delegates) ? parsed.delegates : [];
    const delegates = rawList
      .map((item, idx) => sanitizeDelegate(item, idx, isEn))
      .filter((d): d is SquadDelegateSpec => Boolean(d))
      .slice(0, 6);

    const rawRemove = Array.isArray(parsed.removeMembers) ? parsed.removeMembers : [];
    const removeMembers = rawRemove
      .map((item) => sanitizeRemove(item))
      .filter((r): r is SquadRemoveSpec => Boolean(r))
      .slice(0, 6);

    const rawKeep = Array.isArray(parsed.keepCompleted) ? parsed.keepCompleted : [];
    const keepCompleted = rawKeep
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean)
      .slice(0, 8);

    const mode = parsed.mode === "merge" ? "merge" : parsed.mode === "create" ? "create" : undefined;
    const autoExecute = parsed.autoExecute === true;

    if (delegates.length === 0 && removeMembers.length === 0 && keepCompleted.length === 0) {
      return null;
    }

    const projectTitle =
      typeof parsed.projectTitle === "string" && parsed.projectTitle.trim()
        ? parsed.projectTitle.trim()
        : isEn
          ? "Team Collaboration"
          : "群聊协作任务";
    const mainBrief =
      typeof parsed.mainBrief === "string" && parsed.mainBrief.trim()
        ? parsed.mainBrief.trim()
        : projectTitle;
    return {
      ...(mode ? { mode } : {}),
      ...(autoExecute ? { autoExecute: true } : {}),
      projectTitle,
      mainBrief,
      ...(keepCompleted.length > 0 ? { keepCompleted } : {}),
      delegates,
      ...(removeMembers.length > 0 ? { removeMembers } : {}),
    };
  } catch {
    return null;
  }
}

export interface ParsedSquadMessage {
  displayMarkdown: string;
  plan: SquadPlanSpec | null;
  streamingDraftPending: boolean;
}

/**
 * Extracts an embedded ```tedcub-squad JSON proposal from an assistant message
 * without mutating the underlying message storage.
 */
export function extractSquadPlanFromMessage(
  rawText: string,
  language: "en" | "zh-CN" = "zh-CN",
): ParsedSquadMessage {
  if (!rawText || !rawText.includes("```tedcub-squad")) {
    return { displayMarkdown: rawText, plan: null, streamingDraftPending: false };
  }

  const isEn = language === "en";
  const completeMatch = rawText.match(COMPLETE_FENCE_RE);
  if (completeMatch) {
    const plan = tryParseSquadJson(completeMatch[1] || "", isEn);
    if (!plan) {
      return { displayMarkdown: rawText, plan: null, streamingDraftPending: false };
    }
    const stripped = rawText.replace(COMPLETE_FENCE_RE, "").trim();
    return {
      displayMarkdown:
        stripped ||
        (isEn
          ? "Here is the team plan for your confirmation:"
          : "我已整理好群聊分工方案，确认后立即开始："),
      plan,
      streamingDraftPending: false,
    };
  }

  // Handle in-flight streaming fence cleanly so raw half-JSON doesn't flash in chat
  if (PARTIAL_FENCE_RE.test(rawText)) {
    const stripped = rawText.replace(PARTIAL_FENCE_RE, "").trim();
    return {
      displayMarkdown: stripped,
      plan: null,
      streamingDraftPending: true,
    };
  }

  return { displayMarkdown: rawText, plan: null, streamingDraftPending: false };
}

export function buildRequestSquadPlanPrompt(
  room: VirtualRoom,
  language: "en" | "zh-CN" = "zh-CN",
): string {
  const lead = room.personas[0];
  if (language === "en") {
    const leadLabel = lead?.name ? ` with you (${lead.name}) as the Lead` : "";
    return `Please plan a small team for our current topic${leadLabel}: summarize the main goal in one sentence and propose 2-4 distinct specialists with concrete tasks for me to confirm.`;
  }
  const leadLabel = lead?.name ? `（由你「${lead.name}」来统筹）` : "";
  return `请结合我们当前讨论的主题${leadLabel}，帮我拉一个 2～4 人的协作群，写清楚主任务目标和各自负责的小任务，生成方案供我确认。`;
}
