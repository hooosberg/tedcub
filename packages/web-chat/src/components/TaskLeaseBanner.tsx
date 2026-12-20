import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Lock,
  ShieldAlert,
  Zap,
} from "lucide-react";
import type { TaskLeaseGrant } from "../api";
import type { AppLanguage } from "../i18n";

interface TaskLeaseBannerProps {
  roomId: string;
  lease: TaskLeaseGrant;
  language: AppLanguage;
  onRevoke: () => Promise<void> | void;
}

function formatGrantedClock(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function TaskLeaseBanner({
  roomId,
  lease,
  language,
  onRevoke,
}: TaskLeaseBannerProps) {
  const [expanded, setExpanded] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const isEn = language === "en";

  // Collapse automatically when switching rooms
  useEffect(() => {
    setExpanded(false);
    setRevoking(false);
  }, [roomId]);

  // Collapse on click outside or Escape when expanded
  useEffect(() => {
    if (!expanded) return;
    const onPointerDown = (ev: PointerEvent) => {
      const node = rootRef.current;
      if (node && ev.target instanceof Node && !node.contains(ev.target)) {
        setExpanded(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setExpanded(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded]);

  const idleMinutes = useMemo(() => {
    const mins = Math.round((lease.idleTtlMs || 15 * 60_000) / 60_000);
    return Math.max(1, mins);
  }, [lease.idleTtlMs]);

  const maxHours = useMemo(() => {
    const hrs = Math.round((lease.maxDurationMs || 2 * 60 * 60_000) / 3_600_000);
    return Math.max(1, hrs);
  }, [lease.maxDurationMs]);

  const grantedClock = useMemo(() => formatGrantedClock(lease.grantedAt), [lease.grantedAt]);
  const isTurnActive = (lease.activeTurnCount ?? 0) > 0;

  const handleRevoke = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (revoking) return;
    setRevoking(true);
    try {
      await onRevoke();
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 top-2.5 z-20 flex justify-center px-3 sm:px-6">
      <div
        ref={rootRef}
        role="region"
        aria-label={isEn ? "Task Temporary Pass status" : "任务临时通行状态"}
        className={`tedcub-task-lease-surface pointer-events-auto transition-all duration-200 ease-out ${
          expanded
            ? "w-[min(392px,calc(100vw-1.75rem))] rounded-2xl"
            : "max-w-[calc(100vw-1.75rem)] rounded-full"
        }`}
      >
        {!expanded ? (
          /* Compact Top Pill (5-10 chars + info/chevron toggle + quick lock) */
          <div className="flex h-[32px] items-center gap-1 pl-1.5 pr-1">
            <button
              type="button"
              aria-expanded={false}
              onClick={() => setExpanded(true)}
              title={
                isEn
                  ? "View temporary pass rules & details"
                  : "点击查看临时通行说明与保护范围"
              }
              className="group flex min-w-0 items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-1.5 text-left transition hover:bg-amber-500/[0.07]"
            >
              <span className="tedcub-task-lease-badge flex h-[21px] w-[21px] shrink-0 items-center justify-center rounded-full">
                <Zap className="h-3 w-3 text-amber-600" strokeWidth={2.2} />
              </span>
              <span className="truncate text-[12px] font-medium tracking-[-0.01em] text-slate-800">
                {isEn ? "Task pass active" : "任务临时通行中"}
              </span>
              <AlertCircle
                className="h-3.5 w-3.5 shrink-0 text-amber-500/85 transition-colors group-hover:text-amber-600"
                strokeWidth={2}
              />
              <ChevronDown
                className="h-3 w-3 shrink-0 text-slate-400 transition-transform duration-200 group-hover:translate-y-[0.5px] group-hover:text-slate-600"
                strokeWidth={2.2}
              />
            </button>

            <span className="tedcub-task-lease-divider h-3.5 w-px shrink-0" aria-hidden="true" />

            <button
              type="button"
              disabled={revoking}
              onClick={(e) => void handleRevoke(e)}
              title={
                isEn
                  ? "Revoke temporary pass and restore per-action prompts"
                  : "立即收回临时通行并恢复逐次确认"
              }
              className="inline-flex h-[24px] shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
            >
              <Lock className="h-2.5 w-2.5 shrink-0 opacity-80" strokeWidth={2.2} />
              <span>{revoking ? (isEn ? "Locking…" : "收回中…") : isEn ? "Lock" : "收回"}</span>
            </button>
          </div>
        ) : (
          /* Refined Expandable Detail Card */
          <div className="tedcub-task-lease-panel overflow-hidden rounded-2xl">
            {/* Header Row */}
            <div
              role="button"
              tabIndex={0}
              aria-expanded={true}
              onClick={() => setExpanded(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setExpanded(false);
                }
              }}
              className="flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 transition hover:bg-slate-50/70"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="tedcub-task-lease-badge flex h-6 w-6 shrink-0 items-center justify-center rounded-full">
                  <Zap className="h-3.5 w-3.5 text-amber-600" strokeWidth={2.2} />
                </span>
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[12.5px] font-semibold tracking-[-0.01em] text-slate-900">
                    {isEn ? "Task Temporary Pass" : "任务临时通行中"}
                  </span>
                  <span className="inline-flex shrink-0 items-center rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-amber-200/70">
                    {isTurnActive
                      ? isEn
                        ? "Running"
                        : "执行中"
                      : isEn
                        ? "Idle timer"
                        : "空闲计时"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                aria-label={isEn ? "Collapse details" : "收起说明"}
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded(false);
                }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <ChevronDown className="h-3.5 w-3.5 rotate-180 transition-transform" strokeWidth={2.2} />
              </button>
            </div>

            {/* Structured 3-Point Rules */}
            <div className="tedcub-task-lease-body space-y-2.5 border-t border-slate-100 px-3.5 py-3 text-[11.5px] leading-[1.55]">
              <div className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-[2px] h-3.5 w-3.5 shrink-0 text-emerald-600"
                  strokeWidth={2}
                />
                <div className="min-w-0">
                  <div className="font-medium text-slate-800">
                    {isEn ? "Routine gates auto-allowed" : "常规门禁免重复确认"}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {isEn
                      ? "Normal deletes, remote host ops, cross-folder access and standard commands run smoothly during this task. Every step is still written to the audit log."
                      : "普通删除、远程主机运维、跨目录访问与常规命令本段任务内自动放行，每一步照常记录审计日志。"}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <ShieldAlert
                  className="mt-[2px] h-3.5 w-3.5 shrink-0 text-rose-500"
                  strokeWidth={2}
                />
                <div className="min-w-0">
                  <div className="font-medium text-slate-800">
                    {isEn ? "Core redlines stay locked" : "核心红线始终坚守"}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {isEn
                      ? "System & home root wipes remain hard-blocked. Disk formatting and local credentials (.env / SSH keys) still require one-shot confirmation."
                      : "内核禁区（清空系统根/用户资产根）永久硬拦截；磁盘格式化与敏感凭据（.env / SSH 密钥）依然逐次人工确认。"}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Clock
                  className="mt-[2px] h-3.5 w-3.5 shrink-0 text-slate-400"
                  strokeWidth={2}
                />
                <div className="min-w-0">
                  <div className="font-medium text-slate-800">
                    {isEn ? "In-memory & auto-revoking" : "仅当前会话内存生效"}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {isEn
                      ? `Never written to disk, isolated to this chat, and cleared on restart. Never expires mid-turn; auto-locks ${idleMinutes}m after idle (max ${maxHours}h).`
                      : `不落盘、不跨房间、重启即失效；任务运行期间不过期，回到空闲后 ${idleMinutes} 分钟自动收回（上限 ${maxHours} 小时）。`}
                  </p>
                </div>
              </div>
            </div>

            {/* Footer Action Row */}
            <div className="tedcub-task-lease-footer flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-3.5 py-2">
              <span className="truncate text-[10.5px] text-slate-400">
                {grantedClock
                  ? isEn
                    ? `Active since ${grantedClock}`
                    : `开启于 ${grantedClock} · 随时可收回`
                  : isEn
                    ? "Revoke anytime"
                    : "随时可一键收回"}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className="rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-200/60 hover:text-slate-800"
                >
                  {isEn ? "Collapse" : "收起"}
                </button>
                <button
                  type="button"
                  disabled={revoking}
                  onClick={(e) => void handleRevoke(e)}
                  className="tedcub-task-lease-lock-btn inline-flex items-center gap-1 rounded-full border border-rose-200/90 bg-rose-50/90 px-2.5 py-1 text-[11px] font-medium text-rose-700 transition hover:border-rose-300 hover:bg-rose-100 disabled:opacity-50"
                >
                  <Lock className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                  <span>
                    {revoking
                      ? isEn
                        ? "Locking…"
                        : "收回中…"
                      : isEn
                        ? "Lock Now"
                        : "立即收回"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
