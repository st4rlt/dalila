"""Ontology: spec BF16 (9 families), BF17 (synonyms -> same concept), BF20 (SPARQL advice), BF22 (need -> service)."""
import json

import pytest

from tests.conftest import needs_db
from tools.ontology import family_counts, find_concepts, onto, sparql

FAMILIES = ["Lieu", "Lot", "Secteur", "Commodité", "Démarche", "Incitation", "Organisme", "Projet", "Service AFI"]


def _concepts(text: str) -> list[str]:
    return [c["concept"] for c in find_concepts(text)]


def test_turtle_loads_from_generated_file() -> None:
    assert onto().path.name in ("dalila.ttl", "core.ttl") and len(onto().graph) > 1000


@pytest.mark.parametrize("family", FAMILIES)
def test_each_family_answers_a_sparql_query(family: str) -> None:
    assert family_counts().get(family, 0) >= 1


@pytest.mark.parametrize("text", ["je cherche un terrain", "I need a plot", "نحب أرض", "n7eb 9at3a",
                                  "Grundstücke in Sousse", "boş arsa var mı", "مقاسم فاضية", "famma lots?"])
def test_bf17_same_concept_for_lot(text: str) -> None:
    assert "Lot" in _concepts(text)


@pytest.mark.parametrize("text", ["La banque me demande un papier pour mon prêt", "my bank needs a paper for the loan",
                                  "البنك يطلب وثيقة للقرض", "el bank 7ab wra9a lel kridi",
                                  "Die Bank will ein Papier für meinen Kredit", "banka kredi için belge istiyor"])
def test_bf22_bank_loan_leads_to_mortgage_certificate(text: str) -> None:
    concepts = _concepts(text)
    assert concepts[0] == "AttestationHypotheque" and "Bois" not in concepts


def test_bf20_fishing_project_points_to_apia_and_a_port() -> None:
    rows = sparql("""SELECT ?body ?amenity WHERE {
        dal:Peche dal:organismeCompetent ?body ; dal:necessite ?amenity . }""")
    assert {r["body"].split("#")[-1] for r in rows} == {"APIA"}
    assert "Port" in {r["amenity"].split("#")[-1] for r in rows}


def test_zones_are_linked_to_governorates() -> None:
    rows = sparql("""SELECT ?code WHERE { ?z dal:codeZone ?code ; dal:situeDans ?g . ?g dal:gouvId 16 . }""")
    if onto().path.name == "dalila.ttl":
        assert any(r["code"] == "932119" for r in rows)  # Ras El Morj, Monastir


def test_off_topic_matches_nothing() -> None:
    assert _concepts("Qui a gagné le match hier ?") == []
    assert _concepts("recette du couscous") == []


@needs_db
def test_find_concept_tool_gives_zones_near_port_and_answers() -> None:
    from agent.tools import find_concept

    fishing = json.loads(find_concept.invoke({"text": "projet de pêche"}))
    assert fishing["zones_near_Port"] and fishing["concepts"][0]["bodies"][0]["name"].startswith("APIA")
    bank = json.loads(find_concept.invoke({"text": "un papier pour mon prêt bancaire"}))
    assert bank["validated_answers"][0]["title"] == "Réponse validée AFI"
