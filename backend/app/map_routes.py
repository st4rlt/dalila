"""GET /zones, /zones/{id}, /zones/{id}/lots.

Step 3: FAKE data (real ids, names and coordinates from afi.sql, invented lots). Step 4 replaces it with DB queries.
"""
from fastapi import APIRouter, HTTPException

from app.schemas import Amenity, Document, LotCounts, LotGeometry, LotOut, Service, ZoneDetail, ZoneOut

router = APIRouter()

_FAKE_ZONES = [
    ZoneOut(id=930303, name_fr="CHOUTRANA", name_ar="الشوطرانة", governorate="Ariana",
            lat=36.8711, lng=10.1541, price_m2=100),
    ZoneOut(id=932119, name_fr="Ras El Morj Monastir", name_ar="رأس المرج المنستير", governorate="Monastir",
            lat=35.6617, lng=10.7516, price_m2=None),
    ZoneOut(id=88888, name_fr="Gabes I & II & III", name_ar="قابس", governorate="Gabès",
            lat=33.9177, lng=10.0969, price_m2=45),
]


def _square(lng: float, lat: float, d: float = 0.0008) -> LotGeometry:
    ring = [[lng, lat], [lng + d, lat], [lng + d, lat + d], [lng, lat + d], [lng, lat]]
    return LotGeometry(type="Polygon", coordinates=[ring])


def _fake_lots(zone: ZoneOut) -> list[LotOut]:
    statuses = ["available", "available", "unavailable", "auction", "unavailable", "available"]
    return [
        LotOut(
            id=zone.id * 100 + i,
            num=str(i + 1),
            surface=1500 + 500 * i,
            status=status,
            coordinates=_square(zone.lng + 0.001 * i, zone.lat),
        )
        for i, status in enumerate(statuses)
    ]


def _find(zone_id: int) -> ZoneOut:
    for z in _FAKE_ZONES:
        if z.id == zone_id:
            return z
    raise HTTPException(status_code=404, detail="Zone introuvable")


@router.get("/zones", response_model=list[ZoneOut])
def list_zones() -> list[ZoneOut]:
    return _FAKE_ZONES


@router.get("/zones/{zone_id}", response_model=ZoneDetail)
def zone_detail(zone_id: int) -> ZoneDetail:
    zone = _find(zone_id)
    lots = _fake_lots(zone)
    count = lambda s: sum(1 for lot in lots if lot.status == s)  # noqa: E731
    return ZoneDetail(
        **zone.model_dump(),
        surface_total_m2=585000,
        surface_amenagee_m2=412967,
        lots=LotCounts(total=len(lots), available=count("available"),
                       auction=count("auction"), unavailable=count("unavailable")),
        amenities=[
            Amenity(label_fr="Autoroute (A1)", label_ar="الطريق السيارة", distance=4, unit="km", value="4 km"),
            Amenity(label_fr="Aéroport", label_ar="المطار", distance=9, unit="km", value="9 km"),
        ],
        services=[
            Service(category="bank", name="Banque (fake)", distance_km=2.1),
            Service(category="hospital", name="Hôpital (fake)", distance_km=6.4),
        ],
        documents=[Document(title="Cahier des charges (fake)", url="https://www.afi.nat.tn")],
    )


@router.get("/zones/{zone_id}/lots", response_model=list[LotOut])
def zone_lots(zone_id: int) -> list[LotOut]:
    return _fake_lots(_find(zone_id))
