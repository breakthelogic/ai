import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_project_files_flow(client):
    r = client.post("/api/projects", json={"name": "api-test"})
    assert r.status_code == 200
    pid = r.json()["project"]["id"]

    r = client.post("/api/files/write", json={"project_id": pid, "path": "t.txt", "content": "abc"})
    assert r.status_code == 200
    r = client.post("/api/files/read", json={"project_id": pid, "path": "t.txt"})
    assert r.json()["content"] == "abc"
    r = client.post("/api/files/read", json={"project_id": pid, "path": "../../etc/passwd"})
    assert r.status_code == 400
    r = client.post("/api/files/delete", json={"project_id": pid, "path": "t.txt", "confirm": True})
    assert r.status_code == 200
    r = client.post("/api/files/delete", json={"project_id": pid, "path": "t.txt"})
    assert r.status_code == 400  # confirm required


def test_terminal_endpoint(client):
    r = client.post("/api/projects", json={"name": "term-test"})
    pid = r.json()["project"]["id"]
    r = client.post("/api/terminal/run", json={"project_id": pid, "command": "echo direct"})
    body = r.json()
    assert body["exit_code"] == 0 and "direct" in body["stdout"]
    r = client.post("/api/terminal/run", json={"project_id": pid, "command": "reboot now"})
    assert r.json()["blocked"] is True


def test_providers_endpoint_no_key_leak(client):
    r = client.get("/api/providers")
    assert r.status_code == 200
    text = r.text.lower()
    assert "api_key" not in text and "bearer" not in text
    for p in r.json()["providers"]:
        assert set(p.keys()).isdisjoint({"key_env", "api_key"})


def test_git_flow(client):
    r = client.post("/api/projects", json={"name": "git-test"})
    pid = r.json()["project"]["id"]
    r = client.post(f"/api/git/init?project_id={pid}")
    assert r.json()["ok"] is True
    client.post("/api/files/write", json={"project_id": pid, "path": "f.txt", "content": "v1"})
    r = client.post("/api/git/commit", json={"project_id": pid, "message": "test commit"})
    assert r.json()["ok"] is True
    r = client.get(f"/api/git/status?project_id={pid}")
    assert r.json()["initialized"] is True


def test_zip_download_and_upload(client):
    r = client.post("/api/projects", json={"name": "zip-test"})
    pid = r.json()["project"]["id"]
    client.post("/api/files/write", json={"project_id": pid, "path": "site/index.html", "content": "<h1>hi</h1>"})

    r = client.post("/api/files/upload", data={"project_id": pid}, files={"file": ("notes.txt", b"attached")})
    assert r.status_code == 200
    assert r.json()["path"] == "uploads/notes.txt"

    r = client.get(f"/api/projects/{pid}/zip")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/zip"
    import io
    import zipfile
    names = zipfile.ZipFile(io.BytesIO(r.content)).namelist()
    assert "site/index.html" in names and "uploads/notes.txt" in names


def test_site_preview_serving_and_traversal(client):
    r = client.post("/api/projects", json={"name": "site-test"})
    pid = r.json()["project"]["id"]
    client.post("/api/files/write", json={"project_id": pid, "path": "index.html", "content": "<h1>ok</h1>"})

    r = client.get(f"/api/preview/site/{pid}")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/html")

    r = client.get(f"/api/preview/site/{pid}/../../etc/passwd")
    assert r.status_code in (400, 404)

    r = client.get(f"/api/preview/site/{pid}/missing.html")
    assert r.status_code == 404


def test_conversation_rename(client):
    r = client.post("/api/chat/conversations", json={"title": "old"})
    cid = r.json()["conversation"]["id"]
    r = client.post(f"/api/chat/conversations/{cid}/rename", json={"title": "new title"})
    assert r.json()["title"] == "new title"
    r = client.get(f"/api/chat/conversations/{cid}")
    assert r.json()["conversation"]["title"] == "new title"
