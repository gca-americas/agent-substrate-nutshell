#!/usr/bin/env python3
"""Carve or fill hands-on exercise holes in a workshop repository.

Usage:
  python3 scripts/carve.py                  # Reset all holes to starter state
  python3 scripts/carve.py --fill           # Write all solutions into holes
  python3 scripts/carve.py <hole_id> [...]  # Reset specific hole(s)
"""
from __future__ import annotations

import argparse
import importlib.util
import sys
from pathlib import Path


def load_workshop_engine(repo_root: Path):
    """Locate and instantiate the workshop's WorkbenchEngine."""
    candidates = [
        repo_root / "server" / "holes.py",
        repo_root / "workbench" / "holes.py",
        repo_root / "holes.py",
    ]
    for path in candidates:
        if path.is_file():
            sys.path.insert(0, str(repo_root))
            sys.path.insert(0, str(path.parent))
            spec = importlib.util.spec_from_file_location("workshop_holes", path)
            if spec and spec.loader:
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                if hasattr(mod, "get_engine"):
                    return mod.get_engine(repo_root)
                if hasattr(mod, "ENGINE"):
                    return mod.ENGINE
    raise FileNotFoundError(
        f"No holes.py defining get_engine(root) or ENGINE found in {repo_root}"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Reset (carve) or fill workshop holes.")
    parser.add_argument("holes", nargs="*", help="Optional hole IDs (defaults to all)")
    parser.add_argument("--fill", action="store_true", help="Write solutions instead of starter code")
    parser.add_argument("--root", type=Path, default=Path.cwd(), help="Workshop root directory")
    args = parser.parse_args()

    engine = load_workshop_engine(args.root.resolve())
    target_ids = args.holes or list(engine.holes.keys())

    for hid in target_ids:
        if hid not in engine.holes:
            print(f"  ✗ Unknown hole ID: {hid}", file=sys.stderr)
            return 1
        hole = engine.holes[hid]
        if args.fill:
            engine.fill_holes([hid])
            print(f"  ✓ Filled solution for '{hid}' ({hole.file}{f'#{hole.region}' if hole.region else ''})")
        else:
            engine.reset_code(hole.file, hole.region, hole_id=hid)
            print(f"  ✓ Carved starter for '{hid}' ({hole.file}{f'#{hole.region}' if hole.region else ''})")

    return 0


if __name__ == "__main__":
    sys.exit(main())
