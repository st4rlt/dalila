"""Knowledge search: hybrid = keyword (BM25) * KEYWORD_WEIGHT + semantic (e5) * SEMANTIC_WEIGHT.

Based on the SEARCH teammate's hybirdseach.py (BM25Okapi + multilingual-e5-small, min-max normalised,
alpha 0.6 chosen on his test set: top-1 92 %, recall@3 100 %). Extended to the contract below:
cahiers des charges by article + chatbot_sources + validated answers, citations, zone filter, threshold.

Index: scripts/build_index.py -> settings.index_dir/{kb_rows.json, kb_emb.npy}. Loaded once, lazily.

CONTRACT (the agent depends on it):
    search_knowledge(query, k=5, zone_id=None) -> list[KnowledgeHit]
    - never raises: on any error, return [] (the agent then gives the AFI contact)
    - returns [] when nothing is relevant enough (raw e5 cosine < MIN_SEMANTIC_SCORE)
    - text: the passage to quote, <= 800 chars
"""
import json
import logging
import re
import threading
import unicodedata
from pathlib import Path
from typing import Optional, TypedDict

from app.config import get_settings

log = logging.getLogger(__name__)


class KnowledgeHit(TypedDict):
    text: str  # passage shown to the LLM
    score: float  # final hybrid score, 0-1
    title: str  # citation title, e.g. "Cahier des charges Ras El Marj 2022" or "Réponse validée AFI"
    ref: Optional[str]  # e.g. "art. 7 (Voiries), p. 12"
    url: Optional[str]  # PDF or page link if known
    zone_id: Optional[int]  # code_zone if the passage is about one zone


STRONG_SEMANTIC = 0.85  # e5 cosine needed when the passage shares no keyword with the question
ZONE_BOOST = 0.15  # added to passages of the requested zone

STOPWORDS = {"le", "la", "les", "de", "des", "du", "un", "une", "et", "en", "a", "au", "aux", "pour", "dans", "par",
             "sur", "avec", "est", "que", "qui", "quel", "quelle", "quels", "quelles", "ce", "ces", "il", "elle", "on",
             "je", "vous", "nous", "mon", "ma", "mes", "the", "of", "to", "and", "is", "what", "how"}


# Abbreviations people type vs words the documents use ("PDG" vs "PRÉSIDENT-DIRECTEUR GÉNÉRAL" in AFI Mag)
ABBREVIATIONS = {"pdg": "président directeur général", "ceo": "président directeur général pdg",
                 "dg": "directeur général"}  # not "afi": nearly every passage says "agence foncière industrielle"


def expand_query(query: str) -> str:
    extra = [v for k, v in ABBREVIATIONS.items() if re.search(rf"\b{k}\b", query, re.I)]
    return f"{query} {' '.join(extra)}" if extra else query


def tokenize(text: str) -> list[str]:
    """'Quels documents pour acheter un lot ?' -> ['documents', 'acheter', 'lot'] (teammate's tokenizer)."""
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return [w for w in re.findall(r"\w+", text) if len(w) > 1 and w not in STOPWORDS]


class _Index:
    def __init__(self, folder: Path) -> None:
        import numpy as np
        from rank_bm25 import BM25Okapi
        from sentence_transformers import SentenceTransformer

        self.np = np
        self.rows: list[dict] = json.loads((folder / "kb_rows.json").read_text(encoding="utf-8"))
        self.emb = np.load(folder / "kb_emb.npy")
        self.bm25 = BM25Okapi([tokenize(r["index_text"]) for r in self.rows])
        self.zone_ids = np.array([r["zone_id"] if r["zone_id"] is not None else -1 for r in self.rows])
        self.model = SentenceTransformer(get_settings().embedding_model)

    @staticmethod
    def _normalize(np, scores):
        lo, hi = scores.min(), scores.max()
        return np.zeros_like(scores) if hi - lo == 0 else (scores - lo) / (hi - lo)

    def search(self, query: str, k: int, zone_id: Optional[int]) -> list[KnowledgeHit]:
        np, s = self.np, get_settings()
        query = expand_query(query)
        q = self.model.encode("query: " + query, normalize_embeddings=True)
        sem = self.emb @ q
        kw = np.asarray(self.bm25.get_scores(tokenize(query)))
        # zone = boost, not a filter: zone names differ between DB and cahiers ("Ras El Morj" vs "Ras El Marj"),
        # so a wrong zone id must not hide the right cahier (the zone name in the query does the rest).
        idx = np.arange(len(sem))
        final = s.semantic_weight * self._normalize(np, sem) + s.keyword_weight * self._normalize(np, kw)
        if zone_id is not None:
            final = final + np.where(self.zone_ids == zone_id, ZONE_BOOST, 0.0)
        hits: list[KnowledgeHit] = []
        for j in np.argsort(final)[::-1]:
            i = idx[j]
            if sem[i] < s.min_semantic_score:
                continue
            if kw[i] <= 0 and sem[i] < STRONG_SEMANTIC:  # no shared keyword: only a very close meaning counts
                continue
            r = self.rows[i]
            hits.append(KnowledgeHit(text=r["text"], score=round(float(final[j]), 3), title=r["title"],
                                     ref=r["ref"], url=r["url"], zone_id=r["zone_id"]))
            if len(hits) >= k:
                break
        return hits


_index: Optional[_Index] = None
_lock = threading.Lock()
_failed = False


def _get_index() -> Optional[_Index]:
    global _index, _failed
    if _index is None and not _failed:
        with _lock:
            if _index is None and not _failed:
                folder = Path(get_settings().index_dir)
                try:
                    _index = _Index(folder)
                    log.info("knowledge index loaded: %d passages", len(_index.rows))
                except FileNotFoundError:
                    _failed = True
                    log.warning("no knowledge index in %s: run scripts/build_index.py", folder)
                except Exception:
                    _failed = True
                    log.exception("knowledge index failed to load")
    return _index


def warm_up() -> None:
    """Load model + index in the background at server start, so the first question is not slow."""
    threading.Thread(target=_get_index, daemon=True).start()


def search_knowledge(query: str, k: int = 5, zone_id: Optional[int] = None) -> list[KnowledgeHit]:
    try:
        index = _get_index()
        return index.search(query, k, zone_id) if index and query.strip() else []
    except Exception:
        log.exception("search_knowledge failed")
        return []
