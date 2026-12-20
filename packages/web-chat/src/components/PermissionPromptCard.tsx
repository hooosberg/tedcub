import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  FolderLock,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import type {
  ApprovalDecision,
  PendingApprovalRequest,
  SecurityReviewRecommendation,
  SecurityReviewRiskTier,
  ToolCapability,
} from "@chat-sop/harness-auth";

const CAPABILITY_LABEL: Record<ToolCapability, string> = {
  read: "读取文件",
  edit: "修改文件",
  bash: "终端命令",
  web: "联网检索",
  mcp: "MCP 工具",
  external_directory: "白名单外目录",
  orchestrate: "主管操作",
};

const SOURCE_LABEL: Record<PendingApprovalRequest["source"], string> = {
  "agy-acp": "外接运行器 (agy)",
  "harness-pi": "Tedcub Harness",
  mcp: "MCP 扩展",
  "external-agent": "外部代理",
};

const RISK_TIER_STYLE: Record<SecurityReviewRiskTier, { label: string; cls: string }> = {
  low: {
    label: "低风险",
    cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80",
  },
  medium: {
    label: "中风险",
    cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80",
  },
  high: {
    label: "高风险",
    cls: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80",
  },
  critical: {
    label: "极危",
    cls: "bg-rose-100 text-rose-800 ring-1 ring-rose-200/80",
  },
};

const RECOMMENDATION_STYLE: Record<SecurityReviewRecommendation, { label: string; cls: string }> = {
  approve: {
    label: "审查建议：可放行",
    cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80",
  },
  caution: {
    label: "审查建议：谨慎核对",
    cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-200/80",
  },
  reject: {
    label: "审查建议：建议拒绝",
    cls: "bg-rose-100 text-rose-800 ring-1 ring-rose-200/80",
  },
};

