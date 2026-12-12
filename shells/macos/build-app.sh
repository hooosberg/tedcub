#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROTOTYPE_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
OUT_DIR="${PROTOTYPE_DIR}/dist/macos"
APP_BUNDLE="${OUT_DIR}/Tedcub.app"
CONTENTS_DIR="${APP_BUNDLE}/Contents"
MACOS_DIR="${CONTENTS_DIR}/MacOS"
RESOURCES_DIR="${CONTENTS_DIR}/Resources"

mkdir -p "${MACOS_DIR}" "${RESOURCES_DIR}"

ICON_SRC="${SCRIPT_DIR}/Resources/AppIcon.icns"
LOGO_SVG="${PROTOTYPE_DIR}/packages/web-chat/public/tedcub-logo.svg"
if [[ ! -f "${ICON_SRC}" && -f "${LOGO_SVG}" ]]; then
  echo "[Tedcub macOS] Generating native AppIcon.icns from tedcub-logo.svg..."
  python3 "${SCRIPT_DIR}/generate-icon.py" "${LOGO_SVG}" "${ICON_SRC}"
fi
if [[ -f "${ICON_SRC}" ]]; then
  cp "${ICON_SRC}" "${RESOURCES_DIR}/AppIcon.icns"
fi

if [[ "${TEDCUB_SKIP_SERVER_BUILD:-0}" != "1" ]]; then
  echo "[Tedcub macOS] Building precompiled Node core server bundle..."
  npm --prefix "${PROTOTYPE_DIR}" run build:server
fi

echo "[Tedcub macOS] Compiling native Swift WKWebView thin shell..."
swiftc \
  -O \
  -framework Cocoa \
  -framework WebKit \
  -framework Security \
  "${SCRIPT_DIR}/Sources/main.swift" \
  "${SCRIPT_DIR}/Sources/PermissionAssistant.swift" \
  "${SCRIPT_DIR}/Sources/TedcubUpdater.swift" \
  -o "${MACOS_DIR}/Tedcub"

chmod +x "${MACOS_DIR}/Tedcub"

# Stamp current local prototype path and single-source package.json version into generated bundle Info.plist
APP_VERSION="$(node -p "require('${PROTOTYPE_DIR}/package.json').version || '0.0.1'")"
APP_BUILD="$(node -p "require('${PROTOTYPE_DIR}/package.json').tedcubBuild || '001'")"
if [[ "${TEDCUB_STRIP_LOCAL_PATH:-0}" == "1" ]]; then
  sed "s|__PROTOTYPE_PATH__||g" "${SCRIPT_DIR}/Info.plist" > "${CONTENTS_DIR}/Info.plist"
else
  sed "s|__PROTOTYPE_PATH__|${PROTOTYPE_DIR}|g" "${SCRIPT_DIR}/Info.plist" > "${CONTENTS_DIR}/Info.plist"
fi
if [[ -x /usr/libexec/PlistBuddy ]]; then
  /usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString ${APP_VERSION}" "${CONTENTS_DIR}/Info.plist"
  /usr/libexec/PlistBuddy -c "Set :CFBundleVersion ${APP_BUILD}" "${CONTENTS_DIR}/Info.plist"
fi

# Standalone DMG / embedded distribution mode: copy sanitized backend + built web-chat + vendored SOP core
# into Tedcub.app/Contents/Resources/prototype so the app launches cleanly outside the source tree.
EMBED_DIR="${RESOURCES_DIR}/prototype"
if [[ "${TEDCUB_EMBED_SERVER:-0}" == "1" || "${TEDCUB_STRIP_LOCAL_PATH:-0}" == "1" ]]; then
  echo "[Tedcub macOS] Embedding standalone server + web-chat/dist + vendor/sop-md into .app Resources..."
  rm -rf "${EMBED_DIR}"
  mkdir -p "${EMBED_DIR}/packages" "${EMBED_DIR}/vendor"
  cp "${PROTOTYPE_DIR}/package.json" "${EMBED_DIR}/package.json"
  if [[ -f "${PROTOTYPE_DIR}/tsconfig.json" ]]; then
    cp "${PROTOTYPE_DIR}/tsconfig.json" "${EMBED_DIR}/tsconfig.json"
  fi
  # Ensure fresh web-chat production dist before embedding (unless caller just built it)
  if [[ "${TEDCUB_SKIP_WEB_BUILD:-0}" != "1" || ! -d "${PROTOTYPE_DIR}/packages/web-chat/dist" ]]; then
    npm --prefix "${PROTOTYPE_DIR}" run build:web
  fi
  for pkg in sop-kernel harness-auth provider-plugins harness-pi server; do
    rsync -a --exclude 'verify-*.ts' --exclude 'monkey-ablation-runner.ts' --exclude '*.log' --exclude 'node_modules' \
      --exclude '.env' --exclude '.env.*' --exclude '*.db' --exclude '*.db-*' --exclude '*.sqlite*' \
      --exclude 'data' --exclude 'runs' --exclude '.tedcub' \
      "${PROTOTYPE_DIR}/packages/${pkg}/" "${EMBED_DIR}/packages/${pkg}/"
  done
  mkdir -p "${EMBED_DIR}/packages/web-chat"
  rsync -a "${PROTOTYPE_DIR}/packages/web-chat/dist/" "${EMBED_DIR}/packages/web-chat/dist/"
  if [[ -d "${PROTOTYPE_DIR}/vendor/sop-md" ]]; then
    rsync -a --exclude '__pycache__' --exclude '*.pyc' \
      "${PROTOTYPE_DIR}/vendor/sop-md/" "${EMBED_DIR}/vendor/sop-md/"
  fi
  if [[ -d "${PROTOTYPE_DIR}/skills" ]]; then
    rsync -a --exclude '.cache' --exclude '__pycache__' --exclude '*.pyc' --exclude '.DS_Store' \
      "${PROTOTYPE_DIR}/skills/" "${EMBED_DIR}/skills/"
  fi
  # Long-job detach launcher exposed to agents as $TEDCUB_DETACH_SCRIPT
  mkdir -p "${EMBED_DIR}/scripts"
  cp "${PROTOTYPE_DIR}/scripts/detach.mjs" "${EMBED_DIR}/scripts/detach.mjs"
  # Copy runtime node_modules (excluding dev/frontend-only build caches)
  rsync -a --exclude '.cache' "${PROTOTYPE_DIR}/node_modules/" "${EMBED_DIR}/node_modules/"
