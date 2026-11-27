import pytest
from sqlalchemy import text


def _db_up() -> bool:
    try:
        from tools.db import engine
        with engine().connect() as c:
            c.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


DB_UP = _db_up()
needs_db = pytest.mark.skipif(not DB_UP, reason="MariaDB not running (docker compose up -d)")
