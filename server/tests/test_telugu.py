"""The real voice model is never loaded here. CI proves it inside the container."""

import io
import json
import wave

import pytest
from fastapi.testclient import TestClient

from app import main
from app.ai import Profile, explain
from app.limits import RateLimiter
from app.llm import LLMError
from app.telugu import TeluguVoice, speakable

client = TestClient(main.app)
EXPLANATION = {"on_topic": True, "title": "T", "steps": ["a"], "example": "e"}


class FakePiper:
    def __init__(self):
        self.said = []

    def synthesize_wav(self, text, wav_file, **_):
        self.said.append(text)
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(22050)
        wav_file.writeframes(b"\x00\x00" * 100)


@pytest.fixture(autouse=True)
def fresh_state(monkeypatch):
    monkeypatch.setattr(main, "telugu_limiter", RateLimiter())
    yield
    main.app.dependency_overrides.clear()


def voice_file(tmp_path):
    path = tmp_path / "voice.onnx"
    path.write_bytes(b"model")
    (tmp_path / "voice.onnx.json").write_text("{}", encoding="utf-8")
    return path


@pytest.mark.parametrize(
    ("written", "spoken"),
    [
        ("కార్బన్ డయాక్సైడ్ (CO₂) మరియు నీరు", "కార్బన్ డయాక్సైడ్ మరియు నీరు"),
        ("ద్రవ్యవేగం (momentum) అంటే", "ద్రవ్యవేగం అంటే"),
        ("బలం (ఫోర్స్) అంటే", "బలం (ఫోర్స్) అంటే"),
        ("H₂O నీరు", "H2O నీరు"),
        ("  ఒకటి \n\n రెండు  ", "ఒకటి రెండు"),
    ],
)
def test_speakable_text(written, spoken):
    assert speakable(written) == spoken


def test_voice_is_loaded_once_and_only_when_first_used(tmp_path):
    loads = []
    fake = FakePiper()
    voice = TeluguVoice(voice_file(tmp_path), loader=lambda path: loads.append(path) or fake)
    assert voice.ready() and loads == []
    first = voice.speak("బలం")
    voice.speak("బలం")
    assert len(loads) == 1 and fake.said == ["బలం", "బలం"]
    with wave.open(io.BytesIO(first)) as wav_file:
        assert wav_file.getnframes() == 100


def test_missing_voice_file_is_not_ready(tmp_path):
    voice = TeluguVoice(tmp_path / "none.onnx", loader=lambda path: FakePiper())
    assert not voice.ready()
    with pytest.raises(LLMError):
        voice.speak("బలం")


@pytest.mark.parametrize("text", ["(CO₂)", "   "])
def test_nothing_to_say_is_an_error(tmp_path, text):
    voice = TeluguVoice(voice_file(tmp_path), loader=lambda path: FakePiper())
    with pytest.raises(LLMError):
        voice.speak(text)


def test_a_broken_model_becomes_one_error(tmp_path):
    def broken(path):
        raise RuntimeError("bad model")

    with pytest.raises(LLMError):
        TeluguVoice(voice_file(tmp_path), loader=broken).speak("బలం")


@pytest.mark.parametrize(("medium", "asked"), [("te", True), ("en", False)])
def test_only_telugu_medium_asks_for_spoken_text(medium, asked):
    seen = []

    def ask(system, user, max_tokens):
        seen.append(system)
        return json.dumps(EXPLANATION)

    explain("topic", Profile(class_level=9, board="ap", medium=medium), ask)
    assert ('"spoken"' in seen[0]) is asked


def test_spoken_text_is_optional_and_returned():
    profile = Profile(class_level=9, board="ap", medium="te")
    plain = explain("t", profile, lambda *_: json.dumps(EXPLANATION))
    with_speech = explain("t", profile, lambda *_: json.dumps({**EXPLANATION, "spoken": "మాట"}))
    assert plain is not None and plain.spoken is None
    assert with_speech is not None and with_speech.spoken == "మాట"


def use_voice(speak):
    main.app.dependency_overrides[main.get_telugu_voice] = lambda: speak


def post(text="బలం", lang="te"):
    return client.post("/api/speak", json={"text": text, "lang": lang})


def test_pack_reports_the_telugu_voice():
    use_voice(None)
    assert client.get("/api/pack").json()["tts_te"] == "unavailable"
    use_voice(lambda text: b"RIFF")
    assert client.get("/api/pack").json()["tts_te"] == "ready"


def test_telugu_speech_needs_no_key():
    use_voice(lambda text: b"RIFF" + text.encode())
    response = post()
    assert response.status_code == 200
    assert response.content.startswith(b"RIFF")
    assert response.headers["content-type"] == "audio/wav"


def test_missing_telugu_voice_is_503():
    use_voice(None)
    assert post().status_code == 503


def test_telugu_speech_failure_and_limits(monkeypatch):
    def broken(text):
        raise LLMError("down")

    use_voice(broken)
    assert post().status_code == 502
    monkeypatch.setattr(main, "telugu_limiter", RateLimiter(per_minute=0))
    assert post().status_code == 429


@pytest.mark.parametrize(("text", "lang"), [("a" * 201, "te"), ("x", "fr")])
def test_speak_rejects_long_text_and_unknown_language(text, lang):
    use_voice(lambda _: b"RIFF")
    assert post(text, lang).status_code == 422
