import unicodedata
from dataclasses import dataclass
from typing import Literal

from app.content import Card

ANSWER_SCORE = 3
MAX_SUGGESTIONS = 2


@dataclass(frozen=True)
class Match:
    status: Literal["answer", "ambiguous", "out_of_scope"]
    card_ids: list[str]


def normalize(text: str) -> str:
    """Lowercase and strip punctuation, keeping Telugu combining marks."""
    chars = []
    for char in unicodedata.normalize("NFC", text).casefold():
        category = unicodedata.category(char)
        if category == "Cf":  # zero-width joiners
            continue
        chars.append(" " if category[0] in "PSZC" else char)
    return " ".join("".join(chars).split())


def match(transcript: str, cards: list[Card]) -> Match:
    # An alias must start a word. Suffixes are allowed, so Telugu endings still match.
    said = f" {normalize(transcript)}"
    scored = [
        (sum(a.weight for a in card.aliases if f" {normalize(a.text)}" in said), card.id)
        for card in cards
    ]
    scored = sorted((item for item in scored if item[0] > 0), key=lambda item: -item[0])
    if not scored:
        return Match("out_of_scope", [])
    best = scored[0][0]
    if best >= ANSWER_SCORE and (len(scored) == 1 or scored[1][0] < best):
        return Match("answer", [scored[0][1]])
    return Match("ambiguous", [card_id for _, card_id in scored[:MAX_SUGGESTIONS]])
