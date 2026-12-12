import assert from "node:assert/strict";
import test from "node:test";
import type { ScheduledTask } from "../../api";
import {
  computeElapsedCalendarDays,
  computeScheduleIndicator,
  filterVisibleScheduledTasks,
  formatDateTimeFull,
  formatElapsedDayBadge,
  getTaskStatusBadge,
  getTaskUnreadTone,
  sortScheduledTasks,
} from "./scheduleDisplay";

function makeTask(overrides: Partial<ScheduledTask>): ScheduledTask {
  return {
    id: "sched_1",
    title: "测试提醒",
    mode: "notify",
    purpose: "user_task",
    roomId: "room_1",
    roomName: "林致远",
    prompt: "记得检查版本",
    kind: "once",
    status: "active",
    runCount: 0,
    nextRunAt: null,
    lastRunAt: null,
    createdBy: "ai",
    createdAt: "2026-12-12T01:00:00.000Z",
    updatedAt: "2026-12-12T01:00:00.000Z",
    ...overrides,
  };
}

test("filterVisibleScheduledTasks retains completed user tasks and hides completed self_check", () => {
  const userCompleted = makeTask({ id: "u1", status: "completed", purpose: "user_task" });
  const userError = makeTask({ id: "u2", status: "error", purpose: "user_task" });
  const selfCheckCompleted = makeTask({ id: "s1", status: "completed", purpose: "self_check" });
  const selfCheckActive = makeTask({ id: "s2", status: "active", purpose: "self_check" });

  const visible = filterVisibleScheduledTasks([
    userCompleted,
    userError,
    selfCheckCompleted,
    selfCheckActive,
  ]);
  assert.deepEqual(
    visible.map((t) => t.id),
    ["u1", "u2", "s2"],
  );
});

test("formatElapsedDayBadge distinguishes 当天 and 已过期 N 天 across local calendar days", () => {
  const now = new Date(2026, 11, 12, 16, 0, 0).getTime(); // 2026-12-12 16:00 local
  const todayIso = new Date(2026, 11, 12, 9, 30, 0).toISOString();
  const yesterdayIso = new Date(2026, 11, 11, 22, 0, 0).toISOString();
  const threeDaysAgoIso = new Date(2026, 11, 9, 8, 0, 0).toISOString();

  assert.equal(computeElapsedCalendarDays(todayIso, now), 0);
  assert.equal(computeElapsedCalendarDays(yesterdayIso, now), 1);
  assert.equal(computeElapsedCalendarDays(threeDaysAgoIso, now), 3);

  const todayDone = makeTask({ status: "completed", lastRunAt: todayIso });
  assert.deepEqual(formatElapsedDayBadge(todayDone, now, false), {
    label: "当天",
    tone: "today",
  });

  const yesterdayDone = makeTask({ status: "completed", lastRunAt: yesterdayIso });
  assert.deepEqual(formatElapsedDayBadge(yesterdayDone, now, false), {
    label: "已过期 1 天",
    tone: "expired",
  });

  const threeDaysError = makeTask({ status: "error", runAt: threeDaysAgoIso });
  assert.deepEqual(formatElapsedDayBadge(threeDaysError, now, false), {
    label: "已过期 3 天",
    tone: "expired",
  });
  assert.deepEqual(formatElapsedDayBadge(threeDaysError, now, true), {
    label: "Expired 3d",
    tone: "expired",
  });

  assert.ok(formatDateTimeFull(yesterdayIso, false, now).startsWith("昨天 "));
});

