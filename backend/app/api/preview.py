"""Local browser preview foundation: checks/reaches only localhost URLs.
Remote URLs are refused by policy (local-only operation)."""
import mimetypes
from pathlib import Path

import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

from ..memory import store
from ..tools import files as file_tools

router = APIRouter(prefix="/preview")

MAX_SITE_FILE_BYTES = 5 * 1024 * 1024


class CheckBody(BaseModel):
    url: str


def _assert_local(url: str) -> None:
    from urllib.parse import urlparse

    host = urlparse(url).hostname or ""
    if host not in ("localhost", "127.0.0.1", "0.0.0.0", "::1"):
        raise HTTPException(400, "Preview is restricted to localhost URLs (local-only policy)")


@router.post("/check")
async def check(body: CheckBody):
    _assert_local(body.url)
    try:
        async with httpx.AsyncClient(timeout=5, follow_redirects=True) as client:
            resp = await client.get(body.url)
        return {"ok": resp.status_code < 400, "status": resp.status_code,
                "content_type": resp.headers.get("content-type", "")}
    except httpx.HTTPError as exc:
        return {"ok": False, "status": 0, "error": f"Unreachable: {exc}"}


@router.get("/site/{project_id}/{file_path:path}")
async def serve_site(project_id: str, file_path: str = ""):
    """Serve generated static sites (HTML/CSS/JS) from a project workspace.

    Path-traversal guarded and size-capped; only files inside the project
    root are ever returned.
    """
    project = store.get_project(project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    root = Path(project["root_path"])
    rel = file_path or "index.html"
    try:
        target = file_tools.resolve_in_root(root, rel)
    except file_tools.PathSafetyError as exc:
        raise HTTPException(400, str(exc))
    if target.is_dir():
        target = target / "index.html"
    if not target.is_file() or target.is_symlink():
        raise HTTPException(404, f"Not found: {rel}")
    if target.stat().st_size > MAX_SITE_FILE_BYTES:
        raise HTTPException(400, "File too large to preview")
    if target.suffix in (".html", ".htm", ".svg"):
        media = "text/html" if target.suffix in (".html", ".htm") else "image/svg+xml"
    else:
        media = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
    return Response(content=target.read_bytes(), media_type=media)


@router.post("/inspect")
async def inspect(body: CheckBody):
    """Fetch a localhost page and return its text/markdown-ish summary for the agent."""
    _assert_local(body.url)
    try:
        async with httpx.AsyncClient(timeout=8, follow_redirects=True) as client:
            resp = await client.get(body.url)
    except httpx.HTTPError as exc:
        return {"ok": False, "error": str(exc)}
    content_type = resp.headers.get("content-type", "")
    body_text = resp.text[:20000]
    return {"ok": True, "status": resp.status_code, "content_type": content_type, "body": body_text}
