"""DB access (MariaDB, afi.sql) for the map endpoints and the agent tools.

Agent tools: search_lots, zone_details (step 4), zones_near, compare_zones (step 6).
Rule: return only the fields needed. Never return LOT_PROMOTEUR or contract data (personal data).
"""
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

from agent.places import GOUV_NAMES
from app.config import REPO_ROOT, get_settings

# Lot status rule (decided 27 Nov, see PROGRESS.md). Auctions are not in the DB.
STATUS_SQL = """CASE WHEN l.LOT_ETAT = 1 AND l.LOT_NATURE = 1
    AND (l.LOT_PROMOTEUR IS NULL OR l.LOT_PROMOTEUR = '') AND l.LOT_CONTRAT_DATE IS NULL
    THEN 'available' ELSE 'unavailable' END"""
AVAILABLE_SQL = f"({STATUS_SQL}) = 'available'"

# zone_commodites.com_id -> kind (labels from the old Dalila answers)
COMMODITY_KINDS: dict[int, tuple[str, str]] = {
    1: ("Aéroport", "مطار"),
    2: ("Port", "ميناء"),
    3: ("Gare ferroviaire", "محطة قطار"),
    4: ("Autoroute", "طريق سيارة"),
    5: ("Route nationale", "طريق وطنية"),
    6: ("Électricité", "كهرباء"),
    7: ("Eau potable", "ماء صالح للشرب"),
    8: ("Gaz naturel", "غاز طبيعي"),
    10: ("Maintenance", "صيانة"),
    11: ("Réseau téléphonique", "شبكة هاتفية"),
    12: ("Assainissement (OTC)", "تطهير"),
}

DOCUMENT_TITLES = {"cahier_charges": "Cahier des charges", "plan_lotissement": "Plan de lotissement"}
CAHIER_DIR = REPO_ROOT / "data" / "cahier_charges"


@lru_cache
def engine() -> Engine:
    return create_engine(get_settings().db_url, pool_pre_ping=True, pool_recycle=1800)


def _rows(sql: str, **params: Any) -> list[dict]:
    with engine().connect() as conn:
        return [dict(r._mapping) for r in conn.execute(text(sql), params)]


# ---------- helpers ----------


def _float(value: Any) -> Optional[float]:
    try:
        return float(str(value).strip().replace(",", "."))
    except (TypeError, ValueError):
        return None


def _price(value: Any) -> Optional[float]:
    p = _float(value)
    if not p or p <= 0:
        return None  # 0 in the DB means "unknown"
    return int(p) if p.is_integer() else p  # 100 not 100.0 (the LLM copies it as written)


def _surface(value: Any) -> Optional[int]:
    return int(value) if value is not None and value > 0 else None


def governorate(gouv_id: Any) -> Optional[str]:
    try:
        return GOUV_NAMES.get(int(gouv_id))
    except (TypeError, ValueError):
        return None


def parse_kml(coords: Optional[str]) -> Optional[dict]:
    """'lng,lat,0 lng,lat,0 ...' -> GeoJSON Polygon, or None if fewer than 3 valid points."""
    if not coords:
        return None
    ring: list[list[float]] = []
    for token in coords.split():
        parts = token.split(",")
        if len(parts) < 2:
            continue
        lng, lat = _float(parts[0]), _float(parts[1])
        if lng is None or lat is None or not (-180 <= lng <= 180 and -90 <= lat <= 90):
            continue
        ring.append([lng, lat])
    if len(ring) < 3:
        return None
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    return {"type": "Polygon", "coordinates": [ring]}


def document_url(fichier: str) -> Optional[str]:
    """Local PDF served by /files if we have it, else DOCS_BASE_URL + path, else None."""
    settings = get_settings()
    name = Path(fichier).name
    if (CAHIER_DIR / name).is_file():
        return f"{settings.public_base_url.rstrip('/')}/files/cahier_charges/{name}"
    if settings.docs_base_url:
        return f"{settings.docs_base_url.rstrip('/')}/{fichier.lstrip('/')}"
    return None


