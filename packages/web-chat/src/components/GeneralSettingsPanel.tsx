import React from "react";
import { CalendarDays, Check, Globe, Monitor, Moon, Sun } from "lucide-react";
import type { AppLanguage } from "../i18n";
import { useAppPreferences, type AppThemeMode } from "../preferences";
import { formatBubbleTimestamp, formatDayDividerLabel } from "../utils/chat-time";
import { SoundSettingsSection } from "./SoundSettingsSection";

export function GeneralSettingsPanel() {
  const { theme, resolvedTheme, language, setTheme, setLanguage, t } = useAppPreferences();

  const themeOptions: {
    id: AppThemeMode;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: "system",
      label: t("general.appearance.system"),
      desc: t("general.appearance.systemDesc"),
      icon: Monitor,
    },
    {
      id: "light",
      label: t("general.appearance.light"),
      desc: t("general.appearance.lightDesc"),
      icon: Sun,
    },
    {
      id: "dark",
      label: t("general.appearance.dark"),
      desc: t("general.appearance.darkDesc"),
      icon: Moon,
    },
  ];

  const languageOptions: {
    id: AppLanguage;
    label: string;
  }[] = [
    { id: "en", label: t("general.language.en") },
    { id: "zh-CN", label: t("general.language.zh") },
  ];

  // Sample timestamps for live preview of the WeChat-style daily divider
  const nowIso = new Date().toISOString();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  yesterdayDate.setHours(18, 20, 0, 0);
  const yesterdayIso = yesterdayDate.toISOString();

  return (
    <div className="space-y-6 p-6">
      {/* Appearance / Theme Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[13.5px] font-semibold text-slate-900">
              {t("general.appearance.title")}
            </h3>
            <p className="mt-0.5 text-[11.5px] text-slate-500">
              {t("general.appearance.desc")}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {t("general.appearance.activeLabel")}:{" "}
            {resolvedTheme === "dark"
              ? t("general.appearance.dark")
              : t("general.appearance.light")}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`group relative flex flex-col rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-slate-900 bg-slate-50/90 ring-1 ring-slate-900/15"
                    : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                }`}
              >
                {/* Miniature visual window swatch (inline colors stay true in both themes) */}
                <div
                  className="mb-2.5 h-14 w-full overflow-hidden rounded-lg border"
                  style={{ borderColor: "rgba(148,163,184,0.35)" }}
                >
                  {opt.id === "light" && (
                    <div className="flex h-full w-full" style={{ backgroundColor: "#f8fafc" }}>
                      <div
                        className="w-1/3 p-1.5"
                        style={{
                          backgroundColor: "#f1f5f9",
                          borderRight: "1px solid rgba(203,213,225,0.8)",
                        }}
                      >
                        <div className="flex gap-1">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#fb7185" }} />
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#fbbf24" }} />
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#34d399" }} />
                        </div>
                        <div className="mt-2 h-1.5 w-8 rounded" style={{ backgroundColor: "#cbd5e1" }} />
                        <div className="mt-1 h-1.5 w-6 rounded" style={{ backgroundColor: "#e2e8f0" }} />
                      </div>
                      <div className="flex flex-1 flex-col justify-between p-2">
                        <div
                          className="h-2.5 w-14 rounded-md"
                          style={{
                            backgroundColor: "#ffffff",
                            border: "1px solid #e2e8f0",
                          }}
                        />
                        <div
                          className="ml-auto h-2.5 w-12 rounded-md"
                          style={{ backgroundColor: "#0f172a" }}
                        />
                      </div>
                    </div>
                  )}
                  {opt.id === "dark" && (
                    <div className="flex h-full w-full" style={{ backgroundColor: "#0f1117" }}>
                      <div
                        className="w-1/3 p-1.5"
                        style={{
                          backgroundColor: "#151821",
                          borderRight: "1px solid #262c3a",
                        }}
                      >
                        <div className="flex gap-1">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#fb7185" }} />
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#fbbf24" }} />
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#34d399" }} />
                        </div>
                        <div className="mt-2 h-1.5 w-8 rounded" style={{ backgroundColor: "#334155" }} />
                        <div className="mt-1 h-1.5 w-6 rounded" style={{ backgroundColor: "#1e293b" }} />
                      </div>
                      <div className="flex flex-1 flex-col justify-between p-2">
                        <div
                          className="h-2.5 w-14 rounded-md"
                          style={{
                            backgroundColor: "#1c202b",
                            border: "1px solid #334155",
                          }}
                        />
                        <div
                          className="ml-auto h-2.5 w-12 rounded-md"
                          style={{ backgroundColor: "#2563eb" }}
                        />
                      </div>
                    </div>
                  )}
                  {opt.id === "system" && (
                    <div className="relative flex h-full w-full">
                      <div
                        className="flex w-1/2 flex-col justify-between p-2"
                        style={{ backgroundColor: "#f8fafc" }}
                      >
                        <div className="flex gap-1">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#fb7185" }} />
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "#fbbf24" }} />
                        </div>
                        <div
                          className="h-2.5 w-10 rounded-md"
                          style={{ backgroundColor: "#ffffff", border: "1px solid #e2e8f0" }}
                        />
                      </div>
                      <div
                        className="flex w-1/2 flex-col justify-between p-2"
                        style={{
                          backgroundColor: "#0f1117",
                          borderLeft: "1px solid rgba(148,163,184,0.35)",
                        }}
                      >
                        <div className="ml-auto h-1.5 w-6 rounded" style={{ backgroundColor: "#334155" }} />
                        <div
                          className="ml-auto h-2.5 w-10 rounded-md"
                          style={{ backgroundColor: "#2563eb" }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-900">
                    <Icon className="h-3.5 w-3.5 text-slate-500" />
                    {opt.label}
                  </span>
                  {active && (
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-900 text-white">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </div>
                <span className="mt-0.5 text-[11px] text-slate-500">{opt.desc}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="border-t border-slate-100" />

      {/* Interface Language Section */}
      <section className="space-y-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-slate-900">
            <Globe className="h-4 w-4 text-slate-500" />
            {t("general.language.title")}
          </h3>
          <p className="mt-0.5 text-[11.5px] text-slate-500">
            {t("general.language.desc")}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {languageOptions.map((opt) => {
            const active = language === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLanguage(opt.id)}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition ${
                  active
                    ? "border-slate-900 bg-slate-50/90 ring-1 ring-slate-900/15"
                    : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-slate-900">{opt.label}</div>
                </div>
                {active && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-400">{t("general.language.note")}</p>
      </section>

      <div className="border-t border-slate-100" />

      {/* Notification Sounds & Chimes Section */}
      <SoundSettingsSection />

      <div className="border-t border-slate-100" />

      {/* WeChat-style Daily Divider Preview & Explanation */}
      <section className="space-y-3">
        <div>
          <h3 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-slate-900">
            <CalendarDays className="h-4 w-4 text-slate-500" />
            {t("general.timeline.title")}
          </h3>
          <p className="mt-0.5 text-[11.5px] text-slate-500">
            {t("general.timeline.desc")}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="rounded-full border border-slate-200/80 bg-white px-2.5 py-0.5 text-[10.5px] font-medium text-slate-500">
                {formatDayDividerLabel(yesterdayIso, language)}
              </span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-slate-700">
                {language === "en" ? "Earlier message sample" : "昨天聊过的历史消息示例"}
              </span>
              <span className="font-mono text-[10.5px] text-slate-400">
                {formatBubbleTimestamp(yesterdayIso, language)}
              </span>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="rounded-full border border-slate-200/80 bg-white px-2.5 py-0.5 text-[10.5px] font-medium text-slate-500">
                {formatDayDividerLabel(nowIso, language)}
              </span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1 text-slate-700">
                {language === "en" ? "Today's message sample" : "今天的新消息示例"}
              </span>
              <span className="font-mono text-[10.5px] text-slate-400">
                {formatBubbleTimestamp(nowIso, language)}
              </span>
            </div>
          </div>
        </div>

        <ul className="space-y-1 text-[11.5px] leading-relaxed text-slate-500">
          <li>• {t("general.timeline.rule1")}</li>
          <li>• {t("general.timeline.rule2")}</li>
          <li>• {t("general.timeline.rule3")}</li>
        </ul>
      </section>
    </div>
  );
}
