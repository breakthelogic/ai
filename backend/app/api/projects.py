import io
import os
import zipfile
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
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


@router.get("/{project_id}/zip")
async def download_zip(project_id: str):
    """Download the whole project as a ZIP (build/dependency dirs excluded)."""
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    root = Path(project["root_path"])
    if not root.is_dir():
        raise HTTPException(404, "Project directory missing on disk")
    buffer = io.BytesIO()
    count = 0
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = sorted(d for d in dirnames if d not in file_tools.IGNORED_DIRS and not d.startswith("."))
            for name in sorted(filenames):
                if name.endswith(".pyc") or name == ".DS_Store":
                    continue
                file_path = Path(dirpath) / name
                if file_path.is_symlink() or not file_path.is_file():
                    continue
                try:
                    zf.write(file_path, file_path.relative_to(root))
                    count += 1
                except OSError:
                    continue
                if count >= 5000:
                    break
    safe_name = "".join(c for c in project["name"] if c.isalnum() or c in "-_ ").strip() or "project"
    return Response(
        content=buffer.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.zip"'},
    )


@router.delete("/{project_id}")
async def delete_project(project_id: str):
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    store.delete_project(project_id)
    return {"deleted": project_id}
