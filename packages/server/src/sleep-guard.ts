import { spawn, type ChildProcess } from "node:child_process";
import type { VirtualRoom } from "@chat-sop/sop-kernel";

export interface SleepGuardProcessHandle {
  pid?: number;
  kill: (signal?: NodeJS.Signals | number) => boolean;
  on: (event: "exit" | "error", listener: (...args: unknown[]) => void) => unknown;
}

export interface SleepGuardDeps {
  listRooms: () => VirtualRoom[];
  listRunningTurnRoomIds: () => string[];
  isSquadGroupRunning: (groupRoomId: string) => boolean;
  autoResetDelayMs?: number;
  onAutoResetRooms?: (roomIds: string[]) => void;
  platform?: NodeJS.Platform;
  parentPid?: number;
  spawnCaffeinate?: (args: string[]) => SleepGuardProcessHandle;
  logger?: Pick<Console, "log" | "warn">;
}

export interface SleepGuardSyncOptions {
  suppressAutoResetRoomIds?: Iterable<string>;
  cancelPendingResetRoomIds?: Iterable<string>;
}

export interface SleepGuardSnapshot {
  supported: boolean;
  active: boolean;
  activeRoomIds: string[];
  pid: number | null;
}

/**
 * Per-room macOS idle-sleep prevention manager (`caffeinate -i -w <pid>`).
 *
 * Design invariants:
 * - Only keeps Mac awake while at least one room with `preventSleep === true`
 *   has an active (unfinished) turn or squad pipeline run.
 * - Releases the assertion immediately when all qualifying rooms finish, are
 *   archived/deleted, or have their toggle switched off.
 * - Single-task auto-reset: once a guarded room finishes its active run (and is
 *   not immediately superseded or handed off), resets `preventSleep` back to
 *   `false` via `onAutoResetRooms` so the UI switch returns to OFF.
 * - Passes `-w <serverPid>` so macOS automatically cleans up `caffeinate` even
 *   on unexpected server termination (never strands the host Mac awake).
 */
export class SleepGuard {
  private readonly deps: SleepGuardDeps;
  private readonly platform: NodeJS.Platform;
  private readonly parentPid: number;
  private readonly autoResetDelayMs: number;
  private readonly pendingResetTimers = new Map<string, NodeJS.Timeout>();
  private child: SleepGuardProcessHandle | null = null;
  private activeRoomIds: string[] = [];
  private disposed = false;

  constructor(deps: SleepGuardDeps) {
    this.deps = deps;
    this.platform = deps.platform ?? process.platform;
    this.parentPid = deps.parentPid ?? process.pid;
    this.autoResetDelayMs = Math.max(0, deps.autoResetDelayMs ?? 0);
  }

  get isSupported(): boolean {
    return this.platform === "darwin" || this.platform === "win32";
  }

  computeActiveRoomIds(): string[] {
    if (this.disposed) return [];
    const rooms = this.deps.listRooms();
    const runningTurns = new Set(this.deps.listRunningTurnRoomIds());

    // Map any running sub-room back to its parent group room so a group with
    // `preventSleep: true` stays guarded while its delegated sub-rooms execute.
    const runningParentGroupIds = new Set<string>();
    for (const room of rooms) {
      if (room.parentGroupId && runningTurns.has(room.id)) {
        runningParentGroupIds.add(room.parentGroupId);
      }
    }

    const activeIds: string[] = [];
    for (const room of rooms) {
      if (!room.preventSleep || room.archived) continue;
      const hasRunningTurn = runningTurns.has(room.id);
      const hasRunningSquad =
        room.kind === "group" &&
        (this.deps.isSquadGroupRunning(room.id) || runningParentGroupIds.has(room.id));
      if (hasRunningTurn || hasRunningSquad) {
        activeIds.push(room.id);
      }
    }
    return activeIds;
  }

  sync(options?: SleepGuardSyncOptions): SleepGuardSnapshot {
    const prevActiveIds = this.activeRoomIds;
    const nextIds = this.computeActiveRoomIds();
    const nextSet = new Set(nextIds);
    this.activeRoomIds = nextIds;

    // Cancel pending auto-reset timers for rooms that are active again or explicitly touched.
    for (const activeId of nextIds) {
      this.cancelPendingReset(activeId);
    }
    if (options?.cancelPendingResetRoomIds) {
      for (const roomId of options.cancelPendingResetRoomIds) {
        this.cancelPendingReset(roomId);
      }
    }

    if (!this.isSupported || this.disposed) {
      if (this.child) {
        this.stopChild();
      }
    } else if (nextIds.length > 0) {
      if (!this.child) {
        this.startChild();
      }
    } else if (this.child) {
      this.stopChild();
    }

    if (!this.disposed && this.deps.onAutoResetRooms) {
      const suppressSet = new Set(options?.suppressAutoResetRoomIds ?? []);
      const roomsById = new Map(this.deps.listRooms().map((r) => [r.id, r]));
      const endedToReset: string[] = [];
      for (const prevId of prevActiveIds) {
        if (nextSet.has(prevId) || suppressSet.has(prevId)) continue;
        const room = roomsById.get(prevId);
        if (!room || !room.preventSleep || room.archived) continue;
        endedToReset.push(prevId);
      }
      if (endedToReset.length > 0) {
        this.scheduleAutoReset(endedToReset);
      }
    }

    return this.getSnapshot();
  }

