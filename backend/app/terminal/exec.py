"""Controlled local terminal execution.

Security model:
- Never uses shell=True; commands are parsed with shlex into argv.
- The binary must be in an allowlist (built-in + SAIKOT_EXTRA_ALLOWED_COMMANDS).
- Chained/piped/substituted commands are rejected (one command at a time).
- Dangerous patterns (sudo, disk writes, reboots, global deletes...) always
  require explicit user approval, even for allowlisted binaries.
- Working directory is locked to a registered workspace root.
- Hard timeout per command; output capped and streamed as produced.
- Never bound to a public interface: the API only listens on 127.0.0.1.
"""
import asyncio
import os
import re
import shlex
from pathlib import Path

from ..tools.files import PathSafetyError
from .. import config

SAFE_BINARIES = {
    "ls", "cat", "head", "tail", "grep", "rg", "find", "pwd", "echo", "wc", "sort", "uniq", "diff",
    "node", "npm", "npx", "python3", "python", "pip", "pip3", "pytest",
    "git", "make", "mkdir", "touch", "cp", "mv", "sed", "awk", "tar", "which", "date",
}

DANGEROUS_PATTERNS = [
    r"\bsudo\b", r"\bsu\s+\S", r"\bmkfs", r"\bdd\b", r"\bshutdown\b", r"\breboot\b", r"\bhalt\b",
    r"\bchmod\s+777\s+/", r">\s*/dev/", r"\bmkswap\b", r"\bparted\b",
    r"\bapt(-get)?\s+(install|remove|purge|upgrade)\b", r"\bdpkg\b",
    r"\bkill(all)?\b", r"\bpkill\b", r"\bcrontab\b", r"\bncat?\b", r"\bssh\b", r"\bscp\b",
    r"\beval\b", r"\bhistory\s+-c\b", r"\bchown\b",
    r"rm\s+(-\w*\s+)*/(\s|$)", r"rm\s+-\w*r\w*f?\w*\s+[/~]",
]

DEFAULT_TIMEOUT = 120
MAX_OUTPUT_BYTES = 1024 * 1024


class TerminalError(Exception):
    pass


class ApprovalRequired(Exception):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


def validate_command(command: str) -> list[str]:
    command = (command or "").strip()
    if not command:
        raise TerminalError("Empty command")
    if any(tok in command for tok in (";", "&&", "||", "|", "`", "$(")):
        raise TerminalError("Chained/piped/substituted commands are not allowed. Run one command at a time.")
    try:
        argv = shlex.split(command)
    except ValueError as exc:
        raise TerminalError(f"Cannot parse command: {exc}") from exc
    if not argv:
        raise TerminalError("Empty command")
    binary = Path(argv[0]).name
    allowed = SAFE_BINARIES | set(config.EXTRA_ALLOWED_COMMANDS)
    if binary not in allowed:
        raise TerminalError(
            f"Command '{binary}' is not allowed. Allowed: {', '.join(sorted(allowed))}."
            " Add extras via SAIKOT_EXTRA_ALLOWED_COMMANDS in .env."
        )
    for pattern in DANGEROUS_PATTERNS:
        if re.search(pattern, command):
            raise ApprovalRequired(f"Dangerous operation detected (pattern: {pattern}). Explicit approval required.")
    return argv


def _env() -> dict:
    return {
        "PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"),
        "HOME": os.environ.get("HOME", "/tmp"),
        "LANG": "C.UTF-8",
        "TERM": "dumb",
    }


