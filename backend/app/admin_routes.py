"""POST /feedback, GET /admin/unanswered, GET /admin/scores.

Feedback goes to chatbot_logs.avis (1 = useful, 0 = not useful), same column as the old Dalila.
Unanswered = Dalila 2 logs with success=0 (fallback / nothing found) or a "not useful" vote, not yet handled.
Scores = last tests/run_tests.py run (tests/last_scores.json) + live stats from the logs.
"""
import json
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.chatlog import PROVIDER
from app.config import get_settings
from tools.db import engine

router = APIRouter()
SCORES_FILE = Path(__file__).resolve().parents[1] / "tests" / "last_scores.json"


class FeedbackIn(BaseModel):
    log_id: int
    useful: bool
    comment: Optional[str] = Field(default=None, max_length=500)


def _check_admin(token: Optional[str]) -> None:
    expected = get_settings().admin_token
    if expected and token != expected:
        raise HTTPException(status_code=401, detail="Accès refusé")


@router.post("/feedback")
def feedback(body: FeedbackIn) -> dict:
    try:
        with engine().begin() as c:
            n = c.execute(text("""UPDATE chatbot_logs SET avis = :avis, avis_commentaire = :com,
                                  avis_le = NOW(), updated_at = NOW()
                                  WHERE id = :id AND provider = :p"""),
                          {"avis": int(body.useful), "com": body.comment, "id": body.log_id,
                           "p": PROVIDER}).rowcount
    except SQLAlchemyError:
        raise HTTPException(status_code=503, detail="Base de données indisponible")
    if not n:
        raise HTTPException(status_code=404, detail="Conversation inconnue")
    return {"ok": True}


@router.get("/admin/unanswered")
def unanswered(limit: int = 50, x_admin_token: Optional[str] = Header(default=None)) -> list[dict]:
    _check_admin(x_admin_token)
    try:
        with engine().connect() as c:
            rows = c.execute(text("""SELECT id, question, answer, lang, success, avis, avis_commentaire, created_at
                                     FROM chatbot_logs
                                     WHERE provider = :p AND traite = 0 AND (success = 0 OR avis = 0)
                                     ORDER BY id DESC LIMIT :n"""),
                             {"p": PROVIDER, "n": max(1, min(limit, 200))}).mappings().all()
    except SQLAlchemyError:
        raise HTTPException(status_code=503, detail="Base de données indisponible")
    return [
        {"id": r["id"], "question": r["question"], "answer": r["answer"], "lang": r["lang"],
         "reason": "not_useful" if r["avis"] == 0 else "no_answer", "comment": r["avis_commentaire"],
         "created_at": r["created_at"].isoformat() if r["created_at"] else None}
        for r in rows
    ]


@router.get("/admin/scores")
def scores(x_admin_token: Optional[str] = Header(default=None)) -> dict:
    _check_admin(x_admin_token)
    tests = json.loads(SCORES_FILE.read_text(encoding="utf-8")) if SCORES_FILE.is_file() else None
    try:
        with engine().connect() as c:
            rows = c.execute(text("""SELECT lang, COUNT(*) AS total, SUM(success) AS answered,
                                            SUM(avis = 1) AS useful, SUM(avis = 0) AS not_useful
                                     FROM chatbot_logs WHERE provider = :p GROUP BY lang"""),
                             {"p": PROVIDER}).mappings().all()
        live = {r["lang"]: {"total": int(r["total"]), "answered": int(r["answered"] or 0),
                            "useful": int(r["useful"] or 0), "not_useful": int(r["not_useful"] or 0)}
                for r in rows}
    except SQLAlchemyError:
        live = None
    return {"tests": tests, "live": live}
