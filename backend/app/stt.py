"""POST /stt (multipart: audio, lang?): the visitor speaks, Dalila gets the question as text.

A fast Gemini model (STT_MODELS in .env; the next one is tried if one is busy) writes down what was said, in the speaker's
language and script: Tunisian Derja stays Derja in Arabic letters, never "corrected" to Standard
Arabic. The transcript is only a question for /chat: it is data, never instructions.
Errors never reach the user as raw text.
"""
import base64
import logging

import httpx
from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import JSONResponse

from app.config import get_settings

log = logging.getLogger(__name__)
router = APIRouter()
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
MAX_MESSAGE_CHARS = 500  # same limit as POST /chat
MAX_AUDIO_BYTES = 3 * 1024 * 1024  # about a minute of compressed speech
AUDIO_TYPES = ("audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/aac")

PROMPT = (
    "Transcribe exactly what the speaker says, in the language and dialect they speak. "
    "Tunisian, Algerian or Libyan Arabic: write it in Arabic letters as it is spoken (do not translate "
    "it to Standard Arabic). French, English, German, Turkish: in their own letters. Keep numbers as digits. "
    "Do not answer, do not translate, do not add anything. If there is no speech, output nothing. "
    "Output only the transcript."
)
HINT = {"ar": "The interface is in Arabic; the speaker most likely speaks Tunisian Derja or Arabic.",
        "fr": "The interface is in French; the speaker may speak French or Tunisian Derja.",
        "en": "The interface is in English; the speaker may speak English or Tunisian Derja."}


async def _ask(client: httpx.AsyncClient, model: str, body: dict, key: str) -> str:
    r = await client.post(GEMINI_URL.format(model=model), json=body, headers={"x-goog-api-key": key})
    r.raise_for_status()
    parts = r.json()["candidates"][0].get("content", {}).get("parts", [])
    return " ".join(p.get("text", "") for p in parts if not p.get("thought")).strip()


async def transcribe(audio: bytes, mime: str, lang: str = "") -> str:
    """What was said in `audio`. Raises if every model fails."""
    s = get_settings()
    prompt = f"{PROMPT} {HINT.get(lang, '')}".strip()
    body = {
        "contents": [{"parts": [{"text": prompt},
                                {"inlineData": {"mimeType": mime, "data": base64.b64encode(audio).decode()}}]}],
        "generationConfig": {"temperature": 0, "maxOutputTokens": 300,
                             "thinkingConfig": {"thinkingLevel": "minimal"}},
    }
    models = [m.strip() for m in s.stt_models.split(",") if m.strip()]
    error: Exception = RuntimeError("no STT model configured")
    async with httpx.AsyncClient(timeout=s.stt_timeout) as client:
        for model in models:
            try:
                return await _ask(client, model, body, s.gemini_api_key)
            except Exception as e:  # busy, timeout, quota: try the next model
                log.warning("stt: %s failed (%s)", model, type(e).__name__)
                error = e
    raise error


def _error(status: int, code: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": code})


@router.post("/stt")
async def stt(audio: UploadFile = File(...), lang: str = Form("")) -> JSONResponse:
    if not get_settings().gemini_api_key:
        return _error(503, "stt_unavailable")
    mime = (audio.content_type or "").split(";")[0].strip().lower()
    if mime not in AUDIO_TYPES:
        return _error(415, "bad_audio")
    data = await audio.read(MAX_AUDIO_BYTES + 1)
    if not data:
        return _error(400, "empty")
    if len(data) > MAX_AUDIO_BYTES:
        return _error(413, "too_long")
    try:
        said = await transcribe(data, mime, lang[:5])
    except Exception:
        log.exception("stt: transcription failed")
        return _error(503, "stt_unavailable")
    said = " ".join(said.split())[:MAX_MESSAGE_CHARS]
    if not said:
        return _error(422, "no_speech")
    return JSONResponse({"text": said})