async def run_command(root: Path, command: str, approved: bool = False, timeout: int = DEFAULT_TIMEOUT) -> dict:
    """Run one command. Returns {blocked, reason, stdout, stderr, exit_code}."""
    try:
        argv = validate_command(command)
    except ApprovalRequired as exc:
        if not approved:
            return {"blocked": True, "reason": exc.reason, "stdout": "", "stderr": "", "exit_code": None}
        argv = shlex.split(command)
    except (TerminalError, PathSafetyError) as exc:
        return {"blocked": True, "reason": str(exc), "stdout": "", "stderr": "", "exit_code": None}

    try:
        proc = await asyncio.create_subprocess_exec(
            *argv,
            cwd=str(root.resolve()),
            env=_env(),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            stdin=asyncio.subprocess.DEVNULL,
            start_new_session=True,
        )
    except FileNotFoundError as exc:
        return {"blocked": True, "reason": f"Binary not found: {exc.filename}", "stdout": "", "stderr": "", "exit_code": None}

    async def read_stream(stream) -> str:
        out = bytearray()
        while True:
            chunk = await stream.readline()
            if not chunk:
                break
            out.extend(chunk)
            if len(out) > MAX_OUTPUT_BYTES:
                out.extend(b"\n... output truncated ...\n")
                break
        return out.decode("utf-8", errors="replace")

    try:
        stdout, stderr = await asyncio.wait_for(
            asyncio.gather(read_stream(proc.stdout), read_stream(proc.stderr)), timeout=timeout
        )
        await asyncio.wait_for(proc.wait(), timeout=10)
    except asyncio.TimeoutError:
        try:
            proc.kill()
            await proc.wait()
        except ProcessLookupError:
            pass
        return {
            "blocked": False,
            "reason": f"Timed out after {timeout}s and was killed",
            "stdout": stdout if 'stdout' in dir() else "",
            "stderr": stderr if 'stderr' in dir() else "",
            "exit_code": -1,
        }

    return {
        "blocked": False,
        "reason": "",
        "stdout": stdout,
        "stderr": stderr,
        "exit_code": proc.returncode if proc.returncode is not None else -1,
    }


async def run_command_stream(root: Path, command: str, approved: bool = False, timeout: int = DEFAULT_TIMEOUT):
    """Async generator: yields {'type': 'stdout'|'stderr', 'data': line} then {'type': 'exit', 'code'}."""
    try:
        argv = validate_command(command)
    except ApprovalRequired as exc:
        if not approved:
            yield {"type": "approval_required", "reason": exc.reason, "command": command}
            return
        argv = shlex.split(command)
    except (TerminalError, PathSafetyError) as exc:
        yield {"type": "error", "data": str(exc)}
        yield {"type": "exit", "code": -1}
        return

    try:
        proc = await asyncio.create_subprocess_exec(
            *argv,
            cwd=str(root.resolve()),
            env=_env(),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            stdin=asyncio.subprocess.DEVNULL,
            start_new_session=True,
        )
    except FileNotFoundError as exc:
        yield {"type": "error", "data": f"Binary not found: {exc.filename}"}
        yield {"type": "exit", "code": -1}
        return

    async def pump(stream, kind: str) -> None:
        total = 0
        while True:
            chunk = await stream.readline()
            if not chunk:
                break
            total += len(chunk)
            if total > MAX_OUTPUT_BYTES:
                yield {"type": kind, "data": "... output truncated ...\n"}
                break
            yield {"type": kind, "data": chunk.decode("utf-8", errors="replace")}

    async def merge():
        t_out = asyncio.create_task(_relay(pump(proc.stdout, "stdout")))
        t_err = asyncio.create_task(_relay(pump(proc.stderr, "stderr")))
        await asyncio.gather(t_out, t_err)

    async def _relay(agen):
        async for item in agen:
            yield item

    got_timeout = False
    try:
        async for item in merge():
            yield item
        await asyncio.wait_for(proc.wait(), timeout=timeout)
    except asyncio.TimeoutError:
        got_timeout = True
        proc.kill()
        await proc.wait()
        yield {"type": "error", "data": f"Command timed out after {timeout}s and was killed."}

    yield {"type": "exit", "code": proc.returncode if proc.returncode is not None else -1}
    if got_timeout:
        return