# ---------- map ----------


def list_zones() -> list[dict]:
    rows = _rows("""SELECT code_zone, zone_libelle_francais, zone_libelle_arabe, gouv_id, prixunitaire,
                           zone_lat, zone_long
                    FROM zones WHERE zone_show = 1 ORDER BY zone_libelle_francais""")
    zones = []
    for r in rows:
        lat, lng = _float(r["zone_lat"]), _float(r["zone_long"])
        if lat is None or lng is None:
            continue
        zones.append({
            "id": r["code_zone"],
            "name_fr": (r["zone_libelle_francais"] or "").strip(),
            "name_ar": (r["zone_libelle_arabe"] or "").strip() or None,
            "governorate": governorate(r["gouv_id"]),
            "lat": lat,
            "lng": lng,
            "price_m2": _price(r["prixunitaire"]),
        })
    return zones


def get_zone(zone_id: int) -> Optional[dict]:
    """Full zone detail for GET /zones/{id}. None if the zone does not exist."""
    rows = _rows("""SELECT code_zone, zone_libelle_francais, zone_libelle_arabe, gouv_id, prixunitaire,
                           zone_lat, zone_long, zone_sup_total, zone_sup_amenager
                    FROM zones WHERE code_zone = :z""", z=zone_id)
    if not rows:
        return None
    r = rows[0]
    counts = _rows(f"""SELECT COUNT(*) AS total, COALESCE(SUM({AVAILABLE_SQL}), 0) AS available
                       FROM lots l WHERE l.ZONE_ID = :z AND l.LOT_NATURE = 1""", z=str(zone_id))[0]
    total, available = int(counts["total"]), int(counts["available"])

    amenities = []
    for a in _rows("""SELECT com_id, zc_libelle_francais, zc_libelle_arabe, zc_distance, zc_unite, value
                      FROM zone_commodites WHERE code_zone = :z ORDER BY com_id""", z=zone_id):
        kind_fr, kind_ar = COMMODITY_KINDS.get(a["com_id"], (None, None))
        value = (a["value"] or "").strip()
        if not value and not (a["zc_libelle_francais"] or "").strip():
            continue  # empty row
        amenities.append({
            "kind_fr": kind_fr,
            "kind_ar": kind_ar,
            "label_fr": (a["zc_libelle_francais"] or "").strip() or None,
            "label_ar": (a["zc_libelle_arabe"] or "").strip() or None,
            "distance": _float(a["zc_distance"]),
            "unit": (a["zc_unite"] or "").strip() or None,
            "value": value or None,
        })

    services = [
        {"category": s["categorie"], "name": s["nom"], "distance_km": _float(s["distance_km"])}
        for s in _rows("""SELECT categorie, nom, distance_km FROM zone_services
                          WHERE code_zone = :z ORDER BY categorie, distance_km""", z=zone_id)
    ]

    documents = []
    for d in _rows("SELECT type, fichier FROM zone_documents WHERE zone_id = :z ORDER BY type", z=zone_id):
        url = document_url(d["fichier"])
        if url:
            documents.append({"title": DOCUMENT_TITLES.get(d["type"], d["type"]), "url": url})

    return {
        "id": r["code_zone"],
        "name_fr": (r["zone_libelle_francais"] or "").strip(),
        "name_ar": (r["zone_libelle_arabe"] or "").strip() or None,
        "governorate": governorate(r["gouv_id"]),
        "lat": _float(r["zone_lat"]),
        "lng": _float(r["zone_long"]),
        "price_m2": _price(r["prixunitaire"]),
        "surface_total_m2": _surface(r["zone_sup_total"]),
        "surface_amenagee_m2": _surface(r["zone_sup_amenager"]),
        "lots": {"total": total, "available": available, "auction": 0, "unavailable": total - available},
        "amenities": amenities,
        "services": services,
        "documents": documents,
    }


