import pytest
from fastapi.testclient import TestClient

from app.content import PACK_PATH, load_pack
from app.main import app

client = TestClient(app)
PACK = load_pack(PACK_PATH)


def ask(transcript: str):
    return client.post("/api/ask", json={"transcript": transcript})


def check(card_id: str, transcript: str, attempt: int = 1):
    body = {"card_id": card_id, "transcript": transcript, "attempt": attempt}
    return client.post("/api/check", json=body)


def test_pack_lists_cards_and_phrases():
    body = client.get("/api/pack").json()
    assert body["chapter"] == PACK.chapter
    assert [c["id"] for c in body["cards"]] == [c.id for c in PACK.cards]
    assert body["phrases"]["correct"] == {
        "display": PACK.phrases["correct"].display,
        "clip": PACK.phrases["correct"].clip,
    }


def test_card_view_never_exposes_answers_or_aliases():
    body = client.get("/api/cards/second-law").json()
    assert set(body) == {"id", "title", "steps", "example", "check"}
    assert set(body["check"]) == {"question", "hint", "solution"}
    assert len(body["steps"]) == 3
    assert set(body["steps"][0]) == {"display", "clip"}


def test_known_doubt_is_answered():
    body = ask("న్యూటన్ రెండో నియమం అంటే ఏంటి").json()
    assert body["status"] == "answer"
    assert body["card"]["id"] == "second-law"
    assert body["suggestions"] == []


def test_ambiguous_doubt_suggests_two_cards():
    body = ask("force").json()
    assert body["status"] == "ambiguous"
    assert body["card"] is None
    assert len(body["suggestions"]) == 2
    assert set(body["suggestions"][0]) == {"id", "title"}


def test_out_of_chapter_doubt_is_refused():
    body = ask("కిరణజన్య సంయోగక్రియ అంటే ఏంటి").json()
    assert body == {
        "status": "out_of_scope",
        "card": None,
        "suggestions": [],
        "generated": None,
        "ai_failed": False,
    }


@pytest.mark.parametrize("transcript", ["", "a" * 501])
def test_ask_rejects_bad_length(transcript):
    assert ask(transcript).status_code == 422


def test_ask_rejects_unknown_fields():
    response = client.post("/api/ask", json={"transcript": "force", "debug": True})
    assert response.status_code == 422


def test_check_grades_the_reply():
    assert check("second-law", "ఐదు").json() == {"verdict": "correct"}
    assert check("second-law", "20").json() == {"verdict": "retry"}
    assert check("second-law", "20", 2).json() == {"verdict": "reveal"}


@pytest.mark.parametrize("attempt", [0, 3])
def test_check_rejects_bad_attempt(attempt):
    assert check("second-law", "5", attempt).status_code == 422


def test_unknown_card_is_404():
    assert client.get("/api/cards/nope").status_code == 404
    assert check("nope", "5").status_code == 404


def test_oversized_body_is_rejected():
    response = client.post("/api/ask", json={"transcript": "a" * 20_000})
    assert response.status_code == 413
    assert "content-security-policy" in response.headers


def test_audio_route_does_not_leave_the_audio_folder():
    assert client.get("/audio/..%2Fforce-and-motion.json").status_code == 404
