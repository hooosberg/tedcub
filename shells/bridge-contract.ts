/**
 * Layer 4 · Cross-Platform OS Shell Bridge Contract.
 * Every OS shell (shells/macos today, shells/windows in the future) injects an object
 * conforming to this minimal 5-method contract into the WebView as `window.TedcubNativeShell`.
 * When running inside a regular web browser, Layer 1 gracefully falls back with zero errors.
 */

export type OsPrivacyPane =
  | "full_disk_access"
  | "files_and_folders"
  | "accessibility"
  | "automation";

export interface OsPermissionCheckItem {
  id: string;
  label: string;
  status: "granted" | "denied" | "unknown";
  detail: string;
  privacyPane?: OsPrivacyPane;
}

export interface OsShellInfo {
  platform: "macos" | "windows" | "linux" | "web";
  isNativeDesktop: boolean;
  appVersion: string;
  appBuild?: string;
  bundleId?: string;
  appPath?: string;
  isInApplications?: boolean;
  installedInApplications?: boolean;
}

export interface FullDiskAccessGuideResult {
  openedSettings: boolean;
  revealedApp: boolean;
  appPath: string;
}

export interface InstallToApplicationsResult {
  ok: boolean;
  alreadyInstalled?: boolean;
  targetPath: string;
  relaunched: boolean;
  error?: string;
}

export type OsAppearanceMode = "system" | "light" | "dark";
export type OsResolvedAppearance = "light" | "dark";

export interface NativeSoundPlayPayload {
  soundId: string;
  url: string;
  volume: number;
  isPreview?: boolean;
}

export interface DesktopShellBridge {
  getShellInfo(): Promise<OsShellInfo>;
  pickDirectory(prompt?: string): Promise<string | null>;
  checkOsPermissions(): Promise<OsPermissionCheckItem[]>;
  requestFolderPermissions(): Promise<OsPermissionCheckItem[]>;
  openPermissionAssistant(pane?: OsPrivacyPane): Promise<FullDiskAccessGuideResult>;
  guideFullDiskAccess(): Promise<FullDiskAccessGuideResult>;
  installToApplications(relaunch?: boolean): Promise<InstallToApplicationsResult>;
  openSystemPrivacy(pane: OsPrivacyPane): Promise<boolean>;
  revealInFileManager(targetPath: string): Promise<boolean>;
  revealAppBundle(): Promise<boolean>;
  getSystemAppearance?(): Promise<OsResolvedAppearance>;
  setAppearance?(mode: OsAppearanceMode): Promise<OsResolvedAppearance>;
  restartCore?(): Promise<boolean>;
  playNotificationSound?(payload: NativeSoundPlayPayload): Promise<boolean>;
}
