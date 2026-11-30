#!/usr/bin/env bash
# Starts the workshop backend and frontend servers idempotently.
# Resolves Google Cloud project environment variables when available.
[ -n "${BASH_VERSION:-}" ] || exec bash "$0" "$@"
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

# shellcheck source=lib/find_server.sh
. "$SCRIPT_DIR/lib/find_server.sh"

BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
REQUIRE_GCP_PROJECT="${REQUIRE_GCP_PROJECT:-0}"

for arg in "$@"; do
  case "$arg" in
    --stop)
      "$SCRIPT_DIR/stop.sh"
      exit 0
      ;;
    --restart)
      "$SCRIPT_DIR/restart.sh"
      exit 0
      ;;
  esac
done

echo "=================================================="
echo "  🚀 Starting Project Workbench Environment"
echo "=================================================="

mkdir -p "$ROOT_DIR/.pids" "$ROOT_DIR/logs"

# 1. Check if already running
BACK_ALIVE=0
FRONT_ALIVE=0
is_port_listening "$BACKEND_PORT" && BACK_ALIVE=1
is_port_listening "$FRONTEND_PORT" && FRONT_ALIVE=1

if [ "$BACK_ALIVE" -eq 1 ] && [ "$FRONT_ALIVE" -eq 1 ]; then
  echo "ℹ️  Workshop services are already running:"
  echo "  • Frontend UI: http://localhost:$FRONTEND_PORT"
  echo "  • Backend API: http://localhost:$BACKEND_PORT"
  exit 0
fi

# Clean up partial state if only one service was running
if [ "$BACK_ALIVE" -eq 1 ] || [ "$FRONT_ALIVE" -eq 1 ]; then
  "$SCRIPT_DIR/stop.sh" >/dev/null 2>&1 || true
fi

# 2. Resolve Google Cloud Project ID (if available or required)
PROJECT_FILE="$HOME/project_id.txt"
DETECTED_PROJECT="${GCP_PROJECT_ID:-${GOOGLE_CLOUD_PROJECT:-${DEVSHELL_PROJECT_ID:-}}}"

if [ -z "$DETECTED_PROJECT" ] || [ "$DETECTED_PROJECT" = "(unset)" ]; then
  if [ -f "$PROJECT_FILE" ]; then
    DETECTED_PROJECT="$(tr -d '[:space:]' < "$PROJECT_FILE" || true)"
  fi
fi
if [ -z "$DETECTED_PROJECT" ] || [ "$DETECTED_PROJECT" = "(unset)" ]; then
  if command -v gcloud >/dev/null 2>&1; then
    DETECTED_PROJECT="$(gcloud config get-value project 2>/dev/null || true)"
  fi
fi

if [ -n "$DETECTED_PROJECT" ] && [ "$DETECTED_PROJECT" != "(unset)" ]; then
  export GCP_PROJECT_ID="$DETECTED_PROJECT"
  export GOOGLE_CLOUD_PROJECT="$DETECTED_PROJECT"
  export VITE_GCP_PROJECT_ID="$DETECTED_PROJECT"
  echo "ℹ️  Google Cloud Project: $DETECTED_PROJECT"
elif [ "$REQUIRE_GCP_PROJECT" -eq 1 ]; then
  echo "❌ Error: No Google Cloud project configured. Run: gcloud config set project <PROJECT_ID>"
  exit 1
fi

# 3. Resolve Python interpreter
PYTHON_BIN="${PYTHON_BIN:-python3}"
if [ -x "$ROOT_DIR/.venv/bin/python" ]; then
  PYTHON_BIN="$ROOT_DIR/.venv/bin/python"
fi

# 4. Launch Backend Server (if server/main.py exists)
if [ -f "$ROOT_DIR/server/main.py" ]; then
  echo "  • Starting Backend API on port $BACKEND_PORT..."
  nohup "$PYTHON_BIN" -m uvicorn server.main:app --host 0.0.0.0 --port "$BACKEND_PORT" \
    > "$ROOT_DIR/logs/backend.log" 2>&1 &
  echo $! > "$ROOT_DIR/.pids/backend.pid"
fi

# 5. Launch Frontend Server (if web/package.json exists)
if [ -f "$ROOT_DIR/web/package.json" ]; then
  if [ ! -d "$ROOT_DIR/web/node_modules" ]; then
    echo "  • Installing frontend dependencies..."
    (cd "$ROOT_DIR/web" && npm install --no-audit --no-fund --registry=https://registry.npmjs.org)
  fi
  echo "  • Starting Workbench UI on port $FRONTEND_PORT..."
  (
    cd "$ROOT_DIR/web"
    nohup npx vite --host 0.0.0.0 --port "$FRONTEND_PORT" \
      > "$ROOT_DIR/logs/frontend.log" 2>&1 &
    echo $! > "$ROOT_DIR/.pids/frontend.pid"
  )
fi

echo ""
echo "✅ Workshop is running!"
if [ -n "${WEB_HOST:-}" ]; then
  echo "  🌐 Cloud Shell Preview: https://$FRONTEND_PORT-$WEB_HOST"
else
  echo "  🌐 Workbench UI:        http://localhost:$FRONTEND_PORT"
fi
echo "  🛑 Stop server:         ./scripts/stop.sh"
echo "  🔄 Reset & Restart:     ./scripts/restart.sh"
