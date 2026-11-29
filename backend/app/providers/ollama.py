"""Ollama adapter — 100% local, no key, no quota, always free."""
import httpx

from .base import BaseProvider, post_json
from .errors import AuthError, ProviderError, TransientError


class OllamaProvider(BaseProvider):
    kind = "ollama"

    async def chat(self, messages: list[dict], model: str | None = None,
                   temperature: float = 0.2, max_tokens: int = 4096) -> dict:
        model = model or self.default_model()
        payload = {
            "model": model,
            "messages": messages,
            "stream": False,
            "options": {"temperature": temperature},
        }
        try:
            data = await post_json(
                f"{self.base_url}/api/chat", {"Content-Type": "application/json"}, payload, self.timeout
            )
        except ProviderError as exc:
            raise TransientError(
                f"Ollama not reachable or model missing ({exc}). "
                f"Start Ollama and run: ollama pull {model}"
            ) from exc
        message = data.get("message") or {}
        return {
            "content": message.get("content") or "",
            "model": data.get("model", model),
            "usage": {
                "prompt_tokens": data.get("prompt_eval_count", 0),
                "completion_tokens": data.get("eval_count", 0),
            },
        }

    async def health(self) -> dict:
        try:
            async with httpx.AsyncClient(timeout=5) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
            if resp.status_code != 200:
                return {"ok": False, "error": f"HTTP {resp.status_code}"}
            models = [m.get("name") for m in (resp.json().get("models") or [])]
            return {"ok": True, "models": models}
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "error": type(exc).__name__}
