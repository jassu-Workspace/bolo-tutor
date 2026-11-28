import json

import pytest
from fastapi.testclient import TestClient

from app import main
from app.limits import RateLimiter
from app.llm import LLMError

client = TestClient(main.app)
PROFILE = {"class_level": 10, "board": "ap", "medium": "te"}
OFF_PACK = "కిరణజన్య సంయోగక్రియ అంటే ఏంటి"
EXPLANATION = {"on_topic": True, "title": "T", "steps": ["a", "b"], "example": "e"}
QUESTION = {"question": "q?", "options": ["w", "x", "y", "z"], "answer": 1, "why": "because"}


@pytest.fixture(autouse=True)
def fresh_state(monkeypatch):
    monkeypatch.setattr(main, "limiter", RateLimiter())
    yield
    main.app.dependency_overrides.clear()


def use_model(*replies):
    queue, calls = list(replies), []

    def ask(system, user, max_tokens):
        calls.append(user)
        reply = queue.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return json.dumps(reply)

    main.app.dependency_overrides[main.get_model] = lambda: ask
    return calls


def no_model():
    main.app.dependency_overrides[main.get_model] = lambda: None


def ask_api(transcript, **extra):
    return client.post("/api/ask", json={"transcript": transcript, "profile": PROFILE, **extra})


def start_quiz(**changes):
    body = {"subject": "biology", "topic": "cells", "count": 1, "profile": PROFILE, **changes}
    return client.post("/api/quiz", json=body)


def test_pack_says_when_the_key_is_not_set():
    no_model()
    assert client.get("/api/pack").json()["ai"] == "key not set"
    use_model()
    assert client.get("/api/pack").json()["ai"] == "ready"


def test_without_a_key_an_unknown_topic_is_refused_as_before():
    no_model()
    body = ask_api(OFF_PACK).json()
    assert body["status"] == "out_of_scope"
    assert body["generated"] is None


def test_a_reviewed_lesson_wins_over_the_model():
    calls = use_model()
    assert ask_api("న్యూటన్ రెండో నియమం").json()["status"] == "answer"
    assert calls == []


def test_unknown_topic_gets_a_labelled_generated_answer():
    use_model(EXPLANATION)
    body = ask_api(OFF_PACK).json()
    assert body["status"] == "generated"
    expected = {"title": "T", "steps": ["a", "b"], "example": "e", "spoken": None}
    assert body["generated"] == expected
    assert body["card"] is None


def test_model_refusal_stays_a_refusal():
    use_model({"on_topic": False})
    body = ask_api(OFF_PACK).json()
    assert (body["status"], body["ai_failed"]) == ("out_of_scope", False)


def test_model_failure_keeps_the_screen_working():
    use_model(LLMError("down"))
    body = ask_api(OFF_PACK).json()
    assert (body["status"], body["ai_failed"]) == ("out_of_scope", True)


def test_a_doubt_between_lessons_offers_the_lessons_not_the_model():
    calls = use_model()
    body = ask_api("force").json()
    assert (body["status"], len(body["suggestions"])) == ("ambiguous", 2)
    assert calls == []


def test_a_word_shared_with_another_subject_goes_to_the_model():
    use_model(EXPLANATION)
    body = ask_api("chemical reaction ante enti").json()
    assert body["status"] == "generated"
    assert [s["id"] for s in body["suggestions"]] == ["action-reaction"]


def test_ai_requests_are_rate_limited(monkeypatch):
    monkeypatch.setattr(main, "limiter", RateLimiter(per_minute=1, per_day=10))
    use_model(EXPLANATION)
    assert ask_api(OFF_PACK).status_code == 200
    assert ask_api(OFF_PACK).status_code == 429


@pytest.mark.parametrize(
    "profile",
    [{**PROFILE, "class_level": 8}, {**PROFILE, "board": "x"}, {**PROFILE, "name": "Ravi"}],
)
def test_profile_accepts_only_known_fields_and_values(profile):
    no_model()
    response = client.post("/api/ask", json={"transcript": "force", "profile": profile})
    assert response.status_code == 422


def test_quiz_without_a_key_says_so():
    no_model()
    response = start_quiz()
    assert (response.status_code, response.json()["detail"]) == (503, "key not set")


def test_quiz_hides_the_answers_until_the_student_replies():
    use_model({"on_topic": True, "questions": [QUESTION]})
    body = start_quiz().json()
    assert body["questions"] == [{"question": "q?", "options": ["w", "x", "y", "z"]}]
    url = "/api/quiz/answer"
    base = {"quiz_id": body["quiz_id"], "index": 0}

    unclear = client.post(url, json={**base, "transcript": "no idea"}).json()
    assert unclear == {"verdict": "unclear", "chosen": None, "answer": None, "why": None}

    wrong = client.post(url, json={**base, "choice": 0}).json()
    assert wrong == {"verdict": "wrong", "chosen": 0, "answer": 1, "why": "because"}

    right = client.post(url, json={**base, "transcript": "option b"}).json()
    assert right["verdict"] == "correct"


@pytest.mark.parametrize(
    "answer",
    [
        {},
        {"transcript": "b", "choice": 1},
        {"choice": 4},
        {"transcript": ""},
    ],
)
def test_quiz_answer_needs_exactly_one_valid_reply(answer):
    body = {"quiz_id": "x" * 22, "index": 0, **answer}
    assert client.post("/api/quiz/answer", json=body).status_code == 422


def test_unknown_quiz_or_question_is_404():
    missing = {"quiz_id": "x" * 22, "index": 0, "choice": 0}
    assert client.post("/api/quiz/answer", json=missing).status_code == 404
    use_model({"on_topic": True, "questions": [QUESTION]})
    quiz_id = start_quiz().json()["quiz_id"]
    past_end = {"quiz_id": quiz_id, "index": 5, "choice": 0}
    assert client.post("/api/quiz/answer", json=past_end).status_code == 404


@pytest.mark.parametrize(
    ("replies", "status"),
    [([{"on_topic": False}], 422), ([LLMError("down"), LLMError("down")], 502)],
)
def test_quiz_failures_have_clear_codes(replies, status):
    use_model(*replies)
    assert start_quiz().status_code == status


@pytest.mark.parametrize(
    "changes", [{"subject": "cooking"}, {"count": 0}, {"count": 11}, {"topic": ""}]
)
def test_quiz_rejects_bad_requests(changes):
    use_model()
    assert start_quiz(**changes).status_code == 422
