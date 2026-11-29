"""Provider exceptions used by the router for fallback decisions."""


class ProviderError(Exception):
    """Base provider failure."""


class AuthError(ProviderError):
    """Bad/missing API key — provider unusable until key is fixed."""


class RateLimitError(ProviderError):
    """Rate limited — back off, provider may recover."""


class QuotaExceededError(ProviderError):
    """Free quota exhausted — long cooldown; never switch to paid."""


class TimeoutError(ProviderError):
    """Request timed out."""


class TransientError(ProviderError):
    """5xx / network error — retry with backoff."""
