#!/usr/bin/env python3
"""Normalize Playr's Tauri bundle icon to an RGBA PNG.

Tauri's generate_context! macro requires the configured PNG icon to have
an RGBA color mode. Some image editors export an RGB or indexed PNG instead.
"""
from pathlib import Path
from PIL import Image

ICON = Path(__file__).resolve().parents[1] / "src-tauri" / "icons" / "icon.png"

def main() -> None:
    if not ICON.is_file():
        raise SystemExit(f"Missing application icon: {ICON}")
    with Image.open(ICON) as source:
        rgba = source.convert("RGBA")
        rgba.save(ICON, format="PNG", optimize=True)
    with Image.open(ICON) as verified:
        if verified.mode != "RGBA":
            raise SystemExit(f"Icon normalization failed: mode is {verified.mode}")
        print(f"Prepared {ICON} ({verified.width}x{verified.height}, {verified.mode})")

if __name__ == "__main__":
    main()
