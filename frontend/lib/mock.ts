// Demo data, used only when NEXT_PUBLIC_USE_MOCK=true. Kept separate from api.ts.
// Real rows of data/afi.sql, converted by scripts/build-local-data.mjs into public/local-data/
// with the same shapes and rules as the backend (GET /zones, /zones/{id}, /zones/{id}/lots).
// Not live: the UI labels it "Démo · données locales". Nothing here is invented.
import type { Lot, ZoneDetail, ZoneId, ZoneSummary } from "./types";

const BASE = "/local-data";
const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined;
  if (!p) {
    p = fetch(`${BASE}${path}`).then((res) => {
      if (!res.ok) throw new Error(`local_data_${res.status}`);
      return res.json() as Promise<T>;
    });
    p.catch(() => cache.delete(path)); // retry later if the file failed to load
    cache.set(path, p);
  }
  return p;
}

const key = (id: ZoneId) => encodeURIComponent(String(id));

export function getZones(): Promise<ZoneSummary[]> {
  return load<ZoneSummary[]>("/zones.json");
}

export function getZoneDetail(id: ZoneId): Promise<ZoneDetail> {
  return load<ZoneDetail>(`/details/${key(id)}.json`);
}

export function getZoneLots(id: ZoneId): Promise<Lot[]> {
  return load<Lot[]>(`/lots/${key(id)}.json`);
}

/** Ids of zones that have lot shapes (local data only). */
export function getZoneIdsWithLots(): Promise<string[]> {
  return load<string[]>("/lots/index.json");
}

export interface KnowledgeEntry {
  id: number;
  question: string;
  reponse: string;
}

/** Validated AFI answers exported from chatbot_connaissances (ids listed in build-local-data.mjs). */
export function getKnowledge(): Promise<KnowledgeEntry[]> {
  return load<KnowledgeEntry[]>("/knowledge.json");
}
