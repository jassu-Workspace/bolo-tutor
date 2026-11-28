import pytest
from pydantic import ValidationError

from app.content import PACK_PATH, PHRASE_KEYS, Check, load_pack, spoken_lines

LINE = {"display": "x", "speak": "x"}


def test_pack_loads():
    pack = load_pack(PACK_PATH)
    ids = [card.id for card in pack.cards]
    assert len(ids) == len(set(ids))
    assert len(ids) >= 6
    assert set(PHRASE_KEYS) <= set(pack.phrases)


def test_number_check_requires_number():
    with pytest.raises(ValidationError):
        Check(question=LINE, kind="number", hint=LINE, solution=LINE)


def test_keyword_check_requires_accept_words():
    with pytest.raises(ValidationError):
        Check(question=LINE, kind="keyword", hint=LINE, solution=LINE)


def test_clip_name_is_hash_of_spoken_text():
    line = load_pack(PACK_PATH).phrases["correct"]
    assert len(line.clip) == 16
    assert int(line.clip, 16) >= 0


def test_spoken_lines_cover_phrases_and_cards():
    pack = load_pack(PACK_PATH)
    # 3 steps, 1 example, question, hint, solution per card
    assert len(spoken_lines(pack)) == len(pack.phrases) + 7 * len(pack.cards)


def test_speak_text_has_no_latin_letters_or_digits():
    # The Telugu voice mispronounces Latin script and reads digits unreliably.
    for line in spoken_lines(load_pack(PACK_PATH)):
        assert not any(ch.isascii() and ch.isalnum() for ch in line.speak), line.speak
