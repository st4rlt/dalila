from fastapi.testclient import TestClient

import app.tts as tts
from app.config import get_settings
from app.main import app

ANSWER = "في [[ZONE:12:الحنشة]] فمّا 34 مقسم، والسوم 38 د/م²."


def _setup(monkeypatch, tmp_path, fail=False):
    calls = []

    async def fake_synthesize(spoken):
        calls.append(spoken)
        if fail:
            raise RuntimeError("quota")
        return b"RIFF-fake-wav"

    monkeypatch.setattr(get_settings(), "gemini_api_key", "test-key")
    monkeypatch.setattr(tts, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(tts, "_answer", lambda log_id: (ANSWER, "tn") if log_id == 7 else None)
    monkeypatch.setattr(tts, "synthesize", fake_synthesize)
    return calls


def test_reads_the_logged_answer_and_caches_it(monkeypatch, tmp_path):
    calls = _setup(monkeypatch, tmp_path)
    c = TestClient(app)
    for _ in range(2):
        r = c.post("/tts", json={"log_id": 7, "message": ANSWER})
        assert r.status_code == 200 and r.headers["content-type"] == "audio/wav"
        assert r.content == b"RIFF-fake-wav"
    assert len(calls) == 1  # second time from the cache
    spoken = calls[0]
    assert "[[" not in spoken and "أربعة وتلاثين" in spoken
    assert "Read" not in spoken and "Tunisian" not in spoken  # only the answer is spoken


def test_needs_the_same_answer_text(monkeypatch, tmp_path):
    _setup(monkeypatch, tmp_path)
    c = TestClient(app)
    assert c.post("/tts", json={"log_id": 7, "message": "autre chose"}).status_code == 404
    assert c.post("/tts", json={"log_id": 8, "message": ANSWER}).status_code == 404


def test_voice_failure_is_a_clean_503(monkeypatch, tmp_path):
    _setup(monkeypatch, tmp_path, fail=True)
    r = TestClient(app).post("/tts", json={"log_id": 7, "message": ANSWER})
    assert r.status_code == 503 and r.json() == {"error": "tts_unavailable"}
    assert not list(tmp_path.iterdir())  # nothing cached


def test_no_key_means_no_voice(monkeypatch, tmp_path):
    _setup(monkeypatch, tmp_path)
    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    r = TestClient(app).post("/tts", json={"log_id": 7, "message": ANSWER})
    assert r.status_code == 503


def test_parts_header_and_out_of_range(monkeypatch, tmp_path):
    _setup(monkeypatch, tmp_path)
    c = TestClient(app)
    r = c.post("/tts", json={"log_id": 7, "message": ANSWER, "part": 0})
    assert r.status_code == 200 and r.headers["x-parts"] == "1"
    assert c.post("/tts", json={"log_id": 7, "message": ANSWER, "part": 1}).status_code == 404


def test_model_out_of_quota_falls_back_to_the_next(monkeypatch):
    import asyncio

    import httpx

    monkeypatch.setattr(get_settings(), "tts_models", "main-tts,lite-tts")
    tried = []

    async def fake_ask(client, model, body, key):
        tried.append(model)
        if model == "main-tts":
            raise httpx.HTTPStatusError("429", request=httpx.Request("POST", "http://x"), response=httpx.Response(429))
        return {"data": "UklGRg==", "mimeType": "audio/wav"}  # "RIFF"

    monkeypatch.setattr(tts, "_ask", fake_ask)
    assert asyncio.run(tts.synthesize("x")) == b"RIFF"
    assert tried == ["main-tts", "lite-tts"]
