"""OpenAI-compatible adapter: Groq, OpenRouter, Mistral, SambaNova, etc."""
from .base import BaseProvider, post_json
from .errors import AuthError


class OpenAICompatibleProvider(BaseProvider):
    kind = "openai_compatible"

    def _headers(self) -> dict:
        if not self.api_key:
            raise AuthError(f"{self.id}: no API key configured (set {self.key_env} in .env)")
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    async def chat(self, messages: list[dict], model: str | None = None,
                   temperature: float = 0.2, max_tokens: int = 4096) -> dict:
        model = model or self.default_model()
        payload = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        data = await post_json(f"{self.base_url}/chat/completions", self._headers(), payload, self.timeout)
        choice = (data.get("choices") or [{}])[0]
        message = choice.get("message") or {}
        usage = data.get("usage") or {}
        return {
            "content": message.get("content") or "",
            "model": data.get("model", model),
            "usage": {
                "prompt_tokens": usage.get("prompt_tokens", 0),
                "completion_tokens": usage.get("completion_tokens", 0),
            },
        }
