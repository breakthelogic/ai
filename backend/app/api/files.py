from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from ..memory import store
from ..tools import files as file_tools

router = APIRouter(prefix="/files")


def _root(project_id: str) -> Path:
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    return Path(project["root_path"])


def _guard(fn, *args):
    try:
        return fn(*args)
    except file_tools.PathSafetyError as exc:
        raise HTTPException(400, str(exc))
    except FileNotFoundError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(400, str(exc))


class WriteBody(BaseModel):
    project_id: str
    path: str
    content: str


class ReadBody(BaseModel):
    project_id: str
    path: str


class DeleteBody(BaseModel):
    project_id: str
    path: str
    confirm: bool = False


class RenameBody(BaseModel):
    project_id: str
    path: str
    new_path: str


class CreateDirBody(BaseModel):
    project_id: str
    path: str


class SearchBody(BaseModel):
    project_id: str
    pattern: str


@router.post("/tree")
async def tree(body: ReadBody):
    return {"tree": _guard(file_tools.tree_payload, _root(body.project_id), body.path)}


@router.post("/read")
async def read(body: ReadBody):
    return {"content": _guard(file_tools.read_file, _root(body.project_id), body.path)}


@router.post("/write")
async def write(body: WriteBody):
    result = _guard(file_tools.write_file, _root(body.project_id), body.path, body.content)
    return {"result": result}


@router.post("/delete")
async def delete(body: DeleteBody):
    if not body.confirm:
        raise HTTPException(400, "Deletion requires confirm=true")
    return {"result": _guard(file_tools.delete_path, _root(body.project_id), body.path)}


@router.post("/rename")
async def rename(body: RenameBody):
    return {"result": _guard(file_tools.rename, _root(body.project_id), body.path, body.new_path)}


@router.post("/mkdir")
async def mkdir(body: CreateDirBody):
    return {"result": _guard(file_tools.create_dir, _root(body.project_id), body.path)}


@router.post("/search")
async def search(body: SearchBody):
    return {"results": _guard(file_tools.search, _root(body.project_id), body.pattern)}


MAX_UPLOAD_BYTES = 10 * 1024 * 1024


@router.post("/upload")
async def upload(project_id: str = Form(...), path: str = Form(""), file: UploadFile = File(...)):
    """Save an attached file inside the project workspace (default: uploads/)."""
    root = _root(project_id)
    original = Path(file.filename or "").name
    if not original or original in (".", ".."):
        raise HTTPException(400, "Invalid file name")
    rel = path.strip() or f"uploads/{original}"
    try:
        dest = file_tools.resolve_in_root(root, rel)
    except file_tools.PathSafetyError as exc:
        raise HTTPException(400, str(exc))
    if dest.is_dir():
        dest = dest / original
        rel = str(dest.relative_to(root))
    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(400, f"File too large (max {MAX_UPLOAD_BYTES // (1024 * 1024)} MB)")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    return {"path": rel, "size": len(data)}