def get_zone_lots(zone_id: int) -> Optional[list[dict]]:
    """Real lots (LOT_NATURE = 1) of a zone with status and shape. None if the zone does not exist."""
    if not _rows("SELECT 1 FROM zones WHERE code_zone = :z", z=zone_id):
        return None
    rows = _rows(f"""SELECT l.LOT_ID, l.LOT_NUM, l.LOT_SUP_LOTIS, {STATUS_SQL} AS status, k.LOT_COORDINATES
                     FROM lots l
                     LEFT JOIN lots_kml k ON k.ZONE_ID = l.ZONE_ID AND k.LOT_NUM = l.LOT_NUM
                     WHERE l.ZONE_ID = :z AND l.LOT_NATURE = 1
                     ORDER BY l.LOT_NUM + 0, l.LOT_NUM""", z=str(zone_id))
    return [
        {
            "id": r["LOT_ID"],
            "num": (r["LOT_NUM"] or "").strip(),
            "surface": _surface(r["LOT_SUP_LOTIS"]),
            "status": r["status"],
            "coordinates": parse_kml(r["LOT_COORDINATES"]),
        }
        for r in rows
    ]


# ---------- agent tools ----------


def find_zone_id(name: str) -> Optional[int]:
    """Zone id by (part of) its French or Arabic name. Shown zones first. None if nothing matches."""
    like = f"%{name.strip()}%"
    rows = _rows("""SELECT code_zone FROM zones
                    WHERE zone_libelle_francais LIKE :n OR zone_libelle_arabe LIKE :n
                    ORDER BY zone_show DESC, LENGTH(zone_libelle_francais) LIMIT 1""", n=like)
    return rows[0]["code_zone"] if rows else None


def search_lots(gouv_id: Optional[int] = None, zone_id: Optional[int] = None,
                min_surface: Optional[int] = None, max_surface: Optional[int] = None,
                limit: int = 8) -> dict:
    """Available lots in zones shown on the map, filtered by governorate / zone / surface (m²).

    Returns {"total_available", "zones": [per-zone summary], "lots": [up to `limit` lots]}.
    """
    where = ["z.zone_show = 1", AVAILABLE_SQL]
    params: dict[str, Any] = {}
    if gouv_id is not None:
        where.append("z.gouv_id = :g")
        params["g"] = gouv_id
    if zone_id is not None:
        where.append("z.code_zone = :z")
        params["z"] = zone_id
    if min_surface is not None:
        where.append("l.LOT_SUP_LOTIS >= :smin")
        params["smin"] = min_surface
    if max_surface is not None:
        where.append("l.LOT_SUP_LOTIS <= :smax")
        params["smax"] = max_surface
    base = f"""FROM lots l JOIN zones z ON l.ZONE_ID = CAST(z.code_zone AS CHAR)
               WHERE {' AND '.join(where)}"""

    zones = _rows(f"""SELECT z.code_zone, z.zone_libelle_francais, z.gouv_id, z.prixunitaire,
                             COUNT(*) AS available, MIN(l.LOT_SUP_LOTIS) AS min_s, MAX(l.LOT_SUP_LOTIS) AS max_s
                      {base} GROUP BY z.code_zone, z.zone_libelle_francais, z.gouv_id, z.prixunitaire
                      ORDER BY available DESC LIMIT 10""", **params)
    # smallest lot of each zone first, then the second of each... so every zone in the summary has a named lot
    lots = _rows(f"""SELECT * FROM (
                         SELECT l.LOT_ID, l.LOT_NUM, l.LOT_SUP_LOTIS, z.code_zone, z.zone_libelle_francais,
                                z.prixunitaire,
                                ROW_NUMBER() OVER (PARTITION BY z.code_zone ORDER BY l.LOT_SUP_LOTIS) AS rn
                         {base}) t
                     ORDER BY rn, LOT_SUP_LOTIS LIMIT :lim""", lim=max(1, min(limit, 20)), **params)
    return {
        "total_available": sum(int(z["available"]) for z in zones),
        "zones": [
            {
                "zone_id": z["code_zone"],
                "zone": (z["zone_libelle_francais"] or "").strip(),
                "governorate": governorate(z["gouv_id"]),
                "available_lots": int(z["available"]),
                "price_m2": _price(z["prixunitaire"]),
                "min_surface_m2": _surface(z["min_s"]),
                "max_surface_m2": _surface(z["max_s"]),
            }
            for z in zones
        ],
        "lots": [
            {
                "lot_id": r["LOT_ID"],
                "lot_num": (r["LOT_NUM"] or "").strip(),  # the lot's name ("D250"), not a surface
                "surface_m2": _surface(r["LOT_SUP_LOTIS"]),
                "zone_id": r["code_zone"],
                "zone": (r["zone_libelle_francais"] or "").strip(),
                "price_m2": _price(r["prixunitaire"]),
            }
            for r in lots
        ],
    }


