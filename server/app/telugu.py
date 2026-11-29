"""Telugu speech from a local Piper voice. Needs no key, and nothing leaves the server."""

import io
import re
import threading
import unicodedata
import wave
from collections.abc import Callable
from importlib.util import find_spec
from pathlib import Path

from app.llm import LLMError

# A bracketed formula or English gloss: the Telugu voice cannot read it.
_LATIN_BRACKETS = re.compile(r"\s*\([^()]*[A-Za-z₀-₉⁰-⁹][^()]*\)")


def speakable(text: str) -> str:
    text = _LATIN_BRACKETS.sub("", text)
    return " ".join(unicodedata.normalize("NFKC", text).split())  # NFKC: H₂O becomes H2O


def _load_piper(path: Path):
    from piper import PiperVoice  # imported late, so the app starts even if this fails

    return PiperVoice.load(path)


class TeluguVoice:
    def __init__(self, path: Path, loader: Callable[[Path], object] = _load_piper) -> None:
        self.path, self.loader = path, loader
        self.voice = None
        self.lock = threading.Lock()  # one synthesis at a time: it is CPU heavy

    def ready(self) -> bool:
        """The voice files and the package are present. The model is not loaded to check."""
        settings = self.path.with_name(self.path.name + ".json")
        return self.path.is_file() and settings.is_file() and find_spec("piper") is not None

    def speak(self, text: str) -> bytes:
        clean = speakable(text)
        if not clean:
            raise LLMError("nothing to say")
        if not self.ready():
            raise LLMError("the Telugu voice is not installed")
        buffer = io.BytesIO()
        try:
            with self.lock:
                if self.voice is None:
                    self.voice = self.loader(self.path)  # first use, never at startup
                with wave.open(buffer, "wb") as wav_file:
                    self.voice.synthesize_wav(clean, wav_file)
        except Exception as error:  # noqa: BLE001 - any model failure means "text only"
            raise LLMError(f"Telugu speech failed: {type(error).__name__}") from None
        return buffer.getvalue()
