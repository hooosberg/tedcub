#!/usr/bin/env swift
import AppKit
import CoreGraphics
import Foundation

// Generates an Apple-native silver aluminum installer disk volume icon
// with Tedcub's app icon embossed cleanly in the center of the deck.
// Clearly distinguishes the DMG installer disk from the Tedcub.app bundle itself.

guard CommandLine.arguments.count >= 3 else {
    fputs("Usage: generate-vol-icon.swift <AppIcon.icns or PNG> <out.iconset dir> [optional preview.png]\n", stderr)
    exit(1)
}

let appIconPath = CommandLine.arguments[1]
let outIconsetDir = CommandLine.arguments[2]
let previewPath = CommandLine.arguments.count >= 4 ? CommandLine.arguments[3] : nil

guard let appIconNS = NSImage(contentsOfFile: appIconPath) else {
    fputs("Error: failed to read app icon: \(appIconPath)\n", stderr)
    exit(1)
}

// Pick the highest-resolution representation from .icns or .png
var proposedRect = NSRect(x: 0, y: 0, width: 1024, height: 1024)
guard let appIconCG = appIconNS.cgImage(forProposedRect: &proposedRect, context: nil, hints: nil) else {
    fputs("Error: failed to decode CGImage from app icon: \(appIconPath)\n", stderr)
    exit(1)
}

