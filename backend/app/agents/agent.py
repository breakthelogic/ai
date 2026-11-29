"""Autonomous agent loop: plan → act (tools) → verify → finish, with
checkpoints, approval pauses, provider fallback, and real workspace effects.
"""
import asyncio
import json
import logging
import re
import time
from pathlib import Path
from typing import AsyncGenerator

from .. import config
from ..memory import store
from ..providers.router import AllProvidersUnavailable, router as provider_router
from ..terminal.exec import ApprovalRequired, TerminalError, run_command
from ..tools import files as file_tools
from .prompts import SYSTEM_PROMPT

log = logging.getLogger("saikot.agent")

MAX_STEPS = 40

ACTION_RE = re.compile(r"\{[\s\S]*\}", re.DOTALL)


def parse_action(text: str) -> dict:
    """Parse the single JSON action object from a model reply."""
    if not text or not text.strip():
        return {"action": "finish", "args": {"summary": "(empty model response)"}}
    candidates = []
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fence:
        candidates.append(fence.group(1))
    match = ACTION_RE.search(text)
    if match:
        candidates.append(match.group(0))
    candidates.append(text.strip())
    for cand in candidates:
        try:
            obj = json.loads(cand)
            if isinstance(obj, dict) and obj.get("action"):
                return obj
        except json.JSONDecodeError:
            continue
    return {"action": "finish", "args": {"summary": text.strip()[:2000] or "(unparseable model response)"}}


