import type { RightPaneTab } from "../right-pane-tabs";

export const IOS_SIMULATOR_PLUGIN_ID = "ios-simulator" as const;
export const IOS_SIMULATOR_TAB_ID = "plugin:ios-simulator" as const;

export function createIosSimulatorTab(language: "en" | "zh-CN" = "zh-CN"): RightPaneTab {
  const isEn = language === "en";
  return {
    id: IOS_SIMULATOR_TAB_ID,
    kind: "plugin",
    pluginId: IOS_SIMULATOR_PLUGIN_ID,
    title: isEn ? "iOS Simulator" : "iOS 模拟器",
    subtitle: isEn
      ? "On-demand headless iOS Simulator · Auto-shuts down on close"
      : "外接无头 iOS 模拟器 · 关闭标签自动关机并停服",
    openedAt: Date.now(),
  };
}
