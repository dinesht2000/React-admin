from pathlib import Path

import pytest
from app.core.config import local_secret_key


def test_key_is_created_once_private_and_leaves_no_temporary_file(tmp_path):
    path = tmp_path / ".secret_key"
    key = local_secret_key(path)
    assert len(key) >= 32
    assert local_secret_key(path) == key
    assert path.stat().st_mode & 0o777 == 0o600
    assert list(tmp_path.iterdir()) == [path]


def test_a_key_published_by_another_process_wins(tmp_path, monkeypatch):
    path = tmp_path / ".secret_key"
    path.write_text("theirs")
    monkeypatch.setattr(Path, "exists", lambda self: False)  # we looked just before they wrote it
    assert local_secret_key(path) == "theirs"


@pytest.mark.parametrize("content", ["", " \n"])
def test_blank_key_is_refused(tmp_path, content):
    path = tmp_path / ".secret_key"
    path.write_text(content)
    with pytest.raises(RuntimeError, match="is empty"):
        local_secret_key(path)


def test_unreadable_key_says_what_to_do(tmp_path, monkeypatch):
    path = tmp_path / ".secret_key"
    path.write_text("root's")

    def denied(self):  # the tests may run as root, whom file modes do not stop
        raise PermissionError

    monkeypatch.setattr(Path, "read_text", denied)
    with pytest.raises(RuntimeError, match="Set SECRET_KEY"):
        local_secret_key(path)