def _amenity_text(a: dict) -> str:
    """'Aéroport (Monastir) : 45 km'. The label is skipped when the kind already contains it (OTC)."""
    kind, label, value = a["kind_fr"] or "", a["label_fr"] or "", a["value"] or ""
    text_ = kind
    if label and label.lower() not in kind.lower():
        text_ = f"{text_} ({label})" if text_ else label
    return f"{text_} : {value}" if value else text_


def zone_details(zone_id: int) -> Optional[dict]:
    """Compact zone facts for the LLM (fewer tokens than GET /zones/{id})."""
    z = get_zone(zone_id)
    if z is None:
        return None
    nearest: dict[str, dict] = {}
    for s in z["services"]:  # already sorted by distance within each category
        if s["category"] not in nearest and s["distance_km"] is not None:
            nearest[s["category"]] = {"name": s["name"], "distance_km": s["distance_km"]}
    return {
        "zone_id": z["id"],
        "zone": z["name_fr"],
        "zone_ar": z["name_ar"],
        "governorate": z["governorate"],
        "price_m2": z["price_m2"],
        "surface_total_m2": z["surface_total_m2"],
        "surface_amenagee_m2": z["surface_amenagee_m2"],
        "lots": z["lots"],
        "amenities": [_amenity_text(a) for a in z["amenities"]],
        "nearest_services": nearest,
        "documents": z["documents"],
    }


# ---------- step 6: zones_near, compare_zones ----------


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    from math import asin, cos, radians, sin, sqrt

    dlat, dlng = radians(lat2 - lat1), radians(lng2 - lng1)
    a = sin(dlat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlng / 2) ** 2
    return 2 * 6371 * asin(sqrt(a))


def _origin(zone_id: Optional[int], gouv_id: Optional[int]) -> Optional[tuple[float, float]]:
    """Coordinates of a zone, or the centre of a governorate's zones."""
    if zone_id is not None:
        rows = _rows("SELECT zone_lat, zone_long FROM zones WHERE code_zone = :z", z=zone_id)
    elif gouv_id is not None:
        rows = _rows("SELECT zone_lat, zone_long FROM zones WHERE gouv_id = :g", g=gouv_id)
    else:
        return None
    points = [(_float(r["zone_lat"]), _float(r["zone_long"])) for r in rows]
    points = [(a, b) for a, b in points if a is not None and b is not None]
    if not points:
        return None
    return sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points)


def _available_by_zone() -> dict[int, dict]:
    rows = _rows(f"""SELECT z.code_zone, COUNT(*) AS n, MIN(l.LOT_SUP_LOTIS) AS min_s, MAX(l.LOT_SUP_LOTIS) AS max_s
                     FROM lots l JOIN zones z ON l.ZONE_ID = CAST(z.code_zone AS CHAR)
                     WHERE z.zone_show = 1 AND {AVAILABLE_SQL} GROUP BY z.code_zone""")
    return {r["code_zone"]: r for r in rows}