  getSnapshot(): SleepGuardSnapshot {
    return {
      supported: this.isSupported,
      active: Boolean(this.child && this.activeRoomIds.length > 0),
      activeRoomIds: [...this.activeRoomIds],
      pid: typeof this.child?.pid === "number" ? this.child.pid : null,
    };
  }

  dispose(): void {
    const pendingIds = Array.from(this.pendingResetTimers.keys());
    for (const timer of this.pendingResetTimers.values()) {
      clearTimeout(timer);
    }
    this.pendingResetTimers.clear();
    if (pendingIds.length > 0 && this.deps.onAutoResetRooms) {
      const roomsById = new Map(this.deps.listRooms().map((r) => [r.id, r]));
      const toFlush = pendingIds.filter((id) => {
        const room = roomsById.get(id);
        return Boolean(room && room.preventSleep && !room.archived);
      });
      if (toFlush.length > 0) {
        this.deps.onAutoResetRooms(toFlush);
      }
    }
    this.disposed = true;
    this.activeRoomIds = [];
    this.stopChild();
  }

  private cancelPendingReset(roomId: string): void {
    const timer = this.pendingResetTimers.get(roomId);
    if (!timer) return;
    clearTimeout(timer);
    this.pendingResetTimers.delete(roomId);
  }

  private scheduleAutoReset(roomIds: string[]): void {
    if (this.autoResetDelayMs <= 0) {
      this.deps.onAutoResetRooms?.(roomIds);
      return;
    }
    for (const roomId of roomIds) {
      this.cancelPendingReset(roomId);
      const timer = setTimeout(() => {
        this.pendingResetTimers.delete(roomId);
        if (this.disposed) return;
        if (this.computeActiveRoomIds().includes(roomId)) return;
        const room = this.deps.listRooms().find((r) => r.id === roomId);
        if (!room || !room.preventSleep || room.archived) return;
        this.deps.onAutoResetRooms?.([roomId]);
      }, this.autoResetDelayMs);
      timer.unref?.();
      this.pendingResetTimers.set(roomId, timer);
    }
  }

  private startChild(): void {
    const args = ["-i", "-w", String(this.parentPid)];
    try {
      let handle: SleepGuardProcessHandle;
      if (this.deps.spawnCaffeinate) {
        handle = this.deps.spawnCaffeinate(args);
      } else if (this.platform === "win32") {
        // Lightweight hidden PowerShell helper calling Win32 SetThreadExecutionState
        // (ES_CONTINUOUS | ES_SYSTEM_REQUIRED) while parentPid remains alive.
        const psScript = [
          "$sig='[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint esFlags);';",
          "$t=Add-Type -MemberDefinition $sig -Name 'WinSleepGuard' -Namespace 'Tedcub' -PassThru;",
          "$t::SetThreadExecutionState(0x80000001) | Out-Null;",
          `while ($true) { try { Get-Process -Id ${this.parentPid} -ErrorAction Stop | Out-Null } catch { break }; Start-Sleep -Seconds 2 }`,
        ].join(" ");
        handle = spawn(
          "powershell.exe",
          ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", psScript],
          {
            stdio: "ignore",
            detached: false,
            windowsHide: true,
          },
        ) as ChildProcess;
      } else {
        handle = spawn("caffeinate", args, {
          stdio: "ignore",
          detached: false,
        }) as ChildProcess;
      }

      this.child = handle;
      handle.on("exit", () => {
        if (this.child === handle) {
          this.child = null;
        }
      });
      handle.on("error", (err) => {
        if (this.child === handle) {
          this.child = null;
        }
        this.deps.logger?.warn?.(
          `[SleepGuard] sleep-guard helper error: ${err instanceof Error ? err.message : String(err)}`,
        );
      });
    } catch (err) {
      this.child = null;
      this.deps.logger?.warn?.(
        `[SleepGuard] failed to spawn sleep-guard helper: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private stopChild(): void {
    const current = this.child;
    this.child = null;
    if (!current) return;
    try {
      current.kill("SIGTERM");
    } catch {
      // ignore already-exited child
    }
  }
}
