"use client";

// Cached zone list and selection labels for components outside the map (chat context chip).
import { useEffect, useState } from "react";
import { getZoneLots, getZones } from "./api";
import { useMapStore } from "./store";
import type { ZoneSummary } from "./types";
import { translate, useLang, zoneLabel } from "./i18n";

let zonesPromise: Promise<ZoneSummary[]> | null = null;
function cachedZones(): Promise<ZoneSummary[]> {
  zonesPromise ??= getZones().catch((e) => {
    zonesPromise = null;
    throw e;
  });
  return zonesPromise;
}

/** Human labels for the current map selection, e.g. { zone: "BEN AROUS", lot: "115 bis" }. */
export function useSelectionLabel(): { zone: string | null; lot: string | null } {
  const zoneId = useMapStore((s) => s.selectedZoneId);
  const lotId = useMapStore((s) => s.selectedLotId);
  const lang = useLang((s) => s.lang);
  const [labels, setLabels] = useState<{ key: string; zone: string | null; lot: string | null }>({
    key: "",
    zone: null,
    lot: null,
  });
  const key = `${zoneId ?? ""}|${lotId ?? ""}|${lang}`;

  useEffect(() => {
    if (zoneId == null) return;
    let alive = true;
    (async () => {
      try {
        const zone = (await cachedZones()).find((z) => String(z.id) === String(zoneId));
        let lot: string | null = null;
        if (lotId != null) {
          const l = (await getZoneLots(zoneId)).find((x) => String(x.id) === String(lotId));
          lot = l ? l.num || translate(lang, "lot.noNumberShort") : null;
        }
        if (alive) setLabels({ key, zone: zone ? zoneLabel(zone, lang) : null, lot });
      } catch {
        if (alive) setLabels({ key, zone: null, lot: null });
      }
    })();
    return () => {
      alive = false;
    };
  }, [key, zoneId, lotId, lang]);

  if (zoneId == null || labels.key !== key) return { zone: null, lot: null };
  return { zone: labels.zone, lot: labels.lot };
}
