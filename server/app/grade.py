import re
import unicodedata
from typing import Literal

from app.content import Check
from app.match import normalize

Verdict = Literal["correct", "retry", "reveal", "unclear"]
MAX_ATTEMPTS = 2

# Each row: value, then English, Telugu-script English, Telugu and romanized Telugu words.
_NUMBER_ROWS = [
    (0, "zero సున్నా సున్న జీరో sunna"),
    (1, "one వన్ ఒకటి okati"),
    (2, "two టూ రెండు రండు rendu"),
    (3, "three త్రీ మూడు moodu mudu"),
    (4, "four ఫోర్ నాలుగు nalugu naalugu"),
    (5, "five ఫైవ్ ఐదు అయిదు aidu ayidu"),
    (6, "six సిక్స్ ఆరు aaru aru"),
    (7, "seven సెవెన్ ఏడు edu"),
    (8, "eight ఎయిట్ ఎనిమిది enimidi"),
    (9, "nine నైన్ తొమ్మిది tommidi thommidi"),
    (10, "ten టెన్ పది padi"),
    (11, "eleven ఎలెవెన్ పదకొండు padakondu"),
    (12, "twelve ట్వెల్వ్ పన్నెండు pannendu"),
    (13, "thirteen థర్టీన్ పదమూడు"),
    (14, "fourteen ఫోర్టీన్ పద్నాలుగు"),
    (15, "fifteen ఫిఫ్టీన్ పదిహేను"),
    (16, "sixteen సిక్స్టీన్ పదహారు"),
    (17, "seventeen సెవెంటీన్ పదిహేడు"),
    (18, "eighteen ఎయిటీన్ పద్దెనిమిది"),
    (19, "nineteen నైన్టీన్ పంతొమ్మిది"),
    (20, "twenty ట్వంటీ ఇరవై iravai"),
    (30, "thirty థర్టీ ముప్పై"),
    (40, "forty ఫార్టీ నలభై"),
    (50, "fifty ఫిఫ్టీ యాభై"),
    (60, "sixty సిక్స్టీ అరవై"),
    (70, "seventy సెవెంటీ డెబ్బై"),
    (80, "eighty ఎయిటీ ఎనభై"),
    (90, "ninety నైంటీ తొంభై"),
    (100, "hundred హండ్రెడ్ వంద నూరు"),
]
NUMBER_WORDS = {word: value for value, words in _NUMBER_ROWS for word in words.split()}
_TOKEN = re.compile(r"\d+(?:\.\d+)?|[^\s\d.,!?;:()'\"=+\-*/]+")


def extract_numbers(text: str) -> list[float]:
    clean = "".join(
        c for c in unicodedata.normalize("NFC", text).casefold() if unicodedata.category(c) != "Cf"
    )
    numbers: list[float] = []
    open_tens = False  # the last token was "twenty".."ninety"
    for token in _TOKEN.findall(clean):
        value = float(token) if token[0].isdigit() else NUMBER_WORDS.get(token)
        if value is None:
            open_tens = False
        elif open_tens and 0 < value < 10:
            numbers[-1] += value
            open_tens = False
        else:
            numbers.append(float(value))
            open_tens = not token[0].isdigit() and 20 <= value <= 90
    return numbers


def says(said: str, word: str) -> bool:
    word = normalize(word)
    if word.isascii():  # whole word, so "no" does not match "normal"
        return f" {word} " in f" {said} "
    return f" {word}" in f" {said}"  # Telugu words take suffixes


def grade(check: Check, transcript: str, attempt: int) -> Verdict:
    said = normalize(transcript)
    if not said:
        return "unclear"
    if check.kind == "number":
        numbers = extract_numbers(transcript)
        if not numbers:
            return "unclear"
        correct = numbers[-1] == check.number  # the last number spoken is the answer
    else:
        # shortcut: "not forward, backward" passes either way. Add reject words if testers hit it.
        correct = any(says(said, word) for word in check.accept)
    if correct:
        return "correct"
    return "retry" if attempt < MAX_ATTEMPTS else "reveal"
