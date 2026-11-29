from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..agents.agent import manager as agent_manager
from ..memory import store

router = APIRouter(prefix="/agent")


class RunTask(BaseModel):
    project_id: str
    instruction: str
    conversation_id: str | None = None
    provider: str | None = None


class ApprovalBody(BaseModel):
    task_id: str
    approved: bool


@router.post("/run")
async def run_agent(body: RunTask):
    project = store.get_project(body.project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    instruction = body.instruction.strip()
    if not instruction:
        raise HTTPException(400, "Empty instruction")
    if not body.conversation_id:
        conv = store.create_conversation(body.project_id, title=instruction[:60])
    else:
        conv = store.get_conversation(body.conversation_id) or store.create_conversation(body.project_id, title=instruction[:60])
    store.add_message(conv["id"], "user", instruction)
    task = store.create_task(body.project_id, conv["id"], instruction)
    run = agent_manager.start(task["id"], project, conv["id"], instruction, body.provider)
    return {"task": task, "conversation_id": conv["id"], "events_queue": str(id(run))}


@router.get("/task/{task_id}")
async def get_task(task_id: str):
    task = store.get_task(task_id)
    if not task:
        raise HTTPException(404, "Task not found")
    checkpoint = store.latest_checkpoint(task_id)
    return {"task": task, "checkpoint_step": checkpoint["step"] if checkpoint else None}


@router.get("/tasks")
async def list_tasks(project_id: str | None = None):
    return {"tasks": store.list_tasks(project_id)}


@router.post("/approve")
async def approve(body: ApprovalBody):
    ok = agent_manager.approve(body.task_id, body.approved)
    if not ok:
        raise HTTPException(400, "No pending approval for this task")
    return {"approved": body.approved}


@router.post("/cancel/{task_id}")
async def cancel(task_id: str):
    ok = agent_manager.cancel(task_id)
    if not ok:
        raise HTTPException(404, "Task not running")
    return {"cancelled": task_id}


@router.get("/checkpoint/{task_id}")
async def checkpoint(task_id: str):
    cp = store.latest_checkpoint(task_id)
    if not cp:
        raise HTTPException(404, "No checkpoint")
    return {"checkpoint": cp}