func renderVolumeIcon(pixelSize: Int, outPath: String) {
    let base: CGFloat = 512.0
    let scale = CGFloat(pixelSize) / base
    let colorSpace = CGColorSpaceCreateDeviceRGB()

    guard let ctx = CGContext(
        data: nil,
        width: pixelSize,
        height: pixelSize,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else {
        fputs("Failed to create CGContext\n", stderr)
        exit(1)
    }

    ctx.interpolationQuality = .high
    ctx.setAllowsAntialiasing(true)
    ctx.setShouldAntialias(true)

    // Flip coordinate system: origin top-left on 512x512 logical canvas
    ctx.scaleBy(x: scale, y: scale)
    ctx.translateBy(x: 0, y: base)
    ctx.scaleBy(x: 1, y: -1)

    let nsCtx = NSGraphicsContext(cgContext: ctx, flipped: true)
    NSGraphicsContext.current = nsCtx

    // macOS external installer disk chassis geometry
    let bodyX: CGFloat = 94
    let bodyY: CGFloat = 34
    let bodyW: CGFloat = 324
    let bodyH: CGFloat = 438
    let bodyCorner: CGFloat = 28
    let bodyRect = NSRect(x: bodyX, y: bodyY, width: bodyW, height: bodyH)
    let bodyPath = NSBezierPath(roundedRect: bodyRect, xRadius: bodyCorner, yRadius: bodyCorner)

    // 1. Soft chassis drop shadow
    NSGraphicsContext.saveGraphicsState()
    let dropShadow = NSShadow()
    dropShadow.shadowColor = NSColor(srgbRed: 0.0, green: 0.0, blue: 0.0, alpha: 0.30)
    dropShadow.shadowOffset = NSSize(width: 0, height: -10)
    dropShadow.shadowBlurRadius = 18
    dropShadow.set()
    NSColor(srgbRed: 0.86, green: 0.87, blue: 0.89, alpha: 1.0).setFill()
    bodyPath.fill()
    NSGraphicsContext.restoreGraphicsState()

    // 2. Anodized silver aluminum metallic body
    NSGraphicsContext.saveGraphicsState()
    bodyPath.addClip()

    let horizGrad = NSGradient(colorsAndLocations:
        (NSColor(srgbRed: 0.72, green: 0.73, blue: 0.75, alpha: 1.0), 0.00),
        (NSColor(srgbRed: 0.90, green: 0.91, blue: 0.93, alpha: 1.0), 0.08),
        (NSColor(srgbRed: 0.95, green: 0.96, blue: 0.97, alpha: 1.0), 0.24),
        (NSColor(srgbRed: 0.92, green: 0.93, blue: 0.95, alpha: 1.0), 0.50),
        (NSColor(srgbRed: 0.95, green: 0.96, blue: 0.97, alpha: 1.0), 0.78),
        (NSColor(srgbRed: 0.88, green: 0.89, blue: 0.91, alpha: 1.0), 0.93),
        (NSColor(srgbRed: 0.70, green: 0.71, blue: 0.73, alpha: 1.0), 1.00)
    )!
    horizGrad.draw(in: bodyRect, angle: 0)

    let vertShade = NSGradient(colorsAndLocations:
        (NSColor(white: 1.0, alpha: 0.38), 0.00),
        (NSColor(white: 1.0, alpha: 0.04), 0.14),
        (NSColor(white: 0.0, alpha: 0.00), 0.65),
        (NSColor(white: 0.0, alpha: 0.14), 0.88),
        (NSColor(white: 0.0, alpha: 0.22), 1.00)
    )!
    vertShade.draw(in: bodyRect, angle: 90)

    // Subtle top specular highlight
    let topEdgePath = NSBezierPath()
    topEdgePath.move(to: NSPoint(x: bodyX + 20, y: bodyY + 2.0))
    topEdgePath.line(to: NSPoint(x: bodyX + bodyW - 20, y: bodyY + 2.0))
    NSColor(white: 1.0, alpha: 0.82).setStroke()
    topEdgePath.lineWidth = 2.0
    topEdgePath.stroke()

    // 3. Lower front bevel lip (signature macOS installer disk detail)
    let lipH: CGFloat = 68
    let lipY = bodyY + bodyH - lipH
    let lipRect = NSRect(x: bodyX, y: lipY, width: bodyW, height: lipH)
    let lipPath = NSBezierPath(roundedRect: lipRect, xRadius: bodyCorner, yRadius: bodyCorner)

    let seamShadowRect = NSRect(x: bodyX, y: lipY - 6, width: bodyW, height: 10)
    let seamGrad = NSGradient(
        starting: NSColor(white: 0.0, alpha: 0.0),
        ending: NSColor(white: 0.0, alpha: 0.16)
    )!
    seamGrad.draw(in: seamShadowRect, angle: 90)

    NSGraphicsContext.saveGraphicsState()
    lipPath.addClip()
    let lipBg = NSGradient(colorsAndLocations:
        (NSColor(srgbRed: 0.86, green: 0.87, blue: 0.89, alpha: 1.0), 0.00),
        (NSColor(srgbRed: 0.81, green: 0.82, blue: 0.84, alpha: 1.0), 0.55),
        (NSColor(srgbRed: 0.72, green: 0.73, blue: 0.76, alpha: 1.0), 1.00)
    )!
    lipBg.draw(in: lipRect, angle: 90)

    let lipHoriz = NSGradient(colorsAndLocations:
        (NSColor(white: 0.0, alpha: 0.16), 0.00),
        (NSColor(white: 1.0, alpha: 0.06), 0.12),
        (NSColor(white: 1.0, alpha: 0.12), 0.50),
        (NSColor(white: 1.0, alpha: 0.06), 0.88),
        (NSColor(white: 0.0, alpha: 0.18), 1.00)
    )!
    lipHoriz.draw(in: lipRect, angle: 0)
    NSGraphicsContext.restoreGraphicsState()

    NSColor(white: 1.0, alpha: 0.65).setStroke()
    lipPath.lineWidth = 1.6
    lipPath.stroke()

    // Bottom-right white LED status indicator
    let ledR: CGFloat = 7.5
    let ledCenter = NSPoint(x: bodyX + bodyW - 34, y: lipY + lipH / 2)
    let ledOuter = NSRect(
        x: ledCenter.x - ledR - 1.5,
        y: ledCenter.y - ledR - 1.5,
        width: (ledR + 1.5) * 2,
        height: (ledR + 1.5) * 2
    )
    NSColor(white: 0.42, alpha: 0.40).setFill()
    NSBezierPath(ovalIn: ledOuter).fill()

    let ledRect = NSRect(
        x: ledCenter.x - ledR,
        y: ledCenter.y - ledR,
        width: ledR * 2,
        height: ledR * 2
    )
    let ledGrad = NSGradient(
        starting: NSColor(white: 1.0, alpha: 0.98),
        ending: NSColor(srgbRed: 0.88, green: 0.94, blue: 0.92, alpha: 0.95)
    )!
    ledGrad.draw(in: NSBezierPath(ovalIn: ledRect), relativeCenterPosition: NSPoint(x: -0.2, y: 0.2))

    // 4. Center-embossed Tedcub app badge on the silver disk deck
    // AppIcon.icns already carries macOS ~10% outer margin, so 256pt renders a crisp ~206pt tile
    let badgeSize: CGFloat = 256
    let deckCenterY = bodyY + (bodyH - lipH) * 0.50
    let badgeRect = CGRect(
        x: bodyX + (bodyW - badgeSize) / 2.0,
        y: deckCenterY - badgeSize / 2.0,
        width: badgeSize,
        height: badgeSize
    )

    ctx.saveGState()
    ctx.setShadow(
        offset: CGSize(width: 0, height: -4),
        blur: 10,
        color: CGColor(srgbRed: 0.0, green: 0.0, blue: 0.0, alpha: 0.24)
    )
    ctx.translateBy(x: badgeRect.origin.x, y: badgeRect.origin.y + badgeRect.height)
    ctx.scaleBy(x: 1, y: -1)
    ctx.draw(appIconCG, in: CGRect(x: 0, y: 0, width: badgeRect.width, height: badgeRect.height))
    ctx.restoreGState()

    NSGraphicsContext.restoreGraphicsState()

    // 5. Clean outer chassis stroke
    NSColor(srgbRed: 0.36, green: 0.39, blue: 0.43, alpha: 0.42).setStroke()
    bodyPath.lineWidth = 1.6
    bodyPath.stroke()

    NSGraphicsContext.current = nil
    guard let cgImg = ctx.makeImage() else { exit(1) }
    let rep = NSBitmapImageRep(cgImage: cgImg)
    guard let png = rep.representation(using: .png, properties: [:]) else { exit(1) }
    try! png.write(to: URL(fileURLWithPath: outPath))
}

try? FileManager.default.createDirectory(atPath: outIconsetDir, withIntermediateDirectories: true)

let baseSizes = [16, 32, 128, 256]
let retinaSuffix = "@" + "2x.png"
for s in baseSizes {
    renderVolumeIcon(pixelSize: s, outPath: "\(outIconsetDir)/icon_\(s)x\(s).png")
    renderVolumeIcon(pixelSize: s * 2, outPath: "\(outIconsetDir)/icon_\(s)x\(s)\(retinaSuffix)")
}

if let previewPath = previewPath {
    renderVolumeIcon(pixelSize: 512, outPath: previewPath)
}
