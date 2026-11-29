from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..memory import store

router = APIRouter(prefix="/chat")


class ConversationCreate(BaseModel):
    project_id: str | None = None
    title: str = "New chat"


@router.get("/conversations")
async def conversations(project_id: str | None = None):
    return {"conversations": store.list_conversations(project_id)}


@router.post("/conversations")
async def create_conversation(body: ConversationCreate):
    return {"conversation": store.create_conversation(body.project_id, body.title)}


class ConversationRename(BaseModel):
    title: str


@router.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: str):
    conv = store.get_conversation(conversation_id)
    if not conv:
        raise HTTPException(404, "Conversation not found")
    return {"conversation": conv, "messages": store.get_messages(conversation_id)}


@router.post("/conversations/{conversation_id}/rename")
async def rename_conversation(conversation_id: str, body: ConversationRename):
    conv = store.get_conversation(conversation_id)
    if not conv:
        raise HTTPException(404, "Conversation not found")
    title = body.title.strip()[:80]
    if not title:
        raise HTTPException(400, "Empty title")
    store.rename_conversation(conversation_id, title)
    return {"renamed": conversation_id, "title": title}


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str):
    from ..database import db

    db.execute("DELETE FROM messages WHERE conversation_id=?", (conversation_id,))
    db.execute("DELETE FROM conversations WHERE id=?", (conversation_id,))
    return {"deleted": conversation_id}
