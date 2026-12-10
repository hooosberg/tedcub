---
name: app-screenshot-studio
description: Capture 1:1 authentic, controllable macOS app screenshots, transparent floating UI components (including real macOS 26 Liquid Glass refraction), and cursor-driven step-by-step software tutorial screenshots or videos with minimal AI vision tokens. Combines deterministic launch/AX control (cua-driver or #if DEBUG --demo-* flags) with a clean Apple-wallpaper desktop stage and controllable native WKWebView context windows. Use for app directories, App Store Connect, software tutorials, HyperFrames promo videos, websites, and course visuals.
---

# App Screenshot Studio (1:1 真机可控截图 & 教程工坊)

Capture **100% real app UI** (zero fake HTML app mockups) inside a **100% controllable, zero-PII desktop stage**, while cutting AI vision token usage by ~85–95%. Supports both **single-state hero screenshots** and **interactive "point-and-click" software tutorials** for your own apps or any installed third-party macOS app.

## Core Workflow (3-Layer Architecture)

1. **Never fake your own product UI in HTML**: Your product window, menus, fonts, and macOS 26 Liquid Glass (`glassEffect` / `NSVisualEffectView`) must be rendered by the real native binary.
2. **Stage the desktop & background context**:
   - `stage_backdrop` lays down a clean Apple wallpaper (`/System/Library/Desktop Pictures/Sonoma.heic`, etc.) or solid studio color (`ignoresMouseEvents = true`).
   - `stage_scenewin` opens a real native `NSWindow` (authentic macOS traffic lights + window shadow) hosting a controllable, zero-PII HTML context window (e.g., `templates/scene_ide_vibecoding.html?lang=en` or `templates/scene_abstract_blocks.html`).
   - **Own `--demo-*` apps vs. Installed Third-Party Apps**: For your own `#if DEBUG` apps raising windows to `level=5`, `stage_backdrop` sits at `level=2` to cover all background windows. For **already-installed third-party apps** (e.g., WorkBuddy, Cursor, Safari at `level=0`), pass `--third-party` (plus optional `--hide-others`) so `stage_backdrop` sits at `level=-1` (above desktop icons, cleanly below the target app window!).
3. **Control your app with 0 vision-loop tokens**:
   - **Track B (Best — Deterministic `#if DEBUG` / `#if DEVTOOLS` flags)**: Launch the dev build straight into the exact language, tab, fixture data, and frozen HUD/waveform state (`--demo-lang en --demo-pane corpus --demo-hud listening --demo-hud-text "..."`). See `templates/demo_hook_swift.md`.
   - **Track A (Zero-code fallback via `cua-driver`)**: For static windows/tabs or third-party installed apps without `--demo-*` hooks, NEVER blindly screenshot-and-click in a loop. Use `cua-driver` `get_window_state({pid, window_id, query})` (~2 KB text accessibility tree) → `run_steps` with `element_token` to switch tabs, then capture once.
4. **Capture & Tutorial Modes**:
   - **Static Hero + Liquid Glass**: Full-screen `screencapture -x` preserves **authentic macOS Liquid Glass refraction**; `stage_clean.py clean` cleans the menu bar, outputs `1600×1000` delivery assets, extracts transparent capsules (`pill_*.png`), and builds `contact_sheet.png` + `preview.html`.
   - **Static Tutorial Annotation (`stage_clean.py annotate`)**: Overlay a crisp Retina-scaled macOS pointer cursor, click ripple rings, target highlight rectangle, numbered step badge (`1`, `2`, `3`…), and caption pill onto any screenshot.
   - **Interactive Cursor Walkthrough (`stage_tutorial.py`)**: Drive any installed macOS app via `cua-driver` animated cursor (`signature_arc` + trail + click ripple) across declarative `steps.json` (`query` AX lookup or coordinates), producing **both** step-by-step annotated tutorial PNGs (`step-NN-annotated.png` + `tutorial_contact_sheet.png`) **and** an optional zoomed tutorial MP4 (`tutorial.mp4` via `cua-driver recording render`).

## Quick Commands

Set `SKILL_DIR` to the directory containing this `SKILL.md` (for example `~/.agents/skills/app-screenshot-studio` or Tedcub's bundled `skills/app-screenshot-studio`).

### 1. Build a clean Apple wallpaper backdrop (once per style)

```bash
python3 "$SKILL_DIR/scripts/stage_wallpaper.py" \
  --name "Sonoma" --width 2880 --height 1800 --crop-top 0.35 --flip \
  --out "/tmp/stage_wp_sonoma_flip.jpg"
```

### 2. Single staged capture (own `--demo-*` app or `--third-party` installed app)

```bash
# Installed third-party app (e.g. WorkBuddy, Safari) at normal window level=0
bash "$SKILL_DIR/scripts/stage_capture.sh" \
  --app "/Applications/WorkBuddy.app" \
  --owner "WorkBuddy" \
  --third-party --hide-others \
  --wallpaper "/tmp/stage_wp_sonoma_flip.jpg" \
  --out "/tmp/workbuddy_stage/shot1" \
  --wait 3.5
```

Pass `--demo-*` launch arguments after `--` for your own debug builds:

```bash
bash "$SKILL_DIR/scripts/stage_capture.sh" \
  --app "./build/MyApp-Dev.app" \
  --owner "MyApp" \
  --wallpaper "/tmp/stage_wp_sonoma_flip.jpg" \
  --scene "$SKILL_DIR/templates/scene_ide_vibecoding.html?lang=en" \
  --out "/tmp/myapp_stage/hud_en" \
  -- --demo-lang en --demo-hud listening --demo-hud-text "Refactor auth middleware to support passkeys" --demo-meter 0.72
```

### 3. Interactive "Point-and-Click" Tutorial (Static Annotated Cards + Cursor Video)

Prepare `steps.json` (see `templates/tutorial_steps.example.json`), then run:

```bash
python3 "$SKILL_DIR/scripts/stage_tutorial.py" \
  --app "/Applications/WorkBuddy.app" \
  --owner "WorkBuddy" \
  --third-party --hide-others \
  --backdrop "/tmp/stage_wp_sonoma_flip.jpg" \
  --steps "/tmp/steps.json" \
  --out-dir "/tmp/workbuddy_tutorial" \
  --mode both \
  --fast-forward
```

Or annotate an existing screenshot directly with cursor + ripple + step callout:

```bash
python3 "$SKILL_DIR/scripts/stage_clean.py" annotate \
  --image "/tmp/workbuddy_stage/shot1-scene.png" \
  --out "/tmp/workbuddy_stage/shot1-step1.png" \
  --step "rect=420,180,140,36:1:点击模型设置"
```

### 4. Generate a single-image contact sheet for low-token verification

```bash
python3 "$SKILL_DIR/scripts/stage_clean.py" contact-sheet \
  --input-dir "/tmp/myapp_stage" \
  --out-image "/tmp/myapp_stage/contact_sheet.png" \
  --out-html "/tmp/myapp_stage/preview.html"
```

Inspect **only `contact_sheet.png`** (1 image read) instead of opening every full-res PNG individually.

## Safety & Authenticity Rules

- **Never** capture the user's real desktop, real code files, or real personal chat/dictation history in public screenshots.
- **Never** fake Liquid Glass with single-window `screencapture -l` over empty space; always capture over `stage_backdrop` (+ optional `stage_scenewin`).
- **Always** guard `--demo-*` flags inside `#if DEBUG` or `#if DEVTOOLS` so Release / MAS / Direct builds carry zero debug code, and skip Keychain/disk writes in `--demo-mode`.
- **Window Stacking**: For `--demo-*` apps (`level=5`), `stage_backdrop` sits at `level=2` and `stage_scenewin` at `level=3`. For third-party installed apps (`level=0`), pass `--third-party` so `stage_backdrop` sits at `level=-1` cleanly below the target app.
- **TCC Fallback**: `stage_capture.sh` and `stage_tutorial.py` automatically fall back to `cua-driver` `get_desktop_state` (`max_image_dimension:0, screenshot_out_file`) if the calling shell lacks macOS Screen Recording TCC permission.
- **Always** restore the user's previously running app and clean up staged backdrop/scene processes on exit.

### Dependencies & Graceful Degradation

- **Static Staged Capture & Tutorial Cards (Zero External MCP Required)**: `stage_wallpaper.py`, `stage_capture.sh`, and `stage_clean.py` (`clean`, `annotate`, `contact-sheet`) only need macOS `swiftc` + Python 3 (`Pillow`), so any Mac user can generate clean staged hero screenshots and numbered step-by-step annotated tutorial cards out of the box.
- **Interactive Cursor Walkthrough & Video (Optional `cua-driver`)**: `stage_tutorial.py` and `Track A` AX element-token navigation require `cua-driver` installed externally (`which cua-driver`). If `cua-driver` is not installed yet, fall back cleanly to static `stage_capture.sh` + `stage_clean.py annotate`.
