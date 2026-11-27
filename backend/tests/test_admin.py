"""POST /feedback, GET /admin/unanswered, GET /admin/scores (real DB, rows cleaned up)."""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.chatlog import log_chat
from app.config import get_settings
from app.main import app
from tests.conftest import needs_db
from tools.db import engine

client = TestClient(app)


@pytest.fixture
def log_id():
    lid = log_chat("question de test pytest", "réponse", "fr", success=True)
    yield lid
    with engine().begin() as c:
        c.execute(text("DELETE FROM chatbot_logs WHERE id = :id"), {"id": lid})


@needs_db
def test_feedback_not_useful_shows_in_unanswered(log_id) -> None:
    r = client.post("/feedback", json={"log_id": log_id, "useful": False, "comment": "pas clair"})
    assert r.status_code == 200 and r.json() == {"ok": True}
    rows = client.get("/admin/unanswered").json()
    row = next(x for x in rows if x["id"] == log_id)
    assert row["reason"] == "not_useful" and row["comment"] == "pas clair"


@needs_db
def test_feedback_useful_is_not_unanswered(log_id) -> None:
    assert client.post("/feedback", json={"log_id": log_id, "useful": True}).status_code == 200
    assert all(x["id"] != log_id for x in client.get("/admin/unanswered").json())


@needs_db
def test_feedback_unknown_log() -> None:
    assert client.post("/feedback", json={"log_id": 999999999, "useful": True}).status_code == 404


def test_feedback_bad_body() -> None:
    assert client.post("/feedback", json={"useful": True}).status_code == 422


@needs_db
def test_scores_shape() -> None:
    body = client.get("/admin/scores").json()
    assert set(body) == {"tests", "live"}


def test_admin_token(monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "admin_token", "secret")
    assert client.get("/admin/scores").status_code == 401
