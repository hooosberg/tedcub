import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as Collapsible from "@radix-ui/react-collapsible";
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  ChevronRight,
  ShieldAlert,
  Sparkles,
  Terminal,
} from "lucide-react";
import type { ExecutionStep, SopActivationSummary } from "../api";
import { useAppPreferences } from "../preferences";
import type { AppLanguage } from "../i18n";

function localizeStepTitle(title: string, language: AppLanguage): string {
  if (language === "zh-CN") {
    if (title === "SOP sparse activation & trail sniff") return "SOP 内核稀疏激活与避坑嗅探";
    if (title === "SOP guardrail check") return "SOP 避坑护栏嗅探";
    if (title.startsWith("SOP Activated · ")) return `SOP 稀疏激活 · ${title.slice("SOP Activated · ".length)}`;
    if (title === "Thinking & planning") return "模型思考与规划";
    if (title === "Deep reasoning") return "深度推理中";
    if (title === "Reasoning") return "推理过程";
    if (title.startsWith("Tool · ")) return `执行工具 · ${title.slice("Tool · ".length)}`;
    if (title === "Handling tool error & adjusting plan") return "处理工具报错并调整路径";
    if (title === "Reviewing tool output & planning next step") return "消化工具结果并规划下一步";
    return title;
  }
  if (title === "SOP 内核稀疏激活与避坑嗅探") return "SOP sparse activation & trail sniff";
  if (title === "SOP 避坑护栏嗅探") return "SOP guardrail check";
  if (title.startsWith("SOP 稀疏激活 · ")) return `SOP Activated · ${title.slice("SOP 稀疏激活 · ".length)}`;
  if (title === "模型思考与规划") return "Thinking & planning";
  if (title === "深度推理中") return "Deep reasoning";
  if (title === "推理过程") return "Reasoning";
  if (title === "分析与决策") return "Analyzing & deciding";
  if (title.startsWith("执行工具 · ")) return `Tool · ${title.slice("执行工具 · ".length)}`;
  if (title.startsWith("授权确认 · ")) return `Approval · ${title.slice("授权确认 · ".length)}`;
  if (title.startsWith("SOP 门禁拦截 · ")) return `SOP Gate Blocked · ${title.slice("SOP 门禁拦截 · ".length)}`;
  if (title.startsWith("授权策略拦截 · ")) return `Policy Blocked · ${title.slice("授权策略拦截 · ".length)}`;
  if (title === "处理工具报错并调整路径") return "Handling tool error & adjusting plan";
  if (title === "消化工具结果并规划下一步") return "Reviewing tool output & planning next step";
  if (title === "续接缓存已失效，自动重开干净会话") return "Session cache expired; restarted cleanly";
  return title;
}

interface WaterfallLine {
  key: string;
  text: string;
  active?: boolean;
  wrap?: boolean;
  tone?: "normal" | "muted" | "warn" | "error";
}

