"""Speech-to-text and text-to-speech through an OpenAI-compatible audio API.

Audio is held in memory for one request. It is never stored or logged.
"""

import json
import secrets

from app.llm import TIMEOUT_SECONDS, LLMError, Settings, Transport, urllib_transport

AUDIO_TYPES = {
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/mp4": "mp4",
    "audio/wav": "wav",
    "audio/mpeg": "mp3",
}
# Spelling hints, so lesson terms come back the way the matcher expects them.
HINTS = {
    "te": "న్యూటన్ నియమం, బలం, ద్రవ్యరాశి, త్వరణం, జడత్వం, ద్రవ్యవేగం, ఘర్షణ",
    "en": "Newton's law, force, mass, acceleration, inertia, momentum, friction",
}
MAX_SILENCE_PROBABILITY = 0.6
MAX_TRANSCRIPT = 500
MAX_SPEECH_CHARS = 200  # the strictest provider limit
VOICE = "hannah"  # shortcut: one provider's voice name. Make it a setting for another provider.


def _multipart(fields: dict[str, str], filename: str, content_type: str, data: bytes):
    boundary = f"vaani{secrets.token_hex(16)}"
    parts = [
        f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
        for name, value in fields.items()
    ]
    head = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode()
    body = b"".join(parts) + head + data + f"\r\n--{boundary}--\r\n".encode()
    return body, f"multipart/form-data; boundary={boundary}"


def _post(settings: Settings, path: str, content_type: str, body: bytes, transport: Transport):
    headers = {
        "Authorization": f"Bearer {settings.api_key}",
        "Content-Type": content_type,
        "User-Agent": "vaani-tutor",
    }
    try:
        return transport(f"{settings.base_url}{path}", headers, body, TIMEOUT_SECONDS)
    except OSError as error:
        raise LLMError(f"speech request failed: {type(error).__name__}") from None


def transcribe(
    settings: Settings,
    audio: bytes,
    content_type: str,
    language: str,
    transport: Transport = urllib_transport,
) -> str:
    fields = {
        "model": settings.stt_model,
        "language": language,
        "response_format": "verbose_json",
        "temperature": "0",
        "prompt": HINTS[language],
    }
    filename = f"audio.{AUDIO_TYPES[content_type]}"
    body, body_type = _multipart(fields, filename, content_type, audio)
    raw = _post(settings, "/audio/transcriptions", body_type, body, transport)
    try:
        reply = json.loads(raw)
        text = reply["text"]
        segments = reply.get("segments")
        if segments:  # the model invents words on silence, and says how likely that is
            text = "".join(
                segment["text"]
                for segment in segments
                if segment.get("no_speech_prob", 0) <= MAX_SILENCE_PROBABILITY
            )
        return text.strip()[:MAX_TRANSCRIPT]
    except (ValueError, KeyError, TypeError, AttributeError):
        raise LLMError("transcription reply was not understood") from None


def speak(settings: Settings, text: str, transport: Transport = urllib_transport) -> bytes:
    body = {
        "model": settings.tts_model,
        "voice": VOICE,
        # Square brackets steer the voice on some models, so generated text must not carry them.
        "input": text.replace("[", "").replace("]", "")[:MAX_SPEECH_CHARS],
        "response_format": "wav",
    }
    raw = _post(settings, "/audio/speech", "application/json", json.dumps(body).encode(), transport)
    if not raw.startswith(b"RIFF"):
        raise LLMError("speech reply was not audio")
    return raw
