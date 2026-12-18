import React, { useState } from "react";
import { Check, FolderLock, ShieldAlert, ShieldCheck, Terminal, X } from "lucide-react";
import type { ApprovalDecision, PendingApprovalRequest, ToolCapability } from "@chat-sop/harness-auth";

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

  const isHighRisk = request.riskLevel === "high" || request.riskLevel === "sensitive";
  const isSensitivePath = request.riskLevel === "sensitive";
  const isDestructiveDelete =
    request.riskLevel === "high" &&
    Boolean(request.matchedRule && request.matchedRule.includes("destructive-delete"));
  const isHighRiskCommand = request.riskLevel === "high";
  const canRememberSession = request.rememberable !== false;
  const canAllowAlways =
    !isHighRisk &&
    !request.ephemeralSessionGrant &&
    request.rememberable !== false &&
    request.capability === "external_directory" &&
    Boolean(request.targetPaths && request.targetPaths.length > 0);

  return (
    <div
      className={
        isHighRisk
          ? "my-2 w-full max-w-[540px] rounded-2xl border border-rose-200/90 bg-rose-50/80 p-3.5 shadow-sm"
          : "my-2 w-full max-w-[540px] rounded-2xl border border-amber-200/90 bg-amber-50/70 p-3.5 shadow-sm"
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={
              isHighRisk
                ? "flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700"
                : "flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700"
            }
          >
            {isHighRisk ? (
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
                {isHighRisk ? "安全红线二次确认" : "请求授权"} · {request.title}
              </span>
              <span
                className={
                  isHighRisk
                    ? "rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-800 ring-1 ring-rose-200/80"
                    : "rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 ring-1 ring-amber-200"
                }
              >
                {isDestructiveDelete
                  ? "删除安全门"
                  : isHighRiskCommand
                    ? "高危命令"
                    : isSensitivePath
                      ? "敏感路径"
                      : CAPABILITY_LABEL[request.capability] || request.capability}
              </span>
              {request.matchedRule && (
                <span className="rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-rose-700 ring-1 ring-rose-200/80">
                  {request.matchedRule}
                </span>
              )}
              <span className="text-[10.5px] font-normal text-slate-500">
                {SOURCE_LABEL[request.source] || request.source}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-600">{request.reason}</p>
          </div>
        </div>
      </div>

      {(request.command || request.detail) && (
        <div
          className={
            isHighRisk
              ? "mt-2.5 overflow-x-auto rounded-xl border border-rose-200/80 bg-white/90 px-3 py-2 font-mono text-[11.5px] leading-relaxed text-slate-800"
              : "mt-2.5 overflow-x-auto rounded-xl border border-amber-200/70 bg-white/90 px-3 py-2 font-mono text-[11.5px] leading-relaxed text-slate-800"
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

      {isHighRisk && (
        <p className="mt-2 text-[11px] text-rose-700">
          {isDestructiveDelete
            ? "删除安全门不会记住授权，请核对上方待删路径后再单次放行（/tmp 与构建缓存自动免弹窗）。"
            : isHighRiskCommand
              ? "高危命令不会记住授权，每次执行均需单独确认。"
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