export function PermissionPromptCard({
  request,
  onResolve,
}: {
  request: PendingApprovalRequest;
  onResolve: (requestId: string, decision: ApprovalDecision) => Promise<void>;
}) {
  const [submitting, setSubmitting] = useState<ApprovalDecision | null>(null);

  const handleDecision = async (decision: ApprovalDecision) => {
    setSubmitting(decision);
    try {
      await onResolve(request.requestId, decision);
    } finally {
      setSubmitting(null);
    }
  };

  const isRemoteHostOp = Boolean(request.remoteHost);
  const isHighRisk = !isRemoteHostOp && (request.riskLevel === "high" || request.riskLevel === "sensitive");
  const isSensitivePath = !isRemoteHostOp && request.riskLevel === "sensitive";
  const isDestructiveDelete =
    !isRemoteHostOp &&
    request.riskLevel === "high" &&
    Boolean(request.matchedRule && request.matchedRule.includes("destructive-delete"));
  const isHighRiskCommand = !isRemoteHostOp && request.riskLevel === "high";
  const canRememberSession = request.rememberable !== false;
  const canGrantTaskLease = request.taskLeaseEligible === true;
  const canAllowAlways =
    !isRemoteHostOp &&
    !isHighRisk &&
    !request.ephemeralSessionGrant &&
    request.rememberable !== false &&
    request.capability === "external_directory" &&
    Boolean(request.targetPaths && request.targetPaths.length > 0);

  return (
    <div
      className={
        isRemoteHostOp
          ? "my-2 w-full max-w-[540px] rounded-2xl border border-indigo-200/90 bg-indigo-50/80 p-3.5 shadow-sm"
          : isHighRisk
            ? "my-2 w-full max-w-[540px] rounded-2xl border border-rose-200/90 bg-rose-50/80 p-3.5 shadow-sm"
            : "my-2 w-full max-w-[540px] rounded-2xl border border-amber-200/90 bg-amber-50/70 p-3.5 shadow-sm"
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={
              isRemoteHostOp
                ? "flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700"
                : isHighRisk
                  ? "flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700"
                  : "flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700"
            }
          >
            {isRemoteHostOp ? (
              <Server className="h-3.5 w-3.5" />
            ) : isHighRisk ? (
              <ShieldAlert className="h-3.5 w-3.5" />
            ) : request.capability === "bash" ? (
              <Terminal className="h-3.5 w-3.5" />
            ) : request.capability === "external_directory" ? (
              <FolderLock className="h-3.5 w-3.5" />
            ) : (
              <ShieldAlert className="h-3.5 w-3.5" />
            )}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-900">
              <span>
                {isRemoteHostOp
                  ? "远程主机运维确认"
                  : isHighRisk
                    ? "安全红线二次确认"
                    : "请求授权"}{" "}
                · {request.title}
              </span>
              <span
                className={
                  isRemoteHostOp
                    ? "rounded-md bg-indigo-100 px-1.5 py-0.5 text-[10px] font-medium text-indigo-800 ring-1 ring-indigo-200/80"
                    : isHighRisk
                      ? "rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-800 ring-1 ring-rose-200/80"
                      : "rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-200"
                }
              >
                {isRemoteHostOp
                  ? "远程主机 · 非本机"
                  : isDestructiveDelete
                    ? "删除安全门"
                    : isHighRiskCommand
                      ? "高危命令"
                      : isSensitivePath
                        ? "敏感路径"
                        : CAPABILITY_LABEL[request.capability] || request.capability}
              </span>
              {request.remoteHost ? (
                <span className="rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-700 ring-1 ring-indigo-200/80">
                  {request.remoteHost}
                </span>
              ) : (
                request.matchedRule && (
                  <span className="rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-rose-700 ring-1 ring-rose-200/80">
                    {request.matchedRule}
                  </span>
                )
              )}
              <span className="text-[10.5px] font-normal text-slate-500">
                {SOURCE_LABEL[request.source] || request.source}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600">{request.reason}</p>
          </div>
        </div>
      </div>

      {request.secondaryReview && (
        <div
          className={
            request.secondaryReview.recommendation === "reject" ||
            request.secondaryReview.riskTier === "critical"
              ? "mt-2.5 rounded-xl border border-rose-200/90 bg-white/90 px-3 py-2.5 text-[11px]"
              : isRemoteHostOp
                ? "mt-2.5 rounded-xl border border-indigo-200/80 bg-white/90 px-3 py-2.5 text-[11px]"
                : "mt-2.5 rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2.5 text-[11px]"
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                <Sparkles className="h-3 w-3 text-indigo-600" />
                <span>
                  {request.secondaryReview.source === "ai" ? "AI 二次安全审查" : "安全规则速审"}
                </span>
              </span>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                  RISK_TIER_STYLE[request.secondaryReview.riskTier].cls
                }`}
              >
                危险系数 {request.secondaryReview.riskScore}/10 ·{" "}
                {RISK_TIER_STYLE[request.secondaryReview.riskTier].label}
              </span>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                {request.secondaryReview.readOnly ? "纯只读" : "含写入/变更"}
              </span>
              {!request.secondaryReview.reversible && (
                <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 ring-1 ring-rose-200/80">
                  不可逆
                </span>
              )}
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                  RECOMMENDATION_STYLE[request.secondaryReview.recommendation].cls
                }`}
              >
                {RECOMMENDATION_STYLE[request.secondaryReview.recommendation].label}
              </span>
            </div>
            <span className="text-[10px] text-slate-400">
              {request.secondaryReview.source === "ai"
                ? `${(request.secondaryReview.durationMs / 1000).toFixed(1)}s`
                : "兜底速审"}
            </span>
          </div>

          <div className="mt-2 space-y-1 leading-relaxed text-slate-700">
            <div>
              <span className="font-medium text-slate-500">操作解读：</span>
              <span>{request.secondaryReview.plainSummary}</span>
            </div>
            <div>
              <span className="font-medium text-slate-500">影响范围：</span>
              <span>{request.secondaryReview.impactScope}</span>
            </div>
            <div>
              <span className="font-medium text-slate-500">意图核验：</span>
              <span>{request.secondaryReview.intentAlignment}</span>
            </div>
          </div>

          {request.secondaryReview.warnings && request.secondaryReview.warnings.length > 0 && (
            <div className="mt-2 space-y-1 rounded-lg border border-rose-200/80 bg-rose-50/70 px-2.5 py-1.5 text-[10.5px] text-rose-700">
              {request.secondaryReview.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-rose-600" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(request.command || request.detail) && (
        <div
          className={
            isRemoteHostOp
              ? "mt-2.5 max-h-36 overflow-y-auto overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-indigo-200/80 bg-white/90 px-3 py-2 font-mono text-[11.5px] leading-relaxed text-slate-800"
              : isHighRisk
                ? "mt-2.5 max-h-36 overflow-y-auto overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-rose-200/80 bg-white/90 px-3 py-2 font-mono text-[11.5px] leading-relaxed text-slate-800"
                : "mt-2.5 max-h-36 overflow-y-auto overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-amber-200/70 bg-white/90 px-3 py-2 font-mono text-[11.5px] leading-relaxed text-slate-800"
          }
        >
          {request.command || request.detail}
        </div>
      )}

      {request.targetPaths && request.targetPaths.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {request.targetPaths.slice(0, 6).map((p) => (
            <span
              key={p}
              className="max-w-full truncate rounded-md bg-white/80 px-2 py-0.5 font-mono text-[10.5px] text-slate-600 ring-1 ring-slate-200/80"
              title={p}
            >
              {p}
            </span>
          ))}
          {request.targetPaths.length > 6 && (
            <span className="rounded-md bg-rose-100/80 px-2 py-0.5 font-mono text-[10.5px] text-rose-700">
              +{request.targetPaths.length - 6} 项
            </span>
          )}
        </div>
      )}

      {isRemoteHostOp && (
        <p className="mt-2 text-[11px] text-indigo-700">
          目标为外部远程主机（{request.remoteHost}，非本机）。临时授权仅在当前聊天内存中生效（不落盘），重启或重置权限后自动回收；换其他主机或混入本机命令仍会重新拦截。
        </p>
      )}

      {isHighRisk && (
        <p className="mt-2 text-[11px] text-rose-700">
          {!canGrantTaskLease
            ? "属于核心不可豁免红线（磁盘格式化、底层块写入或本机密钥凭据），即使开启本段任务通行证也必须逐次人工确认。"
            : isDestructiveDelete
              ? "单次放行不会记住删除授权；若正在执行多步连续任务，可点「本段任务临时通行」免反复弹窗（内核红线、格式化与密钥仍强拦，闲置 15 分钟自动收回）。"
              : isHighRiskCommand
                ? "常规运维提权/强推默认逐次确认；若本段连续任务需多次执行，可点「本段任务临时通行」（闲置 15 分钟或重启自动收回）。"
                : "敏感路径临时放行仅在当前会话内存中生效（不落盘），重启或重置权限后自动失效。"}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={submitting !== null}
          onClick={() => void handleDecision("allow_once")}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" />
          <span>
            {submitting === "allow_once"
              ? "放行中…"
              : request.rememberable === false
                ? "允许一次"
                : "允许本次"}
          </span>
        </button>

        {canGrantTaskLease && (
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleDecision("allow_task_lease")}
            title="本段任务内常规删除、远程运维、跨目录与日常工具免反复确认；内核删盘禁区、磁盘格式化与密钥凭据仍强拦；仅内存生效，闲置 15 分钟或重启自动收回，顶部可随时一键锁定"
            className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
          >
            <Zap className="h-3.5 w-3.5 text-amber-600" />
            <span>
              {submitting === "allow_task_lease" ? "授权中…" : "本段任务临时通行"}
            </span>
          </button>
        )}

        {canRememberSession && (
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleDecision("allow_session")}
            title={
              request.ephemeralSessionGrant
                ? "仅当前聊天内存生效，不写入磁盘，重启或清空权限后自动回收"
                : undefined
            }
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              {submitting === "allow_session"
                ? "放行中…"
                : request.remoteHost
                  ? `本聊天临时授权 ${request.remoteHost} 运维`
                  : request.ephemeralSessionGrant
                    ? `本聊天临时放行 ${request.matchedRule || "此规则"}`
                    : "本聊天同类放行"}
            </span>
          </button>
        )}

        {canAllowAlways && (
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => void handleDecision("allow_always")}
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100/70 disabled:opacity-50"
          >
            <FolderLock className="h-3.5 w-3.5 text-emerald-600" />
            <span>{submitting === "allow_always" ? "放行中…" : "本聊天允许此目录"}</span>
          </button>
        )}

        <button
          type="button"
          disabled={submitting !== null}
          onClick={() => void handleDecision("deny")}
          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
        >
          <X className="h-3.5 w-3.5" />
          <span>{submitting === "deny" ? "拒绝中…" : "拒绝"}</span>
        </button>
      </div>
    </div>
  );
}
