#!/usr/bin/env bash
# Cloud Shell and local macOS/Linux process & port discovery utilities.
# Sourced by start.sh, stop.sh, and restart.sh.

is_ancestor() {
  local target="$1" p="$$"
  while [ -n "$p" ] && [ "$p" -gt 1 ] 2>/dev/null; do
    [ "$p" = "$target" ] && return 0
    p="$(ps -o ppid= -p "$p" 2>/dev/null | tr -d '[:space:]' || true)"
  done
  return 1
}

port_pids() {
  # Find PIDs listening on TCP port $1.
  # Falls back across lsof -> ss -> fuser because lsof is absent in some Cloud Shell images.
  local port="$1" out=""
  if command -v lsof >/dev/null 2>&1; then
    out="$(lsof -a -ti "tcp:$port" -sTCP:LISTEN 2>/dev/null || true)"
  fi
  if [ -z "$out" ] && command -v ss >/dev/null 2>&1; then
    out="$(ss -ltnpH "sport = :$port" 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u || true)"
  fi
  if [ -z "$out" ] && command -v fuser >/dev/null 2>&1; then
    out="$(fuser -n tcp "$port" 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+$' || true)"
  fi
  [ -n "$out" ] && printf '%s\n' "$out"
  return 0
}

is_port_listening() {
  local port="$1"
  [ -n "$(port_pids "$port")" ]
}

stop_pid_gracefully() {
  local pid="$1" label="${2:-process}"
  [ -n "$pid" ] || return 0
  case "$pid" in (*[!0-9]*) return 0 ;; esac
  [ "$pid" -gt 1 ] || return 0
  is_ancestor "$pid" && return 0

  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    printf '  ✓ Stopped %s (PID %s)\n' "$label" "$pid"
    return 0
  fi
  return 1
}

wait_for_free_port() {
  local port="$1" n=0
  while is_port_listening "$port" && [ "$n" -lt 20 ]; do
    sleep 0.25
    n=$((n + 1))
  done
  if is_port_listening "$port"; then
    for pid in $(port_pids "$port"); do
      is_ancestor "$pid" || kill -9 "$pid" 2>/dev/null || true
    done
    sleep 0.25
  fi
  ! is_port_listening "$port"
}
