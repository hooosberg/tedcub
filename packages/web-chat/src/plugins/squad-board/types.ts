import type {
  ExecutionStep,
  InteractivePromptPayload,
  PendingApprovalRequest,
  Persona,
  TaskPlanStep,
  VirtualRoom,
} from "../../api";
import type { RightPaneTab } from "../right-pane-tabs";

export const SQUAD_BOARD_PLUGIN_ID = "squad-board" as const;
export const SQUAD_BOARD_TAB_ID = "plugin:squad-board" as const;
export const SQUAD_DELEGATE_MARKER = "<!-- tedcub:squad-delegate -->";

export interface SquadDelegateSpec {
  name: string;
  role: string;
  bio?: string;
  task: string;
  avatar?: string;
}

export interface SquadRemoveSpec {
  name: string;
  reason?: string;
}

export interface SquadPlanSpec {
  mode?: "create" | "merge";
  autoExecute?: boolean;
  projectTitle: string;
  mainBrief: string;
  keepCompleted?: string[];
  delegates: SquadDelegateSpec[];
  removeMembers?: SquadRemoveSpec[];
}

export type SquadMemberRunStatus =
  | "pending"
  | "running"
  | "done"
  | "paused"
  | "skipped"
  | "error";

export interface SquadMemberRunState {
  specName: string;
  personaId?: string;
  personaName: string;
  personaAvatar: string;
  role: string;
  task: string;
  subRoomId?: string;
  status: SquadMemberRunStatus;
  liveText?: string;
  replyExcerpt?: string;
  fullReply?: string;
  error?: string;
  statusReason?: string;
  startedAt?: number;
  completedAt?: number;
}

export type SquadFlowPhase =
  | "idle"
  | "assembling"
  | "dispatching"
  | "summarizing"
  | "paused"
  | "done"
  | "error";

export interface SquadDispatchRunRecord {
  key: string;
  sourceRoomId: string;
  groupRoomId?: string;
  leadPersonaId?: string;
  projectTitle: string;
  mainBrief: string;
  phase: SquadFlowPhase;
  statusText: string;
  members: SquadMemberRunState[];
  removedMembers?: SquadRemoveSpec[];
  pausedAtIndex?: number; // >= 0: paused at member index; -1: paused during lead wrap-up
  pausedBy?: "group" | "member";
  pausedSubRoomId?: string;
  pausedMemberName?: string;
  activeSubRoomId?: string;
  activeStepIndex?: number;
  updatedAt: number;
}

export interface SquadLiveFlowSnapshot {
  recordKey: string;
  groupRoomId: string;
  phase: "assembling" | "dispatching" | "summarizing";
  activeBackendRoomId: string;
  activeRunId?: string;
  speaker: Persona | null;
  stepIndex: number; // 0-based for members, -1 for assembling/summarizing
  totalMembers: number;
  badgeText?: string;
  liveText: string;
  steps: ExecutionStep[];
  plan?: TaskPlanStep[];
  interactivePrompt?: InteractivePromptPayload | null;
  pendingApprovals?: PendingApprovalRequest[];
  startedAt: number;
}

export function isEphemeralSquadPersona(persona: Persona): boolean {
  return Boolean(persona.systemPrompt && persona.systemPrompt.includes(SQUAD_DELEGATE_MARKER));
}

export function isAutoConjuredHostPersona(persona: Persona): boolean {
  return persona.id.startsWith("persona_host_");
}

/**
 * Resolves the authoritative Lead (统筹) persona for a room, matching backend SopKernel logic:
 * 1. Explicit `liveLeadPersonaId` or `room.primaryPersonaId` or `room.squadState.leadPersonaId`
 * 2. Real non-host, non-delegate member when the group has squad-delegate members
 * 3. Existing host / coordinator role
 * 4. First member fallback
 */
export function resolveGroupLeadPersonaClient(
  room: VirtualRoom | null | undefined,
  liveLeadPersonaId?: string,
): Persona | null {
  if (!room || room.personas.length === 0) return null;
  const list = room.personas;
  const explicitIds = [
    liveLeadPersonaId,
    room.primaryPersonaId,
    room.squadState?.leadPersonaId,
  ].filter((id): id is string => Boolean(id));

  for (const id of explicitIds) {
    const found = list.find((p) => p.id === id && !isEphemeralSquadPersona(p));
    if (found) return found;
  }

  const hasDelegates = list.some(isEphemeralSquadPersona);
  if (hasDelegates) {
    const realLead = list.find(
      (p) => !isEphemeralSquadPersona(p) && !isAutoConjuredHostPersona(p),
    );
    if (realLead) return realLead;
  }

  const roleLead = list.find(
    (p) =>
      isAutoConjuredHostPersona(p) ||
      (p.role || "").includes("主理") ||
      (p.role || "").includes("主持") ||
      (p.role || "").includes("统筹"),
  );
  return roleLead || list[0] || null;
}

const SHORT_EXECUTE_CONFIRM_RE =
  /^(?:开始|开始吧|开始执行|继续|继续吧|继续推进|确认|确认开始|确认执行|好的|好|行|可以|没问题|就这样|就按这个|按这个来|按这个推进|推进|执行|发车|动工|开工|go|start|proceed|confirm|ok|okay|yes|run|run\s+it|do\s+it|let'?s\s+go)[!！。.~～\s]*$/i;

/**
 * Recognizes short pure execution confirmations (like "开始" / "继续" / "go") so voice/chat users
 * can kick off a pending SquadDispatchCard directly by replying instead of hunting for a button.
 */
export function isShortExecuteConfirmation(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned || cleaned.length > 18) return false;
  return SHORT_EXECUTE_CONFIRM_RE.test(cleaned);
}

export function createSquadBoardTab(
  room?: VirtualRoom | null,
  language: "en" | "zh-CN" = "zh-CN",
): RightPaneTab {
  const isEn = language === "en";
  return {
    id: SQUAD_BOARD_TAB_ID,
    kind: "plugin",
    pluginId: SQUAD_BOARD_PLUGIN_ID,
    title: isEn ? "Task Map" : "任务脑图",
    subtitle: room
      ? isEn
        ? `Task map: ${room.name}`
        : `当前任务：${room.name}`
      : isEn
        ? "Main task and member progress"
        : "主任务与成员分工进度",
    openedAt: Date.now(),
  };
}
