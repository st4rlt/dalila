"""Write each /chat question + answer to chatbot_logs. success=0 = unanswered (for /admin/unanswered)."""
import logging
import uuid
from typing import Optional

from sqlalchemy import text

from tools.db import engine

log = logging.getLogger(__name__)
PROVIDER = "dalila2"


def log_chat(question: str, answer: str, lang: str, success: bool) -> Optional[int]:
    """Returns the new log id, or None if the DB is down (the chat still works)."""
    try:
        with engine().begin() as conn:
            result = conn.execute(
                text("""INSERT INTO chatbot_logs
                        (session_id, question, answer, lang, provider, success, flagged_as_incomplete,
                         created_at, updated_at)
                        VALUES (:sid, :q, :a, :lang, :p, :ok, :flag, NOW(), NOW())"""),
                {"sid": uuid.uuid4().hex, "q": question, "a": answer, "lang": (lang or "fr")[:2],
                 "p": PROVIDER, "ok": int(success), "flag": int(not success)},
            )
            return int(result.lastrowid)
    except Exception:
        log.exception("log_chat failed")
        return None
