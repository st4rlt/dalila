"""Settings loaded from the repo-root .env file."""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=REPO_ROOT / ".env", extra="ignore")

    # LLM (OpenRouter, OpenAI-compatible)
    openrouter_api_key: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    llm_model: str = "google/gemma-4-31b-it:free"
    llm_fallback_model: str = "google/gemma-4-31b-it"  # used when the free model is busy (429)
    max_output_tokens: int = 400
    history_limit: int = 8

    # MariaDB
    db_host: str = "127.0.0.1"
    db_port: int = 3306
    db_user: str = "afi"
    db_password: str = "afi"
    db_name: str = "afi"

    # Search by meaning
    index_dir: str = str(REPO_ROOT / "search_index")  # built by scripts/build_index.py (gitignored)
    min_semantic_score: float = 0.80  # e5 cosine below this = not relevant
    embedding_model: str = "intfloat/multilingual-e5-small"
    keyword_weight: float = 0.4
    semantic_weight: float = 0.6

    # AFI contact, used by the fallback
    afi_phone: str = "+216 71 124 260"
    afi_website: str = "www.afi.nat.tn"
    afi_address: str = "9 et 13 rue Chott Mariem, Montplaisir, 1002 Tunis Belvédère"

    # API
    cors_origins: str = "http://localhost:3000,http://localhost:3001"
    public_base_url: str = "http://localhost:8000"  # used to build /files/... PDF links
    docs_base_url: str = ""  # optional host for zone_documents files we don't have locally
    admin_token: str = ""  # if set, /admin/* needs header X-Admin-Token
    auth_secret: str = ""  # signs login tokens; empty = random per run (users must log in again after a restart)

    # Voice (Gemini TTS). Empty key = no voice (the speaker button stays hidden).
    gemini_api_key: str = ""
    # The next model is used when one is out of quota (free tier: 10 requests a day per model).
    tts_models: str = "gemini-3.8-flash-tts,gemini-3.8-flash-lite-tts"
    tts_voice: str = "Fola"
    tts_timeout: float = 60.0
    # Listening (the visitor speaks): Gemini writes down the question.
    # Fast "lite" models (2-4 s, Derja kept as spoken); the next one is tried if the first is busy.
    stt_models: str = "gemini-3.1-flash-lite,gemini-3.5-flash-lite"
    stt_timeout: float = 20.0

    @property
    def db_url(self) -> str:
        return (
            f"mysql+pymysql://{self.db_user}:{self.db_password}"
            f"@{self.db_host}:{self.db_port}/{self.db_name}?charset=utf8mb4"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
