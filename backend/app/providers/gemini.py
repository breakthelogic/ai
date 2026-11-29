"""Google Gemini adapter (free tier). Translates OpenAI-style messages to
generateContent format. Never requires a credit card at the free tier."""
from .base import BaseProvider, post_json
from .errors import AuthError


class GeminiProvider(BaseProvider):
    kind = "gemini"

    async def chat(self, messages: list[dict], model: str | None = None,
                   temperature: float = 0.2, max_tokens: int = 4096) -> dict:
        if not self.api_key:
            raise AuthError(f"{self.id}: no API key configured (set {self.key_env} in .env)")
        model = model or self.default_model()
        system_parts = [m["content"] for m in messages if m.get("role") == "system"]
        contents = []
        for m in messages:
            if m.get("role") == "system":
                continue
            role = "model" if m.get("role") == "assistant" else "user"
            contents.append({"role": role, "parts": [{"text": str(m.get("content", ""))}]})
        payload = {
            "contents": contents,
            "systemInstruction": {"parts": [{"text": "\n\n".join(system_parts)}]} if system_parts else None,
            "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens},
        }
        payload = {k: v for k, v in payload.items() if v is not None}
        url = f"{self.base_url}/models/{model}:generateContent"
        headers = {"x-goog-api-key": self.api_key, "Content-Type": "application/json"}
        data = await post_json(url, headers, payload, self.timeout)
        candidates = data.get("candidates") or []
        content = ""
        if candidates:
            parts = (candidates[0].get("content") or {}).get("parts") or []
            content = "".join(p.get("text", "") for p in parts)
        usage = data.get("usageMetadata") or {}
        return {
            "content": content,
            "model": model,
            "usage": {
                "prompt_tokens": usage.get("promptTokenCount", 0),
                "completion_tokens": usage.get("candidatesTokenCount", 0),
            },
        }
