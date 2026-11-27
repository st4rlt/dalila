"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import Button from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { MapIcon } from "@/components/ui/Icons";
import Spinner from "@/components/ui/Spinner";
import { getZoneLots, getZones } from "@/lib/api";
import { USE_MOCK } from "@/lib/config";
import { useMapStore } from "@/lib/store";
import type { Lot, ZoneSummary } from "@/lib/types";
import MapSelectionCard from "./MapSelectionCard";

// Leaflet touches `window`, so it is only loaded in the browser.
const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <LoadingState label="Chargement de la carte…" className="h-full" />,
});

type Load<T> = { state: "loading" } | { state: "error" } | { state: "ready"; data: T };

export default function MapPanel() {
  const [zones, setZones] = useState<Load<ZoneSummary[]>>({ state: "loading" });
  // Lots are stored with the zone they belong to, so a stale result is never shown for another zone.
  const [lotsResult, setLotsResult] = useState<{ zoneId: string; load: Load<Lot[]> } | null>(null);
  const [tilesFailed, setTilesFailed] = useState(false);
  const { selectedZoneId, selectedLotId, selectZone, selectLot, clear } = useMapStore();

  const loadZones = useCallback(() => {
    setZones({ state: "loading" });
    getZones()
      .then((data) => setZones({ state: "ready", data }))
      .catch(() => setZones({ state: "error" }));
  }, []);

  useEffect(() => {
    let alive = true;
    getZones()
      .then((data) => alive && setZones({ state: "ready", data }))
      .catch(() => alive && setZones({ state: "error" }));
    return () => {
      alive = false;
    };
  }, []);

  // Load the lot shapes of the selected zone
  useEffect(() => {
    if (selectedZoneId == null) return;
    let alive = true;
    const zoneId = String(selectedZoneId);
    getZoneLots(selectedZoneId)
      .then((data) => alive && setLotsResult({ zoneId, load: { state: "ready", data } }))
      .catch(() => alive && setLotsResult({ zoneId, load: { state: "error" } }));
    return () => {
      alive = false;
    };
  }, [selectedZoneId]);

  const zoneList = zones.state === "ready" ? zones.data : [];
  const selectedZone = zoneList.find((z) => String(z.id) === String(selectedZoneId)) ?? null;
  const lots: Load<Lot[]> | null =
    selectedZoneId == null
      ? null
      : lotsResult?.zoneId === String(selectedZoneId)
        ? lotsResult.load
        : { state: "loading" };
  const activeLots = lots?.state === "ready" ? lots.data : null;
  const selectedLot = activeLots?.find((l) => String(l.id) === String(selectedLotId)) ?? null;

  return (
    <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-ink">Carte des zones industrielles</h2>
          <p className="mt-0.5 truncate text-xs text-ink-muted">
            {zones.state === "ready"
              ? `${zones.data.length} zones localisées${USE_MOCK ? " · données locales (afi.sql)" : ""}`
              : "Zones et lots de l'AFI en Tunisie"}
          </p>
        </div>
        {selectedZoneId != null && (
          <Button size="sm" variant="secondary" onClick={clear} className="shrink-0 whitespace-nowrap">
            Toutes les zones
          </Button>
        )}
      </div>

      <div className="relative min-h-0 flex-1 bg-brand-50">
        {zones.state === "loading" && <LoadingState label="Chargement des zones…" className="absolute inset-0" />}

        {zones.state === "error" && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <ErrorState
              title="Carte indisponible"
              description="Les zones n'ont pas pu être chargées. Vérifiez la connexion au serveur."
              action={
                <Button size="sm" variant="secondary" onClick={loadZones}>
                  Réessayer
                </Button>
              }
            />
          </div>
        )}

        {zones.state === "ready" && zones.data.length === 0 && (
          <EmptyState
            className="absolute inset-0"
            icon={<MapIcon width={36} height={36} />}
            title="Données cartographiques pas encore disponibles"
            description="Aucune zone avec des coordonnées n'a été reçue."
          />
        )}

        {zones.state === "ready" && zones.data.length > 0 && (
          <>
            <LeafletMap
              zones={zones.data}
              lots={activeLots}
              selectedZoneId={selectedZoneId}
              selectedLotId={selectedLotId}
              onSelectZone={selectZone}
              onSelectLot={selectLot}
              onTileError={() => setTilesFailed(true)}
            />

            {tilesFailed && (
              <div className="absolute left-1/2 top-3 z-[1000] -translate-x-1/2 rounded-md border border-warning/30 bg-warning-soft px-3 py-1.5 text-xs text-warning shadow-[var(--shadow-pop)]">
                Fond de carte indisponible (connexion internet requise)
              </div>
            )}

            {selectedZoneId != null && lots?.state === "loading" && (
              <div className="absolute right-3 top-3 z-[1000] inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-xs text-ink-muted shadow-[var(--shadow-pop)]">
                <Spinner size="sm" /> Chargement des lots…
              </div>
            )}

            {selectedZone && (
              <MapSelectionCard
                zone={selectedZone}
                lots={lots}
                lot={selectedLot}
                onClose={clear}
                onClearLot={() => selectLot(null)}
              />
            )}

            {!selectedZone && <MapLegend />}
          </>
        )}
      </div>
    </Card>
  );
}

function MapLegend() {
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-[1000] rounded-md border border-line bg-surface/95 px-3 py-2 text-xs text-ink-muted shadow-[var(--shadow-panel)]">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-700 ring-1 ring-brand-700" />
        Zone industrielle · cliquez pour voir ses lots
      </div>
    </div>
  );
}
