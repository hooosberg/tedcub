import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Cpu,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Hand,
  Loader2,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { HealthInfo } from "../api";
import { useAppPreferences } from "../preferences";
import { shellBridge, type AppUpdateState, type OsShellInfo } from "../shell-bridge";
import { TedcubLogo } from "./TedcubLogo";

const APP_FALLBACK_VERSION = "0.1.6";
const APP_FALLBACK_BUILD = "007";

const ABOUT_LINKS = {
  website: "https://hooosberg.com",
  privacy: "https://hooosberg.com/privacy",
  terms: "https://hooosberg.com/terms",
  github: "https://github.com/hooosberg/tedcub",
} as const;

const THIRD_PARTY_NOTICES = [
  { name: "@mariozechner/pi-ai & pi-agent-core", license: "MIT", role: "Agent Runtime Core" },
  { name: "SOP.md Core (sop-md)", license: "MIT", role: "Procedural Memory & Trails Protocol" },
  { name: "@dicebear/core & @dicebear/pixel-art", license: "MIT / CC0-1.0", role: "Deterministic Pixel Avatar Generation" },
  { name: "Hono & @hono/node-server", license: "MIT", role: "Local Core HTTP & SSE Server" },
  { name: "React & React DOM", license: "MIT", role: "UI Runtime" },
  { name: "Radix UI Primitives", license: "MIT", role: "Accessible Dialogs & Menus" },
  { name: "Tailwind CSS", license: "MIT", role: "Utility Styling System" },
  { name: "Lucide Icons", license: "ISC", role: "Vector Iconography" },
  { name: "@dnd-kit/core", license: "MIT", role: "Drag & Drop Interactions" },
  { name: "highlight.js & react-markdown", license: "BSD-3 / MIT", role: "Markdown & Code Highlighting" },
  { name: "docx-preview", license: "MIT", role: "Local Word Document Preview" },
  { name: "SheetJS (xlsx)", license: "Apache-2.0", role: "Local Spreadsheet Preview" },
  { name: "Sonner", license: "MIT", role: "Lightweight Toast Notifications" },
] as const;

