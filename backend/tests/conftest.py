import pytest

from app import main


@pytest.fixture(autouse=True)
def no_real_model(monkeypatch):
    """Tests never call a real model, even if this shell has a key."""
    monkeypatch.setattr(main, "LLM_SETTINGS", None)
