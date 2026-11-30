#!/usr/bin/env python3
"""Verify that every registered hole in a workshop round-trips cleanly.

Checks for every HoleSpec in the workshop's WorkbenchEngine:
  1. Target file exists on disk and is in `allowed_files`.
  2. If `region` is set, `[WORKBENCH:<region>:start]` and `[WORKBENCH:<region>:end]` exist.
  3. Resetting to `starter` succeeds and passes file syntax validation.
  4. Filling `solution` succeeds, passes file syntax validation, and marks the hole `solved`.
  5. Restoring back to the original disk content leaves zero file drift.

Usage:
  python3 skills/project-workbench/scripts/verify_holes.py [--root <workshop_dir>]
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from carve import load_workshop_engine


def verify_workshop_holes(repo_root: Path) -> list[str]:
    engine = load_workshop_engine(repo_root)
    errors: list[str] = []

    if not engine.holes:
        for rel in sorted(engine.allowed_files):
            try:
                p = engine._resolve_file(rel)
                text = p.read_text(encoding="utf-8")
                if "[WORKBENCH:" in text:
                    errors.append(f"{rel}: unexpected [WORKBENCH:...] marker in hole-free workshop")
            except Exception as e:
                errors.append(f"{rel}: {type(e).__name__}: {e}")
        return errors

    # Snapshot original files so verification never leaves dirty files behind
    touched_files = {engine._resolve_file(h.file) for h in engine.holes.values()}
    snapshots = {p: p.read_text(encoding="utf-8") for p in touched_files}

    try:
        for hid, hole in engine.holes.items():
            loc = f"{hole.file}{f'#{hole.region}' if hole.region else ''}"
            try:
                # 1. Reset to starter & check syntax
                reset_res = engine.reset_code(hole.file, hole.region, hole_id=hid)
                if not reset_res["validation"]["valid"]:
                    errors.append(
                        f"{hid} ({loc}): starter state failed validation: {reset_res['validation']['message']}"
                    )
                if reset_res["is_solved"]:
                    errors.append(f"{hid} ({loc}): starter state was erroneously marked as solved")

                # 2. Fill solution & check syntax + solved status
                fill_res = engine.fill_holes([hid])["results"][0]
                if not fill_res["validation"]["valid"]:
                    errors.append(
                        f"{hid} ({loc}): solution state failed validation: {fill_res['validation']['message']}"
                    )
                if not fill_res["is_solved"]:
                    errors.append(f"{hid} ({loc}): solution state was not marked as solved")

                # 3. Reset back to starter & verify round-trip
                reset_again = engine.reset_code(hole.file, hole.region, hole_id=hid)
                if reset_again["content"] != reset_res["content"]:
                    errors.append(f"{hid} ({loc}): round-trip starter -> solution -> starter drifted")
            except Exception as e:
                errors.append(f"{hid} ({loc}): {type(e).__name__}: {e}")
    finally:
        for p, content in snapshots.items():
            p.write_text(content, encoding="utf-8")

    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify all workshop holes round-trip cleanly.")
    parser.add_argument("--root", type=Path, default=Path.cwd(), help="Workshop root directory")
    args = parser.parse_args()

    root = args.root.resolve()
    try:
        errors = verify_workshop_holes(root)
    except Exception as e:
        print(f"ERROR {e}", file=sys.stderr)
        return 1

    for err in errors:
        print(f"ERROR {err}")

    if errors:
        print(f"\n[FAILED] Hole verification found {len(errors)} error(s) in {root}")
        return 1

    print(f"[OK] All holes verified and round-tripped cleanly in {root}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