function formatDuration(ms?: number): string {
  if (ms === undefined || ms === null) return "";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function StepIcon({ step }: { step: ExecutionStep }) {
  if (step.state === "active") {
    return <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-slate-500" />;
  }
  if (step.state === "blocked") {
    return <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />;
  }
  if (step.state === "error") {
    return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />;
  }
  if (step.kind === "sop") {
    return <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600" />;
  }
  if (step.kind === "thinking") {
    return <Brain className="h-3.5 w-3.5 shrink-0 text-violet-500" />;
  }
  if (step.kind === "tool") {
    return <Terminal className="h-3.5 w-3.5 shrink-0 text-slate-600" />;
  }
  return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />;
}

/**
 * Turns structured execution steps (SOP sniff, streaming thinking text, tool invocations)
 * into a clean plain-text stream for the 4~5 line Codex-style frameless waterfall viewport.
 */
function buildWaterfallLines(steps: ExecutionStep[], language: AppLanguage): WaterfallLine[] {
  const lines: WaterfallLine[] = [];
  const isEn = language === "en";

  for (const step of steps) {
    const isStepActive = step.state === "active";
    const stepTitle = localizeStepTitle(step.title, language);

    if (step.kind === "thinking") {
      const rawThought = step.outputPreview?.trim();
      if (rawThought) {
        const thoughtLines = rawThought
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        // Preserve original line indices in React keys so streaming tokens update in-place
        // without unmounting/re-triggering rise animations on every delta.
        const startOffset = Math.max(0, thoughtLines.length - 16);
        const recentLines = thoughtLines.slice(startOffset);
        recentLines.forEach((line, idx) => {
          lines.push({
            key: `${step.id}_p_${startOffset + idx}`,
            text: line,
            active: isStepActive && idx === recentLines.length - 1,
            wrap: true,
            tone: "normal",
          });
        });
      } else if (step.detail) {
        lines.push({
          key: `${step.id}_d`,
          text: `${stepTitle} · ${step.detail}`,
          active: isStepActive,
          wrap: true,
          tone: isStepActive ? "normal" : "muted",
        });
      } else {
        lines.push({
          key: `${step.id}_h`,
          text: stepTitle,
          active: isStepActive,
          wrap: false,
          tone: isStepActive ? "normal" : "muted",
        });
      }
      continue;
    }

    if (step.kind === "tool") {
      const suffix =
        step.state === "blocked"
          ? isEn
            ? " · Blocked"
            : " · 已拦截"
          : step.state === "error"
            ? isEn
              ? " · Error"
              : " · 异常"
            : step.durationMs !== undefined
              ? ` · ${formatDuration(step.durationMs)}`
              : "";
      const text = step.detail
        ? `${stepTitle}${isEn ? ": " : "："}${step.detail}${suffix}`
        : `${stepTitle}${suffix}`;
      lines.push({
        key: `${step.id}_tool`,
        text,
        active: isStepActive,
        wrap: false,
        tone: step.state === "blocked" ? "warn" : step.state === "error" ? "error" : "normal",
      });
      if (step.outputPreview && step.state !== "active") {
        const previewFirstLine = step.outputPreview
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find((l) => l && !/^Command exited/i.test(l) && !/^Command output:?$/i.test(l));
        if (previewFirstLine) {
          lines.push({
            key: `${step.id}_tool_out`,
            text: `↳ ${previewFirstLine.slice(0, 120)}`,
            active: false,
            wrap: false,
            tone:
              step.state === "blocked"
                ? "warn"
                : step.state === "error"
                  ? "error"
                  : "muted",
          });
        }
      }
      continue;
    }

    // SOP / system step
    const summary = step.detail ? `${stepTitle} · ${step.detail}` : stepTitle;
    lines.push({
      key: `${step.id}_sop`,
      text: summary,
      active: isStepActive,
      wrap: false,
      tone: "muted",
    });
  }

  return lines;
}

/**
 * Smoothly paces bursty thinking chunks (e.g. 200~350 char blocks arriving every 2~3s)
 * into a calm, readable typewriter stream so the 4~5 line window glides upward organically
 * instead of freezing and jumping.
 */
function usePacedThinkingText(targetText: string, active: boolean): string {
  const [shownLen, setShownLen] = useState(targetText.length);
  const targetRef = useRef(targetText);
  const prevTargetRef = useRef(targetText);
  targetRef.current = targetText;

  useEffect(() => {
    if (!active) {
      setShownLen(targetText.length);
      prevTargetRef.current = targetText;
      return;
    }
    // Reset smoothly if a brand-new thinking step replaces an unrelated earlier string
    if (
      targetText.length < prevTargetRef.current.length ||
      (prevTargetRef.current && !targetText.startsWith(prevTargetRef.current.slice(0, 24)))
    ) {
      setShownLen(0);
    }
    prevTargetRef.current = targetText;
  }, [targetText, active]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setShownLen((prev) => {
        const total = targetRef.current.length;
        if (prev >= total) return total;
        const remaining = total - prev;
        // Calm reading pace (~5 chars/tick) that accelerates gracefully on large bursts
        const step = remaining > 240 ? Math.ceil(remaining * 0.08) : remaining > 80 ? 7 : 4;
        return Math.min(total, prev + step);
      });
    }, 26);
    return () => window.clearInterval(timer);
  }, [active]);

  if (!active) return targetText;
  return targetText.slice(0, Math.min(shownLen, targetText.length));
}

/**
 * Codex / Claude-inspired frameless live activity & thinking waterfall:
 * - Provider-agnostic: renders SOP guardrails, model phase, tool invocations (+ 1-line result),
 *   and (whenever the underlying engine provides it) smoothly paced live thinking text.
 * - While live (before final text starts): grows naturally up to ~4.5 lines with zero scrollbar,
 *   glides smoothly upward via rAF scroll interpolation, and softly fades older top lines.
 * - Clicking anywhere expands the full chronological trace on demand.
 */
