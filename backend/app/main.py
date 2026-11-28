from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from app.content import PACK_PATH, Card, Line, load_pack
from app.grade import Verdict, grade
from app.match import match

ROOT = Path(__file__).resolve().parents[2]
WEB_DIR = ROOT / "frontend" / "dist"
AUDIO_DIR = ROOT / "content" / "audio"
MAX_BODY_BYTES = 8192
MAX_TRANSCRIPT = 500

SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
        "media-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "microphone=(self)",
}

PACK = load_pack(PACK_PATH)  # fails at startup if the content is invalid
CARDS = {card.id: card for card in PACK.cards}


class LineView(BaseModel):
    display: str
    clip: str


class CheckView(BaseModel):
    question: LineView
    hint: LineView
    solution: LineView


class CardView(BaseModel):
    id: str
    title: str
    steps: list[LineView]
    example: LineView
    check: CheckView


class CardRef(BaseModel):
    id: str
    title: str


class PackView(BaseModel):
    chapter: str
    phrases: dict[str, LineView]
    cards: list[CardRef]


class AskBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    transcript: str = Field(min_length=1, max_length=MAX_TRANSCRIPT)


class AskResult(BaseModel):
    status: Literal["answer", "ambiguous", "out_of_scope"]
    card: CardView | None
    suggestions: list[CardRef]


class CheckBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    card_id: str = Field(min_length=1, max_length=64)
    transcript: str = Field(min_length=1, max_length=MAX_TRANSCRIPT)
    attempt: Literal[1, 2]


class CheckResult(BaseModel):
    verdict: Verdict


def line_view(line: Line) -> LineView:
    return LineView(display=line.display, clip=line.clip)


def card_ref(card: Card) -> CardRef:
    return CardRef(id=card.id, title=card.title)


def card_view(card: Card) -> CardView:
    """Only what the screen needs. Answers and aliases stay on the server."""
    return CardView(
        id=card.id,
        title=card.title,
        steps=[line_view(step) for step in card.steps],
        example=line_view(card.example),
        check=CheckView(
            question=line_view(card.check.question),
            hint=line_view(card.check.hint),
            solution=line_view(card.check.solution),
        ),
    )


def find_card(card_id: str) -> Card:
    card = CARDS.get(card_id)
    if card is None:
        raise HTTPException(status_code=404, detail="Unknown card")
    return card


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def guard(request: Request, call_next) -> Response:
    # shortcut: trusts Content-Length. Cap the stream too before exposing this to heavy traffic.
    length = request.headers.get("content-length", "0")
    if not length.isdigit() or int(length) > MAX_BODY_BYTES:
        response = Response(status_code=413)
    else:
        response = await call_next(request)
    response.headers.update(SECURITY_HEADERS)
    return response


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/pack")
def pack() -> PackView:
    return PackView(
        chapter=PACK.chapter,
        phrases={key: line_view(line) for key, line in PACK.phrases.items()},
        cards=[card_ref(card) for card in PACK.cards],
    )


@app.get("/api/cards/{card_id}")
def read_card(card_id: str) -> CardView:
    return card_view(find_card(card_id))


@app.post("/api/ask")
def ask(body: AskBody) -> AskResult:
    result = match(body.transcript, PACK.cards)
    found = [CARDS[card_id] for card_id in result.card_ids]
    if result.status == "answer":
        return AskResult(status=result.status, card=card_view(found[0]), suggestions=[])
    return AskResult(status=result.status, card=None, suggestions=[card_ref(c) for c in found])


@app.post("/api/check")
def check_reply(body: CheckBody) -> CheckResult:
    card = find_card(body.card_id)
    return CheckResult(verdict=grade(card.check, body.transcript, body.attempt))


# Static files go last, so API routes match first.
if AUDIO_DIR.is_dir():
    app.mount("/audio", StaticFiles(directory=AUDIO_DIR), name="audio")
if WEB_DIR.is_dir():
    app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
