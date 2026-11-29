from app.agents.agent import parse_action


def test_parse_plain_json():
    text = '{"thought": "t", "action": "list_files", "args": {"path": ""}}'
    assert parse_action(text)["action"] == "list_files"


def test_parse_fenced_json():
    text = 'Here you go:\n```json\n{"action": "read_file", "args": {"path": "a.py"}}\n```'
    assert parse_action(text)["args"]["path"] == "a.py"


def test_parse_garbage_becomes_finish():
    assert parse_action("I cannot do that, sorry...")["action"] == "finish"


def test_parse_empty():
    assert parse_action("")["action"] == "finish"