export function AboutSettingsPanel({
  health,
  onOpenAiSetup,
}: {
  health: HealthInfo | null;
  onOpenAiSetup?: () => void;
}) {
  const { language, t } = useAppPreferences();
  const [shellInfo, setShellInfo] = useState<OsShellInfo | null>(null);
  const [showNotices, setShowNotices] = useState(false);
  const [updateState, setUpdateState] = useState<AppUpdateState | null>(null);

  useEffect(() => {
    let active = true;
    shellBridge
      .getShellInfo()
      .then((info) => {
        if (active) setShellInfo(info);
      })
      .catch(() => {});
    shellBridge
      .getUpdateState?.()
      .then((st) => {
        if (active && st) setUpdateState(st);
      })
      .catch(() => {});
    const onUpdateState = (ev: Event) => {
      const detail = (ev as CustomEvent<AppUpdateState>).detail;
      if (detail) setUpdateState(detail);
    };
    window.addEventListener("tedcub:update-state", onUpdateState);
    return () => {
      active = false;
      window.removeEventListener("tedcub:update-state", onUpdateState);
    };
  }, []);

  const isUpdateBusy =
    updateState?.status === "checking" ||
    updateState?.status === "downloading" ||
    updateState?.status === "verifying" ||
    updateState?.status === "installing";

  const handleCheckUpdates = async () => {
    if (!shellInfo?.isNativeDesktop || isUpdateBusy) return;
    setUpdateState((prev) => ({
      status: "checking",
      currentVersion: prev?.currentVersion || resolvedVersion,
      currentBuild: prev?.currentBuild || Number(resolvedBuild) || 1,
      progress: 0,
      message: language === "en" ? "Checking for updates…" : "正在检查更新…",
    }));
    const next = await shellBridge.checkForUpdates?.();
    if (next) setUpdateState(next);
  };

  const handleInstallUpdate = async () => {
    if (!shellInfo?.isNativeDesktop || isUpdateBusy) return;
    const next = await shellBridge.installUpdate?.();
    if (next) setUpdateState(next);
  };

  const resolvedVersion =
    shellInfo?.appVersion && shellInfo.appVersion !== "web"
      ? shellInfo.appVersion
      : health?.app?.version || APP_FALLBACK_VERSION;
  const resolvedBuild =
    shellInfo?.appBuild || health?.app?.build || APP_FALLBACK_BUILD;
  const versionText = `v${resolvedVersion} (${resolvedBuild})`;

  const runtimeBadge = shellInfo?.isNativeDesktop
    ? `macOS Native`
    : shellInfo?.platform
      ? `Web (${shellInfo.platform})`
      : "Web";

  const externalRows = [
    {
      label: t("about.link.website"),
      href: ABOUT_LINKS.website,
      icon: Globe,
    },
    {
      label: t("about.link.privacy"),
      href: ABOUT_LINKS.privacy,
      icon: Hand,
    },
    {
      label: t("about.link.terms"),
      href: ABOUT_LINKS.terms,
      icon: FileText,
    },
    {
      label: t("about.link.github"),
      href: ABOUT_LINKS.github,
      icon: Code2,
    },
  ];

  return (
    <div className="space-y-5 p-6">
      {/* WitNote-style Centered App Identity Hero */}
      <section className="flex flex-col items-center rounded-2xl border border-slate-200/80 bg-slate-50/60 px-6 py-6 text-center">
        <div className="mb-3 overflow-hidden rounded-2xl shadow-md ring-1 ring-slate-900/10">
          <TedcubLogo className="h-16 w-16" title="Tedcub" />
        </div>
        <h3 className="text-[20px] font-bold tracking-tight text-slate-900">Tedcub</h3>
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-[11.5px] text-slate-500">
          <span className="rounded-full border border-slate-200/80 bg-white px-2.5 py-0.5 font-mono text-slate-700">
            {t("about.versionPrefix")} {versionText}
          </span>
          {health?.sopCore?.version && (
            <span className="rounded-full border border-slate-200/80 bg-white px-2.5 py-0.5 font-mono text-slate-600">
              {t("about.sopCoreLabel")} v{health.sopCore.version}
              {health.sopCore.commitSha ? ` (${health.sopCore.commitSha})` : ""}
            </span>
          )}
          <span className="rounded-full border border-slate-200/80 bg-white px-2.5 py-0.5 text-slate-500">
            {t("about.platformLabel")}: {runtimeBadge}
          </span>
          <span className="rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 font-mono text-emerald-700">
            MIT Open Source
          </span>
        </div>
        <p className="mt-3 max-w-md text-[12.5px] leading-relaxed text-slate-600">
          {t("about.tagline")}
        </p>
      </section>

      {/* Beginner Quick Start & AI-Assisted Setup Guide */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-slate-700" />
            <span>{language === "en" ? "Quick Start Guide" : "小白快速上手指南"}</span>
          </div>
          {onOpenAiSetup && (
            <button
              type="button"
              onClick={onOpenAiSetup}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-slate-800"
            >
              <Sparkles className="h-3 w-3" />
              <span>{language === "en" ? "Open Model & Auto Setup" : "打开模型与自动体检"}</span>
            </button>
          )}
        </div>
        <ol className="mt-2.5 space-y-1.5 text-[11.5px] leading-relaxed text-slate-600">
          <li>
            {language === "en"
              ? "1. One-click auto setup: Open “Model & Context” and click “One-Click Auto Setup” at the top to detect local AI CLIs (Antigravity / Claude Code / Codex / OpenCode) and wire the 9Router → ZenGate → Ollama free fallback chain."
              : "1. 一键自动体检：点右上角进入「模型与上下文」，点击顶部「一键自动体检」，自动识别本机已有 AI 工具并打通 9Router → ZenGate → Ollama 免费保底链。"}
          </li>
          <li>
            {language === "en"
              ? "2. Module-level setup: Expand any module card to run its install/login command or copy an AI setup prompt for your external AI tool."
              : "2. 按需接单模块：也可展开任意模块卡，查看安装/登录命令，或一键复制代配提示词交给外部 AI 自动配通。"}
          </li>
          <li>
            {language === "en"
              ? "3. Maintain via AI: Use the quick-copy maintenance shortcuts at the bottom of “Model & Context” whenever you want an external AI to install MCP plugins or check updates."
              : "3. 后期零负担维护：页面最底提供外部 AI 运维快捷复制，装 MCP 插件或检查更新随时复制交给外部 AI 完成。"}
          </li>
        </ol>
      </section>

      {/* Auto-Update Check & One-Click Atomic Install Card (aligned with Hooosberg Updater) */}
      <section
        data-about-updater-card="true"
        className="rounded-2xl border border-slate-200/80 bg-white p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900">
              {updateState?.status === "up_to_date" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <RefreshCw
                  className={`h-4 w-4 text-slate-600 ${
                    updateState?.status === "checking" ? "animate-spin" : ""
                  }`}
                />
              )}
              <span>{language === "en" ? "Software Update" : "软件更新"}</span>
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
              {!shellInfo?.isNativeDesktop
                ? language === "en"
                  ? "Automatic in-app updates are available in the macOS desktop app."
                  : "自动检测与一键静默安装可在 macOS 桌面客户端内直接使用。"
                : updateState?.message
                  ? updateState.message
                  : language === "en"
                    ? `Current version ${versionText} · Auto-checks every 24h`
                    : `当前版本 ${versionText} · 后台每 24 小时自动静默检查`}
            </p>
          </div>
          {shellInfo?.isNativeDesktop && (
            <div className="flex shrink-0 items-center gap-2">
              {updateState?.status === "available" ? (
                <button
                  type="button"
                  disabled={isUpdateBusy}
                  onClick={() => void handleInstallUpdate()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{language === "en" ? "Update & Relaunch" : "立即更新并重启"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isUpdateBusy}
                  onClick={() => void handleCheckUpdates()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                >
                  {isUpdateBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isUpdateBusy
                      ? language === "en"
                        ? "Working…"
                        : "处理中…"
                      : language === "en"
                        ? "Check for Updates"
                        : "检查更新"}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>

        {(updateState?.status === "downloading" ||
          updateState?.status === "verifying" ||
          updateState?.status === "installing") && (
          <div className="mt-3">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-slate-900 transition-all duration-200"
                style={{
                  width: `${Math.max(4, Math.round((updateState.progress || 0) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {updateState?.status === "available" && updateState.release && (
          <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 text-[11.5px] leading-relaxed text-slate-600">
            <div className="flex items-center justify-between gap-2 font-medium text-slate-800">
              <span>
                v{updateState.release.version} ({updateState.release.build})
              </span>
              {updateState.release.sizeBytes ? (
                <span className="font-mono text-[11px] text-slate-400">
                  {(updateState.release.sizeBytes / 1_000_000).toFixed(1)} MB
                </span>
              ) : null}
            </div>
            {updateState.release.notes && (
              <p className="mt-1 whitespace-pre-line text-slate-600">
                {updateState.release.notes}
              </p>
            )}
          </div>
        )}
      </section>

      {/* WitNote-style Principles & Privacy Compliance Card */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4">
        <div className="mb-3 flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>{t("about.section.principles")}</span>
        </div>
        <div className="space-y-3 text-[12px] leading-relaxed text-slate-600">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <p>{t("about.principle.privacy")}</p>
          </div>
          <div className="flex items-start gap-2.5">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <p>{t("about.principle.architecture")}</p>
          </div>
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <p>{t("about.principle.safety")}</p>
          </div>
        </div>
      </section>

      {/* WitNote-style Links & Third-Party Notices Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        <div className="border-b border-slate-100 px-4 py-2.5 text-[12px] font-semibold text-slate-900">
          {t("about.section.links")}
        </div>
        <div className="divide-y divide-slate-100">
          {externalRows.map((row) => {
            const Icon = row.icon;
            return (
              <a
                key={row.label}
                href={row.href}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between px-4 py-2.5 text-[12.5px] text-slate-700 transition hover:bg-slate-50"
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 text-slate-400" />
                  <span>{row.label}</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              </a>
            );
          })}

          <div>
            <button
              type="button"
              onClick={() => setShowNotices((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[12.5px] text-slate-700 transition hover:bg-slate-50"
            >
              <span className="flex items-center gap-2.5">
                <ScrollText className="h-4 w-4 text-slate-400" />
                <span>{t("about.link.thirdParty")}</span>
              </span>
              {showNotices ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>
            {showNotices && (
              <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                <p className="mb-2 text-[11px] text-slate-500">{t("about.thirdParty.intro")}</p>
                <div className="space-y-1.5">
                  {THIRD_PARTY_NOTICES.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white px-2.5 py-1.5 text-[11.5px]"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800">{item.name}</span>
                        <span className="ml-2 text-slate-400">{item.role}</span>
                      </div>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                        {item.license}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Copyright */}
      <div className="pt-1 text-center">
        <p className="font-mono text-[11px] text-slate-400">{t("about.copyright")}</p>
      </div>
    </div>
  );
}
