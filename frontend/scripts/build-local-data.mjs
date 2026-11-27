// Builds the temporary local map data from data/afi.sql (the AFI database dump).
//   node scripts/build-local-data.mjs     (or: npm run data:local)
// Output (static files served by Next, read only when NEXT_PUBLIC_USE_MOCK=true):
//   public/local-data/zones.json          -> same shape as GET /zones
//   public/local-data/lots/<zoneId>.json  -> same shape as GET /zones/{id}/lots
// Nothing is invented: rows without valid coordinates are skipped, unknown fields are null.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readTables } from "./sqlDump.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sqlPath = join(root, "..", "data", "afi.sql");
const outDir = join(root, "public", "local-data");

// Rough bounding box of Tunisia, used only to reject broken coordinates.
const inTunisia = (lng, lat) => lng > 7 && lng < 12 && lat > 30 && lat < 38;
const round = (n) => Math.round(n * 1e7) / 1e7;

const t = readTables(sqlPath, ["zones", "lots", "lots_kml", "chatbot_connaissances"]);

// Validated AFI answers reused word for word by the demo chat (ids chosen by hand: 3 = contact, 4 = missions)
const KNOWLEDGE_IDS = [3, 4];

// ---- zones (points) ----
const zones = [];
let skippedZones = 0;
for (const z of t.zones) {
  const lat = parseFloat(z.zone_lat);
  const lng = parseFloat(z.zone_long);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !inTunisia(lng, lat) || lat === lng) {
    skippedZones++;
    continue;
  }
  zones.push({
    id: z.code_zone,
    name_fr: (z.zone_libelle_francais ?? "").trim(),
    name_ar: (z.zone_libelle_arabe ?? "").trim(),
    governorate: null, // afi.sql has gouv_id only, no table with governorate names
    lat: round(lat),
    lng: round(lng),
    price_m2: z.prixunitaire > 0 ? z.prixunitaire : null, // prixunitaire; 0 treated as "not set"
  });
}

// ---- lots (polygons from lots_kml, joined to lots on ZONE_ID + LOT_NUM) ----
const lotByKey = new Map(t.lots.map((l) => [`${l.ZONE_ID}|${(l.LOT_NUM ?? "").trim()}`, l]));
const lotsByZone = new Map();
const usedIds = new Set();
let skippedShapes = 0;

t.lots_kml.forEach((row, i) => {
  const ring = row.LOT_COORDINATES.trim()
    .split(/\s+/)
    .map((p) => p.split(",").map(Number))
    .filter((p) => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map(([lng, lat]) => [round(lng), round(lat)]);
  if (ring.length < 3 || !ring.every(([lng, lat]) => inTunisia(lng, lat))) {
    skippedShapes++;
    return;
  }
  const [a, b] = [ring[0], ring[ring.length - 1]];
  if (a[0] !== b[0] || a[1] !== b[1]) ring.push([...a]); // close the ring (GeoJSON rule)

  const num = row.LOT_NUM.trim();
  const lot = lotByKey.get(`${row.ZONE_ID}|${num}`);
  let id = lot ? lot.LOT_ID : `${row.ZONE_ID}-kml-${i}`;
  if (usedIds.has(id)) id = `${row.ZONE_ID}-kml-${i}`;
  usedIds.add(id);

  const list = lotsByZone.get(row.ZONE_ID) ?? [];
  list.push({
    id,
    num,
    surface: lot ? lot.LOT_SUP_LOTIS : null, // LOT_SUP_LOTIS (m²) when the lot row exists
    status: lot ? String(lot.LOT_ETAT) : null, // raw LOT_ETAT code; meaning not documented in afi.sql
    coordinates: { type: "Polygon", coordinates: [ring] },
  });
  lotsByZone.set(row.ZONE_ID, list);
});

// ---- write ----
rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, "lots"), { recursive: true });
writeFileSync(join(outDir, "zones.json"), JSON.stringify(zones));
for (const [zoneId, lots] of lotsByZone) writeFileSync(join(outDir, "lots", `${zoneId}.json`), JSON.stringify(lots));
writeFileSync(
  join(outDir, "knowledge.json"),
  JSON.stringify(
    t.chatbot_connaissances
      .filter((k) => KNOWLEDGE_IDS.includes(k.id) && k.actif === 1)
      .map((k) => ({ id: k.id, question: k.question.trim(), reponse: k.reponse.replace(/\r\n/g, "\n").trim() })),
  ),
);
// Zones that have lot shapes (local data only, helps the UI say "no shapes" without a request)
writeFileSync(join(outDir, "lots", "index.json"), JSON.stringify([...lotsByZone.keys()]));

const shapes = [...lotsByZone.values()].reduce((n, l) => n + l.length, 0);
console.log(
  `zones: ${zones.length} written, ${skippedZones} skipped (no valid coordinates)\n` +
    `lot shapes: ${shapes} written in ${lotsByZone.size} zones, ${skippedShapes} skipped`,
);
