import type {
  ScheduledTask,
  ScheduledTaskKind,
  ScheduledTaskMode,
  SopKernel,
} from "@chat-sop/sop-kernel";

export interface TedcubScheduleParams {
  action?: string;
  taskId?: string;
  title?: string;
  mode?: string;
  prompt?: string;
  kind?: string;
  delaySeconds?: number;
  runAt?: string;
  intervalSeconds?: number;
  cronExpr?: string;
  maxRuns?: number;
  roomId?: string;
  personaId?: string;
  allRooms?: boolean;
}

function formatTaskLine(task: ScheduledTask): string {
  const modeLabel = task.mode === "notify" ? "notify/提醒" : "execute/执行";
  const ownerLabel = task.personaName ? `@${task.personaName}` : task.personaId || "-";
  const kindLabel =
    task.kind === "once"
      ? `once @ ${task.runAt || task.nextRunAt || "-"}`
      : task.kind === "interval"
        ? `every ${task.intervalSeconds ?? 0}s`
        : `cron "${task.cronExpr || ""}"`;
  const nextLabel = task.nextRunAt ? `next=${task.nextRunAt}` : "next=none";
  return `- [${task.status} | ${modeLabel}] ${task.id} | "${task.title}" | owner=${ownerLabel} | room=${task.roomName} (${task.roomId}) | ${kindLabel} | ${nextLabel} | runs=${task.runCount}`;
}

export function executeTedcubScheduleTool(
  kernel: SopKernel,
  defaultRoomId: string | undefined,
  params: TedcubScheduleParams,
  defaultPersonaId?: string,
): { ok: boolean; text: string; data?: Record<string, unknown> } {
  const action = String(params.action || "list").trim().toLowerCase();
  const targetRoomId =
    (typeof params.roomId === "string" && params.roomId.trim()) ||
    (defaultRoomId && defaultRoomId.trim()) ||
    kernel.listRooms()[0]?.id ||
    "";
  const targetPersonaId =
    (typeof params.personaId === "string" && params.personaId.trim()) ||
    (defaultPersonaId && defaultPersonaId.trim()) ||
    undefined;

  if (action === "list") {
    const tasks = kernel.listScheduledTasks(
      params.allRooms ? undefined : targetRoomId ? { roomId: targetRoomId } : undefined,
    );
    if (tasks.length === 0) {
      return {
        ok: true,
        text: params.allRooms ? "当前没有任何定时任务。" : "当前会话暂无定时任务。",
        data: { tasks: [] },
      };
    }
    return {
      ok: true,
      text: tasks.map(formatTaskLine).join("\n"),
      data: { count: tasks.length, tasks },
    };
  }

  if (action === "create") {
    if (!targetRoomId) {
      return { ok: false, text: "未找到可用会话 roomId，无法创建定时任务。" };
    }
    const prompt = String(params.prompt || "").trim();
    if (!prompt) {
      return { ok: false, text: "create 需要提供 prompt（提醒内容或到点执行的指令）。" };
    }
    const inferredKind: ScheduledTaskKind =
      params.kind === "cron" || params.kind === "interval" || params.kind === "once"
        ? params.kind
        : params.cronExpr?.trim()
          ? "cron"
          : typeof params.intervalSeconds === "number"
            ? "interval"
            : "once";
    const resolvedMode: ScheduledTaskMode =
      params.mode === "notify" ? "notify" : "execute";

    const task = kernel.createScheduledTask({
      title: typeof params.title === "string" ? params.title : undefined,
      mode: resolvedMode,
      roomId: targetRoomId,
      personaId: targetPersonaId,
      prompt,
      kind: inferredKind,
      runAt: typeof params.runAt === "string" ? params.runAt : undefined,
      delaySeconds:
        typeof params.delaySeconds === "number" && Number.isFinite(params.delaySeconds)
          ? params.delaySeconds
          : undefined,
      intervalSeconds:
        typeof params.intervalSeconds === "number" && Number.isFinite(params.intervalSeconds)
          ? params.intervalSeconds
          : undefined,
      cronExpr: typeof params.cronExpr === "string" ? params.cronExpr : undefined,
      maxRuns:
        typeof params.maxRuns === "number" && Number.isFinite(params.maxRuns)
          ? params.maxRuns
          : undefined,
      createdBy: "ai",
    });
    return {
      ok: true,
      text: `已创建定时任务：\n${formatTaskLine(task)}`,
      data: { task },
    };
  }

  const taskId = String(params.taskId || "").trim();
  if (!taskId) {
    return { ok: false, text: `${action} 操作必须提供 taskId（可先用 action="list" 查询）。` };
  }

  if (action === "pause") {
    const task = kernel.updateScheduledTask(taskId, { status: "paused" });
    return { ok: true, text: `已暂停定时任务：\n${formatTaskLine(task)}`, data: { task } };
  }

  if (action === "resume") {
    const task = kernel.updateScheduledTask(taskId, { status: "active" });
    return { ok: true, text: `已恢复定时任务：\n${formatTaskLine(task)}`, data: { task } };
  }

  if (action === "update") {
    const task = kernel.updateScheduledTask(taskId, {
      title: typeof params.title === "string" ? params.title : undefined,
      mode:
        params.mode === "notify" || params.mode === "execute"
          ? params.mode
          : undefined,
      roomId: typeof params.roomId === "string" ? params.roomId : undefined,
      personaId: typeof params.personaId === "string" ? params.personaId : undefined,
      prompt: typeof params.prompt === "string" ? params.prompt : undefined,
      kind:
        params.kind === "once" || params.kind === "interval" || params.kind === "cron"
          ? params.kind
          : undefined,
      runAt: typeof params.runAt === "string" ? params.runAt : undefined,
      delaySeconds:
        typeof params.delaySeconds === "number" && Number.isFinite(params.delaySeconds)
          ? params.delaySeconds
          : undefined,
      intervalSeconds:
        typeof params.intervalSeconds === "number" && Number.isFinite(params.intervalSeconds)
          ? params.intervalSeconds
          : undefined,
      cronExpr: typeof params.cronExpr === "string" ? params.cronExpr : undefined,
      maxRuns:
        typeof params.maxRuns === "number" && Number.isFinite(params.maxRuns)
          ? params.maxRuns
          : undefined,
    });
    return { ok: true, text: `已更新定时任务：\n${formatTaskLine(task)}`, data: { task } };
  }

  if (action === "delete") {
    const deleted = kernel.deleteScheduledTask(taskId);
    return deleted
      ? { ok: true, text: `已删除定时任务：${taskId}`, data: { deleted: true, taskId } }
      : { ok: false, text: `未找到定时任务：${taskId}` };
  }

  return {
    ok: false,
    text: `不支持的 action="${action}"，可选：create | list | pause | resume | update | delete`,
  };
}
