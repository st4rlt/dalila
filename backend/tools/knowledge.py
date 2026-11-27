"""Knowledge search (OWNER: search teammate — see TEAM.md).

Hybrid search = keyword score * KEYWORD_WEIGHT + semantic score * SEMANTIC_WEIGHT (0.4 / 0.6 in .env),
both scores normalised to 0-1 per query before mixing.

Sources to index:
- data/cahier_text/*.md (OCR of 23 cahiers des charges): chunk by article/heading; metadata zone_id, title, ref.
- MariaDB chatbot_connaissances (85 validated answers, index question + answer) and chatbot_sources (150 extracts).

Embeddings: intfloat/multilingual-e5-small (settings.embedding_model), with "query: " / "passage: " prefixes.
Index folder: settings.chroma_dir (gitignored; each machine builds it locally).

CONTRACT (the agent depends on it; change only after telling the agent owner):
    search_knowledge(query, k=5, zone_id=None) -> list[KnowledgeHit]
    - never raises: on any error, return [] (the agent then gives the AFI contact)
    - returns [] when nothing is relevant enough (don't pad with weak hits)
    - text: the passage to quote, short (<= ~800 chars) to save tokens
"""
from typing import Optional, TypedDict


class KnowledgeHit(TypedDict):
    text: str  # passage shown to the LLM
    score: float  # final hybrid score, 0-1
    title: str  # citation title, e.g. "Cahier des charges Ras El Marj 2022" or "Réponse validée AFI"
    ref: Optional[str]  # e.g. "art. 7-2, p. 4"
    url: Optional[str]  # PDF or page link if known
    zone_id: Optional[int]  # code_zone if the passage is about one zone


def search_knowledge(query: str, k: int = 5, zone_id: Optional[int] = None) -> list[KnowledgeHit]:
    """STUB until the search teammate pushes the real version. Returns no hits."""
    return []
