import type { ScheduledTask } from "../../api";

const MS_PER_DAY = 86_400_000;

function startOfLocalDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function endOfLocalDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
}

export function filterVisibleScheduledTasks(tasks: ScheduledTask[]): ScheduledTask[] {
  return tasks.filter(
    (t) => !(t.purpose === "self_check" && t.status === "completed"),
  );
}

export function getTaskPrimaryTimestamp(task: ScheduledTask): number {
  const iso =
    task.status === "completed" || task.status === "error"
      ? task.lastRunAt || task.runAt || task.updatedAt || task.createdAt
      : task.nextRunAt || task.runAt || task.createdAt;
  const ts = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ts) ? ts : 0;
}

/**
 * Orders schedules cleanly for the right-pane viewer:
 * 0. Today's pending / overdue schedules (soonest first)
 * 1. Completed & error notifications/executions (newest first — stays put when viewed until manually deleted)
 * 2. Future active/paused schedules from tomorrow onward (soonest first)
 */
export function sortScheduledTasks(
  tasks: ScheduledTask[],
  nowMs = Date.now(),
): ScheduledTask[] {
  const todayEndMs = endOfLocalDay(nowMs);
  const tierOf = (t: ScheduledTask): number => {
    if (t.status === "completed" || t.status === "error") return 1;
    const ts = getTaskPrimaryTimestamp(t);
    return ts > 0 && ts <= todayEndMs ? 0 : 2;
  };
  return [...tasks].sort((a, b) => {
    const taTier = tierOf(a);
    const tbTier = tierOf(b);
    if (taTier !== tbTier) return taTier - tbTier;
    const ta = getTaskPrimaryTimestamp(a);
    const tb = getTaskPrimaryTimestamp(b);
    return taTier === 1 ? tb - ta : ta - tb;
  });
}

export function computeElapsedCalendarDays(
  iso: string | null | undefined,
  nowMs = Date.now(),
): number | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  return Math.round((startOfLocalDay(nowMs) - startOfLocalDay(ts)) / MS_PER_DAY);
}

