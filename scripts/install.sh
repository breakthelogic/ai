#!/usr/bin/env bash
# SAIKOT AI Studio — installer for Kali Linux (100% free, local only)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

echo "[saikot] Installing SAIKOT AI Studio (v0.1.0) — zero-cost local setup"

if ! command -v python3 >/dev/null 2>&1; then
  echo "[saikot] python3 is required. On Kali: sudo apt install python3 python3-pip python3-venv"
  exit 1
fi
if ! command -v node >/dev/null 2>&1; then
  echo "[saikot] Node.js is required. On Kali: sudo apt install nodejs npm"
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "[saikot] npm is required. On Kali: sudo apt install npm"
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "[saikot] Created .env from .env.example — add free-tier API keys there (optional; Ollama needs no key)."
fi

echo "[saikot] Creating Python virtual environment..."
python3 -m venv .venv
# shellcheck disable=SC1091
source .venv/bin/activate

echo "[saikot] Installing backend dependencies (all free/open-source)..."
pip install --upgrade pip >/dev/null
pip install -r backend/requirements.txt

echo "[saikot] Installing frontend dependencies (all free/open-source)..."
(cd frontend && npm install --no-fund --no-audit)

mkdir -p data/projects data/conversations data/database
touch data/projects/.gitkeep data/conversations/.gitkeep

echo ""
echo "[saikot] Install complete. Start with: ./scripts/start.sh"
echo "[saikot] Frontend: http://localhost:5173   Backend: http://127.0.0.1:8000/docs"
