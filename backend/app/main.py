"""FastAPI app: POST /chat (SSE) + map routes + feedback/admin + local cahier PDFs."""
import asyncio
import json
import logging
import re
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sse_starlette.sse import EventSourceResponse

from agent.graph import run_chat
from app.admin_routes import router as admin_router
from app.chatlog import log_chat
from app.config import REPO_ROOT, get_settings
from app.map_routes import router as map_router
from app.schemas import ChatFinal, ChatIn
from tools.db import CAHIER_DIR
from tools.knowledge import warm_up

logging.basicConfig(level=logging.INFO)
settings = get_settings()
app = FastAPI(title="Dalila 2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(map_router)
app.include_router(admin_router)
if CAHIER_DIR.is_dir():  # scanned PDFs are local only (not in Git)
    app.mount("/files/cahier_charges", StaticFiles(directory=CAHIER_DIR), name="cahier_charges")
DOCUMENTS_DIR = REPO_ROOT / "data" / "documents"  # AFI PDFs in Git: acquisition form, investment law, AFI Mag
if DOCUMENTS_DIR.is_dir():
    app.mount("/files/documents", StaticFiles(directory=DOCUMENTS_DIR), name="documents")


@app.on_event("startup")
def _warm_up() -> None:
    warm_up()  # loads the e5 model + knowledge index in a background thread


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


_CHUNK = re.compile(r"\[\[[^\]]*\]\]|\S+\s*|\s+")  # never split a tag across two tokens


async def _stream(body: ChatIn) -> AsyncIterator[dict]:
    history = [h.model_dump() for h in body.history]
    result = await run_chat(body.message, history, body.lang)
    log_id = await asyncio.to_thread(log_chat, body.message, result["message"], result["lang"], result["success"])
    # The full answer is ready (so the number guard can check it); stream it in small chunks.
    for piece in _CHUNK.findall(result["message"]):
        yield {"event": "token", "data": json.dumps({"text": piece}, ensure_ascii=False)}
        await asyncio.sleep(0.015)
    final = ChatFinal(message=result["message"], lang=result["lang"], script=result["script"],
                      tags=result["tags"], sources=result["sources"], log_id=log_id)
    yield {"event": "final", "data": final.model_dump_json()}


@app.post("/chat")
async def chat(body: ChatIn) -> EventSourceResponse:
    return EventSourceResponse(_stream(body))