test("getTaskStatusBadge and sortScheduledTasks handle notified, executed, failed, and ordering", () => {
  const now = new Date(2026, 11, 12, 16, 0, 0).getTime();
  const t1ActiveSoon = makeTask({
    id: "active_soon",
    status: "active",
    nextRunAt: new Date(2026, 11, 12, 18, 0, 0).toISOString(),
  });
  const t2DoneOlder = makeTask({
    id: "done_old",
    status: "completed",
    mode: "notify",
    lastRunAt: new Date(2026, 11, 11, 10, 0, 0).toISOString(),
  });
  const t3DoneToday = makeTask({
    id: "done_today",
    status: "completed",
    mode: "execute",
    lastRunAt: new Date(2026, 11, 12, 15, 0, 0).toISOString(),
  });
  const t4Failed = makeTask({
    id: "failed",
    status: "error",
    mode: "notify",
    lastRunAt: new Date(2026, 11, 12, 12, 0, 0).toISOString(),
  });

  assert.deepEqual(getTaskStatusBadge(t2DoneOlder, now, false), {
    label: "已通知",
    variant: "completed",
  });
  assert.deepEqual(getTaskStatusBadge(t3DoneToday, now, false), {
    label: "已执行",
    variant: "completed",
  });
  assert.deepEqual(getTaskStatusBadge(t4Failed, now, false), {
    label: "未通知到",
    variant: "error",
  });

  const tFuture = makeTask({
    id: "future_far",
    status: "active",
    nextRunAt: new Date(2026, 11, 20, 9, 0, 0).toISOString(),
  });
  const sorted = sortScheduledTasks([tFuture, t2DoneOlder, t4Failed, t1ActiveSoon, t3DoneToday], now);
  assert.deepEqual(
    sorted.map((t) => t.id),
    ["active_soon", "done_today", "failed", "done_old", "future_far"],
  );
});

test("computeScheduleIndicator enforces future=none, today=amber, expired-unviewed=red, viewed=clear", () => {
  const now = new Date(2026, 11, 12, 16, 0, 0).getTime(); // 2026-12-12 16:00
  const futureTask = makeTask({
    id: "future",
    status: "active",
    nextRunAt: new Date(2026, 11, 15, 9, 0, 0).toISOString(),
  });
  const todayPending = makeTask({
    id: "today_pending",
    status: "active",
    nextRunAt: new Date(2026, 11, 12, 20, 0, 0).toISOString(),
  });
  const todayTriggeredUnread = makeTask({
    id: "today_done",
    status: "completed",
    lastRunAt: new Date(2026, 11, 12, 10, 0, 0).toISOString(),
  });
  const expired2dUnread = makeTask({
    id: "expired_2d",
    status: "completed",
    lastRunAt: new Date(2026, 11, 10, 10, 0, 0).toISOString(),
  });

  // 1. Future tasks only -> NO dot!
  assert.equal(computeScheduleIndicator([futureTask], now).dotTone, null);

  // 2. Today pending -> amber dot
  assert.equal(computeScheduleIndicator([futureTask, todayPending], now).dotTone, "today");

  // 3. Today triggered unread -> amber dot; once viewed -> NO dot
  assert.equal(getTaskUnreadTone(todayTriggeredUnread, now), "today");
  assert.equal(computeScheduleIndicator([futureTask, todayTriggeredUnread], now).dotTone, "today");
  const todayViewed = { ...todayTriggeredUnread, viewedAt: new Date(now).toISOString() };
  assert.equal(getTaskUnreadTone(todayViewed, now), null);
  assert.equal(computeScheduleIndicator([futureTask, todayViewed], now).dotTone, null);

  // 4. Expired 2d unread -> red dot (overrides today's amber); once viewed -> falls back to today or null
  assert.equal(getTaskUnreadTone(expired2dUnread, now), "expired");
  const mixed = computeScheduleIndicator([futureTask, todayTriggeredUnread, expired2dUnread], now);
  assert.equal(mixed.dotTone, "expired_unread");
  assert.equal(mixed.unreadExpiredCount, 1);

  const expiredViewed = { ...expired2dUnread, viewedAt: new Date(now).toISOString() };
  assert.equal(
    computeScheduleIndicator([futureTask, todayTriggeredUnread, expiredViewed], now).dotTone,
    "today",
  );
  assert.equal(
    computeScheduleIndicator([futureTask, todayViewed, expiredViewed], now).dotTone,
    null,
  );
});
