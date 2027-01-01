import React, { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import {
  api,
  type AgyAccountLoginStartResult,
  type AgyAccountPublic,
  type AgyAccountsPublicState,
} from "../api";
import {
  findDuplicateAgyEmailSlots,
  formatAgyCheckedTime,
  formatAgyPct,
  formatAgyResetShort,
  getAgyAccountEmail,
  getAgyQuotaBarClass,
  getAgyQuotaTextClass,
  isAgyUsageMissingOrStale,
  resolveAgyQuotaPool,
} from "../utils/agy-quota";

interface AgyAccountsSectionProps {
  isZh: boolean;
  onStateChange?: (state: AgyAccountsPublicState) => void;
}

export const AgyAccountsSection: React.FC<AgyAccountsSectionProps> = ({
  isZh,
  onStateChange,
}) => {
  const [state, setState] = useState<AgyAccountsPublicState | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  // Rename inline state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");

  // Add / re-login modal state (--no-browser)
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginTargetAccountId, setLoginTargetAccountId] = useState<string | undefined>(undefined);
  const [loginLabel, setLoginLabel] = useState("");
  const [loginStarting, setLoginStarting] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [loginSession, setLoginSession] = useState<AgyAccountLoginStartResult | null>(null);
  const [loginCode, setLoginCode] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginVerifyUrl, setLoginVerifyUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const autoRefreshedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applyState = useCallback(
    (next: AgyAccountsPublicState, broadcast = true) => {
      setState(next);
      onStateChange?.(next);
      if (broadcast) {
        window.dispatchEvent(new CustomEvent("tedcub:agy-accounts-changed", { detail: next }));
      }
    },
    [onStateChange],
  );

  const loadAccounts = useCallback(
    async (refresh = false) => {
      if (refresh) setRefreshingId("__all__");
      try {
        const res = await api.getAgyAccounts(refresh);
        if (!mountedRef.current) return;
        if (res.ok && res.state) {
          applyState(res.state, true);
          // Automatically backfill missing/stale quota (e.g. built-in primary account on first open)
          if (!refresh && !autoRefreshedRef.current) {
            autoRefreshedRef.current = true;
            const staleTargets = res.state.accounts.filter((a) =>
              isAgyUsageMissingOrStale(a),
            );
            if (staleTargets.length > 0) {
              const targetId =
                staleTargets.length === 1 ? staleTargets[0].id : undefined;
              setRefreshingId(targetId || "__all__");
              void api
                .refreshAgyAccounts(targetId)
                .then((r) => {
                  if (mountedRef.current && r.ok && r.state) {
                    applyState(r.state, true);
                  }
                })
                .catch(() => {})
                .finally(() => {
                  if (mountedRef.current) setRefreshingId(null);
                });
            }
          }
        }
      } catch (err) {
        if (!mountedRef.current) return;
        setNotice({
          kind: "error",
          text: String((err as Error)?.message || err),
        });
      } finally {
        if (!mountedRef.current) return;
        setLoading(false);
        if (refresh) setRefreshingId(null);
      }
    },
    [applyState],
  );

  useEffect(() => {
    void loadAccounts(false);
  }, [loadAccounts]);

  // Keep Settings view synchronized when quota/active account changes from ChatComposer
  useEffect(() => {
    const onExternalChange = (e: Event) => {
      const detail = (e as CustomEvent<AgyAccountsPublicState>).detail;
      if (detail) applyState(detail, false);
    };
    window.addEventListener("tedcub:agy-accounts-changed", onExternalChange);
    return () => {
      window.removeEventListener("tedcub:agy-accounts-changed", onExternalChange);
    };
  }, [applyState]);

  const handleRefreshOne = async (accountId?: string) => {
    setNotice(null);
    setRefreshingId(accountId || "__all__");
    try {
      const res = await api.refreshAgyAccounts(accountId);
      if (res.ok && res.state) {
        applyState(res.state, true);
        setNotice({
          kind: "ok",
          text: accountId
            ? isZh
              ? "已刷新该账号额度"
              : "Account quota refreshed"
            : isZh
              ? "额度已刷新"
              : "Quota refreshed",
        });
      }
    } catch (err) {
      setNotice({
        kind: "error",
        text: String((err as Error)?.message || err),
      });
    } finally {
      setRefreshingId(null);
    }
  };

  const handleSwitchActive = async (accountId: string) => {
    setNotice(null);
    setSwitchingId(accountId);
    try {
      const res = await api.setActiveAgyAccount(accountId);
      if (res.ok && res.state) {
        applyState(res.state, true);
        const target = res.state.accounts.find((a) => a.id === accountId);
        setNotice({
          kind: "ok",
          text: res.deferredToNextTurn
            ? isZh
              ? `已切换至「${target?.label || accountId}」（当前回合结束后生效）`
              : `Switched to "${target?.label || accountId}" (effective next turn)`
            : isZh
              ? `已切换至「${target?.label || accountId}」`
              : `Switched to "${target?.label || accountId}"`,
        });
      }
    } catch (err) {
      setNotice({
        kind: "error",
        text: String((err as Error)?.message || err),
      });
    } finally {
      setSwitchingId(null);
    }
  };

  const handleSaveRename = async (accountId: string) => {
    const trimmed = editingLabel.trim();
    if (!trimmed) return;
    try {
      const res = await api.updateAgyAccountLabel(accountId, trimmed);
      if (res.ok && res.state) {
        applyState(res.state, true);
      }
    } catch (err) {
      setNotice({ kind: "error", text: String((err as Error)?.message || err) });
    } finally {
      setEditingId(null);
      setEditingLabel("");
    }
  };

  const handleRemove = async (acct: AgyAccountPublic) => {
    const ok = window.confirm(
      isZh
        ? `确定移除副账号「${acct.label}」？将清理该槽位对应的独立钥匙串目录。`
        : `Remove secondary account "${acct.label}"? Its isolated keychain directory will be deleted.`,
    );
    if (!ok) return;
    setNotice(null);
    try {
      const res = await api.removeAgyAccount(acct.id);
      if (res.ok && res.state) {
        applyState(res.state, true);
      }
    } catch (err) {
      setNotice({ kind: "error", text: String((err as Error)?.message || err) });
    }
  };

  const openLoginDialog = (target?: AgyAccountPublic) => {
    setLoginTargetAccountId(target?.id);
    setLoginLabel(
      target?.label ||
        (isZh
          ? `副账号 ${(state?.accounts.length || 1) + 1}`
          : `Account ${(state?.accounts.length || 1) + 1}`),
    );
    setLoginSession(null);
    setLoginCode("");
    setLoginError(null);
    setLoginVerifyUrl(null);
    setCopiedUrl(false);
    setLoginOpen(true);
  };

  const closeLoginDialog = () => {
    if (loginSession) {
      void api.cancelAgyAccountLogin(loginSession.sessionId).catch(() => {});
    }
    setLoginSession(null);
    setLoginCode("");
    setLoginError(null);
    setLoginVerifyUrl(null);
    setLoginOpen(false);
  };

  const handleStartLogin = async () => {
    setLoginError(null);
    setLoginVerifyUrl(null);
    setLoginStarting(true);
    try {
      const res = await api.startAgyAccountLogin({
        label: loginLabel.trim() || undefined,
        accountId: loginTargetAccountId,
      });
      if (res.ok && res.session) {
        setLoginSession(res.session);
      }
    } catch (err) {
      setLoginError(String((err as Error)?.message || err));
    } finally {
      setLoginStarting(false);
    }
  };

  const handleSubmitLoginCode = async () => {
    if (!loginSession || !loginCode.trim()) return;
    setLoginError(null);
    setLoginVerifyUrl(null);
    setLoginSubmitting(true);
    try {
      const res = await api.submitAgyAccountLoginCode(loginSession.sessionId, loginCode.trim());
      if (res.ok && res.state) {
        applyState(res.state, true);
        setLoginSession(null);
        setLoginCode("");
        setLoginOpen(false);
        if (res.duplicateOf?.length) {
          const dupNames = res.duplicateOf.map((d) => d.label).join(isZh ? "、" : ", ");
          setNotice({
            kind: "warn",
            text: isZh
              ? `授权完成，但邮箱 ${res.email || ""} 与「${dupNames}」重复，两槽位共享同一份额度。如需绑定其他账号，请点「重登」并在无痕窗口或切换 Google 账号后授权。`
              : `Signed in as ${res.email || ""}, which duplicates "${dupNames}" (shares one quota). Click Reauth and sign in via an incognito window or switch Google account.`,
          });
        } else {
          setNotice({
            kind: "ok",
            text: isZh
              ? `账号登录成功${res.email ? `（${res.email}）` : ""}`
              : `Signed in${res.email ? ` (${res.email})` : ""}`,
          });
        }
      }
    } catch (err) {
      const msg = String((err as Error)?.message || err);
      const urlMatch = msg.match(/https:\/\/accounts\.google\.com\/[^\s)"'<>]+/i);
      setLoginError(msg);
      if (urlMatch?.[0]) {
        setLoginVerifyUrl(urlMatch[0]);
      }
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleCopyAuthUrl = async () => {
    if (!loginSession?.authUrl) return;
    try {
      await navigator.clipboard.writeText(loginSession.authUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500">
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>{isZh ? "加载账号槽位…" : "Loading account slots…"}</span>
      </div>
    );
  }

  if (!state) return null;

  return (
    <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <KeyRound className="h-3.5 w-3.5 text-slate-500" />
          <span className="text-[11.5px] font-semibold text-slate-700">
            {isZh ? "Google 账号槽位" : "Google Account Slots"}
          </span>
          <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
            {state.accounts.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={refreshingId !== null}
            onClick={() => void handleRefreshOne()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshingId === "__all__" ? "animate-spin" : ""}`}
            />
            <span>{isZh ? "刷新额度" : "Refresh"}</span>
          </button>

          {state.supported && (
            <button
              type="button"
              onClick={() => openLoginDialog()}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[10.5px] font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3 w-3" />
              <span>{isZh ? "添加账号" : "Add Account"}</span>
            </button>
          )}
        </div>
      </div>

      {!state.supported && (
        <div className="rounded-lg border border-amber-200/80 bg-amber-50/80 px-2.5 py-1.5 text-[10.5px] text-amber-800">
          {isZh
            ? "多账号钥匙串隔离当前仅支持 macOS，当前使用默认单账号。"
            : state.platformReason || "Multi-account isolation is currently macOS only."}
        </div>
      )}

      {notice && (
        <div
          className={`rounded-lg px-2.5 py-1.5 text-[10.5px] ${
            notice.kind === "ok"
              ? "border border-emerald-200/80 bg-emerald-50/80 text-emerald-800"
              : notice.kind === "warn"
                ? "border border-amber-200/90 bg-amber-50/90 text-amber-800"
                : "border border-rose-200/80 bg-rose-50/80 text-rose-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="space-y-1.5">
        {state.accounts.map((acct) => {
          const pool = resolveAgyQuotaPool(acct);
          const { weekly, fiveHour, otherGroupLabel, otherWeekly, otherFiveHour } = pool;
          const weeklyPct = formatAgyPct(weekly);
          const fiveHourPct = formatAgyPct(fiveHour);
          const otherWeeklyPct = formatAgyPct(otherWeekly);
          const otherFiveHourPct = formatAgyPct(otherFiveHour);
          const checkedLabel = formatAgyCheckedTime(acct.usage?.checkedAt, isZh);
          const acctEmail = getAgyAccountEmail(acct);
          const duplicateSlots = findDuplicateAgyEmailSlots(acct, state.accounts);
          const isEditing = editingId === acct.id;
          const isRefreshingThis = refreshingId === "__all__" || refreshingId === acct.id;

          return (
            <div
              key={acct.id}
              className={`rounded-lg border px-2.5 py-2 transition ${
                acct.isDefault
                  ? "border-emerald-300/80 bg-white shadow-2xs"
                  : "border-slate-200/80 bg-white/85"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    {isEditing ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={editingLabel}
                          onChange={(e) => setEditingLabel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void handleSaveRename(acct.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="w-28 rounded border border-blue-400 px-1.5 py-0.5 text-[11px] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveRename(acct.id)}
                          className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-white"
                        >
                          {isZh ? "存" : "Save"}
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="truncate text-[11.5px] font-semibold text-slate-800">
                          {acct.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(acct.id);
                            setEditingLabel(acct.label);
                          }}
                          title={isZh ? "重命名" : "Rename"}
                          className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Pencil className="h-2.5 w-2.5" />
                        </button>
                      </>
                    )}
                    {acct.isDefault && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700">
                        <Check className="h-2.5 w-2.5" />
                        <span>{isZh ? "当前" : "Active"}</span>
                      </span>
                    )}
                    {acct.isBuiltIn && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] text-slate-500">
                        {isZh ? "系统默认" : "Default"}
                      </span>
                    )}
                    {duplicateSlots.length > 0 && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800">
                        {isZh ? "同邮箱" : "Duplicate"}
                      </span>
                    )}
                  </div>
                  <div
                    className={`mt-0.5 truncate font-mono text-[10px] ${
                      duplicateSlots.length > 0 ? "text-amber-700" : "text-slate-500"
                    }`}
                  >
                    {acctEmail ||
                      (acct.usage?.signedIn === false
                        ? isZh
                          ? "未登录"
                          : "Signed out"
                        : isRefreshingThis
                          ? isZh
                            ? "正在获取邮箱与额度…"
                            : "Fetching email & quota…"
                          : isZh
                            ? "点击刷新获取邮箱与额度"
                            : "Click Refresh to fetch email & quota")}
                  </div>
                  {duplicateSlots.length > 0 && (
                    <div className="mt-0.5 text-[9.5px] leading-snug text-amber-700">
                      {isZh
                        ? `与「${duplicateSlots.map((d) => d.label).join("、")}」共享同一额度，请点「重登」并在无痕窗口或切换 Google 账号后授权。`
                        : `Shares quota with ${duplicateSlots.map((d) => d.label).join(", ")}. Click Reauth and switch Google account in browser.`}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {state.supported && !acct.isDefault && (
                    <button
                      type="button"
                      disabled={switchingId === acct.id}
                      onClick={() => void handleSwitchActive(acct.id)}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {switchingId === acct.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : isZh ? (
                        "切换"
                      ) : (
                        "Use"
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={refreshingId !== null}
                    onClick={() => void handleRefreshOne(acct.id)}
                    title={isZh ? "刷新此账号额度" : "Refresh this account"}
                    className="rounded-md border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-2.5 w-2.5 ${isRefreshingThis ? "animate-spin" : ""}`}
                    />
                  </button>
                  {state.supported && !acct.isBuiltIn && (
                    <>
                      <button
                        type="button"
                        onClick={() => openLoginDialog(acct)}
                        title={isZh ? "重新登录" : "Re-sign in"}
                        className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100"
                      >
                        {isZh ? "重登" : "Reauth"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemove(acct)}
                        title={isZh ? "移除此账号" : "Remove account"}
                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(weekly || fiveHour) && (
                <div
                  className={`mt-2 grid gap-2 text-[10px] ${
                    fiveHour && weekly ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {fiveHour && (
                    <div>
                      <div className="flex items-center justify-between text-slate-500">
                        <span>{isZh ? "5h 剩余" : "5h left"}</span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${getAgyQuotaTextClass(fiveHour.remainingFraction)}`}
                        >
                          {fiveHourPct}
                        </span>
                      </div>
                      <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${getAgyQuotaBarClass(fiveHour.remainingFraction)}`}
                          style={{ width: `${Math.max(2, Math.round(fiveHour.remainingFraction * 100))}%` }}
                        />
                      </div>
                      {formatAgyResetShort(fiveHour.resetTime, isZh) && (
                        <div className="mt-0.5 text-[9.5px] text-slate-400">
                          {formatAgyResetShort(fiveHour.resetTime, isZh)}
                        </div>
                      )}
                    </div>
                  )}
                  {weekly && (
                    <div>
                      <div className="flex items-center justify-between text-slate-500">
                        <span>{isZh ? "周剩余" : "Weekly left"}</span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${getAgyQuotaTextClass(weekly.remainingFraction)}`}
                        >
                          {weeklyPct}
                        </span>
                      </div>
                      <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${getAgyQuotaBarClass(weekly.remainingFraction)}`}
                          style={{ width: `${Math.max(2, Math.round(weekly.remainingFraction * 100))}%` }}
                        />
                      </div>
                      {formatAgyResetShort(weekly.resetTime, isZh) && (
                        <div className="mt-0.5 text-[9.5px] text-slate-400">
                          {formatAgyResetShort(weekly.resetTime, isZh)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {(otherWeeklyPct || otherFiveHourPct || checkedLabel) && (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[9.5px] text-slate-400">
                  <span className="truncate tabular-nums">
                    {otherGroupLabel && (otherFiveHourPct || otherWeeklyPct)
                      ? `${otherGroupLabel}：${[
                          otherFiveHourPct ? `5h ${otherFiveHourPct}` : null,
                          otherWeeklyPct ? (isZh ? `周 ${otherWeeklyPct}` : `wk ${otherWeeklyPct}`) : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}`
                      : ""}
                  </span>
                  {checkedLabel && <span className="shrink-0 tabular-nums">{checkedLabel}</span>}
                </div>
              )}

              {acct.usage?.error && (
                <div className="mt-1 truncate text-[10px] text-amber-700">
                  {acct.usage.error}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add / Re-login modal (--no-browser OAuth URL + callback paste) */}
      <Dialog.Root
        open={loginOpen}
        onOpenChange={(open) => {
          if (!open) closeLoginDialog();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-[2px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[71] w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-sm font-semibold text-slate-900">
                  {loginTargetAccountId
                    ? isZh
                      ? "重新授权 Antigravity 账号"
                      : "Re-authenticate Account"
                    : isZh
                      ? "添加 Antigravity 副账号"
                      : "Add Secondary Account"}
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  {isZh
                    ? "通过官方 CLI --no-browser 在独立钥匙串中登录，不读取或复制主账号凭证。"
                    : "Signs in via official CLI --no-browser inside an isolated macOS keychain."}
                </Dialog.Description>
              </div>
              <button
                type="button"
                onClick={closeLoginDialog}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-3">
              {!loginSession ? (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      {isZh ? "账号备注名" : "Account label"}
                    </label>
                    <input
                      type="text"
                      value={loginLabel}
                      onChange={(e) => setLoginLabel(e.target.value)}
                      placeholder={isZh ? "例如：副号 / 工作号" : "e.g. Work Account"}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs outline-none focus:border-blue-500 focus:bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={loginStarting}
                    onClick={() => void handleStartLogin()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {loginStarting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>
                      {loginStarting
                        ? isZh
                          ? "正在生成授权链接…"
                          : "Generating sign-in link…"
                        : isZh
                          ? "第 1 步：生成 Google 授权链接"
                          : "Step 1: Generate Google Sign-in Link"}
                    </span>
                  </button>
                </>
              ) : (
                <>
                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <div className="text-[11px] font-medium text-slate-700">
                      {isZh
                        ? "1. 打开链接登录你要绑定的 Google 账号："
                        : "1. Open this link and sign in with the target Google account:"}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={loginSession.authUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>{isZh ? "在浏览器打开授权" : "Open in Browser"}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyAuthUrl()}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {copiedUrl ? (
                          <Check className="h-3 w-3 text-emerald-600" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedUrl ? (isZh ? "已复制" : "Copied") : isZh ? "复制" : "Copy"}</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-700">
                      {isZh
                        ? "2. 将授权后跳转的完整回调 URL（或授权码）粘贴到这里："
                        : "2. Paste the full callback URL (or authorization code):"}
                    </label>
                    <textarea
                      rows={3}
                      value={loginCode}
                      onChange={(e) => setLoginCode(e.target.value)}
                      placeholder={
                        isZh
                          ? "https://antigravity.google/oauth-callback?code=... 或纯授权码"
                          : "https://antigravity.google/oauth-callback?code=... or raw code"
                      }
                      className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 font-mono text-[11px] outline-none focus:border-blue-500 focus:bg-white"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={closeLoginDialog}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      {isZh ? "取消" : "Cancel"}
                    </button>
                    <button
                      type="button"
                      disabled={loginSubmitting || !loginCode.trim()}
                      onClick={() => void handleSubmitLoginCode()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {loginSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>
                        {loginSubmitting
                          ? isZh
                            ? "正在验证…"
                            : "Verifying…"
                          : isZh
                            ? "验证并完成登录"
                            : "Verify & Sign In"}
                      </span>
                    </button>
                  </div>
                </>
              )}

              {loginError && (
                <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
                  {loginVerifyUrl ? (
                    <>
                      <div className="font-medium text-rose-800">
                        {isZh
                          ? "该 Google 账号需要完成一次身份验证才能使用 Antigravity。"
                          : "This Google account requires one-time identity verification for Antigravity."}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={loginVerifyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-rose-800"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{isZh ? "打开 Google 验证页面" : "Open Verification Page"}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setLoginSession(null);
                            setLoginCode("");
                            setLoginError(null);
                            setLoginVerifyUrl(null);
                          }}
                          className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[10.5px] font-medium text-rose-700 hover:bg-rose-100"
                        >
                          {isZh ? "验证好了，重新生成授权链接" : "Verified, regenerate link"}
                        </button>
                      </div>
                      <details className="text-[10px] text-rose-600/90">
                        <summary className="cursor-pointer select-none">
                          {isZh ? "查看原始报错" : "Show raw error"}
                        </summary>
                        <div className="mt-1 break-all font-mono">{loginError}</div>
                      </details>
                    </>
                  ) : (
                    <div className="break-all">{loginError}</div>
                  )}
                </div>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
};
