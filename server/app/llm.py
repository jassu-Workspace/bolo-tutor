"""A small client for any OpenAI-compatible chat endpoint. Standard library only."""

import http.client
import json
import re
import urllib.error
import urllib.request
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from urllib.parse import urlsplit

TIMEOUT_SECONDS = 15.0
MAX_REPLY_BYTES = 5_000_000  # speech replies are WAV files
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "host.docker.internal"}

Transport = Callable[[str, dict[str, str], bytes, float], bytes]


class LLMError(Exception):
    """The model could not give a usable answer. The message never contains the key."""


@dataclass(frozen=True)
class Settings:
    base_url: str
    api_key: str = field(repr=False)
    model: str
    reasoning_effort: str = ""  # sent only when set, for reasoning models
    stt_model: str = ""  # empty: the browser does speech recognition
    tts_model: str = ""  # empty: saved clips and browser voices only


def settings_from_env(env: Mapping[str, str]) -> Settings | None:
    base_url, api_key, model = (
        env.get(name, "").strip() for name in ("LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL")
    )
    if not (base_url and api_key and model):
        return None
    parts = urlsplit(base_url)
    # A copied .env.example must behave like no key at all.
    if "replace-with" in api_key + model or (parts.hostname or "").endswith(".example"):
        return None
    # The key travels in a header, so plain HTTP is allowed for a local model only.
    if parts.scheme != "https" and not (parts.scheme == "http" and parts.hostname in LOCAL_HOSTS):
        return None
    effort, stt_model, tts_model = (
        "" if "replace-with" in value else value
        for value in (
            env.get(name, "").strip()
            for name in ("LLM_REASONING_EFFORT", "STT_MODEL", "TTS_MODEL")
        )
    )
    return Settings(base_url.rstrip("/"), api_key, model, effort, stt_model, tts_model)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None  # a redirect would carry the Authorization header to another host


def _error_code(error: urllib.error.HTTPError) -> str:
    """The provider's short error code, such as "model_terms_required". Nothing else."""
    try:
        code = str(json.loads(error.read(2000))["error"]["code"])
    except (OSError, ValueError, KeyError, TypeError):
        return ""
    return code if re.fullmatch(r"[a-z0-9_]{1,60}", code) else ""


def urllib_transport(url: str, headers: dict[str, str], body: bytes, timeout: float) -> bytes:
    request = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.build_opener(_NoRedirect).open(request, timeout=timeout) as response:
            return response.read(MAX_REPLY_BYTES)
    except urllib.error.HTTPError as error:
        raise LLMError(f"HTTP {error.code} {_error_code(error)}".strip()) from None


def complete(
    settings: Settings,
    system: str,
    user: str,
    max_tokens: int,
    transport: Transport = urllib_transport,
) -> str:
    body = {
        "model": settings.model,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "max_tokens": max_tokens,
        "temperature": 0.2,
    }
    if settings.reasoning_effort:
        body["reasoning_effort"] = settings.reasoning_effort
    headers = {
        "Authorization": f"Bearer {settings.api_key}",
        "Content-Type": "application/json",
        "User-Agent": "vaani-tutor",
    }
    try:
        raw = transport(
            f"{settings.base_url}/chat/completions",
            headers,
            json.dumps(body).encode(),
            TIMEOUT_SECONDS,
        )
        content = json.loads(raw)["choices"][0]["message"]["content"]
    # Network, HTTP and shape errors all mean "no answer".
    except (
        OSError,
        http.client.HTTPException,
        ValueError,
        KeyError,
        IndexError,
        TypeError,
    ) as error:
        raise LLMError(f"model request failed: {type(error).__name__}") from None
    if not isinstance(content, str):
        raise LLMError("model reply had no text")
    return content


def extract_json(text: str) -> dict:
    """Models often wrap JSON in prose or code fences."""
    start, end = text.find("{"), text.rfind("}")
    try:
        value = json.loads(text[start : end + 1]) if 0 <= start < end else None
    except json.JSONDecodeError:
        value = None
    if not isinstance(value, dict):
        raise LLMError("model reply was not a JSON object")
    return value
