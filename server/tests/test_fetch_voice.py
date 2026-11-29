import hashlib
import io

from app.fetch_voice import FILES, fetch

GOOD = {name: f"data for {name}".encode() for name in FILES}
SUMS = {name: hashlib.sha256(data).hexdigest() for name, data in GOOD.items()}


def opener(contents):
    return lambda url, timeout: io.BytesIO(contents[url.rsplit("/", 1)[1]])


def test_saves_files_whose_checksum_matches(tmp_path):
    assert fetch(tmp_path, opener(GOOD), SUMS) is True
    assert {p.name for p in tmp_path.iterdir()} == set(FILES)


def test_keeps_nothing_when_a_checksum_differs(tmp_path):
    tampered = {**GOOD, next(iter(FILES)): b"tampered"}
    assert fetch(tmp_path, opener(tampered), SUMS) is False
    assert list(tmp_path.iterdir()) == []


def test_a_download_failure_is_not_fatal(tmp_path):
    def broken(url, timeout):
        raise OSError("offline")

    assert fetch(tmp_path, broken, SUMS) is False
    assert list(tmp_path.iterdir()) == []


def test_the_pinned_files_are_the_ones_the_app_loads():
    assert set(FILES) == {"te_IN-padmavathi-medium.onnx", "te_IN-padmavathi-medium.onnx.json"}
    assert all(len(digest) == 64 for digest in FILES.values())
