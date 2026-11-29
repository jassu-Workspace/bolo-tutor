import logging
import os
from collections.abc import Callable
from functools import partial
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.ai import Ask, Explanation, Profile, Subject, explain, make_quiz
from app.content import PACK_PATH, Card, Line, load_pack
from app.grade import Verdict, grade
from app.limits import RateLimiter
from app.llm import LLMError, complete, settings_from_env
from app.match import match
from app.quiz import QuizStore, grade_choice
from app.speech import AUDIO_TYPES, MAX_SPEECH_CHARS, speak, transcribe
from app.telugu import TeluguVoice

ROOT = Path(__file__).resolve().parents[1]  # the server folder
WEB_DIR = ROOT.parent / "web-app" / "dist"  # absent when the API is deployed alone
AUDIO_DIR = ROOT / "content" / "audio"
VOICE_PATH = ROOT / "voices" / "te_IN-padmavathi-medium.onnx"
MAX_BODY_BYTES = 8192
MAX_TRANSCRIPT = 500
MAX_AUDIO_BYTES = 1_000_000
TRANSCRIBE_PATH = "/api/transcribe"

SECURITY_HEADERS = {
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
        "media-src 'self' blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "microphone=(self)",
}

PACK = load_pack(PACK_PATH)  # fails at startup if the content is invalid
CARDS = {card.id: card for card in PACK.cards}
DEFAULT_PROFILE = Profile(class_level=9, board="other", medium="te")

LLM_SETTINGS = settings_from_env(os.environ)
limiter = RateLimiter()
stt_limiter = RateLimiter(per_minute=20, per_day=1000)
tts_limiter = RateLimiter(per_minute=10, per_day=90)  # free tiers allow about 100 a day
telugu_voice = TeluguVoice(VOICE_PATH)
# Local and free, so the limit only protects the processor.
telugu_limiter = RateLimiter(per_minute=60, per_day=5000)
quizzes = QuizStore()
log = logging.getLogger("bolo")


def get_model() -> Ask | None:
    """The model call, or None when no key is set."""
    return partial(complete, LLM_SETTINGS) if LLM_SETTINGS else None


Model = Annotated[Ask | None, Depends(get_model)]


def get_stt() -> Callable[[bytes, str, str], str] | None:
    if LLM_SETTINGS and LLM_SETTINGS.stt_model:
        return partial(transcribe, LLM_SETTINGS)
    return None


def get_tts() -> Callable[[str], bytes] | None:
    if LLM_SETTINGS and LLM_SETTINGS.tts_model:
        return partial(speak, LLM_SETTINGS)
    return None


def get_telugu_voice() -> Callable[[str], bytes] | None:
    return telugu_voice.speak if telugu_voice.ready() else None


Stt = Annotated[Callable[[bytes, str, str], str] | None, Depends(get_stt)]
Telugu = Annotated[Callable[[str], bytes] | None, Depends(get_telugu_voice)]
Tts = Annotated[Callable[[str], bytes] | None, Depends(get_tts)]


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
    ai: Literal["ready", "key not set"]
    stt: Literal["ready", "key not set"]
    tts: Literal["ready", "key not set"]  # English AI voice
    tts_te: Literal["ready", "unavailable"]  # local Telugu voice


class AskBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    transcript: str = Field(min_length=1, max_length=MAX_TRANSCRIPT)
    profile: Profile = DEFAULT_PROFILE


class AskResult(BaseModel):
    status: Literal["answer", "ambiguous", "out_of_scope", "generated"]
    card: CardView | None = None
    suggestions: list[CardRef] = []
    generated: Explanation | None = None  # AI text, not from a reviewed lesson
    ai_failed: bool = False


class CheckBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    card_id: str = Field(min_length=1, max_length=64)
    transcript: str = Field(min_length=1, max_length=MAX_TRANSCRIPT)
    attempt: Literal[1, 2]


class CheckResult(BaseModel):
    verdict: Verdict


class TranscriptView(BaseModel):
    text: str


class SpeakBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=MAX_SPEECH_CHARS)
    lang: Literal["te", "en"] = "en"


class QuizBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    subject: Subject
    topic: str = Field(min_length=1, max_length=200)
    count: int = Field(default=5, ge=1, le=10)
    profile: Profile


class QuizQuestionView(BaseModel):
    question: str
    options: list[str]


class QuizView(BaseModel):
    quiz_id: str
    questions: list[QuizQuestionView]


class QuizAnswerBody(BaseModel):
    model_config = ConfigDict(extra="forbid")
    quiz_id: str = Field(min_length=1, max_length=64)
    index: int = Field(ge=0, le=9)
    transcript: str | None = Field(default=None, min_length=1, max_length=MAX_TRANSCRIPT)
    choice: int | None = Field(default=None, ge=0, le=3)

    @model_validator(mode="after")
    def exactly_one_reply(self) -> "QuizAnswerBody":
        if (self.transcript is None) == (self.choice is None):
            raise ValueError("send either transcript or choice")
        return self


class QuizAnswerResult(BaseModel):
    verdict: Literal["correct", "wrong", "unclear"]
    chosen: int | None = None
    answer: int | None = None
    why: str | None = None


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


