"""End-to-end agent loop test with a scripted (mocked) provider.
Verifies the agent really applies file changes and runs commands."""
import json
from pathlib import Path

import pytest

from app.agents import agent as agent_mod
from app.agents.agent import AgentRun
from app.memory import store

SCRIPT = [
    json.dumps({"thought": "inspect", "action": "list_files", "args": {}}),
    json.dumps({"thought": "plan", "action": "plan", "args": {"steps": ["write script", "run it"]}}),
    json.dumps({"thought": "write", "action": "write_file", "args": {"path": "agent_made.py", "content": "print('agent wrote this')\n"}}),
    json.dumps({"thought": "run", "action": "run_command", "args": {"command": "python3 agent_made.py"}}),
    json.dumps({"thought": "done", "action": "finish", "args": {"summary": "Created agent_made.py and ran it successfully."}}),
]


@pytest.mark.asyncio
async def test_agent_full_loop(tmp_path: Path):
    project = store.create_project("agent-e2e", str(tmp_path))
    task = store.create_task(project["id"], None, "make a script and run it")
    run = AgentRun(task["id"], project, None, "make a script and run it")

    calls = {"n": 0}

    async def fake_complete(history, **kwargs):
        idx = min(calls["n"], len(SCRIPT) - 1)
        calls["n"] += 1
        return {"content": SCRIPT[idx], "model": "mock", "usage": {"prompt_tokens": 1, "completion_tokens": 1}, "provider": "mock", "provider_name": "Mock"}

    orig = agent_mod.provider_router.complete
    agent_mod.provider_router.complete = fake_complete
    try:
        await run.run()
        events = []
        while True:
            ev = await run._queue.get()
            if ev is None:
                break
            events.append(ev)
    finally:
        agent_mod.provider_router.complete = orig

    made = tmp_path / "agent_made.py"
    assert made.exists(), "agent did not write the file"
    assert "agent wrote this" in made.read_text()
    types = [e["type"] for e in events]
    assert "plan" in types and "tool_use" in types and "tool_result" in types and "finish" in types
    run_result = [e for e in events if e["type"] == "tool_result" and e["action"] == "run_command"][0]
    assert run_result["ok"] is True and "agent wrote this" in run_result["result"]
    assert store.get_task(task["id"])["status"] == "completed"
    finish = [e for e in events if e["type"] == "finish"][0]
    assert "agent_made.py" in finish["summary"]


@pytest.mark.asyncio
async def test_agent_pauses_when_no_provider(tmp_path: Path, monkeypatch):
    from app.providers.router import AllProvidersUnavailable

    project = store.create_project("agent-pause", str(tmp_path))
    task = store.create_task(project["id"], None, "anything")

    async def fake_complete(history, **kwargs):
        raise AllProvidersUnavailable("All free providers failed.")

    monkeypatch.setattr(agent_mod.provider_router, "complete", fake_complete)
    run = AgentRun(task["id"], project, None, "anything")
    await run.run()
    events = []
    while True:
        ev = await run._queue.get()
        if ev is None:
            break
        events.append(ev)
    types = [e["type"] for e in events]
    assert "paused" in types
    assert store.get_task(task["id"])["status"] == "paused"
    assert store.latest_checkpoint(task["id"]) is not None
