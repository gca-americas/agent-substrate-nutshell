"""Core file-sync, region-marker slicing, and hole hydration engine for Project Workbench.

Supports two editing modes tied to real files on disk:
1. Whole-File Mode (`region=None`): reads and writes the entire file on disk.
2. Region-Marker Mode (`region="<id>"`): reads and splices only the lines between
   `[WORKBENCH:<id>:start]` and `[WORKBENCH:<id>:end]` comment markers on disk.
"""
from __future__ import annotations

import ast
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable


@dataclass(frozen=True)
class HoleSpec:
    """Single editable exercise block ('hole') in a workshop."""

    id: str
    step_id: str
    label: str
    file: str
    starter: str
    solution: str
    region: str | None = None


def _start_pattern(region: str) -> re.Pattern[str]:
    return re.compile(rf"^\s*(?:#|//|--|/\*|<!--)\s*\[WORKBENCH:{re.escape(region)}:start\]")


def _end_pattern(region: str) -> re.Pattern[str]:
    return re.compile(rf"^\s*(?:#|//|--|/\*|<!--)\s*\[WORKBENCH:{re.escape(region)}:end\]")


def find_region_span(content: str, region: str) -> tuple[int, int]:
    """Return 0-based (start_content_idx, end_marker_idx) line indices for `region`.

    Lines `lines[start_content_idx:end_marker_idx]` are the inner lines between
    `[WORKBENCH:<region>:start]` and `[WORKBENCH:<region>:end]`.
    Raises KeyError if the markers are missing or malformed.
    """
    lines = content.splitlines(keepends=True)
    start_pat = _start_pattern(region)
    end_pat = _end_pattern(region)

    start_idx: int | None = None
    for i, line in enumerate(lines):
        if start_idx is None:
            if start_pat.search(line):
                start_idx = i + 1
        else:
            if end_pat.search(line):
                return start_idx, i

    if start_idx is None:
        raise KeyError(f"Start marker [WORKBENCH:{region}:start] not found")
    raise KeyError(f"End marker [WORKBENCH:{region}:end] not found after line {start_idx}")


def extract_region(content: str, region: str) -> str:
    """Return the inner text between `[WORKBENCH:<region>:start]` and `end`."""
    lines = content.splitlines(keepends=True)
    start_idx, end_idx = find_region_span(content, region)
    return "".join(lines[start_idx:end_idx])


def splice_region(content: str, region: str, new_inner: str) -> str:
    """Replace the inner text between `[WORKBENCH:<region>:start]` and `end`."""
    lines = content.splitlines(keepends=True)
    start_idx, end_idx = find_region_span(content, region)
    if new_inner and not new_inner.endswith("\n"):
        new_inner += "\n"
    return "".join(lines[:start_idx]) + new_inner + "".join(lines[end_idx:])


def validate_content(file_path: str, full_content: str) -> dict:
    """Validate syntax of the full file content before or after writing."""
    if file_path.endswith(".py"):
        try:
            ast.parse(full_content, filename=file_path)
        except SyntaxError as e:
            return {
                "valid": False,
                "message": f"SyntaxError: {e.msg}",
                "line": e.lineno,
                "offset": e.offset,
                "text": (e.text or "").rstrip(),
            }
        return {"valid": True, "message": "Python syntax OK"}

    if file_path.endswith(".json"):
        try:
            json.loads(full_content)
        except json.JSONDecodeError as e:
            return {
                "valid": False,
                "message": f"JSONDecodeError: {e.msg}",
                "line": e.lineno,
                "offset": e.colno,
            }
        return {"valid": True, "message": "JSON syntax OK"}

    if file_path.endswith((".yaml", ".yml")):
        try:
            import yaml

            docs = list(yaml.safe_load_all(full_content))
            if not docs:
                return {"valid": False, "message": "YAML Error: empty document", "line": 1, "offset": 1}
        except Exception as e:
            mark = getattr(e, "problem_mark", None)
            return {
                "valid": False,
                "message": f"YAML Error: {getattr(e, 'problem', str(e))}",
                "line": (mark.line + 1) if mark else None,
                "offset": (mark.column + 1) if mark else None,
            }
        return {"valid": True, "message": "YAML syntax OK"}

    return {"valid": True, "message": "OK"}


def _write_and_bust_cache(path: Path, content: str) -> None:
    """Write file to disk and remove stale Python bytecode caches."""
    path.write_text(content, encoding="utf-8")
    if path.suffix == ".py":
        pycache = path.parent / "__pycache__"
        if pycache.is_dir():
            for pyc in pycache.glob(f"{path.stem}.*.pyc"):
                try:
                    pyc.unlink()
                except OSError:
                    pass


