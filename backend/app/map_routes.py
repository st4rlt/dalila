"""GET /zones, /zones/{id}, /zones/{id}/lots — real data from MariaDB (tools/db.py)."""
import logging

from fastapi import APIRouter, HTTPException
from sqlalchemy.exc import SQLAlchemyError

from app.schemas import LotOut, ZoneDetail, ZoneOut
from tools import db

router = APIRouter()
log = logging.getLogger(__name__)

_DB_DOWN = HTTPException(status_code=503, detail="Base de données indisponible, réessayez plus tard.")


@router.get("/zones", response_model=list[ZoneOut])
def list_zones() -> list[dict]:
    try:
        return db.list_zones()
    except SQLAlchemyError:
        log.exception("list_zones failed")
        raise _DB_DOWN


@router.get("/zones/{zone_id}", response_model=ZoneDetail)
def zone_detail(zone_id: int) -> dict:
    try:
        zone = db.get_zone(zone_id)
    except SQLAlchemyError:
        log.exception("get_zone failed")
        raise _DB_DOWN
    if zone is None:
        raise HTTPException(status_code=404, detail="Zone introuvable")
    return zone


@router.get("/zones/{zone_id}/lots", response_model=list[LotOut])
def zone_lots(zone_id: int) -> list[dict]:
    try:
        lots = db.get_zone_lots(zone_id)
    except SQLAlchemyError:
        log.exception("get_zone_lots failed")
        raise _DB_DOWN
    if lots is None:
        raise HTTPException(status_code=404, detail="Zone introuvable")
    return lots
