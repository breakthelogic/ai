# SAIKOT AI

A web-based **autonomous AI chatbot** that completes real development tasks — you describe what you want, it plans, writes the files, runs and tests them, and hands you a finished, downloadable project. Runs **entirely on your own computer**.

The primary interface is a clean, modern chat (in the spirit of ChatGPT or Claude) — not an IDE. The internal workspace, file manager, terminal and code execution are backend capabilities that stay out of your way; an optional **Advanced workspace** view (file editor, terminal, git) is one click away for power users.

**Version:** 0.2.0 · **License:** MIT · **Cost:** 100% zero-cost, forever

## Zero-cost policy

This application has **no paid mode**. Every AI provider configured here is a free tier or local (Ollama). If every free provider is unavailable, the agent **pauses gracefully, saves a checkpoint, and notifies you** — it never falls back to a paid service, and nothing in the codebase can bill you. Verify each provider's current free-tier terms yourself before relying on it; free tiers can change.

## Stack (all free / open-source)

- **Backend:** Python 3 · FastAPI · Uvicorn · SQLite (local) · httpx · WebSockets
- **Frontend:** React 18 · Vite · Tailwind CSS 4 · Lucide icons (JavaScript, no TypeScript)
- **Agent:** JSON-action autonomous loop with tools: plan, list/read/write/delete files, search, run commands (approval-gated)
- **Providers:** Gemini free tier, Groq free plan, OpenRouter free models, Mistral free tier, SambaNova free tier, local Ollama — with automatic free-only fallback, rate-limit/quota detection, exponential backoff, cooldowns

## Screenshots

**Home — describe what you want to build:**

![SAIKOT AI chat home](docs/screenshots/chat-home.png)

**After a task — conversation with the generated-files drawer, ZIP download and site preview:**

![SAIKOT AI chat with generated files](docs/screenshots/chat-with-files.png)

## Chat-first features

- **Chatbot main interface**: large prompt input, streaming task progress, stop/resume controls, conversation history, new chat, rename/delete conversations
- **File attachments** — upload files straight into the project workspace and reference them in your prompt
- **Generated file access** — files drawer with the live project tree and file previews, opened automatically as the agent writes files
- **Project delivery** — download the whole project as a ZIP, preview generated websites in an in-app browser, view code and execution results inline
- **Project selection** — multi-project workspaces with path-traversal-protected file operations
- **AI provider status** — per-provider health dots and manual selection, or Auto free fallback
- Controlled terminal: allowlisted binaries, no `shell=True`, no chaining/pipes, dangerous-command approval, timeout + output caps, cwd locked to the workspace
- **Autonomous agent**: understands instructions → inspects project → plans → edits real files → runs approved commands → verifies → reports; checkpoints every step, supports stop/resume from SQLite
- **What it can build**: websites, frontends, backends, full-stack apps, Python applications, automation scripts, databases, APIs — plus debugging, testing, building/packaging, documentation, and modification of existing projects
- Local project memory: conversations, tasks, checkpoints, file-change log, usage tracking (SQLite)
- Git integration: init, status, diff, commit (AI-change tracked), rollback
- Provider router: free-only chain (e.g. Gemini → Groq → OpenRouter → … → Ollama), health status, quota cooldowns, manual provider/model selection
- Advanced workspace (optional): file explorer, tabbed code editor (Ctrl+S save), integrated terminal, browser preview, git view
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

## Using SAIKOT AI

1. **Pick or create a project** — in the chat sidebar (projects live under `data/projects/` by default; you can also point one at an existing folder).
2. **Describe what you want** — e.g. *"Build a personal portfolio website"* or *"Create a Python script hello.py that prints hello, then run it."* The agent plans, writes real files, runs commands (dangerous ones wait for your Approve/Reject), verifies, and reports what actually happened.
3. **Watch progress** — the plan, each tool action, command output and the final summary stream into the chat. Stop any task; paused/failed tasks can be resumed from their last checkpoint.
4. **Attach files** — use the paperclip to upload files into the workspace and reference them in your prompt.
5. **Get your project** — open the **Files** drawer to browse and preview generated files, **Download ZIP** for the complete source, and **Preview site** to view generated websites in-app.
6. **Advanced workspace (optional)** — file explorer, code editor with Ctrl+S, allowlisted terminal (npm, python3, git, pytest, …), git status/diff/commit.
7. **Chat mode** — flip the toggle under the prompt for plain provider Q&A without tools.

## Testing

```bash
source .venv/bin/activate          # if you used install.sh
python3 -m pytest tests -q         # 24 tests: files, terminal, agent loop, memory, API, git, delivery (zip/upload/preview)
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
saikot-ai/
├── frontend/               # React + Vite + Tailwind — chat-first UI (src/chat), optional workspace (editor, explorer, terminal)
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

- **v0.3.0** — token-level response streaming, richer mobile layout, Android/desktop build pipelines
- **v0.4.0** — Tauri desktop packaging with backend lifecycle management
- **v1.0.0** — smarter provider intelligence, usage analytics, hardened security, full docs

## Notes on free tiers

Free tiers (Gemini, Groq, OpenRouter, Mistral, SambaNova) are provided by third parties and can change without notice. This project treats them as optional accelerators: Ollama keeps you fully functional offline, and the router pauses rather than ever touching a paid endpoint. You are always in control of your keys, files, terminal, and provider selection.
