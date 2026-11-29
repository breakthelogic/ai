"""Local Git integration foundation — uses the local git binary only."""
import asyncio
from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..memory import store

router = APIRouter(prefix="/git")


def _root(project_id: str) -> Path:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    return Path(project["root_path"])


async def _git(root: Path, *args: str) -> tuple[int, str]:
    proc = await asyncio.create_subprocess_exec(
        "git", *args, cwd=str(root),
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT,
        stdin=asyncio.subprocess.DEVNULL,
    )
    out, _ = await proc.communicate()
    return proc.returncode or 0, out.decode("utf-8", errors="replace")[:100000]


@router.post("/init")
async def init_repo(project_id: str):
    root = _root(project_id)
    if (root / ".git").exists():
        return {"ok": True, "message": "Repository already initialized"}
    code, out = await _git(root, "init")
    return {"ok": code == 0, "output": out}


@router.get("/status")
async def status(project_id: str):
    root = _root(project_id)
    if not (root / ".git").exists():
        return {"initialized": False}
    code, out = await _git(root, "status", "--porcelain=v1", "-b")
    return {"initialized": True, "status": out}


@router.get("/diff")
async def diff(project_id: str):
    root = _root(project_id)
    code, out = await _git(root, "diff")
    return {"diff": out}


class CommitBody(BaseModel):
    project_id: str
    message: str
    author: str = "SAIKOT Agent <agent@localhost>"
    include_ai_note: bool = True


@router.post("/commit")
async def commit(body: CommitBody):
    root = _root(project_id=body.project_id)
    if not (root / ".git").exists():
        raise HTTPException(400, "Not a git repository — initialize first")
    code, out = await _git(root, "add", "-A")
    if code != 0:
        raise HTTPException(500, f"git add failed: {out}")
    message = body.message + ("\n\nGenerated with SAIKOT AI Studio (agent-assisted)" if body.include_ai_note else "")
    code, out = await _git(root, "-c", f"user.name={body.author.split('<')[0].strip() or 'SAIKOT'}",
                           "-c", f"user.email={body.author.split('<')[1].rstrip('>') if '<' in body.author else 'agent@localhost'}",
                           "commit", "-m", message)
    if "nothing to commit" in out.lower():
        return {"ok": True, "output": out}
    return {"ok": code == 0, "output": out}


@router.post("/rollback")
async def rollback(project_id: str, confirm: bool = False):
    if not confirm:
        raise HTTPException(400, "Rollback requires confirm=true")
    root = _root(project_id)
    code, out = await _git(root, "checkout", "--", ".")
    return {"ok": code == 0, "output": out}
