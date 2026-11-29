import itertools
import secrets
import threading
import time
from collections.abc import Callable

from app.grade import extract_numbers, says
from app.match import normalize

_OPTION_WORDS = {"option", "ఆప్షన్", "ఆప్షను"}
_LETTERS = {"a": 0, "ఏ": 0, "b": 1, "బీ": 1, "బి": 1, "c": 2, "సీ": 2, "సి": 2, "d": 3, "డీ": 3}
_POSITIONS = {
    word: index
    for index, words in enumerate(
        ["first మొదటి ఫస్ట్ ఒకటో", "second రెండో రండో రెండవ సెకండ్", "third మూడో మూడవ థర్డ్",
         "fourth నాలుగో నాలుగవ ఫోర్త్"]
    )
    for word in words.split()
}  # fmt: skip


def _position(token: str) -> int | None:
    if token in _POSITIONS:
        return _POSITIONS[token]
    numbers = extract_numbers(token)
    return int(numbers[0]) - 1 if len(numbers) == 1 and numbers[0] in (1, 2, 3, 4) else None


def grade_choice(transcript: str, options: list[str]) -> int | None:
    """Which of the options did the student pick? None means unclear."""
    said = normalize(transcript)
    tokens = said.split()
    if not tokens:
        return None

    for marker, token in itertools.pairwise(tokens):
        if marker in _OPTION_WORDS:
            return _LETTERS.get(token, _position(token))

    spoken = [(i, normalize(option)) for i, option in enumerate(options)]
    matches = [(i, text) for i, text in spoken if text and says(said, text)]
    if matches:
        # "strong acid" also contains "acid": the longer option is the one meant.
        longest = [
            i for i, text in matches
            if not any(text != other and says(other, text) for _, other in matches)
        ]  # fmt: skip
        return longest[0] if len(longest) == 1 else None

    values = [extract_numbers(option) for option in options]
    if any(values):
        # Numbers are answers here, so a bare number is never read as a position.
        numbers = extract_numbers(transcript)
        if numbers:
            same = [i for i, value in enumerate(values) if value == [numbers[-1]]]
            return same[0] if len(same) == 1 else None

    if len(tokens) == 1 and tokens[0] in _LETTERS:
        return _LETTERS[tokens[0]]
    ordinals = {_POSITIONS[token] for token in tokens if token in _POSITIONS}
    if ordinals:
        return ordinals.pop() if len(ordinals) == 1 else None
    if any(values):
        return None
    positions = [_position(token) for token in tokens]
    found = {position for position in positions if position is not None}
    return found.pop() if len(found) == 1 else None


class QuizStore:
    """Keeps answer keys on the server, in memory, for a short time."""

    def __init__(
        self,
        ttl: float = 1800,
        max_items: int = 200,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.ttl, self.max_items, self.clock = ttl, max_items, clock
        self.items: dict[str, tuple[float, list]] = {}
        self.lock = threading.Lock()

    def add(self, questions: list) -> str:
        quiz_id = secrets.token_urlsafe(16)
        with self.lock:
            while len(self.items) >= self.max_items:
                del self.items[next(iter(self.items))]  # oldest first
            self.items[quiz_id] = (self.clock() + self.ttl, questions)
        return quiz_id

    def get(self, quiz_id: str) -> list | None:
        with self.lock:
            entry = self.items.get(quiz_id)
            if entry is None or entry[0] < self.clock():
                self.items.pop(quiz_id, None)
                return None
            return entry[1]
