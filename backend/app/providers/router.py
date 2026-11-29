"""Free-only provider router.

- Loads config/providers.yaml (free tiers only, by policy).
- Builds provider instances when their API key is present in .env (Ollama needs none).
- complete(): tries providers in order, retries transient failures with
  exponential backoff, applies cooldowns on rate/quota errors.
- If every free provider is unavailable, raises AllProvidersUnavailable —
  the agent pauses and saves state. NEVER falls back to a paid provider.
- API keys never leave the backend.
"""
import asyncio
import time
from pathlib import Path

import yaml

from .. import config
from ..memory import store as memory_store
from .base import BaseProvider
from .errors import AuthError, ProviderError, QuotaExceededError, RateLimitError, TimeoutError, TransientError
from .gemini import GeminiProvider
from .ollama import OllamaProvider
from .openai_compat import OpenAICompatibleProvider

KINDS = {
    "gemini": GeminiProvider,
    "openai_compatible": OpenAICompatibleProvider,
    "ollama": OllamaProvider,
}


class AllProvidersUnavailable(Exception):
    """Every configured free provider failed. Pause gracefully."""


class ProviderRouter:
    def __init__(self):
        self._providers: dict[str, BaseProvider] = {}
        self._order: list[str] = []
        self._state: dict[str, dict] = {}
        self._settings: dict = {}
        self._selected: str | None = None
        self.reload()

    def reload(self) -> None:
        path = Path(config.PROVIDERS_CONFIG)
        if not path.exists():
            raise FileNotFoundError(f"Provider config missing: {path}")
        doc = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        self._settings = doc.get("settings") or {}
        self._providers = {}
        self._order = []
        for cfg in doc.get("providers", []):
            kind = cfg.get("kind")
            cls = KINDS.get(kind)
            if not cls:
                continue
            cfg = dict(cfg)
            cfg["api_key"] = config.get_api_key(cfg.get("key_env", ""))
            cfg["request_timeout_seconds"] = self._settings.get("request_timeout_seconds", 90)
            provider = cls(cfg)
            self._providers[provider.id] = provider
            self._order.append(provider.id)
        for pid in self._order:
            if pid not in self._state:
                self._state[pid] = {"status": "unknown", "cooldown_until": 0, "last_error": ""}

    # ---------- introspection (never exposes keys) ----------

    def status(self) -> list[dict]:
        now = time.time()
        out = []
        for pid in self._order:
            p = self._providers[pid]
            st = self._state.get(pid, {})
            cooling = st.get("cooldown_until", 0) > now
            out.append({
                "id": pid,
                "name": p.name,
                "kind": p.kind,
                "configured": p.configured,
                "models": [m["id"] for m in p.models],
                "status": "cooldown" if cooling else st.get("status", "unknown"),
                "last_error": st.get("last_error", ""),
                "cooldown_seconds_left": max(0, int(st.get("cooldown_until", 0) - now)),
                "selected": pid == self._selected,
                "free_notes": (p.free_notes or "").strip()[:300],
            })
        return out

    def usable_chain(self, preferred: str | None = None, model: str | None = None) -> list[tuple[BaseProvider, str]]:
        """Ordered [(provider, model)] chain of configured, non-cooling providers."""
        chain: list[tuple[BaseProvider, str]] = []
        now = time.time()
        order = list(self._order)
        preferred_id = (preferred or "").split("::")[0] or None
        if preferred_id in order:
            order.remove(preferred_id)
            order.insert(0, preferred_id)
        for pid in order:
            p = self._providers[pid]
            if not p.configured:
                continue
            st = self._state.get(pid, {})
            if st.get("cooldown_until", 0) > now:
                continue
            if model and any(m["id"] == model for m in p.models):
                chain.append((p, model))
            elif preferred_id == pid and preferred and "::" in preferred:
                chain.append((p, preferred.split("::", 1)[1]))
            else:
                chain.append((p, p.default_model()))
        return chain

    # ---------- execution ----------

    async def complete(
        self,
        messages: list[dict],
        preferred: str | None = None,
        model: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 4096,
        on_event=None,
    ) -> dict:
        chain = self.usable_chain(preferred=preferred, model=model)
        if not chain:
            raise AllProvidersUnavailable(
                "No free AI provider is currently usable. Configure a free API key in .env "
                "(see .env.example) or start local Ollama. Nothing was charged — this app has no paid mode."
            )
        max_retries = int(self._settings.get("max_retries", 2))
        backoff_base = float(self._settings.get("backoff_base_seconds", 1.5))
        errors: list[str] = []

        for provider, pmodel in chain:
            attempt = 0
            while attempt <= max_retries:
                try:
                    result = await provider.chat(messages, model=pmodel, temperature=temperature, max_tokens=max_tokens)
                    self._mark(provider.id, "ok", "")
                    memory_store.record_usage(provider.id, pmodel,
                                    result["usage"]["prompt_tokens"], result["usage"]["completion_tokens"], True)
                    result["provider"] = provider.id
                    result["provider_name"] = provider.name
                    return result
                except AuthError as exc:
                    self._mark(provider.id, "auth_error", str(exc), cooldown=3600)
                    errors.append(f"{provider.id}: {exc}")
                    memory_store.record_usage(provider.id, pmodel, 0, 0, False)
                    if on_event:
                        await on_event({"type": "provider_fallback", "provider": provider.id, "error": str(exc)})
                    break
                except QuotaExceededError as exc:
                    self._mark(provider.id, "quota_exceeded", str(exc), cooldown=3600)
                    errors.append(f"{provider.id}: {exc}")
                    memory_store.record_usage(provider.id, pmodel, 0, 0, False)
                    if on_event:
                        await on_event({"type": "provider_fallback", "provider": provider.id, "error": str(exc)})
                    break
                except RateLimitError as exc:
                    self._mark(provider.id, "rate_limited", str(exc), cooldown=60)
                    errors.append(f"{provider.id}: {exc}")
                    memory_store.record_usage(provider.id, pmodel, 0, 0, False)
                    if on_event:
                        await on_event({"type": "provider_fallback", "provider": provider.id, "error": str(exc)})
                    break
                except (TimeoutError, TransientError, ProviderError) as exc:
                    errors.append(f"{provider.id}: {exc}")
                    memory_store.record_usage(provider.id, pmodel, 0, 0, False)
                    if attempt < max_retries:
                        await asyncio.sleep(backoff_base ** (attempt + 1))
                        attempt += 1
                        continue
                    self._mark(provider.id, "error", str(exc), cooldown=60)
                    if on_event:
                        await on_event({"type": "provider_fallback", "provider": provider.id, "error": str(exc)})
                    break

        raise AllProvidersUnavailable(
            "All free providers failed. Errors: " + " | ".join(errors[:6]) +
            " — task paused and checkpointed. No paid fallback was attempted."
        )

    def _mark(self, pid: str, status: str, error: str, cooldown: int = 0) -> None:
        st = self._state.setdefault(pid, {})
        st["status"] = status
        st["last_error"] = error[:500]
        st["cooldown_until"] = time.time() + cooldown if cooldown else 0

    def select(self, provider_and_model: str | None) -> None:
        self._selected = provider_and_model or None

    def get_selected(self) -> str | None:
        return self._selected


router = ProviderRouter()
