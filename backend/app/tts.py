"""POST /tts {log_id, message, part}: Dalila reads one of her answers aloud.

The text comes from chatbot_logs (never from the request), and the request must carry the same
answer text, so only someone who saw the answer can hear it (log ids are sequential). Audio comes
from Gemini TTS (model and voice in .env) and is cached on disk: the same answer is free and
instant the second time. Long answers come in parts (header X-Parts): the first part is short, so
the voice starts within seconds while the next parts are made. Errors never reach the user as raw text.
"""
import asyncio
import base64
import hashlib
import io
import logging
import wave
from typing import Optional

import httpx
from fastapi import APIRouter
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import text

from agent.speech import speech_parts, spoken_text, voice_direction
from app.chatlog import PROVIDER
from app.config import REPO_ROOT, get_settings
from tools.db import engine

log = logging.getLogger(__name__)
router = APIRouter()
CACHE_DIR = REPO_ROOT / "tts_cache"  # gitignored
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"


class TtsIn(BaseModel):
    log_id: int = Field(gt=0)
    message: str = Field(min_length=1, max_length=6000)
    part: int = Field(default=0, ge=0, le=9)


def _answer(log_id: int) -> Optional[tuple[str, str]]:
    with engine().connect() as conn:
        row = conn.execute(
            text("SELECT answer, lang FROM chatbot_logs WHERE id = :id AND provider = :p"),
            {"id": log_id, "p": PROVIDER},
        ).first()
    return (row[0] or "", row[1] or "fr") if row else None


def _wav(pcm: bytes, rate: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return buf.getvalue()


async def _ask(client: httpx.AsyncClient, model: str, body: dict, key: str) -> dict:
    r = await client.post(GEMINI_URL.format(model=model), json=body, headers={"x-goog-api-key": key})
    r.raise_for_status()
    return r.json()["candidates"][0]["content"]["parts"][0]["inlineData"]


async def synthesize(spoken: str, direction: str) -> bytes:
    """WAV audio for `spoken`, read the way `direction` says. Tries each model of TTS_MODELS in
    turn (out of quota, busy). Raises if all fail."""
    s = get_settings()
    body = {
        "contents": [{"parts": [{"text": f"{direction}\n{spoken}"}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": s.tts_voice}}},
        },
    }
    part, error = None, RuntimeError("no TTS model configured")
    async with httpx.AsyncClient(timeout=s.tts_timeout) as client:
        for model in _models():
            try:
                part = await _ask(client, model, body, s.gemini_api_key)
                break
            except Exception as e:
                log.warning("tts: %s failed (%s)", model, getattr(getattr(e, "response", None), "status_code", type(e).__name__))
                error = e
    if part is None:
        raise error
    audio = base64.b64decode(part["data"])
    if audio[:4] == b"RIFF":
        return audio
    mime = part.get("mimeType", "")
    rate = int(mime.split("rate=")[1].split(";")[0]) if "rate=" in mime else 24000
    return _wav(audio, rate)


def _models() -> list[str]:
    return [m.strip() for m in get_settings().tts_models.split(",") if m.strip()]


def _error(status: int, code: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": code})


@router.post("/tts")
async def tts(body: TtsIn) -> Response:
    s = get_settings()
    if not s.gemini_api_key:
        return _error(503, "tts_unavailable")
    try:
        row = await asyncio.to_thread(_answer, body.log_id)
    except Exception:
        log.exception("tts: reading the answer failed")
        return _error(503, "tts_unavailable")
    if not row or not row[0] or row[0].strip() != body.message.strip():
        return _error(404, "not_found")

    answer, lang = row
    parts, direction = speech_parts(spoken_text(answer, lang)), voice_direction(answer, lang)
    if body.part >= len(parts) or not parts[body.part]:
        return _error(404, "not_found")
    spoken = parts[body.part]
    key = hashlib.sha1(f"{s.tts_voice}|{direction}|{spoken}".encode()).hexdigest()
    path = CACHE_DIR / f"{key}.wav"
    if path.is_file():
        audio = path.read_bytes()
    else:
        try:
            audio = await synthesize(spoken, direction)
        except Exception:
            log.exception("tts: synthesis failed")
            return _error(503, "tts_unavailable")
        try:
            CACHE_DIR.mkdir(exist_ok=True)
            path.write_bytes(audio)
        except OSError:
            log.warning("tts: could not write the cache")
    return Response(audio, media_type="audio/wav",
                    headers={"Cache-Control": "private, max-age=86400", "X-Parts": str(len(parts))})
