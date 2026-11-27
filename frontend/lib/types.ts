// Types copied from the API contract in CLAUDE.md. Do not add fields the backend does not send.

export type ChatRole = "user" | "assistant";

export interface ChatTurn {
  role: ChatRole;
  content: string;
}

export interface ChatRequest {
  message: string; // <= 500 chars
  history: ChatTurn[]; // <= 20 items
  lang?: string;
}

// Final SSE event of POST /chat. Shapes of tags/sources are not fixed by the
// contract yet, so they stay `unknown[]` until the backend publishes them.
export interface ChatFinal {
  message: string;
  lang: string;
  script: string;
  tags: unknown[];
  sources: unknown[];
  log_id: number | string | null;
}

export type ZoneId = number | string;

export interface ZoneSummary {
  id: ZoneId;
  name_fr: string;
  name_ar: string;
  governorate: string | null; // null in local data: afi.sql has no governorate names
  lat: number;
  lng: number;
  price_m2: number | null;
}

/** GeoJSON geometry for a lot shape (CLAUDE.md: lots_kml is parsed to GeoJSON). */
export type LotGeometry =
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "MultiPolygon"; coordinates: number[][][][] };

export interface Lot {
  id: number | string;
  num: string;
  surface: number | null; // m²
  status: string | null; // backend decides the meaning; local data keeps the raw LOT_ETAT code
  coordinates: LotGeometry | null;
}

export interface FeedbackRequest {
  log_id: number | string;
  useful: boolean;
}
