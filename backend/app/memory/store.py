"""Project memory: conversation persistence, summaries, context retrieval.

The agent never resends the whole project; it gets a compact context pack:
project summary + file tree snapshot + recent messages + last checkpoint note.
"""
import json
from pathlib import Path

from ..tools.files import build_tree
from ..database import db


# ---------- projects ----------

def create_project(name: str, root_path: str) -> dict:
    existing = db.query_one("SELECT * FROM projects WHERE root_path=?", (root_path,))
    if existing:
        return existing
    pid = db.new_id()
    db.execute(
        "INSERT INTO projects (id,name,root_path,summary,created_at) VALUES (?,?,?,?,?)",
        (pid, name, root_path, "", db.now()),
    )
    return get_project(pid)


def get_project(project_id: str) -> dict | None:
    return db.query_one("SELECT * FROM projects WHERE id=?", (project_id,))


def list_projects() -> list[dict]:
    return db.query("SELECT * FROM projects ORDER BY created_at DESC")


def set_summary(project_id: str, summary: str) -> None:
    db.execute("UPDATE projects SET summary=? WHERE id=?", (summary, project_id))


def delete_project(project_id: str) -> None:
    db.execute("DELETE FROM projects WHERE id=?", (project_id,))


# ---------- conversations ----------

def create_conversation(project_id: str | None, title: str) -> dict:
    cid = db.new_id()
    now = db.now()
    db.execute(
        "INSERT INTO conversations (id,project_id,title,created_at,updated_at) VALUES (?,?,?,?,?)",
        (cid, project_id, title, now, now),
    )
    return get_conversation(cid)


def get_conversation(cid: str) -> dict | None:
    return db.query_one("SELECT * FROM conversations WHERE id=?", (cid,))


def list_conversations(project_id: str | None = None) -> list[dict]:
    if project_id:
        return db.query(
            "SELECT * FROM conversations WHERE project_id=? ORDER BY updated_at DESC",
            (project_id,),
        )
    return db.query("SELECT * FROM conversations ORDER BY updated_at DESC")


def rename_conversation(cid: str, title: str) -> None:
    db.execute(
        "UPDATE conversations SET title=?, updated_at=? WHERE id=?", (title, db.now(), cid)
    )


def add_message(cid: str, role: str, content: str, meta: dict | None = None) -> dict:
    mid = db.new_id()
    now = db.now()
    db.execute(
        "INSERT INTO messages (id,conversation_id,role,content,meta,created_at) VALUES (?,?,?,?,?,?)",
        (mid, cid, role, content, json.dumps(meta or {}), now),
    )
    db.execute("UPDATE conversations SET updated_at=? WHERE id=?", (now, cid))
    return {"id": mid, "conversation_id": cid, "role": role, "content": content, "meta": meta or {}}


def get_messages(cid: str, limit: int = 200) -> list[dict]:
    rows = db.query(
        "SELECT * FROM messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT ?",
        (cid, limit),
    )
    for r in rows:
        try:
            r["meta"] = json.loads(r.get("meta") or "{}")
        except json.JSONDecodeError:
            r["meta"] = {}
    return rows


# ---------- tasks / checkpoints ----------

def create_task(project_id: str | None, conversation_id: str | None, instruction: str) -> dict:
    tid = db.new_id()
    now = db.now()
    db.execute(
        "INSERT INTO tasks (id,project_id,conversation_id,instruction,status,created_at,updated_at)"
        " VALUES (?,?,?,?, 'running', ?, ?)",
        (tid, project_id, conversation_id, instruction, now, now),
    )
    return db.query_one("SELECT * FROM tasks WHERE id=?", (tid,))


def update_task(tid: str, **fields: object) -> None:
    if not fields:
        return
    sets = ", ".join(f"{k}=?" for k in fields)
    values = list(fields.values()) + [db.now(), tid]
    db.execute(f"UPDATE tasks SET {sets}, updated_at=? WHERE id=?", tuple(values))


def get_task(tid: str) -> dict | None:
    return db.query_one("SELECT * FROM tasks WHERE id=?", (tid,))


def list_tasks(project_id: str | None = None) -> list[dict]:
    if project_id:
        return db.query("SELECT * FROM tasks WHERE project_id=? ORDER BY created_at DESC", (project_id,))
    return db.query("SELECT * FROM tasks ORDER BY created_at DESC LIMIT 100")


def save_checkpoint(tid: str, step: int, state: dict) -> None:
    db.execute(
        "INSERT INTO checkpoints (id,task_id,step,state_json,created_at) VALUES (?,?,?,?,?)",
        (db.new_id(), tid, step, json.dumps(state), db.now()),
    )


def latest_checkpoint(tid: str) -> dict | None:
    row = db.query_one(
        "SELECT * FROM checkpoints WHERE task_id=? ORDER BY step DESC LIMIT 1", (tid,)
    )
    if not row:
        return None
    try:
        row["state"] = json.loads(row["state_json"])
    except json.JSONDecodeError:
        row["state"] = {}
    return row


def record_file_change(tid: str, path: str, action: str) -> None:
    db.execute(
        "INSERT INTO file_changes (id,task_id,path,action,created_at) VALUES (?,?,?,?,?)",
        (db.new_id(), tid, path, action, db.now()),
    )


def record_usage(provider: str, model: str, prompt_tokens: int, completion_tokens: int, ok: bool) -> None:
    db.execute(
        "INSERT INTO usage_log (id,provider,model,prompt_tokens,completion_tokens,ok,created_at)"
        " VALUES (?,?,?,?,?,?,?)",
        (db.new_id(), provider, model, prompt_tokens, completion_tokens, int(ok), db.now()),
    )


def usage_summary() -> list[dict]:
    return db.query(
        "SELECT provider, model, COUNT(*) as calls, SUM(prompt_tokens) as prompt_tokens,"
        " SUM(completion_tokens) as completion_tokens, SUM(ok) as ok_calls"
        " FROM usage_log GROUP BY provider, model ORDER BY provider"
    )


# ---------- context pack ----------

def context_pack(project: dict, conversation_id: str | None, max_messages: int = 20) -> str:
    """Compact, retrieval-oriented context for the agent prompt."""
    parts: list[str] = []
    root = Path(project["root_path"])
    parts.append(f"Project: {project['name']} at {root}")
    if project.get("summary"):
        parts.append(f"Project summary: {project['summary']}")
    try:
        tree = build_tree(root, max_entries=150)
        parts.append("File tree (truncated):\n" + tree)
    except Exception:
        pass
    if conversation_id:
        msgs = get_messages(conversation_id, limit=max_messages)
        recent = "\n".join(f"{m['role']}: {m['content'][:400]}" for m in msgs[-max_messages:])
        parts.append("Recent conversation:\n" + recent)
    task_rows = db.query(
        "SELECT instruction,status FROM tasks WHERE project_id=? ORDER BY created_at DESC LIMIT 5",
        (project["id"],),
    )
    if task_rows:
        parts.append("Recent tasks: " + "; ".join(f"[{t['status']}] {t['instruction'][:120]}" for t in task_rows))
    return "\n\n".join(parts)
