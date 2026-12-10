import AppKit
import Foundation

// Usage: stage_backdrop <image_path_or_hex:#RRGGBB> [window_level=2]
let args = CommandLine.arguments
guard args.count >= 2 else {
    fputs("Usage: stage_backdrop <image_path|#RRGGBB> [level=2]\n", stderr)
    exit(2)
}

func parseHexColor(_ hex: String) -> NSColor? {
    var clean = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if clean.hasPrefix("#") { clean.removeFirst() }
    guard clean.count == 6, let val = UInt64(clean, radix: 16) else { return nil }
    let r = CGFloat((val >> 16) & 0xFF) / 255.0
    let g = CGFloat((val >> 8) & 0xFF) / 255.0
    let b = CGFloat(val & 0xFF) / 255.0
    return NSColor(srgbRed: r, green: g, blue: b, alpha: 1.0)
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)

let screen = NSScreen.main ?? NSScreen.screens[0]
let w = NSWindow(
    contentRect: screen.frame,
    styleMask: [.borderless],
    backing: .buffered,
    defer: false
)

let source = args[1]
if let color = parseHexColor(source) {
    let view = NSView(frame: NSRect(origin: .zero, size: screen.frame.size))
    view.wantsLayer = true
    view.layer?.backgroundColor = color.cgColor
    w.contentView = view
    w.backgroundColor = color
} else {
    let view = NSImageView(frame: NSRect(origin: .zero, size: screen.frame.size))
    guard let img = NSImage(contentsOfFile: source) else {
        fputs("Failed to load backdrop image: \(source)\n", stderr)
        exit(3)
    }
    view.image = img
    view.imageScaling = .scaleAxesIndependently
    w.contentView = view
    w.backgroundColor = .black
}

let levelVal = args.count > 2 ? (Int(args[2]) ?? 2) : 2
w.level = NSWindow.Level(rawValue: levelVal)
w.ignoresMouseEvents = true
w.hasShadow = false
w.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
w.orderFrontRegardless()
app.run()
