import type { StudioUiExtension } from "./types";

/**
 * Default mainline Tedcub UI extension registry (empty).
 * Downstream studios (e.g. Tedcub Robot) mount their UI extensions by replacing only this
 * single file during core sync, keeping App.tsx / ActivityRail.tsx / RightPaneHost.tsx untouched.
 */
export const STUDIO_UI_EXTENSIONS: StudioUiExtension[] = [];

export function getStudioExtensionRailIds(): string[] {
  const ids: string[] = [];
  for (const ext of STUDIO_UI_EXTENSIONS) {
    for (const item of ext.railItems || []) {
      ids.push(item.id);
    }
  }
  return ids;
}
