// Small helpers shared by the map and its side panel. Pure functions, no React.
import type { Lot, LotStatus } from "@/lib/types";
import { type Lang, type TKey, numberLocale, t, useLang } from "@/lib/i18n";

// Number formats follow the interface language (read at call time, so the switch applies at once).
const cache = new Map<string, Intl.NumberFormat>();
function nf(lang: Lang, digits: number): Intl.NumberFormat {
  const k = `${lang}|${digits}`;
  let f = cache.get(k);
  if (!f) cache.set(k, (f = new Intl.NumberFormat(numberLocale(lang), { maximumFractionDigits: digits })));
  return f;
}
export const fmt = { format: (n: number) => nf(useLang.getState().lang, 0).format(n) };
const fmt1 = { format: (n: number) => nf(useLang.getState().lang, 1).format(n) };
export const fmtDec = fmt1;

/** "6 911 m²" under 1 ha, "12,4 ha" above. */
export function formatArea(m2: number): string {
  return m2 >= 10_000 ? `${fmt1.format(m2 / 10_000)} ha` : `${fmt.format(Math.round(m2))} m²`;
}

/** Lowercase, no accents, no Arabic diacritics, unified alef/ya/ta marbuta: for search only. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Natural sort for lot numbers ("2" < "10" < "10 bis"). */
export const naturalCompare = new Intl.Collator("fr", { numeric: true, sensitivity: "base" }).compare;

// Sequential scale for lot surfaces (sage -> forest, light -> dark). Used when lots have no status.
export const SURFACE_COLORS = ["#dde7e0", "#b8cfc1", "#82a996", "#4f8270", "#1f4d3f"];
export const NO_SURFACE_COLOR = "#fffdf8";

// Lot availability (backend rule, PROGRESS.md "Lot status rule"). Only these three values exist.
type StatusStyle = { readonly label: string; readonly plural: string; fill: string; text: string; soft: string };
const style = (key: TKey, pl: TKey, fill: string, text: string, soft: string): StatusStyle => ({
  get label() {
    return t(key);
  },
  get plural() {
    return t(pl);
  },
  fill,
  text,
  soft,
});
export const STATUS_STYLE: Record<LotStatus, StatusStyle> = {
  // Green = available, red = not available (amber only for the rare auctions)
  available: style("status.available", "status.availablePl", "#22a35a", "#1d7a45", "#e2f3e8"),
  auction: style("status.auction", "status.auctionPl", "#e0a100", "#85570f", "#f7ecd6"),
  unavailable: style("status.unavailable", "status.unavailablePl", "#d9463b", "#a3322a", "#fbe6e3"),
};
/** Lot with no status in the data: shown neutral, never as available. */
export const UNKNOWN_STATUS = style("status.unknown", "status.unknown", "#fffdf8", "#56605b", "#f5f2eb");

export function statusStyle(s: LotStatus | null | undefined) {
  return s ? STATUS_STYLE[s] : UNKNOWN_STATUS;
}

export interface SurfaceStats {
  shapes: number; // lots with a shape on the map
  withSurface: number; // lots whose surface is known
  total: number; // sum of known surfaces, m²
  min: number;
  max: number;
  median: number;
  /** Upper bounds of the color classes (quantiles of known surfaces). */
  breaks: number[];
  /** Number of lots in each color class. */
  counts: number[];
}

export function surfaceStats(lots: Lot[]): SurfaceStats | null {
  const shapes = lots.filter((l) => l.coordinates).length;
  const s = lots
    .map((l) => l.surface)
    .filter((v): v is number => typeof v === "number" && v > 0)
    .sort((a, b) => a - b);
  if (!s.length) return shapes ? { shapes, withSurface: 0, total: 0, min: 0, max: 0, median: 0, breaks: [], counts: [] } : null;

  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const classes = Math.min(SURFACE_COLORS.length, s.length);
  const breaks: number[] = [];
  for (let i = 1; i <= classes; i++) breaks.push(i === classes ? s[s.length - 1] : q(i / classes));
  // Drop duplicate breaks (many lots of the same size)
  const uniq = breaks.filter((b, i) => i === 0 || b !== breaks[i - 1]);
  const counts = uniq.map(() => 0);
  for (const v of s) counts[classOf(v, uniq)]++;

  return {
    shapes,
    withSurface: s.length,
    total: s.reduce((a, b) => a + b, 0),
    min: s[0],
    max: s[s.length - 1],
    median: s[Math.floor(s.length / 2)],
    breaks: uniq,
    counts,
  };
}

export function classOf(v: number, breaks: number[]): number {
  for (let i = 0; i < breaks.length; i++) if (v <= breaks[i]) return i;
  return breaks.length - 1;
}

/** Color for a surface given the class breaks; spreads few classes over the whole ramp. */
export function surfaceColor(v: number | null, breaks: number[]): string {
  if (v == null || v <= 0 || !breaks.length) return NO_SURFACE_COLOR;
  return rampColor(classOf(v, breaks), breaks.length);
}

export function rampColor(i: number, n: number): string {
  if (n <= 1) return SURFACE_COLORS[2];
  const idx = Math.round((i / (n - 1)) * (SURFACE_COLORS.length - 1));
  return SURFACE_COLORS[idx];
}

/** 1-based rank of a lot by surface (1 = largest) among lots with a known surface. */
export function surfaceRank(lot: Lot, lots: Lot[]): number | null {
  if (lot.surface == null) return null;
  return lots.filter((l) => l.surface != null && l.surface > (lot.surface as number)).length + 1;
}
