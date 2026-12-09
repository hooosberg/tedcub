/**
 * Layer 1 Sidebar Room Activity State Machine
 *
 * Explicit lifecycle for the status line under each room/persona in the left sidebar:
 *
 *   idle (shows last message preview)
 *     ──(turn starts)──▶ typing (green "正在打字...")
 *     ──(background approval needed)──▶ waiting_approval (orange "等待确认" + pulsing dot)
 *     ──(approval resolved)──▶ typing
 *     ──(turn completes while user is away)──▶ awaiting_reply (orange "等待回复" + orange dot)
 *     ──(turn fails while user is away)──▶ error (rose "回复异常" + dot)
 *     ──(user clicks into room / views live completion)──▶ idle
 */

export type RoomActivityStatus =
  | "idle"
  | "typing"
  | "waiting_approval"
  | "awaiting_reply"
  | "error";

export type LiveRoomTurnStatus = "typing" | "waiting_approval";
export type UnreadRoomStatus = "awaiting_reply" | "error";

const UNREAD_STATUS_STORAGE_KEY = "tedcub_sidebar_unread_room_status_v1";

export function loadUnreadRoomStatuses(): Record<string, UnreadRoomStatus> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(UNREAD_STATUS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, UnreadRoomStatus> = {};
    for (const [roomId, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (roomId && (value === "awaiting_reply" || value === "error")) {
        out[roomId] = value;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveUnreadRoomStatuses(map: Record<string, UnreadRoomStatus>): void {
  if (typeof window === "undefined") return;
  try {
    const keys = Object.keys(map);
    if (keys.length === 0) {
      window.localStorage.removeItem(UNREAD_STATUS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(UNREAD_STATUS_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function buildRoomActivityStatusMap(
  liveByRoom: Record<string, LiveRoomTurnStatus>,
  unreadByRoom: Record<string, UnreadRoomStatus>,
  extraTypingRoomIds: string[] = [],
): Record<string, RoomActivityStatus> {
  const result: Record<string, RoomActivityStatus> = {};

  for (const [roomId, status] of Object.entries(unreadByRoom)) {
    result[roomId] = status;
  }

  for (const roomId of extraTypingRoomIds) {
    if (roomId) {
      result[roomId] = "typing";
    }
  }

  for (const [roomId, status] of Object.entries(liveByRoom)) {
    result[roomId] = status;
  }

  return result;
}
