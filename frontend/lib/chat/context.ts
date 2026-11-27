"use client";

// What Dalila knows about the current map selection, and the questions she proposes about it.
// Facts come only from the data layer (lib/api.ts: local afi.sql data or the backend).
import { useEffect, useState } from "react";
import { getZoneLots, getZones } from "@/lib/api";
import { useMapStore } from "@/lib/store";
import type { Lot, ZoneId, ZoneSummary } from "@/lib/types";

export interface SelectionFacts {
  zone: { id: ZoneId; name_fr: string; name_ar: string | null };
  /** Lots drawn on the map for this zone (null if the lots could not be read). */
  lotShapes: number | null;
  /** Lots of the zone (GET /zones/{id}/lots) and how many have the status "available" (null = unknown). */
  lotCount: number | null;
  available: number | null;
  lot: { id: number | string; num: string; surface: number | null; status: LotStatus | null } | null;
}

/** Lot status labels exist only for the backend's documented values (PROGRESS.md "Lot status rule"). */
export type LotStatus = "available" | "auction" | "unavailable";
const KNOWN_STATUS = new Set<string>(["available", "auction", "unavailable"]);
export const STATUS_LABEL: Record<LotStatus, string> = {
  available: "Disponible",
  auction: "Aux enchères",
  unavailable: "Non disponible",
};

// ---------- cached reads ----------
let zonesPromise: Promise<ZoneSummary[]> | null = null;
const lotsPromises = new Map<string, Promise<Lot[]>>();

function zones(): Promise<ZoneSummary[]> {
  zonesPromise ??= getZones().catch((e) => {
    zonesPromise = null;
    throw e;
  });
  return zonesPromise;
}

function lotsOf(id: ZoneId): Promise<Lot[]> {
  const key = String(id);
  let p = lotsPromises.get(key);
  if (!p) {
    p = getZoneLots(id).catch((e) => {
      lotsPromises.delete(key);
      throw e;
    });
    lotsPromises.set(key, p);
  }
  return p;
}

async function readFacts(zoneId: ZoneId, lotId: number | string | null): Promise<SelectionFacts | null> {
  const zone = (await zones()).find((z) => String(z.id) === String(zoneId));
  if (!zone) return null;
  let lots: Lot[] | null = null;
  try {
    lots = await lotsOf(zoneId);
  } catch {
    lots = null; // zone facts are still useful without its lots
  }
  const l = lotId != null ? lots?.find((x) => String(x.id) === String(lotId)) : undefined;
  return {
    zone: { id: zone.id, name_fr: zone.name_fr, name_ar: zone.name_ar },
    lotShapes: lots ? lots.filter((x) => x.coordinates).length : null,
    lotCount: lots ? lots.length : null,
    available: lots ? lots.filter((x) => x.status === "available").length : null,
    lot: l
      ? {
          id: l.id,
          num: l.num,
          surface: l.surface && l.surface > 0 ? l.surface : null, // 0 m² in afi.sql means "not filled in"
          status: l.status && KNOWN_STATUS.has(l.status) ? (l.status as LotStatus) : null,
        }
      : null,
  };
}

export type FactsState =
  | { state: "none" }
  | { state: "loading"; key: string }
  | { state: "error"; key: string }
  | { state: "ready"; key: string; facts: SelectionFacts };

/** Facts about the current map selection. `key` changes with every new selection. */
export function useSelectionFacts(): FactsState {
  const zoneId = useMapStore((s) => s.selectedZoneId);
  const lotId = useMapStore((s) => s.selectedLotId);
  const key = `${zoneId ?? ""}|${lotId ?? ""}`;
  const [result, setResult] = useState<FactsState>({ state: "none" });

  useEffect(() => {
    if (zoneId == null) return;
    let alive = true;
    readFacts(zoneId, lotId)
      .then((facts) => alive && setResult(facts ? { state: "ready", key, facts } : { state: "error", key }))
      .catch(() => alive && setResult({ state: "error", key }));
    return () => {
      alive = false;
    };
  }, [key, zoneId, lotId]);

  if (zoneId == null) return { state: "none" };
  if (result.state === "none" || result.key !== key) return { state: "loading", key };
  return result;
}

// ---------- wording ----------
const fmt = new Intl.NumberFormat("fr-FR");
export const zoneName = (z: { name_fr: string; name_ar: string | null }) => z.name_fr || z.name_ar || "";

/** One short sentence in Dalila's voice about what the user is looking at. Facts only. */
export function reactionText(f: SelectionFacts): string {
  const name = zoneName(f.zone);
  if (f.lot) {
    const lotName = f.lot.num ? `le lot ${f.lot.num}` : "un lot sans numéro";
    const surface = f.lot.surface != null ? ` : ${fmt.format(f.lot.surface)} m²` : "";
    return `Vous regardez ${lotName} de ${name}${surface}.`;
  }
  if (f.lotCount == null) return `Vous regardez la zone ${name}.`;
  if (f.lotCount === 0) return `${name} : aucun lot n'est enregistré pour cette zone.`;
  const av = f.available ?? 0;
  return `${name} : ${fmt.format(f.lotCount)} lots, dont ${fmt.format(av)} ${av > 1 ? "disponibles" : "disponible"}.`;
}

/**
 * Two or three questions about the selection. They name the zone and the lot explicitly: the
 * backend contract has no "map selection" field, so the question must stand on its own.
 * No question presumes an answer (price, availability).
 */
export function contextQuestions(f: SelectionFacts): string[] {
  const name = zoneName(f.zone);
  if (f.lot) {
    const lot = f.lot.num ? `le lot ${f.lot.num}` : "ce lot";
    const Lot = f.lot.num ? `Le lot ${f.lot.num}` : "Ce lot";
    return [
      `${Lot} à ${name} est-il disponible ?`,
      `Quelle est la surface du ${lot.replace(/^le /, "")} à ${name} ?`,
      `Quelles sont les démarches pour obtenir ${lot} à ${name} ?`,
    ];
  }
  return [
    `Quels lots sont disponibles à ${name} ?`,
    `Quel est le prix du terrain à ${name} ?`,
    `Que savez-vous sur ${name} ?`,
  ];
}

// ---------- answer tags -> map ----------

/** Ids of the zones known to the map (GET /zones), to make [[ZONE:id:…]] tags clickable only when they exist. */
export function useZoneIdSet(): Set<string> | null {
  const [ids, setIds] = useState<Set<string> | null>(null);
  useEffect(() => {
    let alive = true;
    zones()
      .then((list) => alive && setIds(new Set(list.map((z) => String(z.id)))))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return ids;
}

/** Zone of a lot id, searched among candidate zones (those tagged in the answer, then the selected one). */
export async function findLotZone(lotId: string, candidateZoneIds: string[]): Promise<string | null> {
  for (const zid of [...new Set(candidateZoneIds)]) {
    try {
      if ((await lotsOf(zid)).some((l) => String(l.id) === lotId)) return zid;
    } catch {
      /* try the next zone */
    }
  }
  return null;
}
