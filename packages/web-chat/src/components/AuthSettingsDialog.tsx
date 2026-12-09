import React, { useCallback, useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  GripVertical,
  History,
  Lock,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type {
  AuthAuditEntry,
  HarnessAuthPolicy,
  PermissionAction,
  PermissionProfilePreset,
  ToolCapability,
} from "@chat-sop/harness-auth";
import { api } from "../api";
import { useAppPreferences } from "../preferences";
import {
  shellBridge,
  type OsPermissionCheckItem,
  type OsPrivacyPane,
  type OsShellInfo,
} from "../shell-bridge";

const PRESET_CARDS: Array<{
  id: PermissionProfilePreset;
  titleEn: string;
  titleZh: string;
  badgeEn: string;
  badgeZh: string;
  descEn: string;
  descZh: string;
}> = [
  {
    id: "readonly",
    titleEn: "Safe Read-Only",
    titleZh: "安全只读",
    badgeEn: "read-only",
    badgeZh: "read-only",
    descEn: "Allows reading and analysis; blocks file edits and asks before every shell command.",
    descZh: "允许读取分析，严格禁止修改文件，终端命令需逐次确认。",
  },
  {
    id: "workspace",
    titleEn: "Workspace Read/Write",
    titleZh: "工作区读写",
    badgeEn: "Recommended",
    badgeZh: "推荐",
    descEn: "Balanced mode: read-only commands auto-allow, edits and sensitive commands prompt for approval.",
    descZh: "类 Codex/OpenCode 平衡模式：只读命令自动放行，修改/敏感命令弹窗审批。",
  },
  {
    id: "full-auto",
    titleEn: "Full Auto",
    titleZh: "全自动授权",
    badgeEn: "full-auto",
    badgeZh: "full-auto",
    descEn: "Runs non-destructive actions without interruption while still guarding sensitive paths and destructive commands.",
    descZh: "非高危操作免打扰自动执行，仍保留敏感路径与破坏性命令硬拦截。",
  },
];

const CAPABILITY_ROWS: Array<{
  key: ToolCapability;
  labelEn: string;
  labelZh: string;
  descEn: string;
  descZh: string;
}> = [
  {
    key: "read",
    labelEn: "Read Files & Folders (read)",
    labelZh: "读取文件与目录 (read)",
    descEn: "Read file contents, list directories, and search text",
    descZh: "查看文件内容、目录列表、全文搜索",
  },
  {
    key: "edit",
    labelEn: "Write & Edit Files (edit)",
    labelZh: "写入与修改文件 (edit)",
    descEn: "Create, modify, or replace local file contents",
    descZh: "创建、编辑、替换本地文件内容",
  },
  {
    key: "bash",
    labelEn: "Run Shell Commands (bash)",
    labelZh: "执行终端命令 (bash)",
    descEn: "Execute terminal commands, scripts, or local CLIs",
    descZh: "运行命令行脚本或系统工具",
  },
  {
    key: "web",
    labelEn: "Web Search & Fetch (web)",
    labelZh: "联网检索 (web)",
    descEn: "Search the web or fetch external URLs",
    descZh: "搜索网页、抓取外部链接内容",
  },
  {
    key: "mcp",
    labelEn: "MCP & External Tools (mcp)",
    labelZh: "MCP / 扩展工具 (mcp)",
    descEn: "Invoke connected external MCP servers and skills",
    descZh: "调用外部挂载的 MCP 或技能插件",
  },
  {
    key: "external_directory",
    labelEn: "External Directory Access",
    labelZh: "工作区外目录访问",
    descEn: "Access host paths outside the allowlisted folders below",
    descZh: "访问未加入下方白名单目录以外的本机路径",
  },
];

const ACTION_OPTIONS: Array<{ value: PermissionAction; labelEn: string; labelZh: string }> = [
  { value: "allow", labelEn: "Allow", labelZh: "允许" },
  { value: "ask", labelEn: "Ask", labelZh: "每次询问" },
  { value: "deny", labelEn: "Deny", labelZh: "禁止" },
];

export function AuthSettingsDialog({
  open,
  onOpenChange,
  onPolicyUpdated,
  embedded = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPolicyUpdated?: (policy: HarnessAuthPolicy) => void;
  embedded?: boolean;
}) {
  const { language } = useAppPreferences();
  const isZh = language === "zh-CN";
  const [policy, setPolicy] = useState<HarnessAuthPolicy | null>(null);
  const [audit, setAudit] = useState<AuthAuditEntry[]>([]);
  const [serverPlatform, setServerPlatform] = useState<string>("");
  const [shellInfo, setShellInfo] = useState<OsShellInfo | null>(null);
  const [osPerms, setOsPerms] = useState<OsPermissionCheckItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newDirInput, setNewDirInput] = useState("");
  const [showAudit, setShowAudit] = useState(false);
  const [requestingOsPerm, setRequestingOsPerm] = useState(false);
  const [installingApp, setInstallingApp] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);

  const refreshOsPermissionsOnly = useCallback(async () => {
    try {
      const perms = await shellBridge.checkOsPermissions();
      setOsPerms(perms);
    } catch {
      // Ignore silent refresh error
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [authRes, info, perms] = await Promise.all([
        api.getAuthPolicy(),
        shellBridge.getShellInfo(),
        shellBridge.checkOsPermissions(),
      ]);
      setPolicy(authRes.policy);
      setAudit(authRes.audit || []);
      setServerPlatform(authRes.platform || "");
      setShellInfo(info);
      setOsPerms(perms);
      setInlineNotice(null);
    } catch (err) {
      setInlineNotice(`加载授权配置失败：${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadAll();
    }
  }, [open, loadAll]);

  // Zero-polling auto-refresh when returning from macOS System Settings
  useEffect(() => {
    if (!open) return;
    const onFocusRefresh = () => {
      void refreshOsPermissionsOnly();
    };
    window.addEventListener("tedcub:window-focus", onFocusRefresh);
    window.addEventListener("focus", onFocusRefresh);
    return () => {
      window.removeEventListener("tedcub:window-focus", onFocusRefresh);
      window.removeEventListener("focus", onFocusRefresh);
    };
  }, [open, refreshOsPermissionsOnly]);

  const handleApplyPreset = async (preset: PermissionProfilePreset) => {
    setSaving(true);
    setInlineNotice(null);
    try {
      const res = await api.updateAuthPolicy({ applyPresetOnly: preset });
      setPolicy(res.policy);
      setAudit(res.audit || []);
      onPolicyUpdated?.(res.policy);
    } catch (err) {
      setInlineNotice((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCapabilityChange = async (cap: ToolCapability, action: PermissionAction) => {
    if (!policy) return;
    setSaving(true);
    setInlineNotice(null);
    try {
      const res = await api.updateAuthPolicy({
        capabilities: {
          ...policy.capabilities,
          [cap]: action,
        },
      });
      setPolicy(res.policy);
      onPolicyUpdated?.(res.policy);
    } catch (err) {
      setInlineNotice((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handlePickNativeDirectory = async () => {
    const picked = await shellBridge.pickDirectory(
      isZh ? "选择要授权给 Tedcub 访问的文件夹" : "Choose a folder to authorize for Tedcub",
    );
    if (!picked) return;
    await handleAddDirectory(picked);
  };

  const handleAddDirectory = async (dirPath: string) => {
    const clean = dirPath.trim();
    if (!clean) return;
    setSaving(true);
    setInlineNotice(null);
    try {
      const res = await api.addAllowedDirectory(clean);
      setPolicy(res.policy);
      setNewDirInput("");
      onPolicyUpdated?.(res.policy);
    } catch (err) {
      setInlineNotice((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDirectory = async (dirPath: string) => {
    setSaving(true);
    setInlineNotice(null);
    try {
      const res = await api.removeAllowedDirectory(dirPath);
      setPolicy(res.policy);
      onPolicyUpdated?.(res.policy);
    } catch (err) {
      setInlineNotice((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleRequestFolders = async () => {
    setRequestingOsPerm(true);
    setInlineNotice(null);
    try {
      const perms = await shellBridge.requestFolderPermissions();
      setOsPerms(perms);
      const grantedCount = perms.filter((p) => p.id !== "full_disk_access" && p.status === "granted").length;
      if (grantedCount < 3) {
        setInlineNotice(
          isZh
            ? "已触发系统目录授权弹窗；若此前点过拒绝，可前往「系统设置 → 隐私与安全性 → 文件和文件夹」开启 Tedcub"
            : "Folder permission prompts triggered. If previously denied, enable Tedcub in System Settings → Privacy & Security → Files and Folders.",
        );
      }
    } finally {
      setRequestingOsPerm(false);
    }
  };

  const handleOpenDragAssistant = async (pane: OsPrivacyPane = "full_disk_access") => {
    setInlineNotice(null);
    const res = await shellBridge.openPermissionAssistant(pane);
    if (!res.openedSettings) {
      setInlineNotice(
        isZh
          ? "请在 macOS 独立桌面窗口中使用拖拽授权助手，或手动打开「系统设置 → 隐私与安全性」"
          : "Use the drag assistant in the native macOS app, or open System Settings → Privacy & Security manually.",
      );
    }
  };

  const handleInstallToApplications = async () => {
    setInstallingApp(true);
    setInlineNotice(null);
    try {
      const res = await shellBridge.installToApplications(false);
      if (res.ok) {
        const info = await shellBridge.getShellInfo();
        setShellInfo(info);
      } else {
        setInlineNotice(
          isZh
            ? `安装到应用程序失败：${res.error || "未知错误"}`
            : `Failed to install to Applications: ${res.error || "Unknown error"}`,
        );
      }
    } finally {
      setInstallingApp(false);
    }
  };

  const handleOpenPrivacy = async (pane: OsPrivacyPane) => {
    setInlineNotice(null);
    if (shellInfo?.isNativeDesktop && (pane === "full_disk_access" || pane === "files_and_folders")) {
      await handleOpenDragAssistant(pane);
      return;
    }
    const ok = await shellBridge.openSystemPrivacy(pane);
    if (!ok) {
      setInlineNotice(
        isZh
          ? "请在 macOS 独立桌面窗口中使用一键跳转，或手动打开「系统设置 → 隐私与安全性」"
          : "Use one-click jump in the native macOS app, or open System Settings → Privacy & Security manually.",
      );
    }
  };

  const isMac = shellInfo?.platform === "macos" || serverPlatform === "darwin";

  const bodyContent = (
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-xs">
            {inlineNotice && (
              <div className="rounded-xl bg-slate-100 px-3.5 py-2 text-[11.5px] leading-relaxed text-slate-600">
                {inlineNotice}
              </div>
            )}
            {loading && !policy ? (
              <div className="py-10 text-center text-slate-400">
                {isZh ? "正在加载授权策略…" : "Loading authorization policy…"}
              </div>
            ) : policy ? (
              <>
                {/* 1. Preset Selector */}
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="font-semibold text-slate-800">
                      {isZh
                        ? "1. 授权模式（标准沙箱级别）"
                        : "1. Authorization Preset (Sandbox Level)"}
                    </h3>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] text-slate-600">
                      {policy.sandboxMode} · {policy.approvalPolicy}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {PRESET_CARDS.map((card) => {
                      const active = policy.preset === card.id;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          disabled={saving}
                          onClick={() => void handleApplyPreset(card.id)}
                          className={`flex flex-col rounded-xl border p-3 text-left transition ${
                            active
                              ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                              : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-semibold">
                              {isZh ? card.titleZh : card.titleEn}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] ${
                                active
                                  ? "bg-white/20 text-white"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {isZh ? card.badgeZh : card.badgeEn}
                            </span>
                          </div>
                          <p
                            className={`mt-1.5 text-[11px] leading-relaxed ${
                              active ? "text-slate-200" : "text-slate-500"
                            }`}
                          >
                            {isZh ? card.descZh : card.descEn}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 2. Fine-Grained Capabilities (OpenCode allow / ask / deny) */}
                <section>
                  <h3 className="mb-2 font-semibold text-slate-800">
                    {isZh
                      ? "2. 按能力细粒度策略（allow / ask / deny）"
                      : "2. Fine-Grained Capabilities (allow / ask / deny)"}
                  </h3>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {CAPABILITY_ROWS.map((row) => (
                      <div
                        key={row.key}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800">
                            {isZh ? row.labelZh : row.labelEn}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {isZh ? row.descZh : row.descEn}
                          </div>
                        </div>
                        <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                          {ACTION_OPTIONS.map((opt) => {
                            const selected = policy.capabilities[row.key] === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={saving}
                                onClick={() => void handleCapabilityChange(row.key, opt.value)}
                                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                                  selected
                                    ? opt.value === "deny"
                                      ? "bg-rose-600 text-white shadow-2xs"
                                      : opt.value === "allow"
                                        ? "bg-emerald-600 text-white shadow-2xs"
                                        : "bg-slate-900 text-white shadow-2xs"
                                    : "text-slate-600 hover:text-slate-900"
                                }`}
                              >
                                {isZh ? opt.labelZh : opt.labelEn}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* 3. Authorized Directories Allowlist */}
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="font-semibold text-slate-800">
                      {isZh ? "3. 授权工作区目录白名单" : "3. Allowed Directories"}
                    </h3>
                    {shellInfo?.isNativeDesktop && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handlePickNativeDirectory()}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                      >
                        <FolderPlus className="h-3.5 w-3.5" />
                        <span>{isZh ? "选择文件夹" : "Choose Folder"}</span>
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 p-3">
                    {policy.allowedDirectories.length === 0 ? (
                      <div className="py-2 text-[11px] text-slate-400">
                        {isZh
                          ? "暂未绑定固定目录。未绑定时，访问本机路径会按上方规则自动放行只读命令或在聊天中弹窗请您确认。"
                          : "No folders pinned yet. Local path access follows the capability rules above."}
                      </div>
                    ) : (
                      <div className="mb-2.5 space-y-1.5">
                        {policy.allowedDirectories.map((dir) => (
                          <div
                            key={dir}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"
                          >
                            <span
                              className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-700"
                              title={dir}
                            >
                              {dir}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {shellInfo?.isNativeDesktop && (
                                <button
                                  type="button"
                                  onClick={() => void shellBridge.revealInFileManager(dir)}
                                  title={isZh ? "在访达中显示" : "Reveal in Finder"}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                                >
                                  <FolderOpen className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleRemoveDirectory(dir)}
                                title={isZh ? "移除目录" : "Remove folder"}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleAddDirectory(newDirInput);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        value={newDirInput}
                        onChange={(e) => setNewDirInput(e.target.value)}
                        placeholder={
                          isZh
                            ? "输入本机文件夹路径（支持 ~/Documents 等）…"
                            : "Enter a local folder path (e.g. ~/Documents)…"
                        }
                        className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] outline-none focus:border-slate-400"
                      />
                      <button
                        type="submit"
                        disabled={saving || !newDirInput.trim()}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        {isZh ? "添加" : "Add"}
                      </button>
                    </form>
                  </div>
                </section>

                {/* 4. OS Shell Native Permissions (macOS TCC Layer 4) */}
                {isMac && (
                  <section>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <Lock className="h-3.5 w-3.5 text-slate-500" />
                        <span>
                          {isZh
                            ? "4. macOS 系统级权限（外层桌面壳）"
                            : "4. macOS System Permissions (Native Shell)"}
                        </span>
                      </h3>
                      <div className="flex items-center gap-1.5">
                        {shellInfo?.isNativeDesktop && (
                          <button
                            type="button"
                            onClick={() => void loadAll()}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>{isZh ? "重新检测" : "Recheck"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleOpenPrivacy("full_disk_access")}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>{isZh ? "打开系统隐私设置" : "Open Privacy Settings"}</span>
                        </button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      {shellInfo?.isNativeDesktop ? (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                            <span>
                              {isZh ? "当前运行于原生 macOS 桌面壳（Bundle: " : "Native macOS Shell (Bundle: "}
                              <code className="font-mono text-slate-700">
                                {shellInfo.bundleId || "com.hooosberg.tedcub"}
                              </code>
                              {isZh ? "）" : ")"}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {!shellInfo.isInApplications && (
                                <button
                                  type="button"
                                  disabled={installingApp}
                                  onClick={() => void handleInstallToApplications()}
                                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                                >
                                  <Download className="h-3 w-3" />
                                  <span>
                                    {installingApp
                                      ? isZh
                                        ? "正在安装…"
                                        : "Installing…"
                                      : shellInfo.installedInApplications
                                        ? isZh
                                          ? "同步到 /Applications"
                                          : "Sync to /Applications"
                                        : isZh
                                          ? "安装到 /Applications（推荐）"
                                          : "Install to /Applications"}
                                  </span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void shellBridge.revealAppBundle()}
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] text-slate-600 hover:bg-slate-50"
                              >
                                {isZh ? "在访达定位" : "Reveal App"}
                              </button>
                              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                                {isZh ? "原生壳已连接" : "Shell Connected"}
                              </span>
                            </div>
                          </div>

                          {osPerms.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200/80"
                            >
                              <div className="flex items-center gap-2">
                                {item.status === "granted" ? (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                ) : (
                                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
                                )}
                                <div>
                                  <div className="font-medium text-slate-800">{item.label}</div>
                                  <div className="text-[11px] text-slate-400">{item.detail}</div>
                                </div>
                              </div>
                              {item.status !== "granted" && item.privacyPane && (
                                <button
                                  type="button"
                                  onClick={() => void handleOpenPrivacy(item.privacyPane!)}
                                  className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  {isZh ? "去授权" : "Grant"}
                                </button>
                              )}
                            </div>
                          ))}

                          {/* Only show onboarding guide when any macOS permission is still missing, positioned below the status list */}
                          {osPerms.some((p) => p.status !== "granted") && (
                            <div className="rounded-xl border border-blue-200/80 bg-blue-50/60 p-3">
                              <div className="flex items-center gap-2 text-[11.5px] font-semibold text-slate-800">
                                <img
                                  src="/tedcub-logo.svg"
                                  alt="Tedcub"
                                  className="h-5 w-5 rounded-[5px] border border-slate-300/70"
                                />
                                <span>
                                  {isZh
                                    ? "原生拖拽图标授权（无需去访达翻找）"
                                    : "Native Drag-to-Authorize Assistant"}
                                </span>
                              </div>
                              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                                {isZh ? (
                                  <>
                                    苹果禁止应用自动写入「完全磁盘访问权限」列表。点击下方按钮会弹出一个
                                    <strong>置顶原生浮窗</strong>（里面有真实的{" "}
                                    <code className="rounded bg-white px-1 font-mono text-[10.5px]">
                                      Tedcub.app
                                    </code>{" "}
                                    图标）并自动打开系统设置——
                                    <strong>按住浮窗里的图标直接拖进右侧列表并打开开关</strong>
                                    即可，切回本窗口自动变绿。
                                  </>
                                ) : (
                                  <>
                                    macOS requires manual Full Disk Access approval. Click below to
                                    open a floating{" "}
                                    <code className="rounded bg-white px-1 font-mono text-[10.5px]">
                                      Tedcub.app
                                    </code>{" "}
                                    icon next to System Settings, then drag it into the list and
                                    toggle it on.
                                  </>
                                )}
                              </p>
                              <div className="mt-2.5 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleOpenDragAssistant("full_disk_access")}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-800"
                                >
                                  <GripVertical className="h-3.5 w-3.5" />
                                  <span>
                                    {isZh
                                      ? "打开拖拽授权浮窗（完全磁盘访问）"
                                      : "Open Drag Assistant (Full Disk Access)"}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={requestingOsPerm}
                                  onClick={() => void handleRequestFolders()}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-[11px] font-medium text-blue-700 transition hover:bg-blue-50 disabled:opacity-50"
                                >
                                  <FolderOpen className="h-3.5 w-3.5" />
                                  <span>
                                    {requestingOsPerm
                                      ? isZh
                                        ? "正在唤起系统弹窗…"
                                        : "Prompting macOS…"
                                      : isZh
                                        ? "唤起常用目录授权弹窗"
                                        : "Prompt Standard Folders"}
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-[11px] leading-relaxed text-slate-600">
                          {isZh ? (
                            <>
                              当前在普通浏览器中运行，浏览器无法直接调用 macOS 系统原生选框与 TCC
                              权限探测。运行{" "}
                              <code className="rounded bg-white px-1.5 py-0.5 font-mono">
                                npm run desktop:macos
                              </code>{" "}
                              或双击打包好的 <strong>Tedcub.app</strong>{" "}
                              独立窗口，即可启用原生 macOS 文件夹授权与一键系统隐私设置跳转。
                            </>
                          ) : (
                            <>
                              Running in a standard web browser. Launch the native{" "}
                              <strong>Tedcub.app</strong> desktop window to enable native macOS
                              folder pickers and TCC permission checks.
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* 5. Recent Audit Log */}
                <section>
                  <button
                    type="button"
                    onClick={() => setShowAudit((v) => !v)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-left hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-700">
                      <History className="h-3.5 w-3.5 text-slate-500" />
                      <span>
                        {isZh
                          ? `近期授权审计记录（${audit.length}）`
                          : `Recent Authorization Audit (${audit.length})`}
                      </span>
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {showAudit ? (isZh ? "收起" : "Hide") : isZh ? "展开" : "Show"}
                    </span>
                  </button>
                  {showAudit && (
                    <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5">
                      {audit.length === 0 ? (
                        <div className="py-3 text-center text-[11px] text-slate-400">
                          {isZh ? "暂无工具授权记录" : "No authorization audit entries yet"}
                        </div>
                      ) : (
                        audit.map((a) => (
                          <div
                            key={a.id}
                            className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {a.allowed ? (
                                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                ) : (
                                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                                )}
                                <span className="font-medium text-slate-800">{a.title}</span>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {a.source}
                                </span>
                              </div>
                              {a.detail && (
                                <div className="mt-0.5 truncate font-mono text-[10.5px] text-slate-500">
                                  {a.detail}
                                </div>
                              )}
                              <div className="text-[10.5px] text-slate-400">{a.reason}</div>
                            </div>
                            <span className="shrink-0 font-mono text-[10px] text-slate-400">
                              {a.timestamp.slice(11, 19)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </section>
              </>
            ) : null}
          </div>
  );

  if (embedded) {
    return bodyContent;
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="tedcub-dialog-overlay fixed inset-0 z-40 bg-slate-900/28" />
        <Dialog.Content className="tedcub-dialog-content fixed left-1/2 top-1/2 z-50 flex max-h-[86vh] w-[94vw] max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
                <Shield className="h-4 w-4" />
              </span>
              <div>
                <Dialog.Title className="text-base font-semibold text-slate-900">
                  {isZh ? "权限与授权中心" : "Authorization & Permissions"}
                </Dialog.Title>
                <p className="text-[11px] text-slate-500">
                  {isZh
                    ? "跨平台标准 Harness 授权规则（兼容外接 CLI 运行器与内置 Pi 工具）"
                    : "Unified cross-platform harness authorization for external CLIs and built-in Pi tools"}
                </p>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>
          {bodyContent}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
