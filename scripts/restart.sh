#!/usr/bin/env bash
# Stops the workshop, clears all student progress (restoring starter files),
# and starts the workshop fresh from scratch.
[ -n "${BASH_VERSION:-}" ] || exec bash "$0" "$@"
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

echo "=================================================="
echo "  🔄 Resetting Workshop to Clean Starter State"
echo "=================================================="

# 1. Stop running services
"$SCRIPT_DIR/stop.sh"

# 2. Restore all hands-on files back to their carved starter state
PYTHON_BIN="${PYTHON_BIN:-python3}"
if [ -x "$ROOT_DIR/.venv/bin/python" ]; then
  PYTHON_BIN="$ROOT_DIR/.venv/bin/python"
fi

if [ -f "$SCRIPT_DIR/carve.py" ]; then
  echo "Restoring editable workshop files to starter state..."
  "$PYTHON_BIN" "$SCRIPT_DIR/carve.py"
fi

# 3. Clear local ephemeral run state / checkpoints if present
if [ -d "$ROOT_DIR/runs" ]; then
  rm -rf "$ROOT_DIR/runs/state.json" "$ROOT_DIR/runs/lab_state.json" "$ROOT_DIR/runs/sessions.db" "$ROOT_DIR/runs/ui_last.json" "$ROOT_DIR/runs/rendered"
  echo "  ✓ Cleared local run state"
fi

# 4. Start the workshop fresh
echo ""
"$SCRIPT_DIR/start.sh"