def _normalize(text: str) -> str:
    return "\n".join(line.rstrip() for line in text.strip().splitlines())


class WorkbenchEngine:
    """Manages reading, writing, resetting, and auto-filling workshop files and regions."""

    def __init__(
        self,
        root_dir: Path,
        holes: Iterable[HoleSpec],
        allowed_files: Iterable[str] | None = None,
    ) -> None:
        self.root_dir = Path(root_dir).resolve()
        self.holes: dict[str, HoleSpec] = {h.id: h for h in holes}
        hole_files = {h.file for h in self.holes.values()}
        self.allowed_files: set[str] = hole_files | set(allowed_files or ())

    def _resolve_file(self, rel_path: str) -> Path:
        if rel_path not in self.allowed_files:
            raise PermissionError(f"File '{rel_path}' is not exposed to the workbench editor")
        resolved = (self.root_dir / rel_path).resolve()
        if not resolved.is_relative_to(self.root_dir):
            raise PermissionError(f"Path traversal rejected for '{rel_path}'")
        if not resolved.exists():
            raise FileNotFoundError(f"File '{rel_path}' does not exist on disk")
        return resolved

    def find_hole(self, file: str, region: str | None = None, hole_id: str | None = None) -> HoleSpec | None:
        if hole_id:
            return self.holes.get(hole_id)
        for h in self.holes.values():
            if h.file == file and h.region == region:
                return h
        return None

    def is_hole_solved(self, hole: HoleSpec) -> bool:
        """Return True if the file/region on disk is no longer in its starter state and matches or progresses past starter."""
        path = self.root_dir / hole.file
        if not path.exists():
            return False
        full_text = path.read_text(encoding="utf-8")
        if hole.region:
            try:
                current = extract_region(full_text, hole.region)
            except KeyError:
                return False
        else:
            current = full_text

        norm_curr = _normalize(current)
        norm_sol = _normalize(hole.solution)
        norm_start = _normalize(hole.starter)
        if norm_curr == norm_sol:
            return True
        if norm_curr != norm_start and validate_content(hole.file, full_text)["valid"]:
            return True
        return False

    def read_code(self, file: str, region: str | None = None) -> dict:
        """Read either the whole file or a marked region from disk."""
        path = self._resolve_file(file)
        full_text = path.read_text(encoding="utf-8")
        validation = validate_content(file, full_text)
        content = extract_region(full_text, region) if region else full_text
        hole = self.find_hole(file, region)
        return {
            "file": file,
            "region": region,
            "hole_id": hole.id if hole else None,
            "content": content,
            "is_solved": self.is_hole_solved(hole) if hole else False,
            "validation": validation,
        }

    def write_code(self, file: str, content: str, region: str | None = None) -> dict:
        """Write whole-file or region content to disk after checking syntax."""
        path = self._resolve_file(file)
        if region:
            existing = path.read_text(encoding="utf-8")
            updated_full = splice_region(existing, region, content)
        else:
            updated_full = content if content.endswith("\n") else content + "\n"

        validation = validate_content(file, updated_full)
        _write_and_bust_cache(path, updated_full)
        hole = self.find_hole(file, region)
        return {
            "file": file,
            "region": region,
            "hole_id": hole.id if hole else None,
            "content": extract_region(updated_full, region) if region else updated_full,
            "is_solved": self.is_hole_solved(hole) if hole else False,
            "validation": validation,
        }

    def reset_code(self, file: str, region: str | None = None, hole_id: str | None = None) -> dict:
        """Restore a file or region on disk back to its starter state."""
        hole = self.find_hole(file, region, hole_id)
        if hole is None:
            raise KeyError(f"No registered hole found for file='{file}', region='{region}', hole_id='{hole_id}'")
        return self.write_code(hole.file, hole.starter, hole.region)

    def fill_holes(self, hole_ids: list[str]) -> dict:
        """Write the registered solution for one or more holes to disk in order."""
        filled: list[str] = []
        results: list[dict] = []
        for hid in hole_ids:
            hole = self.holes.get(hid)
            if hole is None:
                raise KeyError(f"Unknown hole_id '{hid}'")
            res = self.write_code(hole.file, hole.solution, hole.region)
            filled.append(hid)
            results.append(res)
        return {"filled": filled, "results": results}

    def get_status(self) -> list[dict]:
        """Return completion state of every registered hole in registry order."""
        out: list[dict] = []
        for hole in self.holes.values():
            solved = self.is_hole_solved(hole)
            out.append({
                "id": hole.id,
                "step_id": hole.step_id,
                "label": hole.label,
                "file": hole.file,
                "region": hole.region,
                "state": "solved" if solved else "open",
            })
        return out
