import uuid

from fastapi.testclient import TestClient
from sqlalchemy import text

from agent.prompts import system_prompt
from app.auth import check_password, create_tables, hash_password, make_token, read_token, save_turn
from tests.conftest import needs_db


def test_password_hash_round_trip():
    h = hash_password("motdepasse123")
    assert h.startswith("pbkdf2$") and "motdepasse123" not in h
    assert check_password("motdepasse123", h)
    assert not check_password("autre", h)


def test_token_round_trip_and_tamper():
    t = make_token(42)
    assert read_token(t) == 42
    uid, exp, sig = t.split(".")
    assert read_token(f"43.{exp}.{sig}") is None
    assert read_token("garbage") is None


def test_user_name_in_prompt_is_formal_and_optional():
    assert "logged in" not in system_prompt("", "", "")
    p = system_prompt("", "", "Amira Ben Salah")
    assert "Amira Ben Salah" in p and "Monsieur/Madame" in p


@needs_db
def test_register_login_and_saved_sessions():
    from app.main import app
    from tools.db import engine

    create_tables()
    client = TestClient(app)
    email = f"test-{uuid.uuid4().hex[:8]}@example.com"
    try:
        r = client.post("/auth/register", json={"name": "Test  Investisseur", "email": email, "password": "secret123"})
        assert r.status_code == 200
        token, user = r.json()["token"], r.json()["user"]
        assert user["name"] == "Test Investisseur"
        assert client.post("/auth/register", json={"name": "X Y", "email": email, "password": "secret123"}).status_code == 409
        assert client.post("/auth/login", json={"email": email, "password": "wrong"}).status_code == 401
        assert client.post("/auth/login", json={"email": email.upper(), "password": "secret123"}).status_code == 200
        h = {"Authorization": f"Bearer {token}"}
        assert client.get("/auth/me", headers=h).json()["email"] == email
        assert client.get("/chat/sessions").status_code == 401

        sid = save_turn(user["id"], None, "Prix à Choutrana ?", {"message": "100 DT/m²", "tags": []})
        assert save_turn(user["id"], sid, "Et Enfidha ?", {"message": "100 DT/m²", "tags": []}) == sid
        sessions = client.get("/chat/sessions", headers=h).json()
        assert [s["id"] for s in sessions] == [sid] and sessions[0]["title"] == "Prix à Choutrana ?"
        msgs = client.get(f"/chat/sessions/{sid}", headers=h).json()["messages"]
        assert [m["role"] for m in msgs] == ["user", "assistant", "user", "assistant"]
        assert msgs[1]["final"]["message"] == "100 DT/m²"
        assert client.delete(f"/chat/sessions/{sid}", headers=h).json() == {"ok": True}
        assert client.get(f"/chat/sessions/{sid}", headers=h).status_code == 404
    finally:
        with engine().begin() as c:
            c.execute(text("DELETE FROM dalila_users WHERE email = :e"), {"e": email})
