import AppKit
import CoreGraphics
import Foundation

// Usage: stage_winlist [owner_substring]
// Outputs: wid<TAB>owner<TAB>title<TAB>layer=N<TAB>x,y wxh<TAB>scale=S<TAB>pid=P
let ownerFilter = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : ""
let scale = NSScreen.main?.backingScaleFactor ?? 2.0
let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []

for w in list {
    let name = w[kCGWindowOwnerName as String] as? String ?? ""
    if !ownerFilter.isEmpty && !name.localizedCaseInsensitiveContains(ownerFilter) { continue }
    let wid = w[kCGWindowNumber as String] as? Int ?? 0
    let pid = w[kCGWindowOwnerPID as String] as? Int ?? 0
    let title = (w[kCGWindowName as String] as? String ?? "").replacingOccurrences(of: "\t", with: " ")
    let layer = w[kCGWindowLayer as String] as? Int ?? 0
    let b = w[kCGWindowBounds as String] as? [String: Double] ?? [:]
    let x = Int((b["X"] ?? 0).rounded())
    let y = Int((b["Y"] ?? 0).rounded())
    let width = Int((b["Width"] ?? 0).rounded())
    let height = Int((b["Height"] ?? 0).rounded())
    print("\(wid)\t\(name)\t\(title)\tlayer=\(layer)\t\(x),\(y) \(width)x\(height)\tscale=\(scale)\tpid=\(pid)")
}
