from hashlib import sha256
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

PACK_PATH = Path(__file__).resolve().parents[2] / "content" / "force-and-motion.json"
PHRASE_KEYS = (
    "listening",
    "correct",
    "speak_up",
    "out_of_chapter",
    "did_you_mean",
    "try_again",
)


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Line(Strict):
    display: str = Field(min_length=1)
    speak: str = Field(min_length=1)

    @property
    def clip(self) -> str:
        return sha256(self.speak.encode("utf-8")).hexdigest()[:16]


class Alias(Strict):
    text: str = Field(min_length=1)
    weight: int = Field(default=1, ge=1, le=3)


class Check(Strict):
    question: Line
    kind: Literal["number", "keyword"]
    number: float | None = None
    accept: list[str] = []
    hint: Line
    solution: Line

    @model_validator(mode="after")
    def has_an_answer(self) -> "Check":
        if self.kind == "number" and self.number is None:
            raise ValueError("a number check needs 'number'")
        if self.kind == "keyword" and not self.accept:
            raise ValueError("a keyword check needs 'accept'")
        return self


class Card(Strict):
    id: str = Field(pattern=r"^[a-z0-9-]+$")
    title: str = Field(min_length=1)
    aliases: list[Alias] = Field(min_length=1)
    steps: list[Line] = Field(min_length=3, max_length=3)
    example: Line
    check: Check


class Pack(Strict):
    chapter: str
    phrases: dict[str, Line]
    cards: list[Card] = Field(min_length=1)

    @model_validator(mode="after")
    def is_complete(self) -> "Pack":
        ids = [card.id for card in self.cards]
        if len(ids) != len(set(ids)):
            raise ValueError("card ids must be unique")
        missing = set(PHRASE_KEYS) - set(self.phrases)
        if missing:
            raise ValueError(f"missing phrases: {sorted(missing)}")
        return self


def load_pack(path: Path) -> Pack:
    return Pack.model_validate_json(path.read_text(encoding="utf-8"))


def spoken_lines(pack: Pack) -> list[Line]:
    lines = list(pack.phrases.values())
    for card in pack.cards:
        check = card.check
        lines += [*card.steps, card.example, check.question, check.hint, check.solution]
    return lines
