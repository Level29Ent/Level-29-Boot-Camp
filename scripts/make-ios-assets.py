#!/usr/bin/env python3
"""Generates the Level 29 Boot Camp iOS app icon and splash from the game's favicon mark
(dark red field with two gold chevrons). Run: python3 scripts/make-ios-assets.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "ios" / "App" / "App" / "Assets.xcassets"
RED = (166, 25, 46)
GOLD = (255, 199, 44)
DARK = (26, 26, 20)
FONT = "/usr/share/fonts/truetype/sand-box/custom/Big Shoulders Display/BigShouldersDisplay[wght].ttf"


def font(size):
    f = ImageFont.truetype(FONT, size)
    try:
        f.set_variation_by_axes([900])
    except Exception:
        pass
    return f


def chevrons(draw, cx, cy, width, stroke):
    # Two upward chevrons, matching the favicon geometry (viewBox 32x32).
    s = width / 20.0
    for y0 in (13, 19):
        pts = [(cx - 10 * s, cy + (y0 - 16) * s), (cx, cy + (y0 - 22) * s), (cx + 10 * s, cy + (y0 - 16) * s)]
        draw.line(pts, fill=GOLD, width=stroke, joint="curve")
        for p in (pts[0], pts[2]):
            draw.ellipse([p[0] - stroke / 2, p[1] - stroke / 2, p[0] + stroke / 2, p[1] + stroke / 2], fill=GOLD)
        p = pts[1]
        draw.ellipse([p[0] - stroke / 2, p[1] - stroke / 2, p[0] + stroke / 2, p[1] + stroke / 2], fill=GOLD)


def centered(draw, text, y, f, fill, cx):
    box = draw.textbbox((0, 0), text, font=f)
    draw.text((cx - (box[2] - box[0]) / 2 - box[0], y), text, font=f, fill=fill)


def icon():
    size = 1024
    im = Image.new("RGB", (size, size), RED)
    d = ImageDraw.Draw(im)
    chevrons(d, size / 2, 400, 560, 64)
    centered(d, "LEVEL 29", 600, font(190), GOLD, size / 2)
    centered(d, "BOOT CAMP", 790, font(150), (255, 255, 255), size / 2)
    im.save(ASSETS / "AppIcon.appiconset" / "AppIcon-512@2x.png", optimize=True)


def splash():
    size = 2732
    im = Image.new("RGB", (size, size), DARK)
    d = ImageDraw.Draw(im)
    cx = size / 2
    d.rounded_rectangle([cx - 330, 900, cx + 330, 1560], radius=90, fill=RED)
    chevrons(d, cx, 1230, 440, 52)
    centered(d, "LEVEL 29 BOOT CAMP", 1640, font(200), GOLD, cx)
    for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        im.save(ASSETS / "Splash.imageset" / name, optimize=True)


if __name__ == "__main__":
    icon()
    splash()
    print("Wrote iOS app icon and splash images.")
