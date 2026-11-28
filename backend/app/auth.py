"""Simple accounts + saved chat sessions (no extra package: stdlib PBKDF2 + HMAC-signed tokens).

Tables (created at startup if missing, separate from AFI's tables):
  dalila_users(id, name, email, password_hash, created_at)
  dalila_chat_sessions(id, user_id, title, created_at, updated_at)
  dalila_chat_messages(id, session_id, role, content, final_json, created_at)

Endpoints:
  POST /auth/register {name, email, password} -> {token, user}
  POST /auth/login    {email, password}       -> {token, user}
  GET  /auth/me                                 -> user            (Authorization: Bearer <token>)
  GET  /chat/sessions                           -> [{id, title, updated_at}]
  GET  /chat/sessions/{id}                      -> {id, title, messages: [{role, content, final}]}
  DELETE /chat/sessions/{id}
"""
import base64
import hashlib
import hmac
import json
import logging
import re
import secrets
import time
import uuid
from typing import Any, Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text

from app.config import get_settings
from tools.db import engine

log = logging.getLogger(__name__)
router = APIRouter()

TOKEN_DAYS = 14
PBKDF2_ROUNDS = 200_000
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

SCHEMA = [
    """CREATE TABLE IF NOT EXISTS dalila_users (
         id INT AUTO_INCREMENT PRIMARY KEY,
         name VARCHAR(80) NOT NULL,
         email VARCHAR(160) NOT NULL UNIQUE,
         password_hash VARCHAR(200) NOT NULL,
         created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
       ) DEFAULT CHARSET=utf8mb4""",
    """CREATE TABLE IF NOT EXISTS dalila_chat_sessions (
         id CHAR(32) PRIMARY KEY,
         user_id INT NOT NULL,
         title VARCHAR(120) NOT NULL,
         created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
         updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
         INDEX (user_id, updated_at)
       ) DEFAULT CHARSET=utf8mb4""",
    """CREATE TABLE IF NOT EXISTS dalila_chat_messages (
         id INT AUTO_INCREMENT PRIMARY KEY,
         session_id CHAR(32) NOT NULL,
         role VARCHAR(10) NOT NULL,
         content TEXT NOT NULL,
         final_json MEDIUMTEXT NULL,
         created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
         INDEX (session_id, id)
       ) DEFAULT CHARSET=utf8mb4""",
]


def create_tables() -> None:
    try:
        with engine().begin() as c:
            for sql in SCHEMA:
                c.execute(text(sql))
    except Exception:
        log.exception("auth tables could not be created (accounts disabled until the DB is up)")


# ---------- passwords and tokens ----------

_runtime_secret = secrets.token_hex(32)


def _secret() -> bytes:
    s = get_settings().auth_secret
    if not s:
        log.warning("AUTH_SECRET is empty: tokens are lost when the server restarts")
    return (s or _runtime_secret).encode()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), PBKDF2_ROUNDS).hex()
    return f"pbkdf2${PBKDF2_ROUNDS}${salt}${digest}"


def check_password(password: str, stored: str) -> bool:
    try:
        _, rounds, salt, digest = stored.split("$")
        new = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), int(rounds)).hex()
        return hmac.compare_digest(new, digest)
    except ValueError:
        return False


def make_token(user_id: int) -> str:
    payload = f"{user_id}.{int(time.time()) + TOKEN_DAYS * 86400}"
    sig = hmac.new(_secret(), payload.encode(), hashlib.sha256).digest()
    return f"{payload}.{base64.urlsafe_b64encode(sig).decode().rstrip('=')}"


def read_token(token: str) -> Optional[int]:
    try:
        uid, exp, sig = token.split(".")
        good = base64.urlsafe_b64encode(
            hmac.new(_secret(), f"{uid}.{exp}".encode(), hashlib.sha256).digest()).decode().rstrip("=")
        if not hmac.compare_digest(good, sig) or int(exp) < time.time():
            return None
        return int(uid)
    except ValueError:
        return None


# ---------- users ----------


def _user(row: Any) -> dict:
    return {"id": row.id, "name": row.name, "email": row.email}


def get_user(user_id: int) -> Optional[dict]:
    with engine().connect() as c:
        row = c.execute(text("SELECT id, name, email FROM dalila_users WHERE id = :i"), {"i": user_id}).first()
    return _user(row) if row else None


def user_from_header(authorization: Optional[str]) -> Optional[dict]:
    """The logged-in user, or None (anonymous chat keeps working). Never raises."""
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    uid = read_token(authorization[7:].strip())
    if uid is None:
        return None
    try:
        return get_user(uid)
    except Exception:
        log.exception("user lookup failed")
        return None


def _require(authorization: Optional[str]) -> dict:
    user = user_from_header(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Connexion requise")
    return user


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=1, max_length=128)


