#!/usr/bin/env python3
"""Checks the Level 29 Boot Camp Capacitor iOS project before archiving."""
import json
import plistlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUNDLE_ID = "com.level29ent.bootcamp"
errors = []


def check(cond, msg):
    if not cond:
        errors.append(msg)


cfg = json.loads((ROOT / "capacitor.config.json").read_text())
check(cfg.get("appId") == BUNDLE_ID, "capacitor.config.json appId mismatch")
check(cfg.get("webDir") == "www", "capacitor.config.json webDir must be www")
check(not (cfg.get("server") or {}).get("url"), "Native app must not load a remote server URL")

project = (ROOT / "ios/App/App.xcodeproj/project.pbxproj").read_text()
ids = [m.strip().strip('"') for m in re.findall(r"PRODUCT_BUNDLE_IDENTIFIER\s*=\s*([^;]+);", project)]
check(ids and all(i == BUNDLE_ID for i in ids), f"Xcode bundle identifiers {ids} do not all equal {BUNDLE_ID}")

info = plistlib.loads((ROOT / "ios/App/App/Info.plist").read_bytes())
check(info.get("CFBundleDisplayName") == "Level 29 Boot Camp", "CFBundleDisplayName mismatch")
check(info.get("ITSAppUsesNonExemptEncryption") is False, "ITSAppUsesNonExemptEncryption must be false")

public = ROOT / "ios/App/App/public"
check((public / "index.html").exists(), "Synced iOS web assets missing (run npm run cap:sync)")
if (public / "index.html").exists():
    html = (public / "index.html").read_text()
    check("cdn.jsdelivr.net/npm/three" not in html, "Synced index.html still loads Three.js from the CDN")
    check((public / "vendor/three/build/three.module.js").exists(), "Bundled Three.js missing")
    check((public / "vendor/three/examples/jsm/utils/BufferGeometryUtils.js").exists(), "Bundled BufferGeometryUtils missing")

icon = ROOT / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"
check(icon.exists(), "App icon missing")

if errors:
    for e in errors:
        print("ERROR:", e)
    sys.exit(1)
print("iOS project verified for", BUNDLE_ID)