def spend_model_call(request: Request, budget: RateLimiter | None = None) -> None:
    caller = request.client.host if request.client else "unknown"
    if not (budget or limiter).allow(caller):
        raise HTTPException(status_code=429, detail="Too many AI requests. Wait a minute.")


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
    limit = MAX_AUDIO_BYTES if request.url.path == TRANSCRIBE_PATH else MAX_BODY_BYTES
    if not length.isdigit() or int(length) > limit:
        response = Response(status_code=413)
    else:
        response = await call_next(request)
    response.headers.update(SECURITY_HEADERS)
    return response


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/pack")
def pack(model: Model, stt: Stt, tts: Tts, telugu: Telugu) -> PackView:
    return PackView(
        ai="ready" if model else "key not set",
        stt="ready" if stt else "key not set",
        tts="ready" if tts else "key not set",
        tts_te="ready" if telugu else "unavailable",
        chapter=PACK.chapter,
        phrases={key: line_view(line) for key, line in PACK.phrases.items()},
        cards=[card_ref(card) for card in PACK.cards],
    )


@app.get("/api/cards/{card_id}")
def read_card(card_id: str) -> CardView:
    return card_view(find_card(card_id))


@app.post("/api/ask")
def ask(body: AskBody, request: Request, model: Model) -> AskResult:
    result = match(body.transcript, PACK.cards)
    found = [CARDS[card_id] for card_id in result.card_ids]
    if result.status == "answer":  # a reviewed lesson always wins over the model
        return AskResult(status="answer", card=card_view(found[0]))
    suggestions = [card_ref(card) for card in found]
    # A tie between lessons offers those lessons. One weak match is often a word shared with
    # another subject ("chemical reaction"), so that goes to the model.
    if model is None or len(suggestions) > 1:
        return AskResult(status=result.status, suggestions=suggestions)
    spend_model_call(request)
    try:
        answer = explain(body.transcript, body.profile, model)
    except LLMError as error:
        log.warning("explain failed: %s", error)
        return AskResult(status=result.status, suggestions=suggestions, ai_failed=True)
    if answer is None:
        return AskResult(status="out_of_scope")
    return AskResult(status="generated", generated=answer, suggestions=suggestions)


@app.post("/api/quiz")
def new_quiz(body: QuizBody, request: Request, model: Model) -> QuizView:
    if model is None:
        raise HTTPException(status_code=503, detail="key not set")
    spend_model_call(request)
    try:
        questions = make_quiz(body.subject, body.topic, body.profile, body.count, model)
    except LLMError as error:
        log.warning("quiz failed: %s", error)
        raise HTTPException(status_code=502, detail="The quiz could not be made.") from None
    if questions is None:
        raise HTTPException(status_code=422, detail="That is not a school topic.")
    return QuizView(
        quiz_id=quizzes.add(questions),
        questions=[QuizQuestionView(question=q.question, options=q.options) for q in questions],
    )


@app.post("/api/quiz/answer")
def answer_quiz(body: QuizAnswerBody) -> QuizAnswerResult:
    questions = quizzes.get(body.quiz_id)
    if questions is None or body.index >= len(questions):
        raise HTTPException(status_code=404, detail="Unknown quiz")
    question = questions[body.index]
    chosen = body.choice
    if chosen is None:
        chosen = grade_choice(body.transcript or "", question.options)
    if chosen is None:
        return QuizAnswerResult(verdict="unclear")
    verdict = "correct" if chosen == question.answer else "wrong"
    return QuizAnswerResult(verdict=verdict, chosen=chosen, answer=question.answer, why=question.why)


@app.post("/api/check")
def check_reply(body: CheckBody) -> CheckResult:
    card = find_card(body.card_id)
    return CheckResult(verdict=grade(card.check, body.transcript, body.attempt))


@app.post(TRANSCRIBE_PATH)
async def transcribe_audio(
    request: Request, stt: Stt, lang: Literal["te", "en"] = "te"
) -> TranscriptView:
    if stt is None:
        raise HTTPException(status_code=503, detail="key not set")
    content_type = request.headers.get("content-type", "").split(";")[0].strip().lower()
    if content_type not in AUDIO_TYPES:
        raise HTTPException(status_code=415, detail="Unsupported audio type")
    audio = bytearray()
    async for chunk in request.stream():  # a chunked upload has no length header
        audio += chunk
        if len(audio) > MAX_AUDIO_BYTES:
            raise HTTPException(status_code=413, detail="Recording too long")
    if not audio:
        raise HTTPException(status_code=422, detail="Empty recording")
    spend_model_call(request, stt_limiter)
    try:
        text = await run_in_threadpool(stt, bytes(audio), content_type, lang)
    except LLMError as error:
        log.warning("transcription failed: %s", error)
        raise HTTPException(status_code=502, detail="Could not hear that.") from None
    return TranscriptView(text=text)


@app.post("/api/speak")
def speak_text(body: SpeakBody, request: Request, tts: Tts, telugu: Telugu) -> Response:
    local = body.lang == "te"
    synthesize = telugu if local else tts
    if synthesize is None:
        detail = "voice unavailable" if local else "key not set"
        raise HTTPException(status_code=503, detail=detail)
    spend_model_call(request, telugu_limiter if local else tts_limiter)
    try:
        audio = synthesize(body.text)
    except LLMError as error:
        log.warning("speech failed: %s", error)
        raise HTTPException(status_code=502, detail="Could not speak that.") from None
    return Response(content=audio, media_type="audio/wav")


# Static files go last, so API routes match first.
if AUDIO_DIR.is_dir():
    app.mount("/audio", StaticFiles(directory=AUDIO_DIR), name="audio")
if (WEB_DIR / "index.html").is_file():
    app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")
