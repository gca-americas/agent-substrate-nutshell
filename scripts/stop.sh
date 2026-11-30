#!/usr/bin/env bash
# Stops the workshop backend and frontend servers WITHOUT clearing student progress.
[ -n "${BASH_VERSION:-}" ] || exec bash "$0" "$@"
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

# shellcheck source=lib/find_server.sh
. "$SCRIPT_DIR/lib/find_server.sh"

BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"

echo "Stopping Project Workbench services (preserving progress)..."
STOPPED=0

# 1. Stop recorded PID files if present
for service in backend frontend; do
  PID_FILE="$ROOT_DIR/.pids/${service}.pid"
  if [ -f "$PID_FILE" ]; then
    PID="$(cat "$PID_FILE" 2>/dev/null || true)"
    if stop_pid_gracefully "$PID" "$service"; then
      STOPPED=1
    fi
    rm -f "$PID_FILE"
  fi
done

# 2. Stop any remaining listeners on BACKEND_PORT and FRONTEND_PORT
for port in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  for pid in $(port_pids "$port"); do
    if stop_pid_gracefully "$pid" "port $port listener"; then
      STOPPED=1
    fi
  done
  wait_for_free_port "$port" || true
done

if [ "$STOPPED" -eq 1 ]; then
  echo "All workshop services stopped. Your code edits and progress are preserved."
else
  echo "No active workshop services were running."
fi
