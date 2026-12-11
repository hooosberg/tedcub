import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  api,
  type ScheduledTask,
  type ScheduledTaskMode,
  type VirtualRoom,
} from "../../api";
import { PersonaAvatar } from "../../components/PersonaAvatar";
import { useAppPreferences } from "../../preferences";

const MAX_VISIBLE_TASKS = 20;

function getTaskSortTimestamp(task: ScheduledTask): number {
  const iso = task.nextRunAt || task.runAt || task.createdAt;
  const ts = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(ts) ? ts : Number.MAX_SAFE_INTEGER;
}

function formatDateTimeFull(iso: string | null | undefined, isEn: boolean): string {
  if (!iso) return isEn ? "None" : "无";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso;
  const d = new Date(ts);
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  const sameDay =
    sameYear && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  if (sameDay) return isEn ? `Today ${hm}` : `今天 ${hm}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (
    d.getFullYear() === tomorrow.getFullYear() &&
    d.getMonth() === tomorrow.getMonth() &&
    d.getDate() === tomorrow.getDate()
  ) {
    return isEn ? `Tomorrow ${hm}` : `明天 ${hm}`;
  }
  const md = `${d.getMonth() + 1}/${d.getDate()}`;
  return sameYear
    ? isEn
      ? `${md} ${hm}`
      : `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
    : isEn
      ? `${d.getFullYear()}/${md} ${hm}`
      : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
}

function formatCountdown(iso: string | null | undefined, nowMs: number, isEn: boolean): string {
  if (!iso) return "";
  const diffSec = Math.round((Date.parse(iso) - nowMs) / 1000);
  if (!Number.isFinite(diffSec)) return "";
  if (diffSec <= 0) return isEn ? "Due now" : "即将触发";
  if (diffSec < 60) return isEn ? `in ${diffSec}s` : `${diffSec} 秒后`;
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return isEn ? `in ${mins}m` : `${mins} 分钟后`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) {
    return isEn
      ? remMins > 0
        ? `in ${hrs}h ${remMins}m`
        : `in ${hrs}h`
      : remMins > 0
        ? `${hrs} 小时 ${remMins} 分后`
        : `${hrs} 小时后`;
  }
  const days = Math.floor(hrs / 24);
  return isEn ? `in ${days}d` : `${days} 天后`;
}

function describeScheduleRule(task: ScheduledTask, isEn: boolean): string {
  if (task.kind === "once") {
    return isEn ? "Once" : "单次";
  }
  if (task.kind === "interval") {
    const sec = task.intervalSeconds || 60;
    if (sec % 3600 === 0) return isEn ? `Every ${sec / 3600}h` : `每 ${sec / 3600} 小时`;
    if (sec % 60 === 0) return isEn ? `Every ${sec / 60}m` : `每 ${sec / 60} 分钟`;
    return isEn ? `Every ${sec}s` : `每 ${sec} 秒`;
  }
  return `Cron · ${task.cronExpr || "* * * * *"}`;
}

function formatScheduleError(
  raw: string,
  isEn: boolean,
): { isStaleBackend: boolean; title: string; detail: string } {
  const normalized = raw.trim();
  if (/^not found$/i.test(normalized) || /\b404\b/.test(normalized)) {
    return {
      isStaleBackend: true,
      title: isEn
        ? "Scheduler service needs a core restart"
        : "定时接口尚未就绪（当前核心服务版本较旧）",
      detail: isEn
        ? "The running backend process does not expose /api/schedules yet. Restart Tedcub or the local core server, then click Retry."
        : "当前连接的后台进程尚未启用最新定时路由，请重启一次 Tedcub 客户端或本地核心服务后点击「重试」。",
    };
  }
  return {
    isStaleBackend: false,
    title: isEn ? "Unable to sync schedules" : "定时数据同步失败",
    detail: normalized || (isEn ? "Unknown error" : "未知错误"),
  };
}

