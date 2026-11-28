"""Pydantic models for the API contract (see CLAUDE.md). Frontend depends on these shapes."""
from typing import Literal, Optional

from pydantic import BaseModel, Field

# ---------- chat ----------


class HistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    history: list[HistoryItem] = Field(default_factory=list, max_length=20)
    lang: Optional[str] = None
    session_id: Optional[str] = Field(default=None, max_length=32)  # logged-in users: saved conversation


class Tag(BaseModel):
    type: Literal["ZONE", "LOT", "CHOIX", "PDF"]
    raw: str  # exact tag text as it appears in the message, e.g. "[[ZONE:930303:CHOUTRANA]]"
    id: Optional[str] = None  # ZONE / LOT id
    label: str  # zone/lot name, choice text, or PDF label
    url: Optional[str] = None  # PDF only


class Source(BaseModel):
    title: str  # e.g. "Cahier des charges Ras El Marj 2022"
    ref: Optional[str] = None  # e.g. "art. 7-2, p. 4"
    url: Optional[str] = None


class ChatFinal(BaseModel):
    message: str
    lang: str  # fr, en, ar, tn, dz, ly, de, tr
    script: Literal["latin", "arabic"]
    tags: list[Tag]
    sources: list[Source]
    log_id: Optional[int] = None
    session_id: Optional[str] = None  # set when the user is logged in (conversation saved)


# ---------- map ----------


class ZoneOut(BaseModel):
    id: int
    name_fr: str
    name_ar: Optional[str] = None
    governorate: Optional[str] = None
    lat: float
    lng: float
    price_m2: Optional[float] = None  # DT/m², None = unknown


class Amenity(BaseModel):
    kind_fr: Optional[str] = None  # e.g. "Aéroport", "Autoroute", "Électricité"
    kind_ar: Optional[str] = None
    label_fr: Optional[str] = None  # e.g. "Tunis Carthage", "A1"
    label_ar: Optional[str] = None
    distance: Optional[float] = None
    unit: Optional[str] = None
    value: Optional[str] = None


class Service(BaseModel):
    category: str
    name: Optional[str] = None
    distance_km: Optional[float] = None


class Document(BaseModel):
    title: str
    url: str


class LotCounts(BaseModel):
    total: int
    available: int
    auction: int
    unavailable: int


class ZoneDetail(ZoneOut):
    lat: Optional[float] = None  # a few zones have no coordinates
    lng: Optional[float] = None
    surface_total_m2: Optional[int] = None
    surface_amenagee_m2: Optional[int] = None
    lots: LotCounts
    amenities: list[Amenity]
    services: list[Service]
    documents: list[Document]


LotStatus = Literal["available", "auction", "unavailable"]


class LotGeometry(BaseModel):
    """GeoJSON geometry. Polygon: [[[lng, lat], ...]]; MultiPolygon: [[[[lng, lat], ...]]]."""
    type: Literal["Polygon", "MultiPolygon"]
    coordinates: list


class LotOut(BaseModel):
    id: int
    num: str
    surface: Optional[int] = None  # m²
    status: LotStatus
    coordinates: Optional[LotGeometry] = None  # None = no shape
