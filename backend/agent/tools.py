"""LangChain tools given to the LLM. Thin wrappers over tools/db.py and tools/knowledge.py.

Results are compact JSON strings. Names (governorate, zone) are resolved here so the model
never has to know ids. "NOT_FOUND" means the tool found nothing (used by the fallback).
"""
import json
from typing import Optional

from langchain_core.tools import tool
from sqlalchemy.exc import SQLAlchemyError

from agent.places import find_lot_and_gouv
from tools import db
from tools.knowledge import search_knowledge as _search_knowledge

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
def search_knowledge(question: str, zone: Optional[str] = None) -> str:
    """AFI rules, procedures, acquisition steps, incentives and the zones' cahiers des charges (articles).
    Use for any 'how / what are the conditions / which documents' question. Returns cited passages."""
    hits = _search_knowledge(question, k=4, zone_id=resolve_zone(zone))
    return _json(hits) if hits else NOT_FOUND


TOOLS = (search_lots, zone_details, search_knowledge)
