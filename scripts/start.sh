#!/usr/bin/env bash
# SAIKOT AI Studio — start script (local only, 127.0.0.1 / localhost)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -d .venv ] || [ ! -d frontend/node_modules ]; then
  echo "[saikot] Not installed yet. Run ./scripts/install.sh first."
  exit 1
fi

# shellcheck disable=SC1091
source .venv/bin/activate

HOST="${SAIKOT_HOST:-127.0.0.1}"
BACKEND_PORT="${SAIKOT_BACKEND_PORT:-8000}"
FRONTEND_PORT="${SAIKOT_FRONTEND_PORT:-5173}"

mkdir -p logs data/database

cleanup() {
  echo "[saikot] Stopping services..."
  [ -n "${BACKEND_PID:-}" ] && kill "$BACKEND_PID" 2>/dev/null || true
  [ -n "${FRONTEND_PID:-}" ] && kill "$FRONTEND_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "[saikot] Starting backend on http://${HOST}:${BACKEND_PORT} ..."
uvicorn app.main:app --host "$HOST" --port "$BACKEND_PORT" --app-dir backend \
  > logs/backend.log 2>&1 &
BACKEND_PID=$!

for i in $(seq 1 30); do
  if curl -sf "http://${HOST}:${BACKEND_PORT}/api/health" >/dev/null 2>&1; then break; fi
  sleep 0.5
done

echo "[saikot] Starting frontend on http://localhost:${FRONTEND_PORT} ..."
(cd frontend && npm run dev -- --port "$FRONTEND_PORT" --strictPort) > logs/frontend.log 2>&1 &
FRONTEND_PID=$!

echo ""
echo "[saikot] SAIKOT AI Studio is running:"
echo "[saikot]   UI:      http://localhost:${FRONTEND_PORT}"
echo "[saikot]   API:     http://${HOST}:${BACKEND_PORT}"
echo "[saikot]   API docs: http://${HOST}:${BACKEND_PORT}/docs"
echo "[saikot] Logs: logs/backend.log, logs/frontend.log"
echo "[saikot] Press Ctrl+C to stop."
wait
