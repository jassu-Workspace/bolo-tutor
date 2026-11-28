import pytest

from app.quiz import QuizStore, grade_choice

WORDS = ["Mitochondria", "Nucleus", "Ribosome", "Chloroplast"]
NUMBERS = ["5", "10", "2", "20"]


@pytest.mark.parametrize(
    ("said", "index"),
    [
        ("nucleus", 1),
        ("the answer is Chloroplast", 3),
        ("option two", 1),
        ("option b", 1),
        ("ఆప్షన్ సీ", 2),
        ("b", 1),
        ("బీ", 1),
        ("a", 0),
        ("2", 1),
        ("రెండు", 1),
        ("second one", 1),
        ("మూడో ఆప్షన్", 2),
        ("రండో ఆప్షన్", 1),
        ("four", 3),
        ("photosynthesis", None),
        ("it is a cell", None),
        ("nucleus or ribosome", None),
        ("nine", None),
        ("", None),
    ],
)
def test_choice_by_text_letter_or_position(said, index):
    assert grade_choice(said, WORDS) == index


@pytest.mark.parametrize(
    ("said", "index"),
    [
        ("10", 1),
        ("ten", 1),
        ("ఐదు", 0),
        ("2", 2),  # a bare number is a value when the options are numbers
        ("option 2", 1),
        ("option b", 1),
        ("seven", None),
    ],
)
def test_choice_when_options_are_numbers(said, index):
    assert grade_choice(said, NUMBERS) == index


def test_longer_option_wins_over_the_option_inside_it():
    options = ["acid", "strong acid", "base", "salt"]
    assert grade_choice("strong acid", options) == 1
    assert grade_choice("acid", options) == 0


def test_store_returns_what_was_added_until_it_expires():
    now = [0.0]
    store = QuizStore(ttl=10, max_items=2, clock=lambda: now[0])
    first = store.add(["q1"])
    assert store.get(first) == ["q1"]
    now[0] = 11
    assert store.get(first) is None


def test_store_drops_the_oldest_when_full_and_ids_are_unguessable():
    store = QuizStore(ttl=100, max_items=2, clock=lambda: 0.0)
    ids = [store.add([n]) for n in range(3)]
    assert store.get(ids[0]) is None
    assert store.get(ids[2]) == [2]
    assert len(set(ids)) == 3 and min(map(len, ids)) >= 20
