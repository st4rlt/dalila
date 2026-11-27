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

export interface ZoneSummary {
  id: number | string;
  name_fr: string;
  name_ar: string;
  governorate: string;
  lat: number;
  lng: number;
  price_m2: number | null;
}

export interface Lot {
  id: number | string;
  num: string | number;
  surface: number | null;
  status: string;
  coordinates: unknown; // GeoJSON from lots_kml; exact shape set by backend
}

export interface FeedbackRequest {
  log_id: number | string;
  useful: boolean;
}