export function formatDateTimeFull(
  iso: string | null | undefined,
  isEn: boolean,
  nowMs = Date.now(),
): string {
  if (!iso) return isEn ? "None" : "无";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const d = new Date(ts);
  const now = new Date(nowMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dayDiff = Math.round((startOfLocalDay(nowMs) - startOfLocalDay(ts)) / MS_PER_DAY);
  if (dayDiff === 0) return isEn ? `Today ${hm}` : `今天 ${hm}`;
  if (dayDiff === 1) return isEn ? `Yesterday ${hm}` : `昨天 ${hm}`;
  if (dayDiff === -1) return isEn ? `Tomorrow ${hm}` : `明天 ${hm}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  const md = `${d.getMonth() + 1}/${d.getDate()}`;
  return sameYear
    ? isEn
      ? `${md} ${hm}`
      : `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
    : isEn
      ? `${d.getFullYear()}/${md} ${hm}`
      : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
}

export function formatElapsedDayBadge(
  task: ScheduledTask,
  nowMs: number,
  isEn: boolean,
): { label: string; tone: "today" | "expired" } | null {
  let refIso: string | null | undefined;
  if (task.status === "completed") {
    refIso = task.lastRunAt || task.runAt || task.updatedAt;
  } else if (task.status === "error") {
    refIso = task.runAt || task.nextRunAt || task.lastRunAt || task.updatedAt;
  } else if (task.status === "paused") {
    const candidate = task.nextRunAt || task.runAt;
    const candidateMs = candidate ? Date.parse(candidate) : NaN;
    if (!Number.isFinite(candidateMs) || candidateMs >= nowMs) return null;
    refIso = candidate;
  } else {
    return null;
  }

  const diff = computeElapsedCalendarDays(refIso, nowMs);
  if (diff === null || diff < 0) return null;
  if (diff === 0) {
    return { label: isEn ? "Today" : "当天", tone: "today" };
  }
  return {
    label: isEn ? `Expired ${diff}d` : `已过期 ${diff} 天`,
    tone: "expired",
  };
}

export function getTaskStatusBadge(
  task: ScheduledTask,
  nowMs: number,
  isEn: boolean,
): { label: string; variant: "completed" | "error" | "paused" } | null {
  if (task.status === "completed") {
    return {
      label:
        task.mode === "notify"
          ? isEn
            ? "Notified"
            : "已通知"
          : isEn
            ? "Executed"
            : "已执行",
      variant: "completed",
    };
  }
  if (task.status === "error") {
    return {
      label:
        task.mode === "notify"
          ? isEn
            ? "Not delivered"
            : "未通知到"
          : isEn
            ? "Failed"
            : "执行异常",
      variant: "error",
    };
  }
  if (task.status === "paused") {
    return {
      label: isEn ? "Paused" : "已暂停",
      variant: "paused",
    };
  }
  if (
    task.status === "active" &&
    task.runCount > 0 &&
    task.lastRunAt &&
    computeElapsedCalendarDays(task.lastRunAt, nowMs) === 0
  ) {
    return {
      label:
        task.mode === "notify"
          ? isEn
            ? "Notified today"
            : "今日已通知"
          : isEn
            ? "Executed today"
            : "今日已执行",
      variant: "completed",
    };
  }
  return null;
}

export interface ScheduleIndicatorState {
  dotTone: "expired_unread" | "today" | null;
  unreadExpiredCount: number;
  unreadTodayCount: number;
  todayPendingCount: number;
  todayCount: number;
  activeCount: number;
  unreadExpiredByMode: { notify: number; execute: number };
  unreadTodayByMode: { notify: number; execute: number };
}

export function isScheduledTaskViewed(task: ScheduledTask): boolean {
  if (!task.viewedAt) return false;
  const viewedMs = Date.parse(task.viewedAt);
  if (!Number.isFinite(viewedMs)) return false;
  if (task.lastRunAt) {
    const lastRunMs = Date.parse(task.lastRunAt);
    if (Number.isFinite(lastRunMs) && lastRunMs > viewedMs) {
      return false;
    }
  }
  return true;
}

function getTriggeredOrOverdueRefIso(
  task: ScheduledTask,
  nowMs: number,
): string | null {
  if (task.status === "completed") {
    return task.lastRunAt || task.runAt || task.updatedAt;
  }
  if (task.status === "error") {
    return task.runAt || task.nextRunAt || task.lastRunAt || task.updatedAt;
  }
  if (task.status === "paused") {
    const candidate = task.nextRunAt || task.runAt;
    const candidateMs = candidate ? Date.parse(candidate) : NaN;
    if (!Number.isFinite(candidateMs) || candidateMs >= nowMs) return null;
    return candidate || null;
  }
  if (task.status === "active") {
    const nextMs = task.nextRunAt ? Date.parse(task.nextRunAt) : NaN;
    if (Number.isFinite(nextMs) && nextMs <= nowMs) {
      return task.nextRunAt;
    }
    if (task.runCount > 0 && task.lastRunAt) {
      return task.lastRunAt;
    }
  }
  return null;
}

export function getTaskUnreadTone(
  task: ScheduledTask,
  nowMs = Date.now(),
): "expired" | "today" | null {
  const refIso = getTriggeredOrOverdueRefIso(task, nowMs);
  if (!refIso) return null;
  if (isScheduledTaskViewed(task)) return null;

  const diff = computeElapsedCalendarDays(refIso, nowMs);
  if (diff === null || diff < 0) return null;
  if (diff >= 1 || task.status === "error") {
    return "expired";
  }
  return "today";
}

export function computeScheduleIndicator(
  tasks: ScheduledTask[],
  nowMs = Date.now(),
): ScheduleIndicatorState {
  const visible = filterVisibleScheduledTasks(tasks);
  let activeCount = 0;
  let todayPendingCount = 0;
  let unreadTodayCount = 0;
  let unreadExpiredCount = 0;
  const unreadExpiredByMode = { notify: 0, execute: 0 };
  const unreadTodayByMode = { notify: 0, execute: 0 };

  for (const task of visible) {
    const modeKey = task.mode === "notify" ? "notify" : "execute";
    if (task.status === "active") {
      activeCount += 1;
      const nextDiff = computeElapsedCalendarDays(task.nextRunAt, nowMs);
      if (nextDiff === 0) {
        todayPendingCount += 1;
      }
    }

    const unreadTone = getTaskUnreadTone(task, nowMs);
    if (unreadTone === "expired") {
      unreadExpiredCount += 1;
      unreadExpiredByMode[modeKey] += 1;
    } else if (unreadTone === "today") {
      unreadTodayCount += 1;
      unreadTodayByMode[modeKey] += 1;
    }
  }

  const todayCount = todayPendingCount + unreadTodayCount;
  const dotTone: ScheduleIndicatorState["dotTone"] =
    unreadExpiredCount > 0
      ? "expired_unread"
      : todayCount > 0
        ? "today"
        : null;

  return {
    dotTone,
    unreadExpiredCount,
    unreadTodayCount,
    todayPendingCount,
    todayCount,
    activeCount,
    unreadExpiredByMode,
    unreadTodayByMode,
  };
}
