from app.memory import store


def test_project_conversation_message_roundtrip(tmp_path):
    import app.database.db as db
    # use a temp DB
    db.DB_PATH = None  # force re-create against config path is risky; use existing test db
    project = store.create_project("mem-test", str(tmp_path))
    assert project["name"] == "mem-test"
    conv = store.create_conversation(project["id"], "test conv")
    store.add_message(conv["id"], "user", "hello agent")
    msgs = store.get_messages(conv["id"])
    assert msgs[-1]["content"] == "hello agent"
    pack = store.context_pack(project, conv["id"])
    assert "mem-test" in pack
    task = store.create_task(project["id"], conv["id"], "do a thing")
    store.update_task(task["id"], status="completed")
    assert store.get_task(task["id"])["status"] == "completed"
    store.save_checkpoint(task["id"], 3, {"history": ["a"]})
    cp = store.latest_checkpoint(task["id"])
    assert cp["step"] == 3 and cp["state"]["history"] == ["a"]
