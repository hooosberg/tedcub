import React from "react";
import { MessageCircle, Settings, Users } from "lucide-react";
import type { HealthInfo } from "../api";
import { useAppPreferences } from "../preferences";
import { handleFramelessTopbarMouseDown, isMacOsFramelessShell } from "../shell-bridge";
import type { RailSectionId } from "../workspace-state";
import { TedcubDiceAvatar } from "./TedcubDiceAvatar";

interface ActivityRailProps {
  activeRail: RailSectionId;
  typingCount?: number;
  attentionCount?: number;
  health: HealthInfo | null;
  onSelectRail: (rail: RailSectionId) => void;
  onOpenSettings: () => void;
}

/**
 * WeChat-aligned leftmost vertical Activity Rail (76px, directly on frosted baseplate).
 * - Width (76px) symmetrically frames the 3 macOS traffic lights (12..64px), leaving 12px
 *   clearance on both sides so the traffic lights never collide with the unified white card corner.
 * - Top: clean macOS traffic-light clearance (52px) + 36px rounded Tedcub brand avatar
 * - Primary nav: Chats & Contacts
 * - Bottom: Unified Settings gear icon with live engine status dot
 */
export const ActivityRail = React.memo(function ActivityRail({
  activeRail,
  typingCount = 0,
  attentionCount = 0,
  health,
  onSelectRail,
  onOpenSettings,
}: ActivityRailProps) {
  const { t, language } = useAppPreferences();
  const isFramelessMac = isMacOsFramelessShell();

  const isLive = Boolean(health?.llm.mode && health.llm.mode !== "demo");
  const showSettingsWarningDot = Boolean(health && !isLive);
  const chatsTooltip =
    attentionCount > 0
      ? language === "en"
        ? `${t("rail.chats")} (${attentionCount} unread · click to jump)`
        : `${t("rail.chats")}（${attentionCount} 个新回复，点击直达）`
      : t("rail.chats");

  const navBtnCls = (active: boolean) =>
    `tedcub-rail-btn relative flex h-9 w-9 items-center justify-center rounded-[10px] transition outline-none focus:outline-none ${
      active ? "tedcub-rail-btn--active" : ""
    }`;

  return (
    <nav
      aria-label="Tedcub Navigation"
      onMouseDown={handleFramelessTopbarMouseDown}
      className={`tedcub-activity-rail flex h-full w-[76px] shrink-0 select-none flex-col items-center justify-between pb-4 ${
        isFramelessMac ? "pt-[52px]" : "pt-4"
      }`}
    >
      {/* Top: Brand Avatar (Dice Easter Egg) + Primary Views + Extensible Plugin Slot */}
      <div className="flex flex-col items-center gap-2.5">
        <TedcubDiceAvatar language={language} />

        {/* 1. Chats */}
        <button
          type="button"
          onClick={() => onSelectRail("chats")}
          title={chatsTooltip}
          aria-label={chatsTooltip}
          aria-pressed={activeRail === "chats"}
          className={navBtnCls(activeRail === "chats")}
        >
          <MessageCircle className="h-[19px] w-[19px]" />
          {attentionCount > 0 ? (
            <span
              className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-orange-500"
              aria-hidden="true"
            />
          ) : typingCount > 0 ? (
            <span
              className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-500"
              aria-hidden="true"
            />
          ) : null}
        </button>

        {/* 2. Contacts */}
        <button
          type="button"
          onClick={() => onSelectRail("contacts")}
          title={t("rail.contacts")}
          aria-label={t("rail.contacts")}
          aria-pressed={activeRail === "contacts"}
          className={navBtnCls(activeRail === "contacts")}
        >
          <Users className="h-[19px] w-[19px]" />
        </button>
      </div>

      {/* Bottom: Settings Gear (only show subtle amber dot when model is offline/demo) */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onOpenSettings}
          title={showSettingsWarningDot ? `${t("sidebar.openSettings")} (${t("sidebar.demoMode")})` : t("sidebar.openSettings")}
          aria-label={t("rail.settings")}
          className="tedcub-rail-btn relative flex h-9 w-9 items-center justify-center rounded-[10px] transition outline-none focus:outline-none"
        >
          <Settings className="h-[19px] w-[19px]" />
          {showSettingsWarningDot && (
            <span
              title={t("sidebar.demoMode")}
              className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full bg-amber-400"
            />
          )}
        </button>
      </div>
    </nav>
  );
});
