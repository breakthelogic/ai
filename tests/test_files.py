import pytest

from app.tools import files as F
from app.tools.files import PathSafetyError


def test_traversal_blocked(tmp_path):
    with pytest.raises(PathSafetyError):
        F.read_file(tmp_path, "../../../etc/passwd")
    with pytest.raises(PathSafetyError):
        F.write_file(tmp_path, "../outside.txt", "x")


def test_write_read_delete(tmp_path):
    F.write_file(tmp_path, "src/main.py", "print('x')\n")
    assert "print('x')" in F.read_file(tmp_path, "src/main.py")
    F.create_dir(tmp_path, "data/sub")
    F.rename(tmp_path, "src/main.py", "data/sub/main.py")
    assert F.read_file(tmp_path, "data/sub/main.py").startswith("print")
    F.delete_path(tmp_path, "data")
    tree = F.build_tree(tmp_path)
    assert "src/main.py" not in tree and "data/sub/main.py" not in tree


def test_tree_and_search(tmp_path):
    F.write_file(tmp_path, "a.py", "def hello():\n    pass\n")
    F.write_file(tmp_path, "b.txt", "hello world\n")
    tree = F.build_tree(tmp_path)
    assert "a.py" in tree and "b.txt" in tree
    hits = F.search(tmp_path, "hello")
    assert {h["path"] for h in hits} == {"a.py", "b.txt"}
    payload = F.tree_payload(tmp_path)
    names = {n["name"] for n in payload}
    assert {"a.py", "b.txt"} <= names


def test_symlink_escape_blocked(tmp_path, tmp_path_factory):
    outside = tmp_path_factory.mktemp("outside")
    link = tmp_path / "leak"
    link.symlink_to(outside)
    with pytest.raises(PathSafetyError):
        F.read_file(tmp_path, "leak/secret.txt")
