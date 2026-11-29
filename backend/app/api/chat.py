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


@router.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: str):
    conv = store.get_conversation(conversation_id)
    if not conv:
        raise HTTPException(404, "Conversation not found")
    return {"conversation": conv, "messages": store.get_messages(conversation_id)}


@router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str):
    from ..database import db

    db.execute("DELETE FROM messages WHERE conversation_id=?", (conversation_id,))
    db.execute("DELETE FROM conversations WHERE id=?", (conversation_id,))
    return {"deleted": conversation_id}
