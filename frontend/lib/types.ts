// Types of the backend API contract. Source of truth: backend/app/schemas.py (read 27 Nov).
// Do not add fields the backend does not send.

export type ChatRole = "user" | "assistant";

export interface ChatTurn {
  role: ChatRole;
  content: string; // <= 4000 chars (HistoryItem)
}

export interface ChatRequest {
  message: string; // 1..500 chars
  history: ChatTurn[]; // <= 20 items
  lang?: string;
  session_id?: string | null; // logged-in users: conversation to continue
}

/** Tag found in an answer. `raw` is the exact text in `message` to replace. */
export interface ChatTag {
  type: "ZONE" | "LOT" | "CHOIX" | "PDF";
  raw: string;
  id?: string | null; // ZONE / LOT id
  label: string;
  url?: string | null; // PDF only
}

export interface ChatSource {
  title: string;
  ref?: string | null;
  url?: string | null;
}

/** Final SSE event of POST /chat. */
export interface ChatFinal {
  message: string;
  lang: string;
  script: "latin" | "arabic";
  tags: ChatTag[];
  sources: ChatSource[];
  log_id: number | null;
  /** Saved conversation id (logged-in users only), to send back with the next question. */
  session_id?: string | null;
}

export type ZoneId = number | string;

export interface ZoneSummary {
  id: ZoneId;
  name_fr: string;
  name_ar: string | null;
  governorate: string | null;
  lat: number;
  lng: number;
  price_m2: number | null; // DT/m², null = unknown / not published
}

export interface Amenity {
  kind_fr: string | null;
  kind_ar: string | null;
  label_fr: string | null;
  label_ar: string | null;
  distance: number | null;
  unit: string | null;
  value: string | null;
}

export interface NearbyService {
  category: string;
  name: string | null;
  distance_km: number | null;
}

export interface ZoneDocument {
  title: string;
  url: string;
}

export interface LotCounts {
  total: number;
  available: number;
  auction: number;
  unavailable: number;
}

/** GET /zones/{id} */
export interface ZoneDetail extends Omit<ZoneSummary, "lat" | "lng"> {
  lat: number | null;
  lng: number | null;
  surface_total_m2: number | null;
  surface_amenagee_m2: number | null;
  lots: LotCounts;
  amenities: Amenity[];
  services: NearbyService[];
  documents: ZoneDocument[];
}

/** GeoJSON geometry for a lot shape. */
export type LotGeometry =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

export type LotStatus = "available" | "auction" | "unavailable";

/** GET /zones/{id}/lots item */
export interface Lot {
  id: number | string;
  num: string;
  surface: number | null; // m²
  status: LotStatus | null; // null only if a source has no status; never guessed
  coordinates: LotGeometry | null; // null = no shape (never invented)
}

export interface FeedbackRequest {
  log_id: number | string;
  useful: boolean;
}
