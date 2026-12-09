#!/usr/bin/env python3
"""
Generate macOS AppIcon.icns from packages/web-chat/public/tedcub-logo.svg
using pure Python stdlib (zero third-party deps) + macOS sips & iconutil.
"""

from __future__ import annotations

import os
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zlib


def parse_hex_color(value: str) -> tuple[int, int, int, int]:
    h = value.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if len(h) == 6:
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255
    if len(h) == 8:
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), int(h[6:8], 16)
    return 11, 22, 36, 255


def rasterize_pixel_svg(svg_path: str) -> tuple[int, int, list[list[tuple[int, int, int, int]]]]:
    tree = ET.parse(svg_path)
    root = tree.getroot()
    vb = root.attrib.get("viewBox", "0 0 48 48").split()
    width = int(float(vb[2]))
    height = int(float(vb[3]))

    grid: list[list[tuple[int, int, int, int]]] = [
        [(11, 22, 36, 255) for _ in range(width)] for _ in range(height)
    ]

    rect_pattern = re.compile(r"M(\d+)\s+(\d+)h(\d+)v(\d+)h-\d+z")

    for elem in root:
        tag = elem.tag.split("}")[-1]
        if tag == "rect":
            fill = parse_hex_color(elem.attrib.get("fill", "#0b1624"))
            rx = int(float(elem.attrib.get("x", "0")))
            ry = int(float(elem.attrib.get("y", "0")))
            rw = int(float(elem.attrib.get("width", str(width))))
            rh = int(float(elem.attrib.get("height", str(height))))
            for y in range(max(0, ry), min(height, ry + rh)):
                for x in range(max(0, rx), min(width, rx + rw)):
                    grid[y][x] = fill
        elif tag == "path":
            fill = parse_hex_color(elem.attrib.get("fill", "#ffffff"))
            d = elem.attrib.get("d", "")
            for m in rect_pattern.finditer(d):
                x0, y0, w, h = int(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4))
                for y in range(max(0, y0), min(height, y0 + h)):
                    for x in range(max(0, x0), min(width, x0 + w)):
                        grid[y][x] = fill

    return width, height, grid


def write_png_rgba(path: str, width: int, height: int, raw_rows: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(raw_rows, level=6)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def render_macos_icon_png(svg_path: str, out_png: str, size: int = 1024) -> None:
    gw, gh, grid = rasterize_pixel_svg(svg_path)
    # macOS HIG icon canvas: ~10% outer transparent margin, rounded-squircle inner tile (~824x824)
    margin = int(size * 0.095)
    inner = size - margin * 2
    radius = inner * 0.225
    cx0 = margin + radius
    cy0 = margin + radius
    cx1 = size - margin - radius
    cy1 = size - margin - radius

    bg = (11, 22, 36, 255)
    border_col = (56, 86, 122, 255)

    rows = bytearray()
    for y in range(size):
        rows.append(0)  # PNG filter type 0
        for x in range(size):
            if x < margin or x >= size - margin or y < margin or y >= size - margin:
                rows.extend((0, 0, 0, 0))
                continue

            # Signed distance to rounded rectangle for crisp anti-aliased corners
            dx = 0.0
            if x < cx0:
                dx = cx0 - x
            elif x > cx1:
                dx = x - cx1
            dy = 0.0
            if y < cy0:
                dy = cy0 - y
            elif y > cy1:
                dy = y - cy1

            dist = (dx * dx + dy * dy) ** 0.5 - radius
            if dist > 0.75:
                rows.extend((0, 0, 0, 0))
                continue

            alpha_scale = 1.0
            if dist > -0.75:
                alpha_scale = max(0.0, min(1.0, (0.75 - dist) / 1.5))

            # Subtle inner highlight border
            if -6.0 < dist <= -0.5:
                r, g, b, a = border_col
            else:
                # Map pixel-art 48x48 grid cleanly with slight breathing room inside the dark tile
                pad = int(inner * 0.04)
                art_size = inner - pad * 2
                ax = x - margin - pad
                ay = y - margin - pad
                if 0 <= ax < art_size and 0 <= ay < art_size:
                    sx = min(gw - 1, int(ax * gw / art_size))
                    sy = min(gh - 1, int(ay * gh / art_size))
                    r, g, b, a = grid[sy][sx]
                else:
                    r, g, b, a = bg

            rows.extend((r, g, b, int(round(a * alpha_scale))))

    write_png_rgba(out_png, size, size, bytes(rows))


def main() -> int:
    if len(sys.argv) != 3:
        print(f"Usage: {sys.argv[0]} <input.svg> <output.icns>", file=sys.stderr)
        return 1

    svg_path = os.path.abspath(sys.argv[1])
    out_icns = os.path.abspath(sys.argv[2])
    os.makedirs(os.path.dirname(out_icns), exist_ok=True)

    tmp_dir = tempfile.mkdtemp(prefix="tedcub-icon-")
    try:
        master_png = os.path.join(tmp_dir, "icon_1024.png")
        iconset_dir = os.path.join(tmp_dir, "AppIcon.iconset")
        os.makedirs(iconset_dir, exist_ok=True)

        render_macos_icon_png(svg_path, master_png, 1024)

        retina_suffix = "@" + "2x.png"
        specs = []
        for base_px in (16, 32, 128, 256, 512):
            specs.append((f"icon_{base_px}x{base_px}.png", base_px))
            specs.append((f"icon_{base_px}x{base_px}{retina_suffix}", base_px * 2))
        for filename, px in specs:
            dst = os.path.join(iconset_dir, filename)
            if px == 1024:
                shutil.copyfile(master_png, dst)
            else:
                subprocess.run(
                    ["sips", "-z", str(px), str(px), master_png, "--out", dst],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )

        subprocess.run(
            ["iconutil", "-c", "icns", iconset_dir, "-o", out_icns],
            check=True,
        )
        print(f"[Tedcub Icon] Generated {out_icns}")
        return 0
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    raise SystemExit(main())
