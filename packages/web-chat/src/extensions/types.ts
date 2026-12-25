import type React from "react";
import type { HealthInfo } from "../api";
import type { RightPaneTab } from "../plugins/right-pane-tabs";
import type { RightPaneQuickPanelItem } from "../components/RightPaneHost";

export type StudioUiExtensionIconName = "bot" | "radar" | "cpu" | "puzzle";

export interface StudioUiExtensionRailItem {
  id: string;
  labelEn: string;
  labelZh: string;
  icon: StudioUiExtensionIconName;
}

export interface StudioUiExtensionStatusSnapshot {
  enabled: boolean;
  quickPanels?: RightPaneQuickPanelItem[];
  railBadges?: Record<string, { label?: string; tone?: "emerald" | "amber" | "sky" | "rose" }>;
  autoOpenTabs?: RightPaneTab[];
}

export interface StudioUiExtensionRenderTabContext {
  tab: RightPaneTab;
  language: string;
  isVisible: boolean;
  health: HealthInfo | null;
  onRefreshAll: () => Promise<void>;
  onOpenPluginTab: (pluginId: string) => void;
}

export interface StudioUiExtensionRenderStageContext {
  railId: string;
  language: string;
  health: HealthInfo | null;
  onToggleMobileSidebar: () => void;
  onOpenPluginTab: (pluginId: string) => void;
  onSwitchToChats: () => void;
}

/**
 * Thin Layer-1 UI extension contract for downstream Tedcub studios.
 * Mainline Tedcub ships `STUDIO_UI_EXTENSIONS = []` so core UI has zero overhead.
 */
export interface StudioUiExtension {
  readonly id: string;
  readonly railItems?: StudioUiExtensionRailItem[];
  readonly rightPanePluginIds?: string[];
  /** Poll or fetch extension runtime state (called on mount and periodic refresh). */
  fetchStatus?: (language: string) => Promise<StudioUiExtensionStatusSnapshot | null>;
  /** Build a RightPaneTab descriptor for one of this extension's `rightPanePluginIds`. */
  createRightPaneTab?: (pluginId: string, language: string) => RightPaneTab | null;
  /** Optional icon token for RightPaneHost tab strip & quick panels. */
  getRightPaneIcon?: (pluginId: string) => StudioUiExtensionIconName | null;
  /** Render a custom RightPaneTab owned by this extension. */
  renderRightPaneTab?: (ctx: StudioUiExtensionRenderTabContext) => React.ReactNode | null;
  /** Render a full-screen stage when one of `railItems` is active. */
  renderRailStage?: (ctx: StudioUiExtensionRenderStageContext) => React.ReactNode | null;
}
