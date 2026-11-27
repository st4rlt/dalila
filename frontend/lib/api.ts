// Single place for every backend call. UI code imports from here only.
// When USE_MOCK is true, calls go to lib/mock.ts (local data built from afi.sql) instead.
import { API_URL, USE_MOCK } from "./config";
import * as mock from "./mock";
import type { FeedbackRequest, Lot, ZoneDetail, ZoneId, ZoneSummary } from "./types";

export class ApiError extends Error {
  /** status 0 = network error (server unreachable) */
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError(0, "network");
  }
  if (!res.ok) throw new ApiError(res.status, `http_${res.status}`);
  return (await res.json()) as T;
}

/** Friendly French text for an API error (never a raw error). */
export function apiErrorText(e: unknown): string {
  const s = e instanceof ApiError ? e.status : -1;
  if (s === 0) return "Le serveur AFI ne répond pas. Vérifiez la connexion.";
  if (s === 404) return "Cette zone n'existe pas dans la base AFI.";
  if (s === 503) return "La base de données AFI est momentanément indisponible.";
  return "Une erreur est survenue. Réessayez dans un instant.";
}

const zid = (id: ZoneId) => encodeURIComponent(String(id));

/** GET /zones — backend: zones shown on the AFI map (zone_show = 1); demo: every zone with coordinates. */
export function getZones(): Promise<ZoneSummary[]> {
  return USE_MOCK ? mock.getZones() : getJson("/zones");
}

/** GET /zones/{id} — demo data has no documents (the scanned PDFs are only served by the backend). */
export function getZoneDetail(id: ZoneId): Promise<ZoneDetail> {
  return USE_MOCK ? mock.getZoneDetail(id) : getJson(`/zones/${zid(id)}`);
}

/** GET /zones/{id}/lots */
export function getZoneLots(id: ZoneId): Promise<Lot[]> {
  return USE_MOCK ? mock.getZoneLots(id) : getJson(`/zones/${zid(id)}/lots`);
}

/**
 * Ids of zones that have lot shapes, to mark them in the zone list before any click.
 * Only known from local data; with the backend it returns null (no such endpoint in the contract).
 */
export function getZoneIdsWithLots(): Promise<string[] | null> {
  return USE_MOCK ? mock.getZoneIdsWithLots() : Promise.resolve(null);
}

export function sendFeedback(body: FeedbackRequest): Promise<unknown> {
  if (USE_MOCK) return Promise.resolve({ ok: true });
  return getJson("/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** True if the backend answers on /health. Used by the data-mode indicator. */
export async function pingBackend(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/health`, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}
