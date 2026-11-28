import json

import pytest

from app.content import PACK_PATH, Check, load_pack
from app.grade import extract_numbers, grade

CARDS = {card.id: card for card in load_pack(PACK_PATH).cards}
LINE = {"display": "x", "speak": "x"}
FIVE = Check(question=LINE, kind="number", number=5, hint=LINE, solution=LINE)


@pytest.mark.parametrize(
    "said",
    [
        "5",
        "five",
        "ఐదు",
        "అయిదు",
        "aidu",
        "ఫైవ్",
        "౫",
        "10 by 2 equals 5",
        "అయిదు meter per second square",
        "5m",
        "5.",
    ],
)
def test_accepts_five_in_any_form(said):
    assert grade(FIVE, said, 1) == "correct"


@pytest.mark.parametrize(
    ("said", "numbers"),
    [
        ("twenty five", [25]),
        ("twenty-five", [25]),
        ("ఇరవై ఐదు", [25]),
        ("ట్వంటీ ఫైవ్", [25]),
        ("2.5", [2.5]),
        ("one hundred", [1, 100]),
        ("పన్నెండు", [12]),
        ("no number here", []),
        ("రండు", [2]),  # how Whisper spelled "రెండు" in a real call
    ],
)
def test_extract_numbers(said, numbers):
    assert extract_numbers(said) == numbers


def test_wrong_answer_retries_once_then_reveals():
    assert grade(FIVE, "20", 1) == "retry"
    assert grade(FIVE, "20", 2) == "reveal"


@pytest.mark.parametrize("said", ["తెలీదు", "", "   "])
def test_no_number_is_unclear(said):
    assert grade(FIVE, said, 1) == "unclear"


@pytest.mark.parametrize(
    ("card_id", "said", "verdict"),
    [
        ("force", "newton", "correct"),
        ("force", "న్యూటన్", "correct"),
        ("force", "kilogram", "retry"),
        ("first-law", "లేదు", "correct"),
        ("first-law", "no", "correct"),
        ("first-law", "normal ga kaduluthundi", "retry"),
        ("inertia", "ముందుకు పడతాం", "correct"),
        ("inertia", "వెనక్కి", "retry"),
        ("action-reaction", "వెనక్కి కదులుతుంది", "correct"),
        ("momentum-conservation", "మారదు", "correct"),
        ("friction", "వ్యతిరేక దిశలో", "correct"),
        ("friction", "అదే దిశలో", "retry"),
        ("balanced-forces", "సున్నా", "correct"),
        ("second-law", "ఐదు", "correct"),
    ],
)
def test_real_cards(card_id, said, verdict):
    assert grade(CARDS[card_id].check, said, 1) == verdict


@pytest.mark.parametrize("said", ["మొదలుపెట్టదు", "మొదలు పెట్టదు"])
def test_joined_or_split_telugu_verb_is_accepted(said):
    assert grade(CARDS["first-law"].check, said, 1) == "correct"


ANSWERS_PATH = PACK_PATH.parent / "fixtures" / "answers.json"
ANSWERS = json.loads(ANSWERS_PATH.read_text(encoding="utf-8")) if ANSWERS_PATH.exists() else []


@pytest.mark.parametrize("item", ANSWERS, ids=lambda item: item["transcript"])
def test_recorded_answers(item):
    assert grade(CARDS[item["card_id"]].check, item["transcript"], 1) == item["expected"]


def test_empty_keyword_reply_is_unclear():
    assert grade(CARDS["force"].check, "", 1) == "unclear"
