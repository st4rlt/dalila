import httpx
import pytest
from fastapi.testclient import TestClient

import app.stt as stt
from app.config import get_settings
from app.main import app

AUDIO = ("q.webm", b"fake-opus-audio", "audio/webm;codecs=opus")


@pytest.fixture
def key(monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "test-key")


def _fake(monkeypatch, said="قداش السوم في الحنشة؟", fail=False):
    calls = []

    async def fake_transcribe(audio, mime, lang=""):
        calls.append((audio, mime, lang))
        if fail:
            raise RuntimeError("quota")
        return said

    monkeypatch.setattr(stt, "transcribe", fake_transcribe)
    return calls


def test_returns_what_was_said(monkeypatch, key):
    calls = _fake(monkeypatch)
    r = TestClient(app).post("/stt", files={"audio": AUDIO}, data={"lang": "ar"})
    assert r.status_code == 200 and r.json() == {"text": "قداش السوم في الحنشة؟"}
    assert calls == [(b"fake-opus-audio", "audio/webm", "ar")]


def test_long_transcript_is_cut_to_the_chat_limit(monkeypatch, key):
    _fake(monkeypatch, said="كلمة " * 300)
    r = TestClient(app).post("/stt", files={"audio": AUDIO})
    assert len(r.json()["text"]) <= 500


def test_silence_failure_and_bad_input_are_clean(monkeypatch, key):
    c = TestClient(app)
    _fake(monkeypatch, said="  ")
    assert c.post("/stt", files={"audio": AUDIO}).json() == {"error": "no_speech"}
    _fake(monkeypatch, fail=True)
    r = c.post("/stt", files={"audio": AUDIO})
    assert r.status_code == 503 and r.json() == {"error": "stt_unavailable"}
    assert c.post("/stt", files={"audio": ("x.txt", b"hello", "text/plain")}).status_code == 415
    assert c.post("/stt", files={"audio": ("q.webm", b"", "audio/webm")}).status_code == 400
    monkeypatch.setattr(stt, "MAX_AUDIO_BYTES", 10)
    assert c.post("/stt", files={"audio": AUDIO}).status_code == 413


def test_no_key_means_no_listening(monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    assert TestClient(app).post("/stt", files={"audio": AUDIO}).status_code == 503


@pytest.mark.anyio
async def test_busy_model_falls_back_to_the_next(monkeypatch, key):
    monkeypatch.setattr(get_settings(), "stt_models", "busy-model,good-model")
    tried = []

    async def fake_ask(client, model, body, k):
        tried.append(model)
        if model == "busy-model":
            raise httpx.HTTPStatusError("503", request=httpx.Request("POST", "http://x"), response=httpx.Response(503))
        return "bonjour"

    monkeypatch.setattr(stt, "_ask", fake_ask)
    assert await stt.transcribe(b"a", "audio/webm") == "bonjour"
    assert tried == ["busy-model", "good-model"]
