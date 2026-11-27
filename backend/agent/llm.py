"""LLM client: ChatOpenAI pointed at OpenRouter. Free model first, paid model if the free one is busy (429)."""
from functools import lru_cache

from langchain_core.runnables import Runnable
from langchain_openai import ChatOpenAI

from agent.tools import TOOLS
from app.config import get_settings


def _client(model: str) -> ChatOpenAI:
    s = get_settings()
    return ChatOpenAI(
        model=model,
        api_key=s.openrouter_api_key,
        base_url=s.openrouter_base_url,
        max_tokens=s.max_output_tokens,
        temperature=0.2,
        timeout=45,
        max_retries=0,
    )


@lru_cache
def get_llm(with_tools: bool = True) -> Runnable:
    s = get_settings()

    def make(model: str) -> Runnable:
        client = _client(model)
        return client.bind_tools(list(TOOLS)) if with_tools else client

    primary = make(s.llm_model)
    if s.llm_fallback_model and s.llm_fallback_model != s.llm_model:
        return primary.with_fallbacks([make(s.llm_fallback_model)])
    return primary
