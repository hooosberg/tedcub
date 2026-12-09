#!/usr/bin/env swift
// Generates a clean 660x420@2x (1320x840) macOS DMG installer background image
// and optionally stamps an .icns custom icon onto a target file (.dmg or folder).
// Zero third-party dependencies — uses native macOS AppKit & CoreGraphics.

import AppKit
import CoreGraphics
import Foundation

func generateDmgBackground(outPath: String) throws {
    let logicalW: CGFloat = 660
    let logicalH: CGFloat = 420
    let scale: CGFloat = 2.0
    let pxW = Int(logicalW * scale)
    let pxH = Int(logicalH * scale)

    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil,
        pixelsWide: pxW,
        pixelsHigh: pxH,
        bitsPerSample: 8,
        samplesPerPixel: 4,
        hasAlpha: true,
        isPlanar: false,
        colorSpaceName: .deviceRGB,
        bytesPerRow: 0,
        bitsPerPixel: 0
    ) else {
        throw NSError(domain: "TedcubDmgBg", code: 1, userInfo: [NSLocalizedDescriptionKey: "Failed to allocate bitmap"])
    }
    rep.size = NSSize(width: logicalW, height: logicalH)

    NSGraphicsContext.saveGraphicsState()
    guard let ctx = NSGraphicsContext(bitmapImageRep: rep) else {
        throw NSError(domain: "TedcubDmgBg", code: 2, userInfo: [NSLocalizedDescriptionKey: "Failed to create graphics context"])
    }
    NSGraphicsContext.current = ctx
    let cg = ctx.cgContext

    // 1. Soft modern light gradient backdrop (Apple-native subtle frost)
    let colorSpace = CGColorSpaceCreateDeviceRGB()
    let bgColors = [
        NSColor(calibratedRed: 0.975, green: 0.982, blue: 0.994, alpha: 1.0).cgColor,
        NSColor(calibratedRed: 0.945, green: 0.958, blue: 0.978, alpha: 1.0).cgColor,
    ] as CFArray
    if let grad = CGGradient(colorsSpace: colorSpace, colors: bgColors, locations: [0.0, 1.0]) {
        cg.drawLinearGradient(
            grad,
            start: CGPoint(x: 0, y: logicalH),
            end: CGPoint(x: logicalW, y: 0),
            options: []
        )
    }

    // Subtle radial top accent glow
    let glowColors = [
        NSColor(calibratedRed: 0.25, green: 0.48, blue: 0.95, alpha: 0.065).cgColor,
        NSColor(calibratedRed: 0.25, green: 0.48, blue: 0.95, alpha: 0.0).cgColor,
    ] as CFArray
    if let glow = CGGradient(colorsSpace: colorSpace, colors: glowColors, locations: [0.0, 1.0]) {
        cg.drawRadialGradient(
            glow,
            startCenter: CGPoint(x: logicalW * 0.5, y: logicalH * 0.92),
            startRadius: 0,
            endCenter: CGPoint(x: logicalW * 0.5, y: logicalH * 0.92),
            endRadius: 340,
            options: [.drawsBeforeStartLocation, .drawsAfterEndLocation]
        )
    }

    // 2. Two crisp frosted glass drop-zones (aligned to icon coordinates {175, 225} and {485, 225} in Finder top-left space)
    // Note: AppKit y=0 is bottom, so Finder y=225 => AppKit y = 420 - 225 = 195
    let cardW: CGFloat = 176
    let cardH: CGFloat = 186
    let cardY: CGFloat = 104
    let leftCard = NSRect(x: 175 - cardW / 2, y: cardY, width: cardW, height: cardH)
    let rightCard = NSRect(x: 485 - cardW / 2, y: cardY, width: cardW, height: cardH)

    for (idx, rect) in [leftCard, rightCard].enumerated() {
        let path = NSBezierPath(roundedRect: rect, xRadius: 24, yRadius: 24)
        NSColor(calibratedWhite: 1.0, alpha: idx == 0 ? 0.78 : 0.62).setFill()
        path.fill()

        if idx == 1 {
            // Subtle dashed target border on Applications drop zone
            NSColor(calibratedRed: 0.58, green: 0.64, blue: 0.74, alpha: 0.55).setStroke()
            path.lineWidth = 1.5
            let dash: [CGFloat] = [5, 5]
            path.setLineDash(dash, count: 2, phase: 0)
            path.stroke()
        } else {
            NSColor(calibratedRed: 0.82, green: 0.86, blue: 0.92, alpha: 0.9).setStroke()
            path.lineWidth = 1.0
            path.stroke()
        }
    }

    // 3. Modern crisp transfer arrow between the two zones
    let arrowCenterY: CGFloat = cardY + cardH * 0.54
    let arrowStartX: CGFloat = 294
    let arrowEndX: CGFloat = 366
    let arrowPath = NSBezierPath()
    arrowPath.move(to: NSPoint(x: arrowStartX, y: arrowCenterY))
    arrowPath.line(to: NSPoint(x: arrowEndX, y: arrowCenterY))
    arrowPath.lineWidth = 3.0
    arrowPath.lineCapStyle = .round
    NSColor(calibratedRed: 0.14, green: 0.20, blue: 0.30, alpha: 0.72).setStroke()
    arrowPath.stroke()

    let headPath = NSBezierPath()
    headPath.move(to: NSPoint(x: arrowEndX - 11, y: arrowCenterY + 10))
    headPath.line(to: NSPoint(x: arrowEndX + 1, y: arrowCenterY))
    headPath.line(to: NSPoint(x: arrowEndX - 11, y: arrowCenterY - 10))
    headPath.lineWidth = 3.0
    headPath.lineCapStyle = .round
    headPath.lineJoinStyle = .round
    headPath.stroke()

    // 4. Typography (English primary + clean Chinese subtitle)
    let centerPara = NSMutableParagraphStyle()
    centerPara.alignment = .center

    let titleAttr: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: 22, weight: .bold),
        .foregroundColor: NSColor(calibratedRed: 0.08, green: 0.12, blue: 0.18, alpha: 1.0),
        .paragraphStyle: centerPara,
    ]
    NSString(string: "Install Tedcub").draw(
        in: NSRect(x: 40, y: logicalH - 64, width: logicalW - 80, height: 32),
        withAttributes: titleAttr
    )

    let subAttr: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: 12.5, weight: .medium),
        .foregroundColor: NSColor(calibratedRed: 0.38, green: 0.45, blue: 0.55, alpha: 1.0),
        .paragraphStyle: centerPara,
    ]
    NSString(string: "Drag Tedcub into Applications to install").draw(
        in: NSRect(x: 40, y: logicalH - 92, width: logicalW - 80, height: 22),
        withAttributes: subAttr
    )

    let footerAttr: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: 11, weight: .regular),
        .foregroundColor: NSColor(calibratedRed: 0.52, green: 0.58, blue: 0.67, alpha: 1.0),
        .paragraphStyle: centerPara,
    ]
    NSString(string: "Local-First AI Chat OS  ·  MIT Open Source  ·  github.com/hooosberg/tedcub").draw(
        in: NSRect(x: 40, y: 28, width: logicalW - 80, height: 20),
        withAttributes: footerAttr
    )

    NSGraphicsContext.restoreGraphicsState()

    guard let pngData = rep.representation(using: .png, properties: [:]) else {
        throw NSError(domain: "TedcubDmgBg", code: 3, userInfo: [NSLocalizedDescriptionKey: "Failed to encode PNG"])
    }
    try pngData.write(to: URL(fileURLWithPath: outPath))
}

func stampCustomIcon(icnsPath: String, targetPath: String) throws {
    guard let image = NSImage(contentsOfFile: icnsPath) else {
        throw NSError(domain: "TedcubDmgBg", code: 4, userInfo: [NSLocalizedDescriptionKey: "Cannot load icon: \(icnsPath)"])
    }
    let ok = NSWorkspace.shared.setIcon(image, forFile: targetPath, options: [])
    if !ok {
        throw NSError(domain: "TedcubDmgBg", code: 5, userInfo: [NSLocalizedDescriptionKey: "NSWorkspace.setIcon failed for \(targetPath)"])
    }
}

let args = CommandLine.arguments
if args.count == 3 && args[1] == "--bg" {
    try generateDmgBackground(outPath: args[2])
} else if args.count == 4 && args[1] == "--stamp-icon" {
    try stampCustomIcon(icnsPath: args[2], targetPath: args[3])
} else {
    fputs("Usage:\n  generate-dmg-bg.swift --bg <out.png>\n  generate-dmg-bg.swift --stamp-icon <AppIcon.icns> <targetFile>\n", stderr)
    exit(1)
}
