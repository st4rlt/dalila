// Builds the local demo data from data/afi.sql (the AFI database dump), in the SAME shapes and with
// the SAME rules as the backend (backend/tools/db.py, read-only reference), so demo mode and real
// mode show the same kind of information.
//   node scripts/build-local-data.mjs     (or: npm run data:local)
// Output (static files served by Next, read only when NEXT_PUBLIC_USE_MOCK=true):
//   public/local-data/zones.json           -> GET /zones          (all zones with coordinates)
//   public/local-data/details/<id>.json    -> GET /zones/{id}     (documents: [] — the PDFs are not in Git)
//   public/local-data/lots/<zoneId>.json   -> GET /zones/{id}/lots (LOT_NATURE = 1, status rule, GeoJSON)
//   public/local-data/lots/index.json      -> zones that have at least one lot shape (frontend helper)
//   public/local-data/knowledge.json       -> 2 validated AFI answers (contact, missions)
// Nothing is invented: rows without valid coordinates are skipped, unknown fields are null.
// Personal data (LOT_PROMOTEUR, contracts) is read only to compute the status and never written.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readTables } from "./sqlDump.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..");
const sqlPath = join(repo, "data", "afi.sql");
const outDir = join(root, "public", "local-data");

// Same lookups as the backend (backend/data/gouvernorats.json, tools/db.py COMMODITY_KINDS)
const GOUV = Object.fromEntries(
  JSON.parse(readFileSync(join(repo, "backend", "data", "gouvernorats.json"), "utf8")).map((g) => [g.gouv_id, g.fr]),
);
const COMMODITY_KINDS = {
  1: ["Aéroport", "مطار"],
  2: ["Port", "ميناء"],
  3: ["Gare ferroviaire", "محطة قطار"],
  4: ["Autoroute", "طريق سيارة"],
  5: ["Route nationale", "طريق وطنية"],
  6: ["Électricité", "كهرباء"],
  7: ["Eau potable", "ماء صالح للشرب"],
  8: ["Gaz naturel", "غاز طبيعي"],
  10: ["Maintenance", "صيانة"],
  11: ["Réseau téléphonique", "شبكة هاتفية"],
  12: ["Assainissement (OTC)", "تطهير"],
};
// Validated AFI answers reused word for word by the demo chat (3 = contact, 4 = missions)
const KNOWLEDGE_IDS = [3, 4];