else
  # Dev build: remove any stale embedded server so Tedcub.app uses the live workspace source tree
  rm -rf "${EMBED_DIR}"
fi

# Dual-track macOS code signing:
# - Public/standalone DMG builds (TEDCUB_SIGN_MODE=developer-id, or embedded builds unless TEDCUB_ADHOC_SIGN=1)
#   use "Developer ID Application" with Hardened Runtime & timestamp so users can open cleanly after Apple notarization.
# - Local dev builds prefer "Apple Development" for stable macOS TCC memory across rebuilds (fallback to ad-hoc).
BUNDLE_ID="com.hooosberg.tedcub"
SIGN_MODE="${TEDCUB_SIGN_MODE:-}"
if [[ -z "${SIGN_MODE}" ]]; then
  if [[ "${TEDCUB_ADHOC_SIGN:-0}" == "1" ]]; then
    SIGN_MODE="adhoc"
  elif [[ "${TEDCUB_EMBED_SERVER:-0}" == "1" || "${TEDCUB_STRIP_LOCAL_PATH:-0}" == "1" ]]; then
    SIGN_MODE="developer-id"
  else
    SIGN_MODE="dev"
  fi
fi

if command -v codesign >/dev/null 2>&1; then
  SIGN_ID="${TEDCUB_SIGN_IDENTITY:-}"
  if [[ "${SIGN_MODE}" == "developer-id" ]]; then
    if [[ -z "${SIGN_ID}" ]]; then
      SIGN_ID="$(security find-identity -v -p codesigning 2>/dev/null | grep "Developer ID Application" | head -n 1 | awk '{print $2}' || true)"
    fi
    if [[ -z "${SIGN_ID}" ]]; then
      echo "[Tedcub macOS] FATAL: TEDCUB_SIGN_MODE=developer-id requested, but no 'Developer ID Application' certificate was found." >&2
      exit 1
    fi
    if [[ -d "${EMBED_DIR}/node_modules" ]]; then
      echo "[Tedcub macOS] Signing embedded Mach-O binaries inside node_modules with Developer ID + Hardened Runtime..."
      while IFS= read -r -d '' bin_file; do
        if file -b "${bin_file}" | grep -q "Mach-O"; then
          codesign --force --timestamp --options runtime --sign "${SIGN_ID}" "${bin_file}"
        fi
      done < <(find "${EMBED_DIR}/node_modules" -type f \( -name "*.node" -o -name "*.dylib" -o -name "*.so" -o -perm +111 \) -print0)
    fi
    echo "[Tedcub macOS] Signing Tedcub.app with Developer ID Application (Hardened Runtime + timestamp)..."
    codesign --force --deep --timestamp --options runtime --identifier "${BUNDLE_ID}" --sign "${SIGN_ID}" "${APP_BUNDLE}"
  elif [[ "${SIGN_MODE}" == "adhoc" ]]; then
    echo "[Tedcub macOS] Signing Tedcub.app with ad-hoc signature (--sign -)..."
    codesign --force --deep --sign - --identifier "${BUNDLE_ID}" "${APP_BUNDLE}"
  else
    if [[ -z "${SIGN_ID}" ]]; then
      SIGN_ID="$(security find-identity -v -p codesigning 2>/dev/null | grep "Apple Development" | head -n 1 | awk '{print $2}' || true)"
    fi
    if [[ -n "${SIGN_ID}" ]]; then
      echo "[Tedcub macOS] Signing with Apple Development identity (stable local TCC identity)..."
      codesign --force --deep --sign "${SIGN_ID}" --identifier "${BUNDLE_ID}" --options runtime "${APP_BUNDLE}"
    else
      echo "[Tedcub macOS] No Apple Development cert found; falling back to ad-hoc signing..."
      codesign --force --deep --sign - --identifier "${BUNDLE_ID}" "${APP_BUNDLE}"
    fi
  fi
  codesign --verify --deep --strict "${APP_BUNDLE}"
fi

# Register freshly built bundle in LaunchServices so Finder/System Settings immediately recognize icon & BundleID
LSREG="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
if [[ -x "${LSREG}" ]]; then
  "${LSREG}" -f "${APP_BUNDLE}" >/dev/null 2>&1 || true
fi

echo "[Tedcub macOS] Built & verified app bundle: ${APP_BUNDLE}"
