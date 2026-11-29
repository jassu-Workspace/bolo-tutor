"""Fails when content changes without `python scripts/render_audio.py`."""

from app.content import PACK_PATH, load_pack, spoken_lines

AUDIO_DIR = PACK_PATH.parent / "audio"
WANTED = {line.clip: line.speak for line in spoken_lines(load_pack(PACK_PATH))}


def test_every_spoken_line_has_a_clip():
    missing = [
        speak
        for clip, speak in WANTED.items()
        if not (path := AUDIO_DIR / f"{clip}.mp3").is_file() or path.stat().st_size < 1000
    ]
    assert missing == []


def test_no_unused_clips():
    unused = sorted(p.name for p in AUDIO_DIR.glob("*.mp3") if p.stem not in WANTED)
    assert unused == []
