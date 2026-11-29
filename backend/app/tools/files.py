"""Filesystem tools — strictly restricted to registered workspace roots.

All operations resolve paths and verify the result stays inside an authorized
workspace directory (path-traversal protection). Symlinks that escape a root
are rejected.
"""
import os
import re
import shutil
from pathlib import Path

IGNORED_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist", "build", ".pytest_cache"}
MAX_READ_BYTES = 512 * 1024
MAX_TREE_ENTRIES = 500


class PathSafetyError(ValueError):
    pass


def resolve_in_root(root: Path, rel_path: str) -> Path:
    rel = (rel_path or "").strip().lstrip("/")
    if rel in ("", "."):
        return root.resolve()
    candidate = (root / rel).resolve()
    root_resolved = root.resolve()
    if candidate != root_resolved and root_resolved not in candidate.parents:
        raise PathSafetyError(f"Path escapes the workspace: {rel_path}")
    return candidate


def build_tree(root: Path, max_entries: int = MAX_TREE_ENTRIES) -> str:
    lines: list[str] = []
    count = 0
    base_len = len(str(root))
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(d for d in dirnames if d not in IGNORED_DIRS and not d.startswith("."))
        rel_dir = str(dirpath)[base_len:].lstrip("/")
        for name in sorted(filenames):
            if name == ".DS_Store" or name.endswith(".pyc"):
                continue
            rel = f"{rel_dir}/{name}" if rel_dir else name
            lines.append(rel)
            count += 1
            if count >= max_entries:
                lines.append(f"... ({max_entries} entry limit reached)")
                return "\n".join(lines)
    return "\n".join(lines) if lines else "(empty project)"


def tree_payload(root: Path, rel_path: str = "", depth: int = 8) -> list[dict]:
    """Nested JSON tree for the file explorer (bounded)."""
    start = resolve_in_root(root, rel_path)

    def build(directory: Path, level: int) -> list[dict]:
        if level > depth:
            return []
        try:
            entries = sorted(directory.iterdir(), key=lambda e: (e.is_file(), e.name.lower()))
        except PermissionError:
            return []
        nodes: list[dict] = []
        for entry in entries:
            if entry.name in IGNORED_DIRS:
                continue
            if entry.name.startswith(".") and entry.name not in (".gitignore", ".env.example"):
                continue
            rel = str(entry.relative_to(root))
            if entry.is_dir():
                nodes.append({
                    "name": entry.name,
                    "path": rel,
                    "type": "dir",
                    "children": build(entry, level + 1),
                })
            elif entry.is_file():
                try:
                    size = entry.stat().st_size
                except OSError:
                    size = 0
                nodes.append({"name": entry.name, "path": rel, "type": "file", "size": size})
        return nodes

    return build(start, 1) if start.is_dir() else []


def read_file(root: Path, rel_path: str) -> str:
    path = resolve_in_root(root, rel_path)
    if not path.is_file():
        raise FileNotFoundError(f"Not a file: {rel_path}")
    if path.stat().st_size > MAX_READ_BYTES:
        raise ValueError(f"File too large to read ({path.stat().st_size} bytes)")
    return path.read_text(encoding="utf-8", errors="replace")


def write_file(root: Path, rel_path: str, content: str) -> dict:
    path = resolve_in_root(root, rel_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    existed = path.exists()
    path.write_text(content, encoding="utf-8")
    return {"path": rel_path, "action": "overwrite" if existed else "create", "bytes": len(content.encode("utf-8"))}


def delete_path(root: Path, rel_path: str) -> dict:
    path = resolve_in_root(root, rel_path)
    if path == root.resolve():
        raise PathSafetyError("Refusing to delete the workspace root")
    if path.is_dir():
        shutil.rmtree(path)
        return {"path": rel_path, "action": "delete_dir"}
    if not path.is_file():
        raise FileNotFoundError(f"Not found: {rel_path}")
    path.unlink()
    return {"path": rel_path, "action": "delete_file"}


def create_dir(root: Path, rel_path: str) -> dict:
    path = resolve_in_root(root, rel_path)
    path.mkdir(parents=True, exist_ok=True)
    return {"path": rel_path, "action": "create_dir"}


def rename(root: Path, rel_src: str, rel_dst: str) -> dict:
    src = resolve_in_root(root, rel_src)
    dst = resolve_in_root(root, rel_dst)
    if not src.exists():
        raise FileNotFoundError(f"Not found: {rel_src}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    os.rename(src, dst)
    return {"path": rel_dst, "action": "rename", "from": rel_src}


def search(root: Path, pattern: str, max_results: int = 100) -> list[dict]:
    if not pattern:
        return []
    try:
        rx = re.compile(pattern)
    except re.error:
        rx = re.compile(re.escape(pattern))
    results: list[dict] = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in IGNORED_DIRS and not d.startswith(".")]
        for name in filenames:
            if name.endswith((".pyc", ".so", ".bin", ".png", ".jpg", ".ico", ".woff", ".woff2")):
                continue
            full = Path(dirpath) / name
            rel = str(full.relative_to(root))
            try:
                if full.stat().st_size > MAX_READ_BYTES:
                    continue
                text = full.read_text(encoding="utf-8", errors="ignore")
            except (PermissionError, OSError):
                continue
            for i, line in enumerate(text.splitlines(), 1):
                if rx.search(line):
                    results.append({"path": rel, "line": i, "text": line.strip()[:200]})
                    if len(results) >= max_results:
                        return results
    return results
