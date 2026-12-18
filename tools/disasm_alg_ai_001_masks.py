#!/usr/bin/env python3
"""Dump the ALG-AI-001 path-search tables from an unpacked Interstel 2.05C image.

[D] (2026-12-17, agents/uncharted-squares-trace-2026-12-17.md):

* Data segment base in the flat image: 0x2E320 (segment 0x2E32).
* Per-player masks read by `1A9E:014A`, picked in `0x4714`: DS 0x618 army,
  0x67E fighter, 0x6E4 ship A (`ES:62FA == 0`), 0x74A ship B; row
  `base + 0x22 * player` for players 1 to 3 (player 0 overlaps a string).
* Fixed tables of `1A9E:000C/002C/004C/006C`: DS 0x2AD8, 0x2AFA, 0x2B1C, 0x2B3E.

The image stays outside the repository. It is read as bytes only.

Usage:
  python3 -I tools/disasm_alg_ai_001_masks.py --image /path/to/EMPIRE_UNPACKED_IMAGE.bin
"""
from __future__ import annotations

import argparse
import hashlib
import sys
from pathlib import Path

DS_BASE = 0x2E320
MASK_LEN = 0x22
PROFILES = (("army", 0x618), ("fighter", 0x67E), ("ship_a", 0x6E4), ("ship_b", 0x74A))
FIXED = (("000C", 0x2AD8), ("002C", 0x2AFA), ("004C", 0x2B1C), ("006C", 0x2B3E))


def row(data: bytes, ds_offset: int) -> list[int]:
    start = DS_BASE + ds_offset
    return [i for i, b in enumerate(data[start : start + MASK_LEN]) if b != 0]


def main() -> int:
    parser = argparse.ArgumentParser(description="Dump ALG-AI-001 path-search tables from an unpacked EMPIRE image")
    parser.add_argument("--image", type=Path, required=True, help="Unpacked flat EMPIRE image (227408 bytes)")
    parser.add_argument("--report", type=Path, default=None, help="Write report path (default stdout)")
    args = parser.parse_args()
    data = args.image.read_bytes()
    lines = [f"image_bytes={len(data)}", f"sha256={hashlib.sha256(data).hexdigest()}", f"ds_base=0x{DS_BASE:X}", ""]
    for name, base in PROFILES:
        lines.append(f"{name} (DS:0x{base:X}):")
        for player in (1, 2, 3):
            lines.append(f"  player {player}: passable glyphs {row(data, base + MASK_LEN * player)}")
        lines.append("")
    for entry, base in FIXED:
        lines.append(f"1A9E:{entry} table DS:0x{base:X}: passable glyphs {row(data, base)}")
    out = "\n".join(lines) + "\n"
    if args.report:
        args.report.write_text(out, encoding="utf-8")
        print(f"wrote {args.report}", file=sys.stderr)
    else:
        print(out, end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
