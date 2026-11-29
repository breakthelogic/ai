#!/usr/bin/env bash
# SAIKOT AI Studio — stop script
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

stopped=0
for pidfile in logs/backend.pid logs/frontend.pid; do
  if [ -f "$pidfile" ]; then
    pid="$(cat "$pidfile")"
    if kill "$pid" 2>/dev/null; then
      echo "[saikot] Stopped pid $pid ($pidfile)"
      stopped=1
    fi
    rm -f "$pidfile"
  fi
done

pkill -f "uvicorn app.main:app" 2>/dev/null && stopped=1
pkill -f "vite.*--strictPort" 2>/dev/null && stopped=1

if [ "$stopped" -eq 1 ]; then
  echo "[saikot] Services stopped."
else
  echo "[saikot] No running services found."
fi
