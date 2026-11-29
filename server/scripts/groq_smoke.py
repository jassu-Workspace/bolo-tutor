"""Calls the real API exactly once per feature. Reads .env itself and never prints it.

Run:  python server/scripts/groq_smoke.py               (text, tts and stt, one call each)
      python server/scripts/groq_smoke.py stt           (only the named features)
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.ai import Profile, explain
from app.content import PACK_PATH, load_pack
from app.llm import LLMError, Settings, complete, settings_from_env, urllib_transport
from app.speech import speak, transcribe


def read_env(path: Path) -> dict[str, str]:
    pairs = (
        line.split("=", 1)
        for line in path.read_text(encoding="utf-8-sig").splitlines()
        if "=" in line and not line.lstrip().startswith("#")
    )
    return {key.strip(): value.strip().strip("\"'") for key, value in pairs}


class OneCall:
    """A transport that allows a single request and keeps the reply for the report."""

    def __init__(self) -> None:
        self.calls = 0
        self.reply = b""

    def __call__(self, url, headers, body, timeout) -> bytes:
        if self.calls:
            raise LLMError("a second call was blocked")
        self.calls += 1
        self.reply = urllib_transport(url, headers, body, timeout)
        return self.reply


def test_text(settings: Settings, transport: OneCall) -> str:
    def ask(system: str, user: str, max_tokens: int) -> str:
        return complete(settings, system, user, max_tokens, transport)

    profile = Profile(class_level=10, board="ap", medium="te")
    try:
        answer = explain("photosynthesis ante enti", profile, ask)
    finally:
        if transport.reply:
            reply = json.loads(transport.reply)
            print("finish_reason:", reply["choices"][0].get("finish_reason"))
            print("usage:", reply.get("usage"))
    if answer is None:
        return "the model refused the question"
    return "\n".join([answer.title, *answer.steps, answer.example])


def test_tts(settings: Settings, transport: OneCall) -> str:
    audio = speak(settings, "Force is a push or a pull.", transport)
    return f"received {len(audio)} bytes of WAV audio"


def test_stt(settings: Settings, transport: OneCall) -> str:
    line = load_pack(PACK_PATH).cards[6].check.question  # second law question
    audio = (PACK_PATH.parent / "audio" / f"{line.clip}.mp3").read_bytes()
    heard = transcribe(settings, audio, "audio/mpeg", "te", transport)
    return f"said : {line.speak}\nheard: {heard}"


def main(names: list[str]) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    env_path = ROOT.parent / ".env"  # repository root
    if not env_path.is_file():
        print("No .env file. Create it from .env.example.")
        return 2
    settings = settings_from_env(read_env(env_path))
    if settings is None:
        print("LLM_BASE_URL, LLM_API_KEY and LLM_MODEL are not all set to real values.")
        return 2
    tests = {"text": test_text, "tts": test_tts, "stt": test_stt}
    needed = {"tts": settings.tts_model, "stt": settings.stt_model}
    failed = 0
    for name in names or list(tests):
        print(f"\n=== {name} ===")
        if name in needed and not needed[name]:
            print(f"skipped: {name.upper()}_MODEL is not set")
            continue
        transport = OneCall()
        try:
            print(tests[name](settings, transport))
            print(f"PASS ({transport.calls} call)")
        except LLMError as error:
            failed += 1
            print(f"FAIL ({transport.calls} call): {error}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
