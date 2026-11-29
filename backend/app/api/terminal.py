from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..memory import store
from ..terminal.exec import run_command

router = APIRouter(prefix="/terminal")


class RunBody(BaseModel):
    project_id: str
    command: str
    approved: bool = False


@router.post("/run")
async def run(body: RunBody):
    project = store.get_project(body.project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    result = await run_command(Path(project["root_path"]), body.command, approved=body.approved)
    return result
