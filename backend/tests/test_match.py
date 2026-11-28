import json

import pytest

from app.content import PACK_PATH, load_pack
from app.match import match, normalize

CARDS = load_pack(PACK_PATH).cards
FIXTURES_PATH = PACK_PATH.parent / "fixtures" / "transcripts.json"
FIXTURES = (
    json.loads(FIXTURES_PATH.read_text(encoding="utf-8")) if FIXTURES_PATH.exists() else []
)


def test_normalize_keeps_telugu_marks():
    assert normalize("నియమం?") == "నియమం"


def test_normalize_drops_zero_width_characters_and_symbols():
    assert normalize("F = MA‌!") == "f ma"


@pytest.mark.parametrize(
    ("said", "card_id"),
    [
        ("న్యూటన్ రెండో నియమం అంటే ఏంటి", "second-law"),
        ("Newton second law ante enti", "second-law"),
        ("న్యూటన్ సెకండ్ లా చెప్పు", "second-law"),
        ("న్యూటన్ మొదటి నియమం", "first-law"),
        ("third law ante enti", "third-law"),
        ("బలం అంటే ఏంటి", "force"),
        ("సమతుల్య బలాలు అంటే ఏంటి", "balanced-forces"),
        ("జడత్వం అంటే ఏంటి", "inertia"),
        ("what is inertia", "inertia"),
        ("mass and inertia", "mass-inertia"),
        ("momentum ante enti", "momentum"),
        ("ద్రవ్యవేగ నిత్యత్వ నియమం", "momentum-conservation"),
        ("conservation of momentum", "momentum-conservation"),
        ("F = ma లెక్క చెప్పు", "f-equals-ma"),
        ("action reaction example", "action-reaction"),
        ("ఘర్షణ అంటే ఏంటి", "friction"),
    ],
)
def test_answers_known_doubts(said, card_id):
    result = match(said, CARDS)
    assert (result.status, result.card_ids) == ("answer", [card_id])


@pytest.mark.parametrize(
    "said",
    [
        "కిరణజన్య సంయోగక్రియ అంటే ఏంటి",
        "electric current ante enti",
        "అక్బర్ ఎవరు",
        "",
    ],
)
def test_never_answers_out_of_chapter(said):
    assert match(said, CARDS).status == "out_of_scope"


@pytest.mark.parametrize(
    "said",
    [
        "chemical reaction ante enti",
        "కెమికల్ రియాక్షన్ అంటే ఏంటి",
        "రసాయన ప్రతిచర్య అంటే ఏంటి",
        "balanced chemical equation",
        "సమతుల్య ఆహారం అంటే ఏంటి",
        "law of conservation of energy",
        "శక్తి నిత్యత్వ నియమం",
        "ద్రవ్యరాశి నిత్యత్వ నియమం",
    ],
)
def test_words_shared_with_other_subjects_never_answer_alone(said):
    assert match(said, CARDS).status != "answer"


@pytest.mark.parametrize(
    ("said", "card_id"),
    [
        ("balanced force ante enti", "balanced-forces"),
        ("balanced and unbalanced forces", "balanced-forces"),
        ("అసమతుల్య బలం అంటే ఏంటి", "balanced-forces"),
        ("momentum conservation", "momentum-conservation"),
        ("మొమెంటం కన్జర్వేషన్", "momentum-conservation"),
        ("యాక్షన్ రియాక్షన్ ఉదాహరణ", "action-reaction"),
    ],
)
def test_physics_phrases_still_answer(said, card_id):
    result = match(said, CARDS)
    assert (result.status, result.card_ids) == ("answer", [card_id])


def test_f_equals_ma_alias_needs_a_word_start():
    assert "f-equals-ma" not in match("law of mass", CARDS).card_ids


def test_refuses_unrelated_question():
    result = match("కిరణజన్య సంయోగక్రియ అంటే ఏంటి", CARDS)
    assert (result.status, result.card_ids) == ("out_of_scope", [])


def test_generic_word_is_ambiguous_with_two_suggestions():
    result = match("force", CARDS)
    assert result.status == "ambiguous"
    assert len(result.card_ids) == 2


@pytest.mark.parametrize("item", FIXTURES, ids=lambda item: item["transcript"])
def test_recorded_transcripts(item):
    result = match(item["transcript"], CARDS)
    if item["expected"] is None:
        assert result.status != "answer"
    else:
        assert (result.status, result.card_ids) == ("answer", [item["expected"]])