class AgentRun:
    """One agent task execution."""

    def __init__(self, task_id: str, project: dict, conversation_id: str | None,
                 instruction: str, provider_pref: str | None = None):
        self.task_id = task_id
        self.project = project
        self.conversation_id = conversation_id
        self.instruction = instruction
        self.provider_pref = provider_pref
        self.root = Path(project["root_path"])
        self.step = 0
        self.history: list[dict] = []
        self.pending_approval: dict | None = None
        self.approval_event: asyncio.Event | None = None
        self.approved_value: bool | None = None
        self.cancelled = False
        self._queue: asyncio.Queue = asyncio.Queue()

    async def emit(self, event: dict) -> None:
        event = {"task_id": self.task_id, "step": self.step, **event}
        await self._queue.put(event)

    # ---------------- approval ----------------

    def request_approval(self, command: str, reason: str) -> None:
        self.pending_approval = {"command": command, "reason": reason}
        self.approval_event = asyncio.Event()
        self.approved_value = None

    def resolve_approval(self, approved: bool) -> bool:
        if self.pending_approval and self.approval_event:
            self.approved_value = approved
            self.approval_event.set()
            return True
        return False

    async def wait_approval(self, command: str, reason: str) -> dict:
        self.request_approval(command, reason)
        await self.emit({
            "type": "approval_required",
            "command": command,
            "reason": reason,
        })
        assert self.approval_event is not None
        try:
            await asyncio.wait_for(self.approval_event.wait(), timeout=3600)
        except asyncio.TimeoutError:
            return {"approved": False, "reason": "Approval timeout (1h) — run paused."}
        result = {"approved": bool(self.approved_value), "reason": ""}
        self.pending_approval = None
        self.approval_event = None
        self.approved_value = None
        return result

    # ---------------- tools ----------------

    async def run_tool(self, action: str, args: dict) -> dict:
        root = self.root
        if action == "plan":
            steps = args.get("steps") or []
            return {"ok": True, "result": f"Plan recorded with {len(steps)} steps", "plan": steps}
        if action == "list_files":
            path = args.get("path", "")
            tree = file_tools.tree_payload(root, path, depth=4)
            flat = file_tools.build_tree(file_tools.resolve_in_root(root, path), max_entries=200)
            return {"ok": True, "result": flat}
        if action == "read_file":
            content = file_tools.read_file(root, args.get("path", ""))
            return {"ok": True, "result": content[:20000]}
        if action == "write_file":
            result = file_tools.write_file(root, args.get("path", ""), str(args.get("content", "")))
            if self.task_id:
                store.record_file_change(self.task_id, result["path"], result["action"])
            return {"ok": True, "result": json.dumps(result)}
        if action == "delete_file":
            result = file_tools.delete_path(root, args.get("path", ""))
            if self.task_id:
                store.record_file_change(self.task_id, result["path"], result["action"])
            return {"ok": True, "result": json.dumps(result)}
        if action == "search":
            hits = file_tools.search(root, args.get("pattern", ""))
            return {"ok": True, "result": json.dumps(hits[:30], indent=1) or "no matches"}
        if action == "run_command":
            command = args.get("command", "")
            approved = bool(args.get("approved", False))
            result = await run_command(root, command, approved=approved)
            if result.get("blocked") and result.get("exit_code") is None and "approval" in (result.get("reason") or "").lower():
                verdict = await self.wait_approval(command, result["reason"])
                if not verdict["approved"]:
                    return {"ok": False, "result": f"User REJECTED the command: {command}"}
                result = await run_command(root, command, approved=True)
            output = (result.get("stdout") or "") + (result.get("stderr") or "")
            return {
                "ok": result.get("exit_code") == 0,
                "result": f"exit_code={result.get('exit_code')}\n{output[:8000]}",
            }
        return {"ok": False, "result": f"Unknown action: {action}"}

    # ---------------- main loop ----------------

    async def run(self) -> AsyncGenerator[dict, None]:
        await self.emit({"type": "started", "instruction": self.instruction})
        try:
            await self._loop()
        except AllProvidersUnavailable as exc:
            store.update_task(self.task_id, status="paused", error=str(exc))
            store.save_checkpoint(self.task_id, self.step, {"history": self.history[-20:]})
            await self.emit({"type": "paused", "reason": str(exc)})
        except asyncio.CancelledError:
            store.update_task(self.task_id, status="cancelled")
            await self.emit({"type": "cancelled"})
            raise
        except Exception as exc:  # noqa: BLE001
            log.exception("agent run failed")
            store.update_task(self.task_id, status="failed", error=str(exc))
            await self.emit({"type": "error", "message": str(exc)})
        else:
            await self.emit({"type": "done"})
        finally:
            await self._queue.put(None)  # sentinel

    async def _loop(self) -> None:
        store.update_task(self.task_id, status="running")
        self.history = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "system", "content": "PROJECT CONTEXT:\n" + store.context_pack(self.project, self.conversation_id)},
            {"role": "user", "content": self.instruction},
        ]
        plan_steps: list[str] = []

        while self.step < MAX_STEPS and not self.cancelled:
            self.step += 1
            reply = await self._model_reply()
            action = parse_action(reply)
            action_name = action.get("action", "finish")
            args = action.get("args") or {}

            if action_name == "plan":
                plan_steps = [str(s) for s in args.get("steps", [])]
                store.update_task(self.task_id, plan=json.dumps(plan_steps))
                await self.emit({"type": "plan", "steps": plan_steps})
                self.history.append({"role": "assistant", "content": reply})
                self.history.append({"role": "user", "content": "Plan accepted. Begin step 1. Respond with the next JSON action."})
                store.save_checkpoint(self.task_id, self.step, {"history": self.history[-10:], "plan": plan_steps})
                continue

            if action_name == "finish":
                summary = str(args.get("summary", ""))[:4000]
                store.update_task(self.task_id, status="completed")
                if self.conversation_id:
                    store.add_message(self.conversation_id, "assistant", summary, {"kind": "agent_summary"})
                await self.emit({"type": "finish", "summary": summary})
                return

            await self.emit({"type": "thought", "thought": str(action.get("thought", ""))[:500]})
            await self.emit({"type": "tool_use", "action": action_name, "args": _safe_args(action_name, args)})
            tool_result = await self.run_tool(action_name, args)
            await self.emit({
                "type": "tool_result",
                "action": action_name,
                "ok": tool_result.get("ok", False),
                "result": str(tool_result.get("result", ""))[:4000],
            })
            self.history.append({"role": "assistant", "content": reply})
            self.history.append({
                "role": "user",
                "content": f"TOOL RESULT ({action_name}, ok={tool_result.get('ok')}):\n{str(tool_result.get('result',''))[:6000]}\n\nRespond with the next JSON action.",
            })
            store.save_checkpoint(self.task_id, self.step, {"history": self.history[-12:], "plan": plan_steps})

        store.update_task(self.task_id, status="max_steps_reached", error="Step limit reached")
        await self.emit({"type": "finish", "summary": "Stopped: reached the step limit. You can resume or start a new task."})

    async def _model_reply(self) -> str:
        while True:
            try:
                result = await provider_router.complete(
                    self.history,
                    preferred=self.provider_pref,
                    temperature=0.2,
                    max_tokens=4096,
                    on_event=self.emit,
                )
                await self.emit({"type": "provider_used", "provider": result.get("provider"), "model": result.get("model")})
                return result["content"]
            except AllProvidersUnavailable:
                raise
            except Exception as exc:  # noqa: BLE001
                await self.emit({"type": "error", "message": str(exc)})
                raise


def _safe_args(action: str, args: dict) -> dict:
    if action == "write_file":
        return {"path": args.get("path", ""), "content_length": len(str(args.get("content", "")))}
    return {k: (str(v)[:300]) for k, v in args.items()}


class AgentManager:
    """Tracks running agent tasks; supports approval and cancellation."""

    def __init__(self) -> None:
        self._runs: dict[str, AgentRun] = {}

    def start(self, task_id: str, project: dict, conversation_id: str | None,
              instruction: str, provider_pref: str | None = None) -> AgentRun:
        run = AgentRun(task_id, project, conversation_id, instruction, provider_pref)
        self._runs[task_id] = run
        task = asyncio.create_task(run.run())
        run._task = task  # type: ignore[attr-defined]
        return run

    def get(self, task_id: str) -> AgentRun | None:
        return self._runs.get(task_id)

    def approve(self, task_id: str, approved: bool) -> bool:
        run = self._runs.get(task_id)
        if not run or not run.pending_approval:
            return False
        return run.resolve_approval(approved)

    def cancel(self, task_id: str) -> bool:
        run = self._runs.get(task_id)
        if not run:
            return False
        run.cancelled = True
        task = getattr(run, "_task", None)
        if task:
            task.cancel()
        return True


manager = AgentManager()
