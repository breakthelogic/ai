"""Base provider interface. chat() returns a normalized dict:
{"content": str, "model": str, "usage": {"prompt_tokens": int, "completion_tokens": int}}
"""
import httpx

from .errors import AuthError, ProviderError, QuotaExceededError, RateLimitError, TimeoutError, TransientError


class BaseProvider:
    kind = "base"

    def __init__(self, cfg: dict):
        self.id: str = cfg["id"]
        self.name: str = cfg.get("name", cfg["id"])
        self.base_url: str = cfg["base_url"].rstrip("/")
        self.models: list[dict] = cfg.get("models", [])
        self.key_env: str = cfg.get("key_env", "")
        self.api_key: str = cfg.get("api_key", "")
        self.timeout: float = float(cfg.get("request_timeout_seconds", 90))
        self.free_notes: str = cfg.get("free_notes", "")

    @property
    def configured(self) -> bool:
        if self.kind == "ollama":
            return True
        return bool(self.api_key)

    def default_model(self) -> str:
        return self.models[0]["id"] if self.models else ""

    async def chat(self, messages: list[dict], model: str | None = None,
                   temperature: float = 0.2, max_tokens: int = 4096) -> dict:
        raise NotImplementedError

    async def health(self) -> dict:
        try:
            await self.chat(
                [{"role": "user", "content": "Reply with the single word: ok"}],
                model=self.default_model(),
                max_tokens=8,
            )
            return {"ok": True}
        except Exception as exc:  # health check reports any failure type
            return {"ok": False, "error": type(exc).__name__}


def classify_status(status_code: int, body: str) -> Exception:
    if status_code in (401, 403):
        return AuthError(f"Auth failed ({status_code}): {body[:200]}")
    if status_code == 429:
        text = (body or "").lower()
        if "quota" in text or "exceeded" in text or "billing" in text:
            return QuotaExceededError(f"Quota exceeded (429): {body[:200]}")
        return RateLimitError(f"Rate limited (429): {body[:200]}")
    if status_code == 402:
        return QuotaExceededError(f"Payment required (402): {body[:200]}")
    if status_code >= 500:
        return TransientError(f"Server error ({status_code}): {body[:200]}")
    if status_code == 404:
        return ProviderError(f"Model or endpoint not found (404): {body[:200]}")
    return ProviderError(f"Provider error ({status_code}): {body[:200]}")


async def post_json(url: str, headers: dict, payload: dict, timeout: float) -> dict:
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            resp = await client.post(url, headers=headers, json=payload)
    except httpx.TimeoutException as exc:
        raise TimeoutError(f"Request timed out: {url}") from exc
    except httpx.HTTPError as exc:
        raise TransientError(f"Network error: {exc}") from exc
    if resp.status_code != 200:
        raise classify_status(resp.status_code, resp.text)
    try:
        return resp.json()
    except ValueError as exc:
        raise TransientError("Invalid JSON from provider") from exc