const num = (v) => {
  const n = parseFloat(String(v ?? "").trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const price = (v) => {
  const p = num(v);
  return p && p > 0 ? p : null; // 0 in the DB means "unknown"
};
const surface = (v) => (typeof v === "number" && v > 0 ? Math.trunc(v) : null);
const str = (v) => (v == null ? "" : String(v).trim());
const round = (n) => Math.round(n * 1e7) / 1e7;
const inTunisia = (lng, lat) => lng > 7 && lng < 12 && lat > 30 && lat < 38;

// Backend rule (PROGRESS.md "Lot status rule"): available = LOT_ETAT 1, LOT_NATURE 1, no promoter, no contract.
const status = (l) =>
  l.LOT_ETAT === 1 && l.LOT_NATURE === 1 && !str(l.LOT_PROMOTEUR) && l.LOT_CONTRAT_DATE == null ? "available" : "unavailable";

function parseKml(coords) {
  if (!coords) return null;
  const ring = [];
  for (const token of coords.trim().split(/\s+/)) {
    const [lng, lat] = token.split(",").map(Number);
    if (Number.isFinite(lng) && Number.isFinite(lat)) ring.push([round(lng), round(lat)]);
  }
  if (ring.length < 3 || !ring.every(([x, y]) => inTunisia(x, y))) return null;
  const [a, b] = [ring[0], ring[ring.length - 1]];
  if (a[0] !== b[0] || a[1] !== b[1]) ring.push([...a]);
  return { type: "Polygon", coordinates: [ring] };
}

const t = readTables(sqlPath, ["zones", "lots", "lots_kml", "zone_commodites", "zone_services", "chatbot_connaissances"]);

// ---- zones ----
const zones = [];
let skippedZones = 0;
for (const z of [...t.zones].sort((a, b) => str(a.zone_libelle_francais).localeCompare(str(b.zone_libelle_francais)))) {
  const lat = num(z.zone_lat);
  const lng = num(z.zone_long);
  if (lat == null || lng == null || !inTunisia(lng, lat) || lat === lng) {
    skippedZones++;
    continue;
  }
  zones.push({
    id: z.code_zone,
    name_fr: str(z.zone_libelle_francais),
    name_ar: str(z.zone_libelle_arabe) || null,
    governorate: GOUV[z.gouv_id] ?? null,
    lat: round(lat),
    lng: round(lng),
    price_m2: price(z.prixunitaire),
  });
}
const zoneById = new Map(t.zones.map((z) => [String(z.code_zone), z]));

// ---- lots (LOT_NATURE = 1, LEFT JOIN lots_kml on ZONE_ID + LOT_NUM) ----
const kml = new Map(t.lots_kml.map((k) => [`${k.ZONE_ID}|${str(k.LOT_NUM)}`, k.LOT_COORDINATES]));
const collator = new Intl.Collator("fr", { numeric: true });
const lotsByZone = new Map();
for (const l of t.lots) {
  if (l.LOT_NATURE !== 1 || !zoneById.has(String(l.ZONE_ID))) continue;
  const list = lotsByZone.get(String(l.ZONE_ID)) ?? [];
  list.push({
    id: l.LOT_ID,
    num: str(l.LOT_NUM),
    surface: surface(l.LOT_SUP_LOTIS),
    status: status(l),
    coordinates: parseKml(kml.get(`${l.ZONE_ID}|${str(l.LOT_NUM)}`)),
  });
  lotsByZone.set(String(l.ZONE_ID), list);
}
for (const list of lotsByZone.values()) list.sort((a, b) => collator.compare(a.num, b.num));

// ---- zone details (GET /zones/{id} shape) ----
const amenitiesBy = new Map();
for (const a of [...t.zone_commodites].sort((x, y) => x.com_id - y.com_id)) {
  const value = str(a.value);
  if (!value && !str(a.zc_libelle_francais)) continue;
  const [kind_fr, kind_ar] = COMMODITY_KINDS[a.com_id] ?? [null, null];
  const list = amenitiesBy.get(String(a.code_zone)) ?? [];
  list.push({
    kind_fr,
    kind_ar,
    label_fr: str(a.zc_libelle_francais) || null,
    label_ar: str(a.zc_libelle_arabe) || null,
    distance: num(a.zc_distance),
    unit: str(a.zc_unite) || null,
    value: value || null,
  });
  amenitiesBy.set(String(a.code_zone), list);
}
const servicesBy = new Map();
for (const s of [...t.zone_services].sort((x, y) => str(x.categorie).localeCompare(str(y.categorie)) || (num(x.distance_km) ?? 1e9) - (num(y.distance_km) ?? 1e9))) {
  const list = servicesBy.get(String(s.code_zone)) ?? [];
  list.push({ category: str(s.categorie), name: str(s.nom) || null, distance_km: num(s.distance_km) });
  servicesBy.set(String(s.code_zone), list);
}

// ---- write ----
// Remove only what this script generates (countries.json is a separate, hand-made asset)
for (const p of ["lots", "details", "zones.json", "knowledge.json"]) rmSync(join(outDir, p), { recursive: true, force: true });
mkdirSync(join(outDir, "lots"), { recursive: true });
mkdirSync(join(outDir, "details"), { recursive: true });
writeFileSync(join(outDir, "zones.json"), JSON.stringify(zones));
const withShapes = [];
for (const zone of zones) {
  const id = String(zone.id);
  const lots = lotsByZone.get(id) ?? [];
  writeFileSync(join(outDir, "lots", `${id}.json`), JSON.stringify(lots)); // every zone (no 404s)
  if (lots.some((l) => l.coordinates)) withShapes.push(id);
  const z = zoneById.get(id);
  const available = lots.filter((l) => l.status === "available").length;
  writeFileSync(
    join(outDir, "details", `${id}.json`),
    JSON.stringify({
      ...zone,
      surface_total_m2: surface(z.zone_sup_total),
      surface_amenagee_m2: surface(z.zone_sup_amenager),
      lots: { total: lots.length, available, auction: 0, unavailable: lots.length - available },
      amenities: amenitiesBy.get(id) ?? [],
      services: servicesBy.get(id) ?? [],
      documents: [], // scanned PDFs are local files, not in Git: only the backend can serve them
    }),
  );
}
writeFileSync(join(outDir, "lots", "index.json"), JSON.stringify(withShapes));
writeFileSync(
  join(outDir, "knowledge.json"),
  JSON.stringify(
    t.chatbot_connaissances
      .filter((k) => KNOWLEDGE_IDS.includes(k.id) && k.actif === 1)
      .map((k) => ({ id: k.id, question: k.question.trim(), reponse: k.reponse.replace(/\r\n/g, "\n").trim() })),
  ),
);

const allLots = [...lotsByZone.values()].flat();
console.log(
  `zones: ${zones.length} written, ${skippedZones} skipped (no valid coordinates)\n` +
    `lots: ${allLots.length} (LOT_NATURE=1), ${allLots.filter((l) => l.coordinates).length} with a shape, ` +
    `${allLots.filter((l) => l.status === "available").length} available; ${withShapes.length} zones with shapes`,
);
