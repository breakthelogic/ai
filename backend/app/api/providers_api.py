from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from .. import config
from ..memory import store
from ..providers.router import AllProvidersUnavailable, router as provider_router

router = APIRouter(prefix="/providers")


@router.get("")
async def list_providers():
    return {"providers": provider_router.status(), "selected": provider_router.get_selected()}


@router.post("/reload")
async def reload_providers():
    provider_router.reload()
    return {"providers": provider_router.status()}


class SelectBody(BaseModel):
    provider: str | None = None


@router.post("/select")
async def select(body: SelectBody):
    provider_router.select(body.provider)
    return {"selected": provider_router.get_selected()}


class TestBody(BaseModel):
    provider: str
    model: str | None = None


@router.post("/test")
async def test_provider(body: TestBody):
    try:
        result = await provider_router.complete(
            [{"role": "user", "content": "Reply with the single word: ok"}],
            preferred=body.provider,
            model=body.model,
            max_tokens=8,
        )
        return {"ok": True, "provider": result.get("provider"), "model": result.get("model")}
    except AllProvidersUnavailable as exc:
        return {"ok": False, "error": str(exc)}


class ChatBody(BaseModel):
    conversation_id: str
    message: str
    provider: str | None = None


@router.post("/chat")
async def direct_chat(body: ChatBody):
    """Plain AI chat (no tools) — used by the quick-chat mode of the panel."""
    conv = store.get_conversation(body.conversation_id)
    if not conv:
        raise HTTPException(404, "Conversation not found")
    store.add_message(body.conversation_id, "user", body.message)
    history = [
        {"role": m["role"], "content": m["content"]}
        for m in store.get_messages(body.conversation_id)
        if m["role"] in ("user", "assistant")
    ][-30:]
    try:
        result = await provider_router.complete(history, preferred=body.provider)
    except AllProvidersUnavailable as exc:
        raise HTTPException(503, str(exc))
    store.add_message(body.conversation_id, "assistant", result["content"],
                      {"provider": result.get("provider"), "model": result.get("model")})
    return {
        "content": result["content"],
        "provider": result.get("provider"),
        "model": result.get("model"),
        "usage": result.get("usage"),
    }


@router.get("/usage")
async def usage():
    return {"usage": store.usage_summary()}
