// Mock backend that follows the CLAUDE.md contract. Kept separate from api.ts.
// Step 1: empty data on purpose (no invented coordinates or prices).
// Step 3 will fill it from real rows of data/afi.sql.
import type { Lot, ZoneSummary } from "./types";

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));

export async function getZones(): Promise<ZoneSummary[]> {
  await delay();
  return [];
}

export async function getZone(id: number | string): Promise<Record<string, unknown>> {
  await delay();
  return { id };
}

export async function getZoneLots(id: number | string): Promise<Lot[]> {
  await delay();
  void id;
  return [];
}
