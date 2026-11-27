// Temporary local data, used only when NEXT_PUBLIC_USE_MOCK=true. Kept separate from api.ts.
// Zones and lots are real rows extracted from data/afi.sql by scripts/build-local-data.mjs
// into public/local-data/ (same shapes as the GET /zones and GET /zones/{id}/lots contract).
// Nothing here is invented. Zone details (GET /zones/{id}) come with the backend.
import type { Lot, ZoneId, ZoneSummary } from "./types";

const BASE = "/local-data";

async function load<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`local_data_${res.status}`);
  return (await res.json()) as T;
}

export function getZones(): Promise<ZoneSummary[]> {
  return load<ZoneSummary[]>("/zones.json");
}

export async function getZone(id: ZoneId): Promise<Record<string, unknown>> {
  // No local equivalent of the zone-details endpoint: return only the summary row.
  const zones = await getZones();
  return { ...(zones.find((z) => String(z.id) === String(id)) ?? { id }) };
}

let withShapes: Promise<string[]> | null = null;
const lotsCache = new Map<string, Promise<Lot[]>>();

/** Ids of zones that have lot shapes (local data only). */
export function getZoneIdsWithLots(): Promise<string[]> {
  withShapes ??= load<string[]>("/lots/index.json");
  return withShapes;
}

export async function getZoneLots(id: ZoneId): Promise<Lot[]> {
  const key = String(id);
  if (!(await getZoneIdsWithLots()).includes(key)) return [];
  let p = lotsCache.get(key);
  if (!p) {
    p = load<Lot[]>(`/lots/${encodeURIComponent(key)}.json`);
    p.catch(() => lotsCache.delete(key)); // retry later if the file failed to load
    lotsCache.set(key, p);
  }
  return p;
}

export interface KnowledgeEntry {
  id: number;
  question: string;
  reponse: string;
}

/** Validated AFI answers exported from chatbot_connaissances (ids listed in build-local-data.mjs). */
let knowledgeCache: Promise<KnowledgeEntry[]> | null = null;
export function getKnowledge(): Promise<KnowledgeEntry[]> {
  knowledgeCache ??= load<KnowledgeEntry[]>("/knowledge.json");
  return knowledgeCache;
}
