#!/usr/bin/env python3
"""Verify Project Workbench translation files for parity, placeholders, and usage.

Checks every locale under <src>/i18n/locales/ against English (en):
  - every file is valid JSON with one top-level key named after the file stem
  - every locale has the exact same files and keys as en, with no extras
  - no translation string is empty
  - {{placeholders}} and <tags> match en, and tags are balanced
  - every locale folder is registered in LANGUAGES in <src>/i18n/index.ts
  - every static key looked up with t('...') or i18nKey="..." in .tsx files exists in en

Usage:
  python3 skills/project-workbench/scripts/verify_i18n.py [--src <path/to/web/src>]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

BASE = "en"
PLACEHOLDER = re.compile(r"\{\{\s*([\w.]+)\s*\}\}")
TAG = re.compile(r"<(/?)(\w+)\s*(/?)>")
STATIC_KEY = re.compile(r"""(?:\bt\(|i18nKey=\{?)\s*['"]([\w.-]+)['"]""")
DYNAMIC_KEY = re.compile(r"""\bt\(\s*`([\w.-]*)\$\{""")


def find_default_src(root: Path) -> Path:
    candidates = [
        root / "web" / "src",
        root / "src",
        root / "skills" / "project-workbench" / "resources" / "web" / "src",
    ]
    for c in candidates:
        if (c / "i18n" / "locales").is_dir():
            return c
    return candidates[-1]


def flatten(value, prefix: str = "") -> dict[str, object]:
    if isinstance(value, dict):
        items = value.items()
    elif isinstance(value, list):
        items = ((str(i), v) for i, v in enumerate(value))
    else:
        return {prefix: value}
    out: dict[str, object] = {}
    for k, v in items:
        out.update(flatten(v, f"{prefix}.{k}" if prefix else k))
    return out


def check_tags(text: str) -> str | None:
    stack: list[str] = []
    for closing, name, self_closing in TAG.findall(text):
        if self_closing:
            continue
        if not closing:
            stack.append(name)
        elif not stack or stack.pop() != name:
            return f"unexpected </{name}>"
    return f"unclosed <{stack[-1]}>" if stack else None


def markup(text: str) -> tuple[list[str], list[str]]:
    return (
        sorted(PLACEHOLDER.findall(text)),
        sorted(name for closing, name, _ in TAG.findall(text) if not closing),
    )


def verify_i18n(src_dir: Path) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    locales_dir = src_dir / "i18n" / "locales"

    if not locales_dir.is_dir():
        return [f"Locales directory not found: {locales_dir}"], []

    codes = sorted(p.name for p in locales_dir.iterdir() if p.is_dir())
    if BASE not in codes:
        return [f"No '{BASE}/' folder in {locales_dir}"], []

    def load_locale(code: str) -> dict[str, dict[str, object] | None]:
        files: dict[str, dict[str, object] | None] = {}
        for path in sorted((locales_dir / code).glob("*.json")):
            files[path.name] = None
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError as e:
                errors.append(f"{code}/{path.name}: invalid JSON at line {e.lineno}, col {e.colno}: {e.msg}")
                continue
            if not isinstance(data, dict) or list(data) != [path.stem]:
                errors.append(f'{code}/{path.name}: must contain exactly one top-level key "{path.stem}"')
                continue
            files[path.name] = flatten(data)
        return files

    base = load_locale(BASE)

    for code in codes:
        if code == BASE:
            continue
        files = load_locale(code)
        for name in sorted(set(base) - set(files)):
            errors.append(f"{code}/{name}: file missing")
        for name in sorted(set(files) - set(base)):
            errors.append(f"{code}/{name}: file not in {BASE}/")

        for name in sorted(set(base) & set(files)):
            en_map, tr_map = base[name], files[name]
            if en_map is None or tr_map is None:
                continue
            for key in sorted(set(en_map) - set(tr_map)):
                errors.append(f"{code}/{name}: missing key {key}")
            for key in sorted(set(tr_map) - set(en_map)):
                errors.append(f"{code}/{name}: extra key {key} (not in {BASE})")
            for key in sorted(set(en_map) & set(tr_map)):
                src_val, dst_val = en_map[key], tr_map[key]
                if not isinstance(dst_val, str):
                    if type(dst_val) is not type(src_val):
                        errors.append(f"{code}/{name}: {key} should be {type(src_val).__name__}")
                    continue
                if not dst_val.strip():
                    errors.append(f"{code}/{name}: {key} is empty")
                    continue
                problem = check_tags(dst_val)
                if problem:
                    errors.append(f"{code}/{name}: {key} has {problem}")
                if isinstance(src_val, str):
                    (ep, et), (tp, tt) = markup(src_val), markup(dst_val)
                    if ep != tp:
                        errors.append(f"{code}/{name}: {key} placeholders {tp} should be {ep}")
                    if et != tt:
                        errors.append(f"{code}/{name}: {key} tags {tt} should be {et}")
                    if dst_val == src_val and re.search(r"[a-z]{3,} [a-z]{3,}", src_val):
                        warnings.append(f"{code}/{name}: {key} is identical to English")

    # Check registration in i18n/index.ts
    index_ts = src_dir / "i18n" / "index.ts"
    if index_ts.is_file():
        index_text = index_ts.read_text(encoding="utf-8")
        registered = re.findall(r"code:\s*'([\w-]+)'", index_text)
        for code in sorted(set(codes) - set(registered)):
            errors.append(f"locales/{code}/ exists but is not in LANGUAGES in i18n/index.ts")
        for code in sorted(set(registered) - set(codes)):
            errors.append(f"LANGUAGES lists {code} but locales/{code}/ does not exist")

    # Check key usage in .tsx files
    keys = {k for flat in base.values() if flat for k in flat}
    groups = {".".join(k.split(".")[:i]) for k in keys for i in range(1, k.count(".") + 1)}
    for path in sorted(src_dir.rglob("*.tsx")):
        text = path.read_text(encoding="utf-8")
        rel = path.relative_to(src_dir)
        for key in sorted(set(STATIC_KEY.findall(text))):
            if key not in keys and key not in groups:
                errors.append(f"{rel}: uses missing key {key}")
        for prefix in sorted(set(DYNAMIC_KEY.findall(text))):
            if prefix.rstrip(".") not in groups:
                errors.append(f"{rel}: uses missing key group {prefix}*")

    return errors, warnings


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify i18n locale files and component key usage.")
    parser.add_argument("--src", type=Path, default=None, help="Path to frontend src/ directory")
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parents[3]
    src_dir = args.src.resolve() if args.src else find_default_src(repo_root)

    errors, warnings = verify_i18n(src_dir)
    for w in warnings:
        print(f"WARN  {w}")
    for e in errors:
        print(f"ERROR {e}")

    status = "FAILED" if errors else "OK"
    print(f"\n[{status}] Checked i18n in {src_dir}: {len(errors)} error(s), {len(warnings)} warning(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
