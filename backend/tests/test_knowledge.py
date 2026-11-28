"""Knowledge search. Index tests are skipped until scripts/build_index.py has been run."""
from pathlib import Path

import pytest

from app.config import get_settings
from tools.knowledge import search_knowledge, tokenize

INDEX_READY = (Path(get_settings().index_dir) / "kb_rows.json").is_file()
needs_index = pytest.mark.skipif(not INDEX_READY, reason="run scripts/build_index.py first")

# SEARCH teammate's test set: paraphrased questions -> ids of the right validated answer(s)
TEAMMATE_TESTS = [
    ("Quels papiers faut-il pour acheter un terrain dans une région de l'intérieur ?", {14}),
    ("Comment joindre l'AFI par téléphone ?", {3, 26}),
    ("Que fait l'agence foncière industrielle ?", {4, 39, 40}),
    ("Combien coûte une attestation de situation foncière ?", {18}),
    ("Comment participer à une enchère de lots ?", {24, 25}),
    ("Quelle hauteur maximale pour construire sur mon lot ?", {89}),
    ("Combien d'entreprises industrielles à Sfax ?", {79}),
    ("Quel délai pour construire après l'achat d'un lot ?", {88}),
    ("Fonds propres minimum pour avoir une prime d'investissement", {54}),
    ("Comment obtenir la mainlevée ?", {23}),
    ("Où télécharger le cahier des charges d'une zone ?", {87}),
    ("Quelles zones sont en cours d'aménagement ?", {9, 28}),
]


def test_tokenize() -> None:
    assert tokenize("Quels documents pour acheter un lot ?") == ["documents", "acheter", "lot"]


def test_never_raises_on_empty() -> None:
    assert search_knowledge("") == []


@needs_index
def test_hit_shape() -> None:
    hits = search_knowledge("Quels documents pour acheter un lot ?", k=3)
    assert hits and set(hits[0]) == {"text", "score", "title", "ref", "url", "zone_id"}
    assert len(hits[0]["text"]) <= 800


@needs_index
def test_teammate_recall_at_3() -> None:
    """Teammate measured recall@3 = 100 % on answers only; with ~3000 passages we require >= 75 %."""
    found = 0
    for question, good in TEAMMATE_TESTS:
        ids = {h["ref"] for h in search_knowledge(question, k=3) if h["title"] == "Réponse validée AFI"}
        # refs of validated answers are their questions; map back through the index rows
        found += bool(ids & _answer_questions(good))
    assert found / len(TEAMMATE_TESTS) >= 0.75


@needs_index
def test_cahier_article_with_zone_boost() -> None:
    hits = search_knowledge("hauteur maximale des constructions", k=4, zone_id=932119)
    assert hits[0]["zone_id"] == 932119 and hits[0]["ref"].startswith("art.")


@needs_index
def test_wrong_zone_id_does_not_hide_the_cahier() -> None:
    # "Ras El Marj" resolves to RAS EL MARJ II (930615) but the cahier is Ras El Morj (932119)
    hits = search_knowledge("hauteur maximale des constructions Ras El Marj", k=4, zone_id=930615)
    assert any(h["zone_id"] == 932119 for h in hits)


@needs_index
def test_off_topic_returns_nothing() -> None:
    assert search_knowledge("Qui a gagné le match hier ?") == []
    assert search_knowledge("recette du couscous") == []


def _answer_questions(ids: set[int]) -> set[str]:
    import json

    rows = json.loads((Path(get_settings().index_dir) / "kb_rows.json").read_text(encoding="utf-8"))
    return {r["ref"] for r in rows if r["id"] in {f"ans-{i}" for i in ids}}


@needs_index
def test_afi_magazine_names_the_pdg() -> None:
    hits = search_knowledge("Qui est le Président-Directeur Général (PDG) de l'AFI ?", k=5)
    assert any("MEJRI" in h["text"].upper() and h["title"].startswith("AFI Mag") for h in hits)


@needs_index
def test_afi_website_and_law_are_indexed() -> None:
    hours = search_knowledge("horaires de travail de l'AFI", k=4)
    assert any(h["title"].endswith("(site AFI)") and h["url"].startswith("https://www.afi.nat.tn") for h in hours)
    law = search_knowledge("garanties de l'investisseur loi de l'investissement 2016-71", k=4)
    assert any(h["title"].startswith("Loi n° 2016-71") and "p." in h["ref"] for h in law)
