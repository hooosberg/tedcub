import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  GripVertical,
  Lock,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useAppPreferences } from "../preferences";
import {
  shellBridge,
  type OsPermissionCheckItem,
  type OsPrivacyPane,
  type OsShellInfo,
} from "../shell-bridge";

export function MacOsPermissionsSection({ active = true }: { active?: boolean }) {
  const { language } = useAppPreferences();
  const isZh = language === "zh-CN";
  const [shellInfo, setShellInfo] = useState<OsShellInfo | null>(null);
  const [osPerms, setOsPerms] = useState<OsPermissionCheckItem[]>([]);
  const [loading, setLoading] = useState(false);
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
      const [info, perms] = await Promise.all([
        shellBridge.getShellInfo(),
        shellBridge.checkOsPermissions(),
      ]);
      setShellInfo(info);
      setOsPerms(perms);
      setInlineNotice(null);
    } catch (err) {
      setInlineNotice((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) {
      void loadAll();
    }
  }, [active, loadAll]);

  // Zero-polling auto-refresh when returning from macOS System Settings
  useEffect(() => {
    if (!active) return;
    const onFocusRefresh = () => {
      void refreshOsPermissionsOnly();
    };
    window.addEventListener("tedcub:window-focus", onFocusRefresh);
    window.addEventListener("focus", onFocusRefresh);
    return () => {
      window.removeEventListener("tedcub:window-focus", onFocusRefresh);
      window.removeEventListener("focus", onFocusRefresh);
    };
  }, [active, refreshOsPermissionsOnly]);

  const handleRequestFolders = async () => {
    setRequestingOsPerm(true);
    setInlineNotice(null);
    try {
      const perms = await shellBridge.requestFolderPermissions();
      setOsPerms(perms);
      const grantedCount = perms.filter(
        (p) => p.id !== "full_disk_access" && p.status === "granted",
      ).length;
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
    if (
      shellInfo?.isNativeDesktop &&
      (pane === "full_disk_access" || pane === "files_and_folders")
    ) {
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

  const isMac =
    shellInfo?.platform === "macos" ||
    (typeof navigator !== "undefined" && /mac/i.test(navigator.platform || navigator.userAgent));

  if (!isMac) return null;

  return (
    <section className="space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-semibold text-slate-800">
          <Lock className="h-3.5 w-3.5 text-slate-500" />
          <span>{isZh ? "macOS 系统权限" : "macOS Permissions"}</span>
        </h3>
        <div className="flex items-center gap-1.5">
          {shellInfo?.isNativeDesktop && (
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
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

      {inlineNotice && (
        <div className="rounded-xl bg-slate-100 px-3 py-2 text-[11px] leading-relaxed text-slate-600">
          {inlineNotice}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        {shellInfo?.isNativeDesktop ? (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                {isZh ? "原生 macOS 桌面壳" : "Native macOS Shell"}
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

            {osPerms.some((p) => p.status !== "granted") && (
              <div className="rounded-xl border border-blue-200/80 bg-blue-50/60 p-3">
                <div className="flex items-center gap-2 text-[11.5px] font-semibold text-slate-800">
                  <img
                    src="/tedcub-logo.svg"
                    alt="Tedcub"
                    className="h-5 w-5 rounded-[5px] border border-slate-300/70"
                  />
                  <span>
                    {isZh ? "快捷授权助手" : "Quick Authorization"}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleOpenDragAssistant("full_disk_access")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-800"
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                    <span>
                      {isZh ? "拖拽授权完全磁盘访问" : "Drag to Grant Full Disk Access"}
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
                          ? "正在唤起…"
                          : "Prompting…"
                        : isZh
                          ? "唤起目录授权弹窗"
                          : "Prompt Folders"}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="text-[11px] text-slate-500">
            {isZh
              ? "需在原生 Tedcub.app 桌面窗口中检测与授权"
              : "Available in native Tedcub.app desktop window"}
          </div>
        )}
      </div>
    </section>
  );
}
