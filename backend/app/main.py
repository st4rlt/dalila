"""FastAPI app: POST /chat (SSE) + map routes. Step 3: /chat is FAKE (fixed answer)."""
import asyncio
import itertools
import json
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sse_starlette.sse import EventSourceResponse

from app.config import get_settings
from app.map_routes import router as map_router
from app.schemas import ChatFinal, ChatIn, Source
from app.tags import parse_tags
from tools.db import CAHIER_DIR

settings = get_settings()
app = FastAPI(title="Dalila 2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(map_router)
if CAHIER_DIR.is_dir():  # scanned PDFs are local only (not in Git)
    app.mount("/files/cahier_charges", StaticFiles(directory=CAHIER_DIR), name="cahier_charges")

_log_ids = itertools.count(1)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    # Short, user-safe message; details only list the field names.
    fields = [".".join(str(p) for p in e["loc"][1:]) for e in exc.errors()]
    return JSONResponse(status_code=422, content={"error": "Requête invalide", "fields": fields})


@app.exception_handler(Exception)
async def any_error(_: Request, __: Exception) -> JSONResponse:
    return JSONResponse(status_code=500, content={"error": "Erreur interne, réessayez plus tard."})


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


_FAKE_ANSWER = (
    "Bonjour, je suis Dalila. La zone [[ZONE:930303:CHOUTRANA]] (Ariana) est proposée à 100 DT/m². "
    "Voulez-vous voir les lots ? [[CHOIX:Voir les lots]] [[CHOIX:Autre zone]] "
    "[[PDF:https://www.afi.nat.tn:Cahier des charges]]"
)


async def _fake_stream(body: ChatIn) -> AsyncIterator[dict]:
    words = _FAKE_ANSWER.split(" ")
    for i, word in enumerate(words):
        chunk = word if i == 0 else " " + word
        yield {"event": "token", "data": json.dumps({"text": chunk}, ensure_ascii=False)}
        await asyncio.sleep(0.03)
    final = ChatFinal(
        message=_FAKE_ANSWER,
        lang=body.lang or "fr",
        script="latin",
        tags=parse_tags(_FAKE_ANSWER),
        sources=[Source(title="Base AFI (fake)", ref="zones")],
        log_id=next(_log_ids),
    )
    yield {"event": "final", "data": final.model_dump_json()}


@app.post("/chat")
async def chat(body: ChatIn) -> EventSourceResponse:
    return EventSourceResponse(_fake_stream(body))
