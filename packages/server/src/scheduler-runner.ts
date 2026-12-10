import type { ChatSopEngine } from "@chat-sop/harness-pi";
import type { ScheduledTask, ScheduledTaskMode, SopKernel } from "@chat-sop/sop-kernel";
import type { ActiveTurnHub } from "./active-turns.js";

const MAX_TIMER_SLEEP_MS = 30_000;
const BUSY_ROOM_RETRY_MS = 5_000;

export interface SchedulerTriggeredEvent {
  type: "scheduler_triggered";
  taskId: string;
  mode: ScheduledTaskMode;
  title: string;
  prompt: string;
  preview?: string;
  roomId: string;
  roomName: string;
  personaId?: string;
  personaName?: string;
  personaAvatar?: string;
  triggeredAt: string;
}

function extractPreview(text?: string, maxLen = 140): string {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen)}…`;
}

export class SchedulerRunner {
  private timer: NodeJS.Timeout | null = null;
  private started = false;
  private disposed = false;
  private readonly inFlightTaskIds = new Set<string>();
  private readonly triggerListeners = new Set<(ev: SchedulerTriggeredEvent) => void>();
  private readonly unsubKernel: () => void;
  private readonly unsubTurns: () => void;

  subscribeTriggered(listener: (ev: SchedulerTriggeredEvent) => void): () => void {
    this.triggerListeners.add(listener);
    return () => {
      this.triggerListeners.delete(listener);
    };
  }

  private emitTriggered(ev: SchedulerTriggeredEvent): void {
    for (const listener of Array.from(this.triggerListeners)) {
      try {
        listener(ev);
      } catch {
        this.triggerListeners.delete(listener);
      }
    }
  }

  constructor(
    private readonly deps: {
      kernel: SopKernel;
      engine: ChatSopEngine;
      activeTurnHub: ActiveTurnHub;
    },
  ) {
    this.unsubKernel = this.deps.kernel.onScheduledTasksChanged(() => {
      if (this.started && !this.disposed) {
        this.armNextTick(100);
      }
    });
    this.unsubTurns = this.deps.activeTurnHub.subscribeGlobalStatus((ev) => {
      if (this.started && !this.disposed && ev.status !== "running") {
        this.armNextTick(150);
      }
    });
  }

  start(): void {
    if (this.started || this.disposed) return;
    this.started = true;
    this.deps.kernel.purgeCompletedScheduledTasks();
    this.armNextTick(500);
  }

  stop(): void {
    this.disposed = true;
    this.started = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.unsubKernel();
    this.unsubTurns();
  }

  private armNextTick(explicitDelayMs?: number): void {
    if (this.disposed) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }

    let delayMs = explicitDelayMs;
    if (delayMs === undefined) {
      const activeTasks = this.deps.kernel.listScheduledTasks({ status: "active" });
      if (activeTasks.length === 0) return;

      const now = Date.now();
      let earliestMs = Infinity;
      for (const task of activeTasks) {
        if (this.inFlightTaskIds.has(task.id)) continue;
        if (!task.nextRunAt) continue;
        const ts = Date.parse(task.nextRunAt);
        if (Number.isFinite(ts) && ts < earliestMs) {
          earliestMs = ts;
        }
      }
      if (!Number.isFinite(earliestMs)) return;
      delayMs = Math.min(Math.max(200, earliestMs - now), MAX_TIMER_SLEEP_MS);
    }

    this.timer = setTimeout(() => {
      this.timer = null;
      void this.tick();
    }, Math.max(50, delayMs));
    this.timer.unref?.();
  }

  private async tick(): Promise<void> {
    if (this.disposed) return;
    const now = Date.now();
    const dueTasks = this.deps.kernel.listDueScheduledTasks(now);
    let deferredBusyRoom = false;

    for (const task of dueTasks) {
      if (this.inFlightTaskIds.has(task.id)) continue;
      const room = this.deps.kernel.getRoom(task.roomId);
      if (!room || room.deletedAt) {
        this.deps.kernel.updateScheduledTask(task.id, { status: "paused" });
        this.deps.kernel.recordScheduledTaskRun(task.id, {
          status: "error",
          error: "目标会话不存在或已删除，已自动暂停",
          executedAtMs: now,
        });
        continue;
      }

      if (this.deps.activeTurnHub.getRunningRun(task.roomId)) {
        // Never interrupt an active conversation turn; retry shortly after it settles
        deferredBusyRoom = true;
        continue;
      }

      void this.executeTask(task, { isManualRun: false });
    }

    this.armNextTick(deferredBusyRoom ? BUSY_ROOM_RETRY_MS : undefined);
  }

  async runTaskNow(taskId: string): Promise<{ started: boolean; task: ScheduledTask; reason?: string }> {
    const task = this.deps.kernel.getScheduledTask(taskId);
    if (!task) {
      throw new Error(`Scheduled task not found: ${taskId}`);
    }
    if (this.inFlightTaskIds.has(task.id)) {
      return { started: false, task, reason: "该定时任务正在执行中" };
    }
    const room = this.deps.kernel.getRoom(task.roomId);
    if (!room || room.deletedAt) {
      throw new Error("目标会话不存在或已删除");
    }
    if (this.deps.activeTurnHub.getRunningRun(task.roomId)) {
      return { started: false, task, reason: "目标会话当前正在对话中，请稍后再试" };
    }

    void this.executeTask(task, { isManualRun: true });
    return { started: true, task };
  }

  private async executeTask(
    task: ScheduledTask,
    options: { isManualRun: boolean },
  ): Promise<void> {
    if (this.disposed || this.inFlightTaskIds.has(task.id)) return;
    this.inFlightTaskIds.add(task.id);

    const mode: ScheduledTaskMode = task.mode === "notify" ? "notify" : "execute";

    if (mode === "notify") {
      try {
        const cleanTitle = task.title.trim();
        const cleanPrompt = task.prompt.trim();
        const reminderContent =
          cleanTitle && cleanTitle !== cleanPrompt && !cleanPrompt.startsWith(cleanTitle)
            ? `⏰ **定时提醒 · ${cleanTitle}**\n\n${cleanPrompt}`
            : `⏰ **定时提醒**\n\n${cleanPrompt}`;
        const recorded = this.deps.kernel.recordRoomMessage(task.roomId, {
          role: "assistant",
          personaId: task.personaId,
          content: reminderContent,
          meta: {
            kind: "normal",
            scheduledTaskId: task.id,
            scheduledMode: "notify",
          },
        });
        const preview = extractPreview(cleanPrompt) || "已发送定时提醒";
        const triggeredAt = new Date().toISOString();
        this.deps.kernel.recordScheduledTaskRun(task.id, {
          status: "ok",
          preview,
          executedAtMs: Date.now(),
          isManualRun: options.isManualRun,
        });
        this.emitTriggered({
          type: "scheduler_triggered",
          taskId: task.id,
          mode: "notify",
          title: task.title,
          prompt: task.prompt,
          preview,
          roomId: recorded.room.id,
          roomName: recorded.room.name,
          personaId: recorded.message.personaId || task.personaId,
          personaName: recorded.message.personaName || task.personaName,
          personaAvatar: recorded.message.personaAvatar || task.personaAvatar,
          triggeredAt,
        });
      } catch (err) {
        const message = (err as Error).message || String(err);
        this.deps.kernel.recordScheduledTaskRun(task.id, {
          status: "error",
          error: message,
          executedAtMs: Date.now(),
          isManualRun: options.isManualRun,
        });
      } finally {
        this.inFlightTaskIds.delete(task.id);
        if (this.started && !this.disposed) {
          this.armNextTick();
        }
      }
      return;
    }

    const triggerText = `[定时执行 · ${task.title}]\n${task.prompt}`;
    const activeModel = this.deps.engine.getActiveModelInfo().model;
    const run = this.deps.activeTurnHub.createRun(task.roomId, triggerText, undefined, activeModel, {
      source: "schedule",
    });

    try {
      const result = await this.deps.engine.sendMessage(
        task.roomId,
        triggerText,
        (ev) => this.deps.activeTurnHub.pushEvent(run, ev),
        {
          personaId: task.personaId,
          signal: run.abortController.signal,
        },
      );
      const preview = extractPreview(result.assistantMessage?.content) || "已完成触发执行";
      this.deps.kernel.recordScheduledTaskRun(task.id, {
        status: "ok",
        preview,
        executedAtMs: Date.now(),
        isManualRun: options.isManualRun,
      });
      this.emitTriggered({
        type: "scheduler_triggered",
        taskId: task.id,
        mode: "execute",
        title: task.title,
        prompt: task.prompt,
        preview,
        roomId: result.room.id,
        roomName: result.room.name,
        personaId: result.assistantMessage?.personaId || task.personaId,
        personaName: result.assistantMessage?.personaName || task.personaName,
        personaAvatar: result.assistantMessage?.personaAvatar || task.personaAvatar,
        triggeredAt: new Date().toISOString(),
      });
    } catch (err) {
      const message = (err as Error).message || String(err);
      this.deps.activeTurnHub.failRun(run, message);
      this.deps.kernel.recordScheduledTaskRun(task.id, {
        status: "error",
        error: message,
        executedAtMs: Date.now(),
        isManualRun: options.isManualRun,
      });
    } finally {
      this.deps.activeTurnHub.markRunSettled(run);
      this.inFlightTaskIds.delete(task.id);
      if (this.started && !this.disposed) {
        this.armNextTick();
      }
    }
  }
}
