"""SAIKOT AI Studio — local backend entry point.

Binds to 127.0.0.1 by default (see scripts/start.sh). Never exposes the
terminal or filesystem beyond registered workspace roots.
"""
import asyncio
import json
import logging

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .api import chat, files, git_api, health, preview, projects, providers_api, tasks, terminal
from .agents.agent import manager as agent_manager
from .database.db import init_db
from .memory import store
from .terminal.exec import run_command_stream

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(title="SAIKOT AI Studio API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (health.router, projects.router, files.router, providers_api.router,
          chat.router, tasks.router, terminal.router, git_api.router, preview.router):
    app.include_router(r, prefix="/api")


@app.on_event("startup")
async def startup() -> None:
    init_db()
    if not store.list_projects():
        demo = (config.PROJECTS_DIR / "welcome")
        demo.mkdir(parents=True, exist_ok=True)
        readme = demo / "README.md"
        if not readme.exists():
            readme.write_text(
                "# Welcome project\n\nThis is your first SAIKOT AI Studio workspace.\n\n"
                "Try the Agent: 'Create a Python script hello.py that prints hello and run it.'\n",
                encoding="utf-8",
            )
        store.create_project("welcome", str(demo))


@app.get("/")
async def root():
    return {"app": "SAIKOT AI Studio", "docs": "/docs", "local_only": True}


@app.websocket("/ws/agent/{task_id}")
async def ws_agent(ws: WebSocket, task_id: str):
    await ws.accept()
    run = agent_manager.get(task_id)
    if not run:
        await ws.send_text(json.dumps({"type": "error", "message": "Task not running"}))
        await ws.close()
        return
    try:
        while True:
            event = await run._queue.get()
            if event is None:
                await ws.send_text(json.dumps({"type": "stream_end"}))
                break
            await ws.send_text(json.dumps(event, default=str))
    except WebSocketDisconnect:
        return
    except Exception as exc:  # noqa: BLE001
        try:
            await ws.send_text(json.dumps({"type": "error", "message": str(exc)}))
        except Exception:  # noqa: BLE001
            pass


@app.websocket("/ws/terminal")
async def ws_terminal(ws: WebSocket):
    """Streaming terminal: {'project_id':..., 'command':..., 'approved':false}."""
    await ws.accept()
    try:
        while True:
            raw = await ws.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                await ws.send_text(json.dumps({"type": "error", "data": "Invalid JSON"}))
                continue
            project = store.get_project(msg.get("project_id", ""))
            if not project:
                await ws.send_text(json.dumps({"type": "error", "data": "Project not found"}))
                continue
            command = msg.get("command", "")
            approved = bool(msg.get("approved", False))
            await ws.send_text(json.dumps({"type": "command", "data": command}))
            async for event in run_command_stream(
                __import__("pathlib").Path(project["root_path"]), command, approved=approved
            ):
                await ws.send_text(json.dumps(event, default=str))
    except WebSocketDisconnect:
        return
    except Exception as exc:  # noqa: BLE001
        try:
            await ws.send_text(json.dumps({"type": "error", "data": str(exc)}))
        except Exception:  # noqa: BLE001
            pass
