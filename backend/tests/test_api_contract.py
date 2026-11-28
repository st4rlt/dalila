"""Contract tests: shapes the frontend depends on (CLAUDE.md)."""
import json

import pytest

from fastapi.testclient import TestClient

import app.main as main_module
from app.main import app
from tests.conftest import needs_db
from app.tags import parse_tags

client = TestClient(app)

_FAKE_ANSWER = ("Bonjour [[ZONE:930303:CHOUTRANA]] à 100 DT/m². [[CHOIX:Voir les lots]] "
                "[[PDF:https://www.afi.nat.tn/a.pdf:Cahier des charges]]")


@pytest.fixture(autouse=True)
def fake_agent(monkeypatch):
    """No LLM call (no cost) in contract tests."""
    async def run_chat(message, history, lang=None, user_name=None):
        return {"message": _FAKE_ANSWER, "lang": lang or "fr", "script": "latin",
                "tags": parse_tags(_FAKE_ANSWER), "sources": [], "success": True}
    monkeypatch.setattr(main_module, "run_chat", run_chat)
    monkeypatch.setattr(main_module, "log_chat", lambda *a, **k: 1)


def _sse_events(text: str) -> list[tuple[str, dict]]:
    events, name = [], None
    for line in text.splitlines():
        if line.startswith("event:"):
            name = line.split(":", 1)[1].strip()
        elif line.startswith("data:"):
            events.append((name, json.loads(line.split(":", 1)[1].strip())))
    return events


def test_chat_streams_tokens_then_final() -> None:
    r = client.post("/chat", json={"message": "Bonjour", "history": []})
    assert r.status_code == 200
    events = _sse_events(r.text)
    tokens = [d["text"] for e, d in events if e == "token"]
    finals = [d for e, d in events if e == "final"]
    assert tokens and len(finals) == 1
    final = finals[0]
    assert set(final) == {"message", "lang", "script", "tags", "sources", "log_id", "session_id"}  # session_id: null unless logged in
    assert "".join(tokens) == final["message"]
    assert {t["type"] for t in final["tags"]} == {"ZONE", "CHOIX", "PDF"}


def test_chat_rejects_long_message_and_history() -> None:
    assert client.post("/chat", json={"message": "x" * 501, "history": []}).status_code == 422
    hist = [{"role": "user", "content": "a"}] * 21
    assert client.post("/chat", json={"message": "a", "history": hist}).status_code == 422


@needs_db
def test_zones_shape() -> None:
    zones = client.get("/zones").json()
    assert zones
    assert set(zones[0]) == {"id", "name_fr", "name_ar", "governorate", "lat", "lng", "price_m2"}


@needs_db
def test_zone_detail_and_lots() -> None:
    zid = 88888
    assert client.get(f"/zones/{zid}").status_code == 200
    assert client.get("/zones/1").status_code == 404
    lots = [lot for lot in client.get(f"/zones/{zid}/lots").json() if lot["coordinates"]]
    assert set(lots[0]) == {"id", "num", "surface", "status", "coordinates"}
    assert lots[0]["status"] in {"available", "auction", "unavailable"}
    assert lots[0]["coordinates"]["type"] == "Polygon"
    assert client.get("/zones/1/lots").status_code == 404


def test_parse_tags_pdf_url_with_colon() -> None:
    tags = parse_tags("Voir [[LOT:12:Lot 4]] et [[PDF:https://afi.nat.tn/a.pdf:Plan]]")
    assert tags[0].type == "LOT" and tags[0].id == "12"
    assert tags[1].url == "https://afi.nat.tn/a.pdf" and tags[1].label == "Plan"
