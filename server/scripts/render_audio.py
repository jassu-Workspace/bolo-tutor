"""Render the content pack's spoken lines to MP3 clips. Runs on a team laptop, never in Docker.

Setup:  uv pip install --python .venv -r server/scripts/requirements.txt   (ffmpeg must be on PATH)
        Put the voice's .onnx and .onnx.json files in server/voices/.
Run:    python server/scripts/render_audio.py
"""

import subprocess
import sys
import tempfile
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.content import PACK_PATH, load_pack, spoken_lines

VOICE_PATH = ROOT / "voices" / "te_IN-padmavathi-medium.onnx"
AUDIO_DIR = PACK_PATH.parent / "audio"
LENGTH_SCALE = 1.1  # slightly slower than normal, for students


def main() -> None:
    from piper import PiperVoice, SynthesisConfig

    wanted = {line.clip: line.speak for line in spoken_lines(load_pack(PACK_PATH))}
    AUDIO_DIR.mkdir(exist_ok=True)
    for old in AUDIO_DIR.glob("*.mp3"):
        if old.stem not in wanted:
            old.unlink()

    missing = {c: t for c, t in wanted.items() if not (AUDIO_DIR / f"{c}.mp3").exists()}
    if not missing:
        print("All clips are up to date.")
        return

    voice = PiperVoice.load(VOICE_PATH)
    config = SynthesisConfig(length_scale=LENGTH_SCALE)
    with tempfile.TemporaryDirectory() as temp:
        for clip, text in missing.items():
            wav_path = Path(temp) / f"{clip}.wav"
            with wave.open(str(wav_path), "wb") as wav_file:
                voice.synthesize_wav(text, wav_file, syn_config=config)
            subprocess.run(
                ["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav_path), "-ac", "1",
                 "-ar", "22050", "-b:a", "48k", str(AUDIO_DIR / f"{clip}.mp3")],
                check=True,
            )  # fmt: skip
    print(f"Rendered {len(missing)} clips.")


if __name__ == "__main__":
    main()
