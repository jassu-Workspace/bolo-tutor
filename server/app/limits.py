import threading
import time
from collections.abc import Callable

MINUTE = 60.0
DAY = 86_400.0


class RateLimiter:
    """Caps paid model calls: per caller each minute, and in total each day.

    shortcut: memory only, one process. Behind a proxy all callers may share one address;
    the daily cap still protects the key. Move to a shared store if this runs on many instances.
    """

    def __init__(
        self,
        per_minute: int = 10,
        per_day: int = 500,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.per_minute, self.per_day, self.clock = per_minute, per_day, clock
        self.calls: list[tuple[float, str]] = []  # never longer than per_day
        self.lock = threading.Lock()

    def allow(self, caller: str) -> bool:
        with self.lock:
            now = self.clock()
            self.calls = [(at, who) for at, who in self.calls if now - at < DAY]
            recent = sum(1 for at, who in self.calls if who == caller and now - at < MINUTE)
            if len(self.calls) >= self.per_day or recent >= self.per_minute:
                return False
            self.calls.append((now, caller))
            return True