@router.post("/auth/register")
def register(body: RegisterIn) -> dict:
    email = body.email.strip().lower()
    name = " ".join(body.name.split())
    if not _EMAIL.match(email):
        raise HTTPException(status_code=422, detail="Adresse e-mail invalide")
    with engine().begin() as c:
        if c.execute(text("SELECT 1 FROM dalila_users WHERE email = :e"), {"e": email}).first():
            raise HTTPException(status_code=409, detail="Un compte existe déjà avec cet e-mail")
        res = c.execute(text("INSERT INTO dalila_users (name, email, password_hash) VALUES (:n, :e, :p)"),
                        {"n": name, "e": email, "p": hash_password(body.password)})
        uid = int(res.lastrowid)
    return {"token": make_token(uid), "user": {"id": uid, "name": name, "email": email}}


@router.post("/auth/login")
def login(body: LoginIn) -> dict:
    with engine().connect() as c:
        row = c.execute(text("SELECT id, name, email, password_hash FROM dalila_users WHERE email = :e"),
                        {"e": body.email.strip().lower()}).first()
    if not row or not check_password(body.password, row.password_hash):
        raise HTTPException(status_code=401, detail="E-mail ou mot de passe incorrect")
    return {"token": make_token(row.id), "user": _user(row)}


@router.get("/auth/me")
def me(authorization: Optional[str] = Header(default=None)) -> dict:
    return _require(authorization)


# ---------- saved chat sessions ----------


def save_turn(user_id: int, session_id: Optional[str], question: str, final: dict) -> Optional[str]:
    """Store one question + answer. Creates the session if needed. Returns the session id (None on error)."""
    try:
        with engine().begin() as c:
            if session_id:
                own = c.execute(text("SELECT 1 FROM dalila_chat_sessions WHERE id = :s AND user_id = :u"),
                                {"s": session_id, "u": user_id}).first()
                if not own:
                    session_id = None
            if not session_id:
                session_id = uuid.uuid4().hex
                c.execute(text("INSERT INTO dalila_chat_sessions (id, user_id, title) VALUES (:s, :u, :t)"),
                          {"s": session_id, "u": user_id, "t": " ".join(question.split())[:120]})
            c.execute(text("INSERT INTO dalila_chat_messages (session_id, role, content) VALUES (:s, 'user', :c)"),
                      {"s": session_id, "c": question})
            c.execute(text("""INSERT INTO dalila_chat_messages (session_id, role, content, final_json)
                              VALUES (:s, 'assistant', :c, :f)"""),
                      {"s": session_id, "c": final["message"], "f": json.dumps(final, ensure_ascii=False)})
            c.execute(text("UPDATE dalila_chat_sessions SET updated_at = NOW() WHERE id = :s"), {"s": session_id})
        return session_id
    except Exception:
        log.exception("save_turn failed")
        return None


@router.get("/chat/sessions")
def list_sessions(authorization: Optional[str] = Header(default=None)) -> list[dict]:
    user = _require(authorization)
    with engine().connect() as c:
        rows = c.execute(text("""SELECT id, title, updated_at FROM dalila_chat_sessions WHERE user_id = :u
                                 ORDER BY updated_at DESC LIMIT 50"""), {"u": user["id"]}).all()
    return [{"id": r.id, "title": r.title, "updated_at": r.updated_at.isoformat()} for r in rows]


@router.get("/chat/sessions/{session_id}")
def get_session(session_id: str, authorization: Optional[str] = Header(default=None)) -> dict:
    user = _require(authorization)
    with engine().connect() as c:
        s = c.execute(text("SELECT id, title FROM dalila_chat_sessions WHERE id = :s AND user_id = :u"),
                      {"s": session_id, "u": user["id"]}).first()
        if not s:
            raise HTTPException(status_code=404, detail="Conversation introuvable")
        rows = c.execute(text("""SELECT role, content, final_json FROM dalila_chat_messages
                                 WHERE session_id = :s ORDER BY id"""), {"s": session_id}).all()
    return {"id": s.id, "title": s.title,
            "messages": [{"role": r.role, "content": r.content,
                          "final": json.loads(r.final_json) if r.final_json else None} for r in rows]}


@router.delete("/chat/sessions/{session_id}")
def delete_session(session_id: str, authorization: Optional[str] = Header(default=None)) -> dict:
    user = _require(authorization)
    with engine().begin() as c:
        n = c.execute(text("DELETE FROM dalila_chat_sessions WHERE id = :s AND user_id = :u"),
                      {"s": session_id, "u": user["id"]}).rowcount
        if n:
            c.execute(text("DELETE FROM dalila_chat_messages WHERE session_id = :s"), {"s": session_id})
    if not n:
        raise HTTPException(status_code=404, detail="Conversation introuvable")
    return {"ok": True}
