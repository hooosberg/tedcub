# Hooosberg SwiftUI/AppKit `#if DEBUG` Demo Hook Reference

Copy this ~45-line pattern into any macOS SwiftUI/AppKit app (`AppDelegate.swift` / `DevFlags.swift`) so `app-screenshot-studio` can launch deterministically into any language, pane, or frozen HUD state with **zero vision-token clicks** and **zero leakage of real user data**.

```swift
#if DEBUG || DEVTOOLS
enum DemoLaunchArgs {
    static let args = CommandLine.arguments

    static func value(_ flag: String) -> String? {
        guard let i = args.firstIndex(of: flag), i + 1 < args.count else { return nil }
        return args[i + 1]
    }

    static func has(_ flag: String) -> Bool {
        args.contains(flag)
    }

    /// Call at the start of `applicationDidFinishLaunching` BEFORE opening normal windows.
    /// IMPORTANT: Never persist demo overrides into the user's real UserDefaults.
    @MainActor
    static func applyIfPresent() -> Bool {
        guard has("--demo-mode") || value("--demo-lang") != nil || value("--demo-pane") != nil || value("--demo-hud") != nil else {
            return false
        }
        // 1. In-memory language override (does NOT overwrite user's persisted language setting)
        if let lang = value("--demo-lang") {
            Loc.loadDebugLanguage(code: lang, langDirectory: Bundle.main.resourceURL!.appendingPathComponent("lang"))
        }
        // 2. Desensitized sample data preset (never touch user's personal corpus/notes)
        if let fixture = value("--demo-fixture") {
            DemoFixtureLoader.loadInMemory(preset: fixture)
        }
        // 3. Open target pane or freeze floating HUD / waveform
        if let pane = value("--demo-pane") {
            SettingsWindow.show(paneName: pane)
        }
        if let hudState = value("--demo-hud") {
            let text = value("--demo-hud-text") ?? ""
            let meter = Double(value("--demo-meter") ?? "0.68") ?? 0.68
            OverlayHUDController.shared.showDemo(state: hudState, text: text, meterLevel: meter)
        }
        return true
    }
}
#endif
```

### Checklist for Engineers
1. Guard **100%** of demo switches inside `#if DEBUG || DEVTOOLS` so Release / Direct / App Store builds strip them completely.
2. **Do not mutate real `UserDefaults` or user files** during `--demo-*` runs.
3. **Window Level above Stage Backdrop**: `stage_backdrop` sits at `level = 2` (to hide all unrelated user desktop windows) and `stage_scenewin` at `level = 3`. In demo mode, raise target app main/settings windows to `win.level = NSWindow.Level(rawValue: 5)` so they float cleanly above the backdrop/scene while staying below `.statusBar` (`25`) floating HUDs.
4. For floating Liquid Glass HUDs, provide a deterministic `--demo-hud` + `--demo-hud-text` + `--demo-meter` so `stage_capture.sh` captures real macOS 26 refraction over `stage_scenewin`.
