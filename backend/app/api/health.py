from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health():
    return {"status": "ok", "app": "SAIKOT AI Studio", "version": "0.1.0", "local_only": True}
