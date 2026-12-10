import AppKit
import Foundation
import WebKit

// Usage: stage_scenewin <html_path_or_file_url_with_query> <x> <y_from_top> <w> <h> <title> [light|dark] [level=3]
let args = CommandLine.arguments
guard args.count >= 7 else {
    fputs("Usage: stage_scenewin <html_path_or_url> <x> <y_top> <w> <h> <title> [light|dark] [level=3]\n", stderr)
    exit(2)
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)

let screen = NSScreen.main ?? NSScreen.screens[0]
let screenH = screen.frame.height
let x = Double(args[2]) ?? 140
let yTop = Double(args[3]) ?? 110
let w = Double(args[4]) ?? 1080
let h = Double(args[5]) ?? 680
let title = args[6]
let appearanceArg = args.count > 7 ? args[7].lowercased() : "light"
let levelVal = args.count > 8 ? (Int(args[8]) ?? 3) : 3

let win = NSWindow(
    contentRect: NSRect(x: x, y: screenH - yTop - h, width: w, height: h),
    styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
    backing: .buffered,
    defer: false
)
win.title = title
win.appearance = NSAppearance(named: appearanceArg == "dark" ? .darkAqua : .aqua)
win.level = NSWindow.Level(rawValue: levelVal)
win.titlebarAppearsTransparent = true
win.titleVisibility = title.trimmingCharacters(in: .whitespaces).isEmpty ? .hidden : .visible
win.isMovableByWindowBackground = false

let web = WKWebView(frame: win.contentView!.bounds)
web.autoresizingMask = [.width, .height]
web.setValue(false, forKey: "drawsBackground")

let rawTarget = args[1]
if rawTarget.hasPrefix("http://") || rawTarget.hasPrefix("https://") {
    if let url = URL(string: rawTarget) {
        web.load(URLRequest(url: url))
    }
} else {
    // Support local path with optional ?query=string
    let parts = rawTarget.split(separator: "?", maxSplits: 1, omittingEmptySubsequences: false)
    let filePath = String(parts[0])
    let baseURL = URL(fileURLWithPath: filePath)
    if parts.count == 2, var comps = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) {
        comps.query = String(parts[1])
        if let finalURL = comps.url {
            web.loadFileURL(finalURL, allowingReadAccessTo: baseURL.deletingLastPathComponent())
        }
    } else {
        web.loadFileURL(baseURL, allowingReadAccessTo: baseURL.deletingLastPathComponent())
    }
}

win.contentView!.addSubview(web)
win.orderFrontRegardless()
app.run()
