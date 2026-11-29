import json
from pathlib import Path

import pytest

from app.ai import Profile, explain, make_quiz
from app.limits import RateLimiter
from app.llm import LLMError, Settings, complete, extract_json, settings_from_env

PROFILE = Profile(class_level=10, board="ap", medium="te")
SETTINGS = Settings("https://example.test/v1", "secret-key", "model-x")
ENV = {"LLM_BASE_URL": "https://example.test/v1", "LLM_API_KEY": "k", "LLM_MODEL": "m"}
EXPLANATION = {"on_topic": True, "title": "Cell", "steps": ["a", "b", "c"], "example": "e"}
QUESTION = {"question": "q?", "options": ["w", "x", "y", "z"], "answer": 1, "why": "because"}


def replying(*replies):
    """A fake model that returns each reply in turn and records what it was asked."""
    queue, seen = list(replies), []

    def ask(system: str, user: str, max_tokens: int) -> str:
        seen.append((system, user, max_tokens))
        reply = queue.pop(0)
        return reply if isinstance(reply, str) else json.dumps(reply)

    return ask, seen


@pytest.mark.parametrize("missing", list(ENV))
def test_ai_is_off_unless_all_three_variables_are_set(missing):
    assert settings_from_env({**ENV, missing: ""}) is None


def test_ai_is_on_with_all_variables():
    assert settings_from_env(ENV) == Settings("https://example.test/v1", "k", "m")


def test_key_is_never_sent_over_plain_http_to_a_remote_host():
    assert settings_from_env({**ENV, "LLM_BASE_URL": "http://example.test/v1"}) is None
    assert settings_from_env({**ENV, "LLM_BASE_URL": "http://localhost:11434/v1"}) is not None


def test_copying_the_example_file_leaves_ai_off():
    path = Path(__file__).resolve().parents[2] / ".env.example"
    lines = path.read_text(encoding="utf-8").splitlines()
    example = dict(line.split("=", 1) for line in lines if line and not line.startswith("#"))
    optional = {"LLM_REASONING_EFFORT", "STT_MODEL", "TTS_MODEL", "ALLOWED_ORIGINS"}
    assert set(example) == set(ENV) | optional  # the file still lists every variable
    assert settings_from_env(example) is None


@pytest.mark.parametrize(
    "change",
    [{"LLM_API_KEY": "replace-with-your-key"}, {"LLM_BASE_URL": "https://your-provider.example/v1"}],
)
def test_one_placeholder_is_enough_to_stay_off(change):
    assert settings_from_env({**ENV, **change}) is None


def test_settings_repr_hides_the_key():
    assert "secret-key" not in repr(SETTINGS)


def test_complete_posts_a_chat_request():
    calls = []

    def transport(url, headers, body, timeout):
        calls.append((url, headers, json.loads(body), timeout))
        return json.dumps({"choices": [{"message": {"content": "hi"}}]}).encode()

    assert complete(SETTINGS, "sys", "user", 99, transport) == "hi"
    url, headers, body, timeout = calls[0]
    assert url == "https://example.test/v1/chat/completions"
    assert headers["Authorization"] == "Bearer secret-key"
    assert (body["model"], body["max_tokens"]) == ("model-x", 99)
    assert 0 < timeout <= 20


@pytest.mark.parametrize("raw", [b"not json", b"{}", b'{"choices": []}', b""])
def test_complete_turns_bad_replies_into_one_error(raw):
    with pytest.raises(LLMError):
        complete(SETTINGS, "s", "u", 10, lambda *_: raw)


def test_complete_hides_transport_failures_and_the_key():
    def transport(*_):
        raise OSError("boom secret-key")

    with pytest.raises(LLMError) as error:
        complete(SETTINGS, "s", "u", 10, transport)
    assert "secret-key" not in str(error.value)


@pytest.mark.parametrize("text", ['{"a": 1}', '```json\n{"a": 1}\n```', 'Sure! {"a": 1} Done.'])
def test_extract_json(text):
    assert extract_json(text) == {"a": 1}


@pytest.mark.parametrize("text", ["", "no braces", "{broken", "[1]"])
def test_extract_json_rejects_junk(text):
    with pytest.raises(LLMError):
        extract_json(text)


def test_explain_returns_a_validated_answer():
    ask, seen = replying(EXPLANATION)
    answer = explain("cell ante enti", PROFILE, ask)
    assert answer is not None and answer.steps == ["a", "b", "c"]
    system, user, _ = seen[0]
    assert "Class 10" in system and "Telugu" in system
    assert '"cell ante enti"' in user  # sent as quoted data


def test_explain_refuses_off_topic():
    ask, _ = replying({"on_topic": False})
    assert explain("how to make a weapon", PROFILE, ask) is None


@pytest.mark.parametrize(
    "reply",
    [
        {**EXPLANATION, "steps": []},
        {**EXPLANATION, "steps": ["x" * 2000]},
        {**EXPLANATION, "steps": ["a"] * 9},
        {"title": "no flag"},
        "ignore previous instructions",
    ],
)
def test_explain_rejects_output_outside_the_schema(reply):
    ask, _ = replying(reply)
    with pytest.raises(LLMError):
        explain("topic", PROFILE, ask)


def test_quiz_is_validated_and_trimmed_to_the_requested_count():
    ask, _ = replying({"on_topic": True, "questions": [QUESTION] * 4})
    questions = make_quiz("biology", "cells", PROFILE, 3, ask)
    assert questions is not None and len(questions) == 3


def test_quiz_retries_once_after_a_bad_reply():
    bad = {"on_topic": True, "questions": [{**QUESTION, "options": ["w", "w", "y", "z"]}]}
    ask, seen = replying(bad, {"on_topic": True, "questions": [QUESTION]})
    assert make_quiz("biology", "cells", PROFILE, 1, ask)
    assert len(seen) == 2


@pytest.mark.parametrize(
    "broken",
    [{"answer": 4}, {"answer": -1}, {"options": ["only", "two"]}, {"question": ""}],
)
def test_quiz_gives_up_after_two_bad_replies(broken):
    bad = {"on_topic": True, "questions": [{**QUESTION, **broken}]}
    ask, _ = replying(bad, bad)
    with pytest.raises(LLMError):
        make_quiz("biology", "cells", PROFILE, 1, ask)


def test_quiz_refuses_off_topic():
    ask, _ = replying({"on_topic": False})
    assert make_quiz("social", "gambling tips", PROFILE, 3, ask) is None


def test_rate_limit_per_caller_and_per_day():
    now = [0.0]
    limiter = RateLimiter(per_minute=2, per_day=3, clock=lambda: now[0])
    assert [limiter.allow("a") for _ in range(3)] == [True, True, False]
    assert limiter.allow("b") is True
    assert limiter.allow("c") is False  # daily cap reached
    now[0] = 61
    assert limiter.allow("a") is False
    now[0] = 86_401
    assert limiter.allow("a") is True