export function ExecutionTimeline({
  steps,
  sopActivation,
  live = false,
  startedAt = null,
  hasStartedText = false,
  totalDurationMs,
}: {
  steps: ExecutionStep[];
  sopActivation?: SopActivationSummary;
  live?: boolean;
  startedAt?: number | null;
  hasStartedText?: boolean;
  totalDurationMs?: number;
}) {
  const [open, setOpen] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const waterfallRef = useRef<HTMLDivElement | null>(null);
  const rafScrollRef = useRef<number | null>(null);

  useEffect(() => {
    if (!live) {
      setElapsedMs(0);
      return;
    }
    const origin = startedAt && startedAt > 0 ? startedAt : Date.now();
    setElapsedMs(Math.max(0, Date.now() - origin));
    const timer = setInterval(() => setElapsedMs(Math.max(0, Date.now() - origin)), 200);
    return () => clearInterval(timer);
  }, [live, startedAt]);

  const showLiveWaterfall = live && !hasStartedText && !open;

  // Identify the latest active thinking step with streaming outputPreview for smooth typewriter pacing
  const latestThinkingStep = useMemo(() => {
    if (!showLiveWaterfall || !steps) return null;
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i];
      if (s.kind === "thinking" && s.outputPreview?.trim()) return s;
    }
    return null;
  }, [showLiveWaterfall, steps]);

  const pacedThoughtText = usePacedThinkingText(
    latestThinkingStep?.outputPreview?.trim() || "",
    showLiveWaterfall && Boolean(latestThinkingStep),
  );

  const displaySteps = useMemo(() => {
    if (!latestThinkingStep || !showLiveWaterfall) return steps || [];
    return (steps || []).map((s) =>
      s.id === latestThinkingStep.id
        ? { ...s, outputPreview: pacedThoughtText || s.outputPreview?.slice(0, 1) }
        : s,
    );
  }, [steps, latestThinkingStep, pacedThoughtText, showLiveWaterfall]);

  const { language } = useAppPreferences();
  const isEn = language === "en";
  const waterfallLines = useMemo(
    () => buildWaterfallLines(displaySteps, language),
    [displaySteps, language],
  );
  const waterfallSignature = useMemo(
    () => `${waterfallLines.length}:${waterfallLines.reduce((acc, l) => acc + l.text.length, 0)}`,
    [waterfallLines],
  );

  // Smooth rAF scroll interpolation so wrapped lines glide upward softly into the top fade mask
  useLayoutEffect(() => {
    if (!showLiveWaterfall) {
      setIsOverflowing(false);
      if (rafScrollRef.current !== null) {
        cancelAnimationFrame(rafScrollRef.current);
        rafScrollRef.current = null;
      }
      return;
    }
    const el = waterfallRef.current;
    if (!el) return;

    const animateToBottom = () => {
      const target = Math.max(0, el.scrollHeight - el.clientHeight);
      setIsOverflowing(target > 2);
      const diff = target - el.scrollTop;
      if (Math.abs(diff) <= 0.75) {
        el.scrollTop = target;
        rafScrollRef.current = null;
        return;
      }
      el.scrollTop += diff * 0.24;
      rafScrollRef.current = requestAnimationFrame(animateToBottom);
    };

    if (rafScrollRef.current !== null) {
      cancelAnimationFrame(rafScrollRef.current);
    }
    rafScrollRef.current = requestAnimationFrame(animateToBottom);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        if (rafScrollRef.current === null) {
          rafScrollRef.current = requestAnimationFrame(animateToBottom);
        }
      });
      ro.observe(el);
    }
    return () => {
      ro?.disconnect();
      if (rafScrollRef.current !== null) {
        cancelAnimationFrame(rafScrollRef.current);
        rafScrollRef.current = null;
      }
    };
  }, [showLiveWaterfall, waterfallSignature]);

  if (!steps || steps.length === 0) return null;

  const activeStep = steps.find((s) => s.state === "active");
  const blockedCount = steps.filter((s) => s.state === "blocked").length;
  const toolCount = steps.filter((s) => s.kind === "tool").length;
  const matchedSop = sopActivation?.mode === "matched" ? sopActivation.matchedMasterId : null;

  const liveLabel = hasStartedText
    ? isEn
      ? "Finished thinking"
      : "思考完成"
    : activeStep
      ? activeStep.kind === "tool"
        ? localizeStepTitle(activeStep.title, language)
        : activeStep.kind === "sop"
          ? isEn
            ? "Checking SOP context"
            : "正在查阅 SOP 上下文"
          : isEn
            ? "Thinking"
            : "正在思考"
      : isEn
        ? "Thinking"
        : "正在思考";

  const doneLabel = [
    totalDurationMs
      ? isEn
        ? `Thought for ${formatDuration(totalDurationMs)}`
        : `已思考 ${formatDuration(totalDurationMs)}`
      : isEn
        ? `Completed ${steps.length} steps`
        : `已完成 ${steps.length} 步`,
    matchedSop ? `SOP: ${matchedSop}` : null,
    toolCount > 0 ? (isEn ? `${toolCount} tool${toolCount > 1 ? "s" : ""}` : `${toolCount} 次工具`) : null,
    blockedCount > 0 ? (isEn ? `${blockedCount} blocked` : `拦截 ${blockedCount}`) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Collapsible.Root open={open} onOpenChange={setOpen} className="mb-1.5 w-full max-w-full">
      {/* Ultra-light frameless trigger row (vertically centered with 32px avatar when live) */}
      <Collapsible.Trigger asChild>
        <button
          type="button"
          className={`group/think inline-flex max-w-full items-center gap-1.5 text-left text-[12px] text-slate-400 transition hover:text-slate-700 ${
            live && !hasStartedText ? "min-h-[32px] py-1" : "py-0.5"
          }`}
        >
          {live && !hasStartedText ? (
            <span className="flex items-center pr-0.5">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-slate-500" />
            </span>
          ) : blockedCount > 0 ? (
            <ShieldAlert className="h-3 w-3 shrink-0 text-amber-600" />
          ) : null}

          <span
            className={`truncate font-medium ${
              live && !hasStartedText
                ? "thinking-shimmer-text"
                : "text-slate-400 group-hover/think:text-slate-600"
            }`}
          >
            {live ? liveLabel : doneLabel}
          </span>

          {live && !hasStartedText && elapsedMs >= 600 && (
            <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400">
              {formatDuration(elapsedMs)}
            </span>
          )}

          {live && !hasStartedText && toolCount > 0 && (
            <span className="shrink-0 text-[11px] text-slate-400">
              · {isEn ? `${toolCount} step${toolCount > 1 ? "s" : ""}` : `${toolCount} 步`}
            </span>
          )}

          <ChevronRight
            className={`h-3 w-3 shrink-0 text-slate-400 transition-transform duration-150 ${
              open ? "rotate-90" : ""
            }`}
          />
        </button>
      </Collapsible.Trigger>

      {/* Frameless 4~5 line max-height plain-text live activity window (zero scrollbar, smooth upward glide) */}
      {showLiveWaterfall && (
        <div
          ref={waterfallRef}
          onClick={() => setOpen(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOpen(true);
            }
          }}
          title={isEn ? "Click to expand full reasoning trace" : "点击展开完整思考与执行过程"}
          className={`thinking-waterfall-viewport mt-0.5 w-full max-w-full cursor-pointer select-none ${
            isOverflowing ? "thinking-waterfall-viewport--faded" : ""
          }`}
        >
          <div className="flex flex-col space-y-1">
            {waterfallLines.map((line, idx) => {
              const isLatest = idx === waterfallLines.length - 1;
              const isTypingThought =
                isLatest && Boolean(latestThinkingStep) && Boolean(pacedThoughtText);
              const colorClass =
                line.tone === "error"
                  ? "text-rose-600"
                  : line.tone === "warn"
                    ? "text-amber-700"
                    : line.tone === "muted"
                      ? isLatest
                        ? "text-slate-500"
                        : "text-slate-400"
                      : isLatest
                        ? "text-slate-700"
                        : "text-slate-500";
              return (
                <div
                  key={line.key}
                  className={`text-[12.5px] leading-[1.58] transition-colors duration-200 ${
                    line.wrap
                      ? "whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                      : "truncate"
                  } ${colorClass}`}
                >
                  {line.text}
                  {isTypingThought && <span className="thinking-caret" aria-hidden="true" />}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full expanded view (only shown when user explicitly clicks to inspect the entire trace) */}
      <Collapsible.Content className="mt-1.5 max-w-full overflow-hidden">
        <div className="max-h-80 space-y-1.5 overflow-y-auto border-l-2 border-slate-200/90 pl-3 pr-1 py-0.5 text-xs">
          {steps.map((step) => (
            <div key={step.id} className="py-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <StepIcon step={step} />
                  <span className="truncate font-medium text-slate-700">
                    {localizeStepTitle(step.title, language)}
                  </span>
                  {step.state === "blocked" && (
                    <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                      {isEn ? "Blocked" : "已拦截"}
                    </span>
                  )}
                  {step.state === "error" && (
                    <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                      {isEn ? "Error" : "异常"}
                    </span>
                  )}
                </div>
                {step.durationMs !== undefined && (
                  <span className="shrink-0 font-mono text-[10.5px] text-slate-400">
                    {formatDuration(step.durationMs)}
                  </span>
                )}
              </div>

              {step.detail && (
                <div className="mt-0.5 pl-5 font-mono text-[11px] leading-relaxed text-slate-500 break-words">
                  {step.detail}
                </div>
              )}

              {step.outputPreview && (
                <pre className="mt-1 max-h-40 overflow-auto pl-5 font-mono text-[10.5px] leading-relaxed text-slate-600 whitespace-pre-wrap break-words">
                  {step.outputPreview}
                </pre>
              )}
            </div>
          ))}
        </div>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