/**
 * Minimal read-only + delete schedule viewer (`SchedulerTab`).
 * - Schedules are created by AI via `tedcub_schedule` and auto-cleaned upon completion.
 * - Chronologically ordered (soonest upcoming first), capped to recent tasks.
 */
export function SchedulerTab({
  allRooms,
  refreshSignal = 0,
  onJumpToRoom,
  onTasksChanged,
}: {
  activeRoom?: VirtualRoom | null;
  allRooms: VirtualRoom[];
  refreshSignal?: number;
  onJumpToRoom?: (roomId: string) => void;
  onTasksChanged?: (activeCount: number) => void;
}) {
  const { language } = useAppPreferences();
  const isEn = language === "en";

  const [tasks, setTasks] = useState<ScheduledTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modeTab, setModeTab] = useState<ScheduledTaskMode>("notify");
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const roomsById = useMemo(
    () => new Map(allRooms.map((r) => [r.id, r])),
    [allRooms],
  );

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.listSchedules();
      const pending = res.tasks
        .filter((t) => t.status !== "completed")
        .sort((a, b) => getTaskSortTimestamp(a) - getTaskSortTimestamp(b));
      setTasks(pending);
      setErrorMsg(null);
      onTasksChanged?.(pending.filter((t) => t.status === "active").length);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [onTasksChanged]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks, refreshSignal]);

  const notifyCount = useMemo(
    () => tasks.filter((t) => t.mode === "notify").length,
    [tasks],
  );
  const executeCount = useMemo(
    () => tasks.filter((t) => t.mode !== "notify").length,
    [tasks],
  );

  const filteredTasks = useMemo(
    () => tasks.filter((t) => (t.mode === "notify" ? "notify" : "execute") === modeTab),
    [tasks, modeTab],
  );

  const visibleTasks = useMemo(
    () => filteredTasks.slice(0, MAX_VISIBLE_TASKS),
    [filteredTasks],
  );

  const handleDelete = async (task: ScheduledTask) => {
    setBusyId(task.id);
    try {
      await api.deleteSchedule(task.id);
      await loadTasks();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const parsedError = errorMsg ? formatScheduleError(errorMsg, isEn) : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#fafbfc]">
      {/* Minimal Header: Notify/Execute Switcher + Subtle Refresh */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/75 bg-white px-3.5 py-2">
        <div className="inline-flex rounded-xl bg-slate-100/90 p-0.5 text-[11.5px]">
          <button
            type="button"
            onClick={() => setModeTab("notify")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition ${
              modeTab === "notify"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Bell className="h-3 w-3" />
            <span>{isEn ? "Notifications" : "定时通知"}</span>
            {notifyCount > 0 && (
              <span className="tabular-nums text-[10.5px] text-slate-400">
                {notifyCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setModeTab("execute")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-medium transition ${
              modeTab === "execute"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Zap className="h-3 w-3" />
            <span>{isEn ? "Executions" : "定时执行"}</span>
            {executeCount > 0 && (
              <span className="tabular-nums text-[10.5px] text-slate-400">
                {executeCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadTasks()}
          disabled={loading}
          title={isEn ? "Refresh" : "刷新"}
          aria-label={isEn ? "Refresh" : "刷新"}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-y-auto px-3.5 py-3 text-xs">
        {parsedError && (
          <div
            className={`mb-3 rounded-xl border p-3 ${
              parsedError.isStaleBackend
                ? "border-amber-200 bg-amber-50/80 text-amber-950"
                : "border-rose-200 bg-rose-50/90 text-rose-900"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[12px] font-medium">{parsedError.title}</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed opacity-80">
                    {parsedError.detail}
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadTasks()}
                    disabled={loading}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-slate-800"
                  >
                    <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
                    <span>{isEn ? "Retry" : "重试"}</span>
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                aria-label={isEn ? "Dismiss" : "关闭提示"}
                className="rounded-md p-1 opacity-60 transition hover:bg-black/5 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {visibleTasks.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center">
            {modeTab === "notify" ? (
              <Bell className="h-5 w-5 text-slate-300" />
            ) : (
              <Zap className="h-5 w-5 text-slate-300" />
            )}
            <p className="text-xs text-slate-400">
              {modeTab === "notify"
                ? isEn
                  ? "No scheduled notifications"
                  : "暂无定时通知"
                : isEn
                  ? "No scheduled executions"
                  : "暂无定时执行"}
            </p>
          </div>
        ) : (
          <div className="min-w-0 space-y-1.5">
            {visibleTasks.map((task) => {
              const isBusy = busyId === task.id;
              const isNotify = task.mode === "notify";
              const isPaused = task.status === "paused";
              const isExpanded = Boolean(expandedTaskIds[task.id]);
              const toggleExpanded = () =>
                setExpandedTaskIds((prev) => ({
                  ...prev,
                  [task.id]: !prev[task.id],
                }));
              const taskRoom = roomsById.get(task.roomId);
              const fallbackPersona =
                (task.personaId
                  ? taskRoom?.personas.find((p) => p.id === task.personaId)
                  : undefined) ||
                taskRoom?.personas.find(
                  (p) =>
                    p.id === taskRoom.primaryPersonaId || p.id === taskRoom.activePersonaId,
                ) ||
                taskRoom?.personas[0];
              const ownerName = task.personaName || fallbackPersona?.name || task.roomName;
              const ownerAvatar = task.personaAvatar || fallbackPersona?.avatar || taskRoom?.icon;
              const targetLabel =
                task.roomName && ownerName && task.roomName !== ownerName
                  ? task.roomName.includes(ownerName)
                    ? task.roomName
                    : `${ownerName} · ${task.roomName}`
                  : ownerName || task.roomName;
              const displayDateIso = task.nextRunAt || task.runAt || task.lastRunAt;
              const hasPrompt = Boolean(task.prompt?.trim());

              return (
                <div
                  key={task.id}
                  className={`min-w-0 overflow-hidden rounded-xl border border-slate-200/80 bg-white px-3 py-2 transition hover:border-slate-300/80 ${
                    isPaused ? "opacity-70" : ""
                  }`}
                >
                  <div className="flex min-w-0 items-start justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={hasPrompt ? toggleExpanded : undefined}
                      className={`min-w-0 flex-1 text-left ${hasPrompt ? "cursor-pointer" : "cursor-default"}`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-[12.5px] font-medium text-slate-900">
                          {task.title}
                        </span>
                        {task.purpose === "self_check" && (
                          <span className="shrink-0 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                            {isEn
                              ? `Self-check #${task.selfCheckMeta?.attempt ?? 1}/${task.selfCheckMeta?.maxAttempts ?? 8}`
                              : `后台复查 #${task.selfCheckMeta?.attempt ?? 1}/${task.selfCheckMeta?.maxAttempts ?? 8}`}
                          </span>
                        )}
                        {task.status === "paused" && (
                          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                            {isEn ? "Paused" : "已暂停"}
                          </span>
                        )}
                        {task.status === "error" && (
                          <span className="shrink-0 rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                            {isEn ? "Error" : "异常"}
                          </span>
                        )}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="inline-flex shrink-0 items-center gap-1 text-slate-700">
                          <CalendarClock className="h-3 w-3 text-slate-400" />
                          <span>{formatDateTimeFull(displayDateIso, isEn)}</span>
                        </span>
                        <span className="shrink-0 text-slate-400">
                          {describeScheduleRule(task, isEn)}
                        </span>
                        {task.status === "active" && task.nextRunAt && (
                          <span
                            className={`shrink-0 text-[10.5px] font-medium ${
                              isNotify ? "text-amber-600" : "text-indigo-600"
                            }`}
                          >
                            {formatCountdown(task.nextRunAt, nowMs, isEn)}
                          </span>
                        )}
                        {task.runCount > 0 && (
                          <span className="shrink-0 text-[10.5px] text-slate-400">
                            · {isEn ? `${task.runCount} runs` : `已触发 ${task.runCount} 次`}
                          </span>
                        )}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {hasPrompt && (
                        <button
                          type="button"
                          onClick={toggleExpanded}
                          aria-expanded={isExpanded}
                          title={
                            isExpanded
                              ? isEn
                                ? "Collapse details"
                                : "收起详情"
                              : isEn
                                ? "Expand details"
                                : "展开详情"
                          }
                          aria-label={
                            isExpanded
                              ? isEn
                                ? "Collapse details"
                                : "收起详情"
                              : isEn
                                ? "Expand details"
                                : "展开详情"
                          }
                          className={`flex h-6 w-6 items-center justify-center rounded-md transition ${
                            isExpanded
                              ? "bg-slate-100 text-slate-700 hover:bg-slate-200/80"
                              : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          }`}
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(task)}
                        title={isEn ? "Delete" : "删除"}
                        aria-label={isEn ? "Delete" : "删除"}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && hasPrompt && (
                    <div className="mt-2 min-w-0 overflow-hidden rounded-lg bg-slate-50/90 px-2.5 py-2 text-[11.5px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-slate-600">
                      <div>{task.prompt}</div>
                      {task.purpose === "self_check" &&
                        (task.selfCheckMeta?.pid ||
                          task.selfCheckMeta?.logPath ||
                          task.selfCheckMeta?.estimatedSeconds) && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 border-t border-slate-200/70 pt-1.5 font-mono text-[10.5px] text-slate-500">
                            {task.selfCheckMeta?.pid && (
                              <span>PID {task.selfCheckMeta.pid}</span>
                            )}
                            {task.selfCheckMeta?.estimatedSeconds && (
                              <span>~{task.selfCheckMeta.estimatedSeconds}s</span>
                            )}
                            {task.selfCheckMeta?.logPath && (
                              <span className="truncate">{task.selfCheckMeta.logPath}</span>
                            )}
                          </div>
                        )}
                    </div>
                  )}

                  <div
                    className={`flex min-w-0 items-center justify-between gap-2 text-[10.5px] text-slate-400 ${
                      isExpanded && hasPrompt ? "mt-2" : "mt-1.5"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      {onJumpToRoom ? (
                        <button
                          type="button"
                          onClick={() => onJumpToRoom(task.roomId)}
                          title={isEn ? `Open ${targetLabel}` : `跳转到 ${targetLabel}`}
                          className="group/jump inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md py-0.5 pr-1 text-slate-500 transition hover:text-slate-900"
                        >
                          <PersonaAvatar
                            avatar={ownerAvatar}
                            name={ownerName}
                            className="h-3.5 w-3.5 shrink-0 rounded-full"
                            emojiClassName="text-[9px]"
                          />
                          <span className="truncate">{targetLabel}</span>
                          <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 transition group-hover/jump:translate-x-0.5 group-hover/jump:-translate-y-0.5 group-hover/jump:text-slate-700" />
                        </button>
                      ) : (
                        <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 text-slate-500">
                          <PersonaAvatar
                            avatar={ownerAvatar}
                            name={ownerName}
                            className="h-3.5 w-3.5 shrink-0 rounded-full"
                            emojiClassName="text-[9px]"
                          />
                          <span className="truncate">{targetLabel}</span>
                        </span>
                      )}
                    </div>

                    {task.lastRunAt && (
                      <span className="inline-flex max-w-[45%] shrink-0 items-center gap-1 truncate">
                        <CheckCircle2
                          className={`h-3 w-3 shrink-0 ${
                            task.lastRunStatus === "error" ? "text-rose-500" : "text-emerald-500"
                          }`}
                        />
                        <span className="truncate">
                          {task.lastError
                            ? task.lastError
                            : task.lastResultPreview || formatDateTimeFull(task.lastRunAt, isEn)}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredTasks.length > MAX_VISIBLE_TASKS && (
              <p className="pt-1 text-center text-[11px] text-slate-400">
                {isEn
                  ? `Showing nearest ${MAX_VISIBLE_TASKS} of ${filteredTasks.length}`
                  : `仅显示最近 ${MAX_VISIBLE_TASKS} 条（共 ${filteredTasks.length} 条）`}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
