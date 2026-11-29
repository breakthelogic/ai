"""Local browser preview foundation: checks/reaches only localhost URLs.
Remote URLs are refused by policy (local-only operation)."""
import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/preview")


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
