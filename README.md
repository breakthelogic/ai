# SAIKOT AI Studio

A professional, AI-powered autonomous coding environment that runs **entirely on your own computer** — inspired by VS Code, Cursor, Claude Code, and OpenHands.

**Version:** 0.1.0 (Phase 1) · **License:** MIT · **Cost:** 100% zero-cost, forever

## Zero-cost policy

This application has **no paid mode**. Every AI provider configured here is a free tier or local (Ollama). If every free provider is unavailable, the agent **pauses gracefully, saves a checkpoint, and notifies you** — it never falls back to a paid service, and nothing in the codebase can bill you. Verify each provider's current free-tier terms yourself before relying on it; free tiers can change.

## Stack (all free / open-source)

- **Backend:** Python 3 · FastAPI · Uvicorn · SQLite (local) · httpx · WebSockets
- **Frontend:** React 18 · Vite · Tailwind CSS 4 · Lucide icons (JavaScript, no TypeScript)
- **Agent:** JSON-action autonomous loop with tools: plan, list/read/write/delete files, search, run commands (approval-gated)
- **Providers:** Gemini free tier, Groq free plan, OpenRouter free models, Mistral free tier, SambaNova free tier, local Ollama — with automatic free-only fallback, rate-limit/quota detection, exponential backoff, cooldowns

## Phase 1 features

- VS Code-style dark IDE: activity bar, file explorer, tabbed code editor (Ctrl+S save), AI agent/chat panel, integrated terminal, browser preview, status bar, provider selector, project manager
- Multi-project workspaces with path-traversal-protected file operations
- Controlled terminal: allowlisted binaries, no `shell=True`, no chaining/pipes, dangerous-command approval, timeout + output caps, cwd locked to the workspace
- Autonomous agent: understands instructions → inspects project → plans → edits real files → runs approved commands → verifies → reports; checkpoints every step, resumes from SQLite
- Local project memory: conversations, tasks, checkpoints, file-change log, usage tracking (SQLite)
- Git integration: init, status, diff, commit (AI-change tracked), rollback
- Provider router: free-only chain (e.g. Gemini → Groq → OpenRouter → … → Ollama), health status, quota cooldowns, manual provider/model selection
- Backend bound to `127.0.0.1` by default; API keys stay in the local backend (never in frontend code)

## Requirements (Kali Linux)

- Python 3.10+, Node.js 18+, npm
- Git (usually preinstalled on Kali)
- Optional: [Ollama](https://ollama.com) for a fully offline local model

## Installation

```bash
git clone <this-repo> saikot-ai-studio
cd saikot-ai-studio
./scripts/install.sh
```

The installer creates `.env` from `.env.example`, sets up a Python venv, installs backend and frontend dependencies. All packages are free and open-source.

## Configuration (all optional)

Edit `.env` and add any free-tier API keys you have (no credit card is required for any of them at the free tier):

- `GEMINI_API_KEY` — from Google AI Studio (free tier)
- `GROQ_API_KEY` — from console.groq.com (free plan)
- `OPENROUTER_API_KEY` — from openrouter.ai (only `:free` models are used)
- `MISTRAL_API_KEY` / `SAMBANOVA_API_KEY` — free tiers
- No keys? Install Ollama (`sudo apt install ollama` or from ollama.com, then `ollama pull llama3.2:3b`) — it is 100% local and needs no key.

You can use the Studio with zero keys as long as Ollama is running; otherwise the agent pauses and tells you.

## Run

```bash
./scripts/start.sh        # starts backend (127.0.0.1:8000) + frontend (localhost:5173)
./scripts/stop.sh         # stops both
```

- **UI:** http://localhost:5173
- **API:** http://127.0.0.1:8000
- **API docs (Swagger):** http://127.0.0.1:8000/docs
- **Logs:** `logs/backend.log`, `logs/frontend.log`

## Using the Studio

1. **Create a project** — Activity Bar → Projects (bottom) → name and optional existing folder path. Projects default under `data/projects/`.
2. **Explore & edit** — open files from the Explorer; Ctrl+S saves; the Search view greps the workspace.
3. **Agent** — type a task in the AI panel (Agent mode), e.g. *"Create a Python script hello.py that prints hello, then run it."* The agent plans, edits files, runs commands (dangerous ones wait for your Approve/Reject), verifies, and reports what actually happened.
4. **Chat** — switch to Chat mode for plain provider Q&A without tools.
5. **Terminal** — allowlisted commands only (npm, python3, git, pytest, ls, …); output streams over WebSocket; destructive commands require approval and are never run automatically.
6. **Preview** — start a dev server in the Terminal, then open its localhost URL in the Preview tab.
7. **Git** — init, inspect status/diff, and commit from the Git view.

## Testing

```bash
source .venv/bin/activate          # if you used install.sh
python3 -m pytest tests -q         # 21 tests: files, terminal, agent loop, memory, API, git
cd frontend && npm run build       # verifies the frontend builds
```

What the tests actually verify: path-traversal blocking (including symlink escape), real command execution and exit codes, dangerous-command blocking, the full agent loop writing a real file and executing it, the no-provider pause path with checkpointing, provider API key non-exposure, and the Git flow.

## Security model

- Backend binds to `127.0.0.1` only; the terminal and filesystem are never exposed to the network
- All file operations resolve inside registered workspace roots; symlinks escaping a root are rejected
- Terminal: no `shell=True`, argv parsed with `shlex`, allowlisted binaries, no pipes/chaining, destructive patterns require explicit user approval, 120 s timeout, 1 MB output cap
- API keys live in `.env` (gitignored) and are read only by the backend; the providers API never returns key material
- File deletion requires explicit confirmation; git rollback requires `confirm=true`

## Project structure

```
saikot-ai-studio/
├── frontend/               # React + Vite + Tailwind IDE (src/ai-chat, editor, explorer, terminal, browser, …)
├── backend/
│   └── app/
│       ├── agents/         # Autonomous agent loop + prompts
│       ├── providers/      # Gemini / OpenAI-compatible / Ollama adapters + free-only router
│       ├── api/            # REST + WebSocket routes
│       ├── terminal/       # Controlled command execution
│       ├── tools/          # Path-safe file operations
│       ├── memory/         # SQLite project memory + context packs
│       ├── database/       # SQLite layer
│       └── main.py         # FastAPI app (binds 127.0.0.1)
├── config/providers.yaml   # Free-tier provider definitions (no keys here)
├── data/                   # projects/, conversations/, database/ (local only)
├── scripts/                # install.sh / start.sh / stop.sh
└── tests/                  # pytest suite
```

## Roadmap

- **v0.2.0** — Monaco Editor, xterm.js, richer WebSocket streaming, conversation management UI polish
- **v0.3.0** — advanced multi-step agent, automated debugging, build verification, checkpoint resume UI
- **v0.4.0** — Tauri desktop packaging with backend lifecycle management
- **v1.0.0** — smarter provider intelligence, usage analytics, hardened security, full docs

## Notes on free tiers

Free tiers (Gemini, Groq, OpenRouter, Mistral, SambaNova) are provided by third parties and can change without notice. This project treats them as optional accelerators: Ollama keeps you fully functional offline, and the router pauses rather than ever touching a paid endpoint. You are always in control of your keys, files, terminal, and provider selection.
