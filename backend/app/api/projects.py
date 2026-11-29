from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from .. import config
from ..memory import store
from ..tools import files as file_tools

router = APIRouter(prefix="/projects")


class ProjectCreate(BaseModel):
    name: str
    path: str | None = None
    create_on_disk: bool = True


@router.get("")
async def list_projects():
    return {"projects": store.list_projects()}


@router.post("")
async def create_project(body: ProjectCreate):
    name = body.name.strip()
    if not name or "/" in name or name.startswith("."):
        raise HTTPException(400, "Invalid project name")
    if body.path:
        root = Path(body.path).expanduser().resolve()
    else:
        root = (config.PROJECTS_DIR / name).resolve()
    if body.create_on_disk:
        root.mkdir(parents=True, exist_ok=True)
    if not root.is_dir():
        raise HTTPException(400, f"Path is not a directory: {root}")
    project = store.create_project(name=name, root_path=str(root))
    return {"project": project}


@router.get("/{project_id}/tree")
async def project_tree(project_id: str, path: str = ""):
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    try:
        return {"tree": file_tools.tree_payload(Path(project["root_path"]), path)}
    except file_tools.PathSafetyError as exc:
        raise HTTPException(400, str(exc))


@router.delete("/{project_id}")
async def delete_project(project_id: str):
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    store.delete_project(project_id)
    return {"deleted": project_id}
