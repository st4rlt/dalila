"""DB tools against the real afi.sql data (skipped if MariaDB is down)."""
import json

from tests.conftest import needs_db
from tools import db


def test_parse_kml() -> None:
    g = db.parse_kml("10.1,36.8,0 10.2,36.8,0 10.2,36.9,0")
    assert g["type"] == "Polygon"
    ring = g["coordinates"][0]
    assert ring[0] == [10.1, 36.8] and ring[-1] == ring[0] and len(ring) == 4
    assert db.parse_kml("10.1,36.8,0 bad") is None
    assert db.parse_kml(None) is None


@needs_db
def test_list_zones_only_shown_with_coords() -> None:
    zones = db.list_zones()
    assert len(zones) == 50
    assert all(isinstance(z["lat"], float) and z["governorate"] for z in zones)
    assert all(z["price_m2"] is None or z["price_m2"] > 0 for z in zones)


@needs_db
def test_counts_match_old_dalila() -> None:
    # Old Dalila: Choutrana "Lots cessibles : 145 ... Aucun lot disponible"; Ras El Morj 54 available.
    assert db.get_zone(930303)["lots"] == {"total": 145, "available": 0, "auction": 0, "unavailable": 145}
    assert db.get_zone(932119)["lots"]["available"] == 54


@needs_db
def test_zone_lots_have_status_and_shapes() -> None:
    lots = db.get_zone_lots(88888)
    assert lots and {lot["status"] for lot in lots} <= {"available", "unavailable"}
    assert any(lot["coordinates"] for lot in lots)
    assert db.get_zone_lots(1) is None and db.get_zone(1) is None


@needs_db
def test_search_lots_filters() -> None:
    r = db.search_lots(gouv_id=16, min_surface=5000, limit=3)
    assert r["total_available"] > 0 and len(r["lots"]) <= 3
    assert all(lot["surface_m2"] >= 5000 for lot in r["lots"])
    assert all(z["governorate"] == "Monastir" for z in r["zones"])
    assert db.search_lots(zone_id=930303)["total_available"] == 0


@needs_db
def test_no_personal_data_in_tool_results() -> None:
    blob = json.dumps([db.search_lots(gouv_id=7), db.zone_details(88888)], ensure_ascii=False).lower()
    assert "promoteur" not in blob and "contrat" not in blob


@needs_db
def test_zone_details_compact() -> None:
    d = db.zone_details(932119)
    assert d["price_m2"] == 70 and d["governorate"] == "Monastir"
    assert all("(OTC) (OTC)" not in a for a in d["amenities"])
    assert "bank" in d["nearest_services"]


@needs_db
def test_local_cahier_pdf_link() -> None:
    docs = db.get_zone(932119)["documents"]
    assert any(d["url"].endswith(".pdf") and "/files/cahier_charges/" in d["url"] for d in docs)


@needs_db
def test_zones_near_sfax_suggests_zones_with_lots() -> None:
    near = db.zones_near(gouv_id=20, limit=3)
    assert near and all(z["available_lots"] > 0 for z in near)
    assert near == sorted(near, key=lambda z: z["distance_km"])
    assert db.zones_near(zone_id=1) is None


@needs_db
def test_compare_zones() -> None:
    rows = db.compare_zones([932119, 88888, 999])
    assert [r["zone_id"] for r in rows] == [932119, 88888]
    assert rows[0]["price_m2"] == 70 and rows[0]["available_lots"] == 54
    assert rows[0]["access"]["motorway"]["name"] == "A1"
