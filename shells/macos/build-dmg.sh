#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROTOTYPE_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
OUT_DIR="${PROTOTYPE_DIR}/dist/macos"
APP_BUNDLE="${OUT_DIR}/Tedcub.app"
DMG_PATH="${OUT_DIR}/Tedcub-macOS.dmg"
RW_DMG_PATH="${OUT_DIR}/Tedcub-macOS-rw.dmg"
STAGE_DIR="$(mktemp -d)"
MOUNT_POINT="/Volumes/Tedcub"
VOL_NAME="Tedcub"

cleanup() {
  if [[ -d "${MOUNT_POINT}" ]]; then
    hdiutil detach "${MOUNT_POINT}" -quiet -force >/dev/null 2>&1 || true
  fi
  rm -rf "${STAGE_DIR}" "${RW_DMG_PATH}"
}
trap cleanup EXIT

if [[ "${TEDCUB_SKIP_APP_BUILD:-0}" != "1" ]]; then
  echo "[Tedcub DMG] 1/5 Building Layer 1 web-chat production bundle..."
  npm --prefix "${PROTOTYPE_DIR}" run build:web

  echo "[Tedcub DMG] 2/5 Building standalone sanitized native macOS Tedcub.app..."
  TEDCUB_EMBED_SERVER=1 TEDCUB_STRIP_LOCAL_PATH=1 TEDCUB_SKIP_WEB_BUILD=1 bash "${SCRIPT_DIR}/build-app.sh"
else
  echo "[Tedcub DMG] 1-2/5 Reusing freshly built standalone Tedcub.app..."
fi

echo "[Tedcub DMG] 3/5 Preparing branded installer stage (background + volume icon)..."
cp -R "${APP_BUNDLE}" "${STAGE_DIR}/Tedcub.app"
ln -s /Applications "${STAGE_DIR}/Applications"

mkdir -p "${STAGE_DIR}/.background"
BG_PNG="${STAGE_DIR}/.background/dmg-bg.png"
swift "${SCRIPT_DIR}/generate-dmg-bg.swift" --bg "${BG_PNG}"

ICON_SRC="${APP_BUNDLE}/Contents/Resources/AppIcon.icns"
VOL_ICON_ICNS="$(dirname "${STAGE_DIR}")/TedcubVolumeIcon.icns"
VOL_ICONSET_DIR="$(dirname "${STAGE_DIR}")/TedcubVolIcon.iconset"
rm -rf "${VOL_ICONSET_DIR}" "${VOL_ICON_ICNS}"
if [[ -f "${ICON_SRC}" && -f "${SCRIPT_DIR}/generate-vol-icon.swift" ]]; then
  mkdir -p "${VOL_ICONSET_DIR}"
  swift "${SCRIPT_DIR}/generate-vol-icon.swift" "${ICON_SRC}" "${VOL_ICONSET_DIR}"
  iconutil -c icns "${VOL_ICONSET_DIR}" -o "${VOL_ICON_ICNS}"
  rm -rf "${VOL_ICONSET_DIR}"
fi

echo "[Tedcub DMG] 4/5 Creating styled Finder installer window & compressing UDZO DMG..."
rm -f "${DMG_PATH}" "${RW_DMG_PATH}"
if [[ -d "${MOUNT_POINT}" ]]; then
  hdiutil detach "${MOUNT_POINT}" -quiet -force >/dev/null 2>&1 || true
fi

# Create generous read-write image first so Finder can write .DS_Store layout & custom volume icon flag
hdiutil create \
  -volname "${VOL_NAME}" \
  -srcfolder "${STAGE_DIR}" \
  -ov \
  -format UDRW \
  "${RW_DMG_PATH}" >/dev/null

ATTACH_OUT="$(hdiutil attach -readwrite -noverify -noautoopen "${RW_DMG_PATH}")"
DEVICE="$(echo "${ATTACH_OUT}" | awk '/Apple_HFS|Apple_APFS/ {print $1; exit}')"
MOUNT_POINT="$(echo "${ATTACH_OUT}" | awk -F '\t' '/\/Volumes\// {print $NF; exit}')"

if [[ -n "${MOUNT_POINT}" && -d "${MOUNT_POINT}" ]]; then
  # Wait briefly for Finder to register the freshly mounted volume, then apply layout via POSIX alias
  sleep 1
  osascript <<EOF
tell application "Finder"
  set dmgFolder to (POSIX file "${MOUNT_POINT}" as alias)
  open dmgFolder
  delay 0.8
  set win to container window of dmgFolder
  set current view of win to icon view
  set toolbar visible of win to false
  set statusbar visible of win to false
  set the bounds of win to {220, 140, 880, 560}
  set viewOptions to the icon view options of win
  set arrangement of viewOptions to not arranged
  set icon size of viewOptions to 128
  set text size of viewOptions to 13
  set background picture of viewOptions to (POSIX file "${MOUNT_POINT}/.background/dmg-bg.png" as alias)
  set position of item "Tedcub.app" of win to {175, 212}
  set position of item "Applications" of win to {485, 212}
  update dmgFolder without registering applications
  delay 0.8
  close win
end tell
EOF

  # Apply Apple-native silver installer disk volume icon AFTER Finder writes .DS_Store so CustomIcon flag is preserved
  if [[ -f "${VOL_ICON_ICNS}" ]]; then
    cp "${VOL_ICON_ICNS}" "${MOUNT_POINT}/.VolumeIcon.icns"
    if command -v SetFile >/dev/null 2>&1; then
      SetFile -a C "${MOUNT_POINT}" || true
      SetFile -a V "${MOUNT_POINT}/.VolumeIcon.icns" || true
    fi
  fi

  sync
  hdiutil detach "${DEVICE:-${MOUNT_POINT}}" -quiet || hdiutil detach "${MOUNT_POINT}" -quiet -force
fi

hdiutil convert "${RW_DMG_PATH}" -format UDZO -imagekey zlib-level=9 -o "${DMG_PATH}" >/dev/null

echo "[Tedcub DMG] 5/5 Stamping silver installer disk icon onto Tedcub-macOS.dmg..."
if [[ -f "${VOL_ICON_ICNS}" ]]; then
  swift "${SCRIPT_DIR}/generate-dmg-bg.swift" --stamp-icon "${VOL_ICON_ICNS}" "${DMG_PATH}" || true
  rm -f "${VOL_ICON_ICNS}"
fi

echo "[Tedcub DMG] Packaged successfully: ${DMG_PATH}"
ls -lh "${DMG_PATH}"
