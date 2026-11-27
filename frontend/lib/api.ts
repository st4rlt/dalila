// Single place for every backend call. UI code imports from here only.
// When USE_MOCK is true, calls go to lib/mock.ts instead of the network.
import { API_URL, USE_MOCK } from "./config";
import * as mock from "./mock";
import type { FeedbackRequest, Lot, ZoneId, ZoneSummary } from "./types";

export class ApiError extends Error {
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

export function getZones(): Promise<ZoneSummary[]> {
  return USE_MOCK ? mock.getZones() : getJson("/zones");
}

export function getZone(id: ZoneId): Promise<Record<string, unknown>> {
  return USE_MOCK ? mock.getZone(id) : getJson(`/zones/${encodeURIComponent(String(id))}`);
}

export function getZoneLots(id: ZoneId): Promise<Lot[]> {
  return USE_MOCK ? mock.getZoneLots(id) : getJson(`/zones/${encodeURIComponent(String(id))}/lots`);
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

/** True if the backend answers on /zones. Used by the status banner. */
export async function pingBackend(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/zones`, { method: "GET" });
    return res.ok;
  } catch {
    return false;
  }
}

// POST /chat (SSE) is added in step 4, after checking the backend's real event format.
