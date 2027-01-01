import React, { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Check,
  Copy,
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
  type MultiAccountProviderId,
  type ProviderAccountPublic,
  type ProviderAccountsPublicState,
} from "../api";
import { findDuplicateAccountsByIdentity } from "../utils/account-identity";

interface ProviderAccountsSectionProps {
  provider: MultiAccountProviderId;
  isZh: boolean;
  onSwitched?: () => void;
}

const PROVIDER_TITLE: Record<MultiAccountProviderId, { zh: string; en: string }> = {
  "claude-cli": { zh: "Claude Code 账号槽位", en: "Claude Code Account Slots" },
  "codex-cli": { zh: "Codex 账号槽位", en: "Codex Account Slots" },
  "opencode-cli": { zh: "OpenCode 账号槽位", en: "OpenCode Account Slots" },
  "gemini-robotics": { zh: "Gemini API 密钥配置", en: "Gemini API Key Profiles" },
  "openai-compatible": { zh: "独立 API 密钥配置", en: "API Key Profiles" },
};

export const ProviderAccountsSection: React.FC<ProviderAccountsSectionProps> = ({
  provider,
  isZh,
  onSwitched,
}) => {
  const [state, setState] = useState<ProviderAccountsPublicState | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");

  // Add / Edit API profile modal
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [apiEditTarget, setApiEditTarget] = useState<ProviderAccountPublic | null>(null);
  const [apiLabel, setApiLabel] = useState("");
  const [apiBaseUrl, setApiBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [apiSaving, setApiSaving] = useState(false);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applyState = useCallback(
    (next: ProviderAccountsPublicState, broadcast = true) => {
      setState(next);
      if (broadcast) {
        window.dispatchEvent(
          new CustomEvent("tedcub:provider-accounts-changed", {
            detail: { provider, state: next },
          }),
        );
      }
    },
    [provider],
  );

  const load = useCallback(
    async (refresh = false) => {
      if (refresh) setRefreshing(true);
      try {
        const res = await api.getProviderAccounts(provider, refresh);
        if (mountedRef.current && res.ok && res.state) {
          applyState(res.state, true);
        }
      } catch (err) {
        if (mountedRef.current) {
          setNotice({ kind: "error", text: String((err as Error)?.message || err) });
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          if (refresh) setRefreshing(false);
        }
      }
    },
    [provider, applyState],
  );

  useEffect(() => {
    setLoading(true);
    setNotice(null);
    void load(false);
  }, [load]);

  useEffect(() => {
    const onExternal = (e: Event) => {
      const detail = (
        e as CustomEvent<{ provider: MultiAccountProviderId; state: ProviderAccountsPublicState }>
      ).detail;
      if (detail?.provider === provider && detail.state) {
        setState(detail.state);
      }
    };
    window.addEventListener("tedcub:provider-accounts-changed", onExternal);
    return () => window.removeEventListener("tedcub:provider-accounts-changed", onExternal);
  }, [provider]);

  const isApi = state?.kind === "api" || provider === "gemini-robotics" || provider === "openai-compatible";

  const handleRefresh = async () => {
    setNotice(null);
    setRefreshing(true);
    try {
      const res = await api.refreshProviderAccounts(provider);
      if (res.ok && res.state) {
        applyState(res.state, true);
        setNotice({ kind: "ok", text: isZh ? "账号状态已刷新" : "Account status refreshed" });
      }
    } catch (err) {
      setNotice({ kind: "error", text: String((err as Error)?.message || err) });
    } finally {
      setRefreshing(false);
    }
  };

  const handleSwitch = async (accountId: string) => {
    setNotice(null);
    setSwitchingId(accountId);
    try {
      const res = await api.setActiveProviderAccount(provider, accountId);
      if (res.ok && res.state) {
        applyState(res.state, true);
        const target = res.state.accounts.find((a) => a.id === accountId);
        setNotice({
          kind: "ok",
          text: res.deferredToNextTurn
            ? isZh
              ? `已切换至「${target?.label || accountId}」（当前回合结束后生效）`
              : `Switched to "${target?.label || accountId}" (next turn)`
            : isZh
              ? `已切换至「${target?.label || accountId}」`
              : `Switched to "${target?.label || accountId}"`,
        });
        onSwitched?.();
      }
    } catch (err) {
      setNotice({ kind: "error", text: String((err as Error)?.message || err) });
    } finally {
      setSwitchingId(null);
    }
  };

  const handleAddCliSlot = async () => {
    setNotice(null);
    try {
      const res = await api.upsertProviderAccountSlot(provider, {
        label: isZh
          ? `副账号 ${(state?.accounts.length || 1) + 1}`
          : `Account ${(state?.accounts.length || 1) + 1}`,
      });
      if (res.ok && res.state) {
        applyState(res.state, true);
        setNotice({
          kind: "ok",
          text: isZh
            ? "已创建隔离槽位，复制下方登录命令在终端完成登录后点「刷新」。"
            : "Isolated slot created. Copy the login command below, sign in via terminal, then click Refresh.",
        });
      }
    } catch (err) {
      setNotice({ kind: "error", text: String((err as Error)?.message || err) });
    }
  };

  const openApiModal = (target?: ProviderAccountPublic) => {
    setApiEditTarget(target || null);
    setApiLabel(
      target?.label ||
        (isZh
          ? `备用密钥 ${(state?.accounts.length || 1) + 1}`
          : `Key ${(state?.accounts.length || 1) + 1}`),
    );
    setApiBaseUrl(
      target?.baseUrl ||
        (provider === "gemini-robotics" ? "https://generativelanguage.googleapis.com/v1beta" : ""),
    );
    setApiKey("");
    setApiModalOpen(true);
  };

  const handleSaveApiProfile = async () => {
    if (!apiLabel.trim()) return;
    if (!apiEditTarget && !apiKey.trim() && provider === "gemini-robotics") return;
    setApiSaving(true);
    setNotice(null);
    try {
      const res = await api.upsertProviderAccountSlot(provider, {
        id: apiEditTarget?.id,
        label: apiLabel.trim(),
        baseUrl: apiBaseUrl.trim() || undefined,
        apiKey: apiKey.trim() || undefined,
      });
      if (res.ok && res.state) {
        applyState(res.state, true);
        setApiModalOpen(false);
        if (res.duplicateOf?.length) {
          const dupNames = res.duplicateOf.map((d) => d.label).join(isZh ? "、" : ", ");
          setNotice({
            kind: "warn",
            text: isZh
              ? `已保存，但与「${dupNames}」使用相同的密钥${provider === "openai-compatible" ? "与端点" : ""}，将共享同一额度。`
              : `Saved, but uses the same key as "${dupNames}".`,
          });
        } else {
          setNotice({
            kind: "ok",
            text: isZh ? "密钥配置已保存" : "API profile saved",
          });
        }
        onSwitched?.();
      }
    } catch (err) {
      setNotice({ kind: "error", text: String((err as Error)?.message || err) });
    } finally {
      setApiSaving(false);
    }
  };

  const handleSaveRename = async (accountId: string) => {
    const trimmed = editingLabel.trim();
    if (!trimmed) return;
    try {
      const res = await api.updateProviderAccountLabel(provider, accountId, trimmed);
      if (res.ok && res.state) applyState(res.state, true);
    } catch (err) {
      setNotice({ kind: "error", text: String((err as Error)?.message || err) });
    } finally {
      setEditingId(null);
      setEditingLabel("");
    }
  };

  const handleRemove = async (acct: ProviderAccountPublic) => {
    const ok = window.confirm(
      isZh
        ? `确定移除「${acct.label}」？${isApi ? "对应保存的密钥记录将被删除。" : "其独立配置目录将被清理。"}`
        : `Remove "${acct.label}"?`,
    );
    if (!ok) return;
    setNotice(null);
    try {
      const res = await api.removeProviderAccount(provider, acct.id);
      if (res.ok && res.state) {
        applyState(res.state, true);
        onSwitched?.();
      }
    } catch (err) {
      setNotice({ kind: "error", text: String((err as Error)?.message || err) });
    }
  };

  const handleCopyLogin = async (acct: ProviderAccountPublic) => {
    if (!acct.loginCommand) return;
    try {
      await navigator.clipboard.writeText(acct.loginCommand);
      setCopiedId(acct.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500">
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>{isZh ? "加载账号槽位…" : "Loading accounts…"}</span>
      </div>
    );
  }

  if (!state) return null;

  const title = isZh ? PROVIDER_TITLE[provider].zh : PROVIDER_TITLE[provider].en;

  return (
    <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <KeyRound className="h-3.5 w-3.5 text-slate-500" />
          <span className="text-[11.5px] font-semibold text-slate-700">{title}</span>
          <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
            {state.accounts.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!isApi && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
              <span>{isZh ? "刷新" : "Refresh"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => (isApi ? openApiModal() : void handleAddCliSlot())}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[10.5px] font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-3 w-3" />
            <span>{isApi ? (isZh ? "添加密钥" : "Add Key") : isZh ? "添加槽位" : "Add Slot"}</span>
          </button>
        </div>
      </div>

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
          const duplicates = findDuplicateAccountsByIdentity(
            acct,
            state.accounts,
            (item) => item.identityKey,
          );
          const isEditing = editingId === acct.id;
          const displayId = acct.identityDisplay || acct.maskedKey || acct.email;

          return (
            <div
              key={acct.id}
              className={`rounded-lg border px-2.5 py-2 transition ${
                acct.isDefault
                  ? "border-emerald-300/80 bg-white shadow-2xs"
                  : duplicates.length > 0
                    ? "border-amber-200/90 bg-amber-50/40"
                    : "border-slate-200/80 bg-white/85"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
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
                    {duplicates.length > 0 && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-800">
                        {isApi ? (isZh ? "同密钥" : "Dup Key") : isZh ? "同账号" : "Duplicate"}
                      </span>
                    )}
                  </div>

                  <div
                    className={`mt-0.5 truncate font-mono text-[10px] ${
                      duplicates.length > 0 ? "text-amber-700" : "text-slate-500"
                    }`}
                  >
                    {displayId ||
                      (acct.usage?.signedIn === false
                        ? isZh
                          ? "未登录"
                          : "Signed out"
                        : isApi
                          ? isZh
                            ? "未填写密钥"
                            : "No key configured"
                          : isZh
                            ? "点击刷新检测账号状态"
                            : "Click Refresh to detect account")}
                  </div>

                  {duplicates.length > 0 && (
                    <div className="mt-0.5 text-[9.5px] leading-snug text-amber-700">
                      {isZh
                        ? `与「${duplicates.map((d) => d.label).join("、")}」为同一${isApi ? "密钥" : "账号"}，请勿重复绑定以免误看额度。`
                        : `Same ${isApi ? "key" : "account"} as ${duplicates.map((d) => d.label).join(", ")}.`}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {!acct.isDefault && (
                    <button
                      type="button"
                      disabled={switchingId === acct.id}
                      onClick={() => void handleSwitch(acct.id)}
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
                  {isApi && (
                    <button
                      type="button"
                      onClick={() => openApiModal(acct)}
                      className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-slate-100"
                    >
                      {isZh ? "编辑" : "Edit"}
                    </button>
                  )}
                  {!acct.isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => void handleRemove(acct)}
                      title={isZh ? "移除" : "Remove"}
                      className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {!isApi && acct.loginCommand && (acct.usage?.signedIn === false || !acct.isBuiltIn) && (
                <div className="mt-1.5 flex items-center justify-between gap-2 rounded border border-slate-200/80 bg-slate-50 px-2 py-1">
                  <code className="min-w-0 flex-1 truncate font-mono text-[9.5px] text-slate-600">
                    {acct.loginCommand}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyLogin(acct)}
                    className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[9.5px] text-slate-600 hover:bg-slate-100"
                  >
                    {copiedId === acct.id ? (
                      <Check className="h-2.5 w-2.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-2.5 w-2.5" />
                    )}
                    <span>{copiedId === acct.id ? (isZh ? "已复制" : "Copied") : isZh ? "复制登录" : "Copy"}</span>
                  </button>
                </div>
              )}

              {acct.usage?.error && acct.usage.error !== "Not signed in" && (
                <div className="mt-1 truncate text-[10px] text-amber-700">{acct.usage.error}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add / Edit API Key Profile Modal */}
      <Dialog.Root open={apiModalOpen} onOpenChange={setApiModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-slate-900/40 backdrop-blur-[2px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[71] w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-sm font-semibold text-slate-900">
                  {apiEditTarget
                    ? isZh
                      ? "编辑 API 密钥配置"
                      : "Edit API Key Profile"
                    : isZh
                      ? "添加备用 API 密钥"
                      : "Add API Key Profile"}
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-[11px] text-slate-500">
                  {isZh
                    ? "保存后自动按脱敏尾号与哈希判重，前端绝不回显明文密钥。"
                    : "Automatically checks for duplicate keys via SHA-256 fingerprint without exposing raw secrets."}
                </Dialog.Description>
              </div>
              <button
                type="button"
                onClick={() => setApiModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-700">
                  {isZh ? "备注名" : "Label"}
                </label>
                <input
                  type="text"
                  value={apiLabel}
                  onChange={(e) => setApiLabel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>
              {provider === "openai-compatible" && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    Base URL
                  </label>
                  <input
                    type="text"
                    value={apiBaseUrl}
                    onChange={(e) => setApiBaseUrl(e.target.value)}
                    placeholder="https://api.openai.com/v1"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 font-mono text-[11px] outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-700">
                  API Key{" "}
                  {apiEditTarget?.hasApiKey && (
                    <span className="font-normal text-slate-400">
                      {isZh ? "（留空保留原密钥）" : "(leave blank to keep)"}
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={apiEditTarget?.maskedKey || "sk-..."}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 font-mono text-[11px] outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setApiModalOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-600 hover:bg-slate-100"
                >
                  {isZh ? "取消" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={apiSaving || !apiLabel.trim()}
                  onClick={() => void handleSaveApiProfile()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {apiSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{isZh ? "保存" : "Save"}</span>
                </button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
};
