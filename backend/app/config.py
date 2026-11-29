"""SAIKOT AI Studio — local configuration loader.

Reads .env from the project root. Never logs or exposes secret values.
"""
import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]


def load_env() -> None:
    env_path = PROJECT_ROOT / ".env"
    if not env_path.exists():
        return
    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key, value = key.strip(), value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


load_env()


def _path(env: str, default: str) -> Path:
    p = Path(os.environ.get(env, default))
    return p if p.is_absolute() else (PROJECT_ROOT / p)


DATA_DIR = _path("SAIKOT_DATA_DIR", "data")
PROJECTS_DIR = DATA_DIR / "projects"
DB_PATH = DATA_DIR / "database" / "saikot.db"
CONVERSATIONS_DIR = DATA_DIR / "conversations"
LOGS_DIR = PROJECT_ROOT / "logs"
PROVIDERS_CONFIG = _path("SAIKOT_PROVIDERS_CONFIG", "config/providers.yaml")

HOST = os.environ.get("SAIKOT_HOST", "127.0.0.1")
BACKEND_PORT = int(os.environ.get("SAIKOT_BACKEND_PORT", "8000"))
FRONTEND_PORT = int(os.environ.get("SAIKOT_FRONTEND_PORT", "5173"))

EXTRA_ALLOWED_COMMANDS = [
    c.strip()
    for c in os.environ.get("SAIKOT_EXTRA_ALLOWED_COMMANDS", "").split(",")
    if c.strip()
]

for d in (DATA_DIR, PROJECTS_DIR, DB_PATH.parent, CONVERSATIONS_DIR, LOGS_DIR):
    d.mkdir(parents=True, exist_ok=True)

ALLOWED_ORIGINS = [
    f"http://localhost:{FRONTEND_PORT}",
    f"http://127.0.0.1:{FRONTEND_PORT}",
]


def get_api_key(env_name: str) -> str:
    if not env_name:
        return ""
    return os.environ.get(env_name, "").strip()
