"""Downloads the pinned Telugu voice during the Docker build. Standard library only.

A failed download never fails the build: the app then shows AI answers as text.
Run: python fetch_voice.py <folder>
"""

import hashlib
import sys
import urllib.request
from pathlib import Path

REVISION = "613b6e5ad36ddca4e70e171957291483dc244d9f"
BASE = (
    "https://huggingface.co/rhasspy/piper-voices/resolve/"
    f"{REVISION}/te/te_IN/padmavathi/medium"
)
FILES = {  # name -> SHA-256
    "te_IN-padmavathi-medium.onnx": (
        "414aa5960d91ceb6e45bbdf8c27fdc71af09f205130d7be4e99470f3c2cfa57d"
    ),
    "te_IN-padmavathi-medium.onnx.json": (
        "6c86e4ee99d379815f78a75f23cdad62ccf50370062dd915c233d6e22de7109f"
    ),
}
TIMEOUT_SECONDS = 120


def fetch(folder: Path, opener=urllib.request.urlopen, sums: dict[str, str] = FILES) -> bool:
    """True when every file is saved and verified. Otherwise the folder keeps none of them."""
    folder.mkdir(parents=True, exist_ok=True)
    try:
        for name, expected in sums.items():
            with opener(f"{BASE}/{name}", timeout=TIMEOUT_SECONDS) as response:
                data = response.read()
            if hashlib.sha256(data).hexdigest() != expected:
                raise ValueError(f"checksum mismatch for {name}")
            (folder / name).write_bytes(data)
    except (OSError, ValueError) as error:
        print(f"Telugu voice not installed: {error}", file=sys.stderr)
        for name in sums:
            (folder / name).unlink(missing_ok=True)
        return False
    return True


if __name__ == "__main__":
    fetch(Path(sys.argv[1]))
