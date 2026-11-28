import json

import pytest
from fastapi.testclient import TestClient

from app import main
from app.ai import Profile, explain
from app.limits import RateLimiter
from app.llm import LLMError, Settings, complete, settings_from_env
from app.speech import speak, transcribe

client = TestClient(main.app)
ENV = {"LLM_BASE_URL": "https://example.test/v1", "LLM_API_KEY": "k", "LLM_MODEL": "m"}
SETTINGS = Settings("https://example.test/v1", "k", "m", stt_model="stt-x", tts_model="tts-x")
WAV = b"RIFF....WAVE"


@pytest.fixture(autouse=True)
def fresh_limits(monkeypatch):
    monkeypatch.setattr(main, "stt_limiter", RateLimiter())
    monkeypatch.setattr(main, "tts_limiter", RateLimiter())
    yield
    main.app.dependency_overrides.clear()


def recording_transport(reply: bytes):
    calls = []

    def transport(url, headers, body, timeout):
        calls.append((url, headers, body))
        return reply

    return transport, calls


def test_optional_settings_default_to_off():
    settings = settings_from_env(ENV)
    assert settings is not None
    assert (settings.reasoning_effort, settings.stt_model, settings.tts_model) == ("", "", "")


def test_optional_settings_are_read_and_placeholders_ignored():
    env = {**ENV, "LLM_REASONING_EFFORT": "low", "STT_MODEL": "s", "TTS_MODEL": "replace-with-x"}
    settings = settings_from_env(env)
    assert settings is not None
    assert (settings.reasoning_effort, settings.stt_model, settings.tts_model) == ("low", "s", "")


@pytest.mark.parametrize(("effort", "sent"), [("low", True), ("", False)])
def test_reasoning_effort_is_sent_only_when_set(effort, sent):
    reply = json.dumps({"choices": [{"message": {"content": "hi"}}]}).encode()
    transport, calls = recording_transport(reply)
    settings = Settings("https://example.test/v1", "k", "m", reasoning_effort=effort)
    complete(settings, "s", "u", 10, transport)
    assert ("reasoning_effort" in json.loads(calls[0][2])) is sent


def test_an_answer_without_the_topic_flag_is_accepted():
    reply = json.dumps({"title": "T", "steps": ["a"], "example": "e"})
    profile = Profile(class_level=9, board="ap", medium="te")
    assert explain("cell", profile, lambda *_: reply) is not None


def test_transcribe_sends_the_audio_and_language():
    transport, calls = recording_transport(json.dumps({"text": " బలం "}).encode())
    assert transcribe(SETTINGS, b"AUDIO", "audio/webm", "te", transport) == "బలం"
    url, headers, body = calls[0]
    assert url == "https://example.test/v1/audio/transcriptions"
    assert headers["Content-Type"].startswith("multipart/form-data; boundary=")
    for piece in (b'name="model"\r\n\r\nstt-x', b'name="language"\r\n\r\nte', b"verbose_json",
                  b'filename="audio.webm"', b"AUDIO"):  # fmt: skip
        assert piece in body
    assert body.endswith(b"--\r\n")


def test_transcribe_drops_words_invented_on_silence():
    segments = [
        {"text": "ఐదు", "no_speech_prob": 0.1},
        {"text": " thank you", "no_speech_prob": 0.9},
    ]
    reply = json.dumps({"text": "ఐదు thank you", "segments": segments}).encode()
    assert transcribe(SETTINGS, b"x", "audio/ogg", "te", lambda *_: reply) == "ఐదు"


def test_transcript_is_capped():
    reply = json.dumps({"text": "a" * 2000}).encode()
    assert len(transcribe(SETTINGS, b"x", "audio/wav", "en", lambda *_: reply)) == 500


@pytest.mark.parametrize("reply", [b"not json", b"{}", b'{"text": 5}'])
def test_bad_transcription_reply_is_one_error(reply):
    with pytest.raises(LLMError):
        transcribe(SETTINGS, b"x", "audio/webm", "te", lambda *_: reply)


def test_speak_returns_wav_and_strips_voice_directions():
    transport, calls = recording_transport(WAV)
    assert speak(SETTINGS, "[shout] hello", transport) == WAV
    body = json.loads(calls[0][2])
    assert calls[0][0] == "https://example.test/v1/audio/speech"
    assert (body["model"], body["response_format"], body["input"]) == ("tts-x", "wav", "shout hello")


def test_speak_rejects_a_reply_that_is_not_audio():
    with pytest.raises(LLMError):
        speak(SETTINGS, "hello", lambda *_: b'{"error": "x"}')


def use_speech(stt=None, tts=None):
    main.app.dependency_overrides[main.get_stt] = lambda: stt
    main.app.dependency_overrides[main.get_tts] = lambda: tts


def post_audio(data=b"AUDIO", content_type="audio/webm;codecs=opus", lang="te"):
    url = f"/api/transcribe?lang={lang}"
    return client.post(url, content=data, headers={"content-type": content_type})


def test_pack_reports_speech_features():
    use_speech()
    body = client.get("/api/pack").json()
    assert (body["stt"], body["tts"]) == ("key not set", "key not set")
    use_speech(stt=lambda *_: "x", tts=lambda _: WAV)
    body = client.get("/api/pack").json()
    assert (body["stt"], body["tts"]) == ("ready", "ready")


def test_speech_routes_say_key_not_set():
    use_speech()
    assert post_audio().json() == {"detail": "key not set"}
    assert client.post("/api/speak", json={"text": "hi"}).status_code == 503


def test_transcribe_route_passes_type_and_language():
    seen = []
    use_speech(stt=lambda *args: seen.append(args) or "ఐదు")
    assert post_audio().json() == {"text": "ఐదు"}
    assert seen == [(b"AUDIO", "audio/webm", "te")]


@pytest.mark.parametrize(
    ("kwargs", "status"),
    [
        ({"content_type": "text/plain"}, 415),
        ({"data": b""}, 422),
        ({"lang": "fr"}, 422),
        ({"data": b"x" * 1_000_001}, 413),
    ],
)
def test_transcribe_route_rejects_bad_uploads(kwargs, status):
    use_speech(stt=lambda *_: "x")
    assert post_audio(**kwargs).status_code == status


def test_chunked_upload_is_capped_without_a_length_header():
    use_speech(stt=lambda *_: "x")
    chunks = (b"x" * 600_000 for _ in range(2))
    headers = {"content-type": "audio/webm"}
    response = client.post("/api/transcribe?lang=te", content=chunks, headers=headers)
    assert response.status_code == 413


def test_speak_route_returns_audio():
    use_speech(tts=lambda text: WAV)
    response = client.post("/api/speak", json={"text": "hi"})
    assert (response.content, response.headers["content-type"]) == (WAV, "audio/wav")
    assert client.post("/api/speak", json={"text": "a" * 201}).status_code == 422


def test_speech_failures_are_502_and_limited(monkeypatch):
    def broken(*_):
        raise LLMError("down")

    use_speech(stt=broken, tts=broken)
    assert post_audio().status_code == 502
    assert client.post("/api/speak", json={"text": "hi"}).status_code == 502
    monkeypatch.setattr(main, "stt_limiter", RateLimiter(per_minute=0))
    assert post_audio().status_code == 429


def test_csp_allows_playing_returned_audio():
    assert "media-src 'self' blob:" in client.get("/api/health").headers["content-security-policy"]
