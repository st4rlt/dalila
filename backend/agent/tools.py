"""LangChain tools given to the LLM. Thin wrappers over tools/db.py and tools/knowledge.py.

Results are compact JSON strings. Names (governorate, zone) are resolved here so the model
never has to know ids. "NOT_FOUND" means the tool found nothing (used by the fallback).
"""
import json
from typing import Optional

from langchain_core.tools import tool
from sqlalchemy.exc import SQLAlchemyError

from agent.language import arabizi_to_arabic, detect
from agent.places import ZONES, find_lot_and_gouv

from tools import db

ZONE_NAMES: dict[int, str] = {int(z["code_zone"]): z["fr"] for z in ZONES}
from tools.knowledge import search_knowledge as _search_knowledge
from tools.ontology import find_concepts

NOT_FOUND = "NOT_FOUND"
DB_ERROR = "DB_ERROR: data temporarily unavailable"


def _json(data: object) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def resolve_governorate(name: Optional[str]) -> Optional[int]:
    if not name:
        return None
    gouvs = find_lot_and_gouv(name)["gouvs"]
    return gouvs[0]["gouv_id"] if gouvs else None


def resolve_zone(name_or_id: Optional[str]) -> Optional[int]:
    if not name_or_id:
        return None
    value = str(name_or_id).strip()
    if value.isdigit():
        return int(value)
    zones = find_lot_and_gouv(value)["zones"]
    if zones:
        return zones[0]["code_zone"]
    return db.find_zone_id(value)


@tool
def search_lots(governorate: Optional[str] = None, zone: Optional[str] = None,
                min_surface_m2: Optional[int] = None, max_surface_m2: Optional[int] = None) -> str:
    """Available industrial lots on the AFI map. Filter by governorate name (e.g. "Monastir"), zone name or id,
    and surface in m². Returns the number of available lots, a summary per zone and the smallest matching lots."""
    gouv_id = resolve_governorate(governorate)
    zone_id = resolve_zone(zone)
    if governorate and gouv_id is None and zone_id is None:
        return NOT_FOUND + f": unknown governorate '{governorate}'"
    if zone and zone_id is None:
        return NOT_FOUND + f": unknown zone '{zone}'"
    try:
        result = db.search_lots(gouv_id=gouv_id, zone_id=zone_id, min_surface=min_surface_m2,
                                max_surface=max_surface_m2, limit=5)
    except SQLAlchemyError:
        return DB_ERROR
    return _json(result)


@tool
def zone_details(zone: str) -> str:
    """Facts about one AFI industrial zone (name or id): governorate, price per m², surfaces, lot counts,
    amenities (airport, port, motorway, electricity, water, gas), nearest services, documents (PDF links)."""
    zone_id = resolve_zone(zone)
    if zone_id is None:
        return NOT_FOUND + f": unknown zone '{zone}'"
    try:
        details = db.zone_details(zone_id)
    except SQLAlchemyError:
        return DB_ERROR
    return _json(details) if details else NOT_FOUND + f": unknown zone '{zone}'"


@tool
def search_knowledge(question_in_french: str, zone: Optional[str] = None) -> str:
    """AFI rules, procedures, acquisition steps, documents to provide, incentives, investment aid, the investment
    law (Loi 2016-71), the AFI itself (PDG / management, history, missions, services, contact, hours: AFI website and
    AFI Mag 2025), and the zones' cahiers des charges (construction rules, height, setbacks). Write the question IN FRENCH
    (the documents are in French), whatever the user's language. Give the zone if the question is about one.
    Returns passages with title + ref to cite."""
    query = question_in_french
    zone_id = resolve_zone(zone)
    zone_name = ZONE_NAMES.get(zone_id, zone or "") if zone_id is not None else (zone or "")
    if zone_name and zone_name.lower() not in query.lower():
        query = f"{query} {zone_name}"  # lets the keyword side match the cahier title ("Cahier des charges Ras El Marj")
    lang, script = detect(query)
    if lang in ("tn", "dz", "ly") and script == "latin":  # the model did not translate: add Arabic letters
        query = f"{query} {arabizi_to_arabic(query)}"
    hits = _search_knowledge(query, k=4, zone_id=zone_id)
    return _json(hits) if hits else NOT_FOUND


@tool
def zones_near(place: str, only_with_available_lots: bool = True) -> str:
    """AFI map zones closest to a zone or a governorate (straight-line km), with available lots and price.
    Use when a place has no available lot, or the user asks for zones near a city."""
    zone_id = resolve_zone(place)
    gouv_id = None if zone_id is not None else resolve_governorate(place)
    if zone_id is None and gouv_id is None:
        return NOT_FOUND + f": unknown place '{place}'"
    try:
        result = db.zones_near(zone_id=zone_id, gouv_id=gouv_id, limit=5, only_available=only_with_available_lots)
    except SQLAlchemyError:
        return DB_ERROR
    return _json(result) if result else NOT_FOUND


@tool
def compare_zones(zones: list[str]) -> str:
    """Compare 2 to 4 AFI zones (names or ids): price per m², available lots, surface range,
    distance to motorway, airport and port."""
    ids = [z for z in (resolve_zone(name) for name in zones[:4]) if z is not None]
    if not ids:
        return NOT_FOUND + ": unknown zones"
    try:
        result = db.compare_zones(ids)
    except SQLAlchemyError:
        return DB_ERROR
    return _json(result) if result else NOT_FOUND


@tool
def find_concept(text: str) -> str:
    """AFI ontology, for a word or need in any language: an investment sector (fishing, textile, food...) -> the
    competent public body (APII, APIA, TIA, FIPA...), useful amenities and the map zones closest to them;
    an AFI service (land certificate, mortgage paper for a bank loan, mainlevée, certified copy, auction...)
    -> the AFI validated answer (steps, documents, fees). Pass the user's words."""
    concepts = find_concepts(text)
    if not concepts:
        return NOT_FOUND
    out: dict = {"concepts": concepts}
    try:
        sector = next((c for c in concepts if c["family"] == "Secteur" and c.get("useful_amenities")), None)
        if sector:
            for need in sector["useful_amenities"]:
                zones = db.zones_by_amenity(need["com_id"], limit=4)
                if zones:
                    out["zones_near_" + need["amenity"]] = zones
                    break
        ids = [i for c in concepts if c["family"] in ("Service AFI", "Démarche", "Incitation")
               for i in c.get("validated_answer_ids", [])][:2]
        if ids:
            out["validated_answers"] = db.validated_answers(ids)
    except SQLAlchemyError:
        out["note"] = DB_ERROR
    return _json(out)


TOOLS = (search_lots, zone_details, search_knowledge, zones_near, compare_zones, find_concept)