def zones_near(zone_id: Optional[int] = None, gouv_id: Optional[int] = None, limit: int = 5,
               only_available: bool = True) -> Optional[list[dict]]:
    """Map zones closest to a zone or a governorate (straight-line km). None if the origin is unknown."""
    origin = _origin(zone_id, gouv_id)
    if origin is None:
        return None
    available = _available_by_zone()
    result = []
    for z in list_zones():
        if z["id"] == zone_id:
            continue
        n = int(available.get(z["id"], {}).get("n", 0))
        if only_available and n == 0:
            continue
        result.append({
            "zone_id": z["id"], "zone": z["name_fr"], "governorate": z["governorate"],
            "distance_km": round(_haversine_km(origin[0], origin[1], z["lat"], z["lng"])),
            "available_lots": n, "price_m2": z["price_m2"],
        })
    result.sort(key=lambda r: r["distance_km"])
    return result[:max(1, min(limit, 10))]


def validated_answers(ids: list[int], max_chars: int = 500) -> list[dict]:
    """AFI validated answers (chatbot_connaissances) by id, for ontology services and procedures."""
    if not ids:
        return []
    marks = ", ".join(f":i{n}" for n in range(len(ids)))
    rows = _rows(f"SELECT id, question, reponse FROM chatbot_connaissances WHERE actif = 1 AND id IN ({marks}) "
                 "ORDER BY id", **{f"i{n}": int(v) for n, v in enumerate(ids)})
    return [{"title": "Réponse validée AFI", "ref": r["question"].strip()[:120], "text": r["reponse"].strip()[:max_chars]}
            for r in rows]


DISTANCE_KINDS = {1, 2, 3, 4, 5}  # com_ids whose zc_distance is in km (others are capacities)


def zones_by_amenity(com_id: int, limit: int = 5, only_available: bool = True) -> list[dict]:
    """Map zones closest to an amenity kind (port, airport, station, motorway), with available lots and price."""
    if com_id not in DISTANCE_KINDS:
        return []
    dist = {r["code_zone"]: float(r["d"]) for r in _rows(
        "SELECT code_zone, MIN(zc_distance) AS d FROM zone_commodites WHERE com_id = :c AND zc_distance IS NOT NULL "
        "GROUP BY code_zone", c=com_id)}
    available = _available_by_zone()
    result = []
    for z in list_zones():
        n = int(available.get(z["id"], {}).get("n", 0))
        if z["id"] not in dist or (only_available and n == 0):
            continue
        d = dist[z["id"]]
        result.append({"zone_id": z["id"], "zone": z["name_fr"], "governorate": z["governorate"],
                       "amenity_distance_km": int(d) if d == int(d) else d,
                       "available_lots": n, "price_m2": z["price_m2"]})
    result.sort(key=lambda r: r["amenity_distance_km"])
    return result[:max(1, min(limit, 10))]


_KEY_AMENITIES = {1: "airport", 2: "port", 4: "motorway"}


def compare_zones(zone_ids: list[int]) -> list[dict]:
    """Side-by-side facts for up to 4 zones (unknown ids are skipped)."""
    available = _available_by_zone()
    out = []
    for zid in zone_ids[:4]:
        z = get_zone(zid)
        if z is None:
            continue
        a = available.get(zid, {})
        access = {}
        for am in _rows("""SELECT com_id, zc_libelle_francais, zc_distance FROM zone_commodites
                           WHERE code_zone = :z AND com_id IN (1, 2, 4)""", z=zid):
            access[_KEY_AMENITIES[am["com_id"]]] = {
                "name": (am["zc_libelle_francais"] or "").strip() or None, "distance_km": _float(am["zc_distance"])}
        out.append({
            "zone_id": z["id"], "zone": z["name_fr"], "governorate": z["governorate"],
            "price_m2": z["price_m2"], "available_lots": int(a.get("n", 0)), "total_lots": z["lots"]["total"],
            "available_surface_min_m2": _surface(a.get("min_s")), "available_surface_max_m2": _surface(a.get("max_s")),
            "surface_total_m2": z["surface_total_m2"], "access": access,
        })
    return out
