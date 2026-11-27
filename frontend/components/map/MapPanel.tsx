"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Button from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { MapIcon } from "@/components/ui/Icons";
import { getZoneIdsWithLots, getZoneLots, getZones } from "@/lib/api";
import { USE_MOCK } from "@/lib/config";
import { useMapStore } from "@/lib/store";
import type { Lot, ZoneId, ZoneSummary } from "@/lib/types";
import type { Basemap, MapInsets } from "./LeafletMap";
import ZonePanel from "./ZonePanel";
import { surfaceStats } from "./mapUtils";

// Leaflet touches `window`, so it is only loaded in the browser.
const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <LoadingState label="Chargement de la carte…" className="h-full" />,
});

type Load<T> = { state: "loading" } | { state: "error" } | { state: "ready"; data: T };

const SIDE_PANEL_MIN_WIDTH = 720; // below this map width the panel becomes a bottom sheet
const SIDE_PANEL_WIDTH = 340 + 12; // panel + its left margin
/** The glass header floats over the top of the map (see AppShell): keep overlays below it. */
export const HEADER_INSET = 76; // header (64 px) + its 12 px top margin
const TOP = HEADER_INSET + 12; // top of the panel, legend… under the header
const BASEMAP_KEY = "dalila.basemap";

/** Width the Dalila chat window takes over the map on desktop (see ChatLauncher). */
export const CHAT_WINDOW_INSET = 400 + 24 + 12; // window + its right margin + a gap

const DESKTOP = "(min-width: 1024px)";
function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(DESKTOP);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  );
}

export default function MapPanel() {
  const [zones, setZones] = useState<Load<ZoneSummary[]>>({ state: "loading" });
  const [zonesWithLots, setZonesWithLots] = useState<Set<string> | null>(null);
  // Lots are stored with the zone they belong to, so a stale result is never shown for another zone.
  const [lotsResult, setLotsResult] = useState<{ zoneId: string; load: Load<Lot[]> } | null>(null);
  const [lotsRetry, setLotsRetry] = useState(0);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [hoveredZoneId, setHoveredZoneId] = useState<ZoneId | null>(null);
  const [hoveredLotId, setHoveredLotId] = useState<number | string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [matchIds, setMatchIds] = useState<Set<string> | null>(null);
  const [basemap, setBasemapState] = useState<Basemap>("plan");
  // Remember Plan / Satellite between visits (browser storage may be unavailable: ignore then)
  useEffect(() => {
    try {
      if (localStorage.getItem(BASEMAP_KEY) === "satellite") setBasemapState("satellite");
    } catch {
      /* ignore */
    }
  }, []);
  const setBasemap = useCallback((b: Basemap) => {
    setBasemapState(b);
    try {
      localStorage.setItem(BASEMAP_KEY, b);
    } catch {
      /* ignore */
    }
  }, []);
  const { selectedZoneId, selectedLotId, selectZone, selectLot, clear } = useMapStore();
  const chatOpen = useMapStore((s) => s.panel === "chat");
  const desktop = useIsDesktop();
  const rightInset = chatOpen && desktop ? CHAT_WINDOW_INSET : 0;

  // Side panel or bottom sheet, from the map's own width (the chat column takes part of the screen).
  const boxRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [boxHeight, setBoxHeight] = useState(0);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === 0) return; // hidden on phone while the chat is shown
      setWide(el.clientWidth >= SIDE_PANEL_MIN_WIDTH);
      setBoxHeight(el.clientHeight);
      const sheet = el.querySelector<HTMLElement>(".dz-panel");
      setSheetHeight(sheet && el.clientWidth < SIDE_PANEL_MIN_WIDTH ? sheet.offsetHeight : 0);
    });
    ro.observe(el);
    // The sheet changes height when it opens/closes: watch it too.
    const mo = new MutationObserver(() => {
      const sheet = el.querySelector<HTMLElement>(".dz-panel");
      if (sheet) ro.observe(sheet);
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, []);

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
    getZoneIdsWithLots()
      .then((ids) => alive && setZonesWithLots(ids ? new Set(ids) : null))
      .catch(() => {});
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
  }, [selectedZoneId, lotsRetry]);

  const zoneList = useMemo(() => (zones.state === "ready" ? zones.data : []), [zones]);
  const selectedZone = zoneList.find((z) => String(z.id) === String(selectedZoneId)) ?? null;
  const lots: Load<Lot[]> | null =
    selectedZoneId == null
      ? null
      : lotsResult?.zoneId === String(selectedZoneId)
        ? lotsResult.load
        : { state: "loading" };
  const activeLots = lots?.state === "ready" ? lots.data : null;
  const selectedLot = activeLots?.find((l) => String(l.id) === String(selectedLotId)) ?? null;
  const shownZones = useMemo(
    () => (matchIds ? zoneList.filter((z) => matchIds.has(String(z.id))) : zoneList),
    [zoneList, matchIds],
  );
  const stats = useMemo(() => (activeLots ? surfaceStats(activeLots) : null), [activeLots]);

  const onSelectZone = useCallback(
    (id: ZoneId) => {
      setHoveredZoneId(null);
      setCollapsed(false);
      selectZone(id);
    },
    [selectZone],
  );

  const insets: MapInsets = useMemo(
    () => ({
      top: HEADER_INSET,
      left: wide && !collapsed ? SIDE_PANEL_WIDTH : 0,
      right: rightInset,
      // Before the sheet is measured, assume its open height (58% of the map).
      bottom: wide ? 0 : sheetHeight || Math.round(boxHeight * 0.58),
    }),
    [wide, collapsed, sheetHeight, boxHeight, rightInset],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div ref={boxRef} className="relative min-h-0 flex-1 bg-brand-50">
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
              zones={shownZones}
              lots={activeLots}
              lotsLoading={lots?.state === "loading"}
              zonesWithLots={zonesWithLots}
              surfaceBreaks={stats?.breaks ?? []}
              selectedZoneId={selectedZoneId}
              selectedLotId={selectedLotId}
              hoveredZoneId={hoveredZoneId}
              hoveredLotId={hoveredLotId}
              insets={insets}
              basemap={basemap}
              onBasemapChange={setBasemap}
              onSelectZone={onSelectZone}
              onSelectLot={selectLot}
              onHoverZone={setHoveredZoneId}
              onHoverLot={setHoveredLotId}
              onReset={clear}
              onTileError={() => setTilesFailed(true)}
            />

            <ZonePanel
              mode={wide ? "side" : "sheet"}
              collapsed={collapsed}
              onToggle={() => setCollapsed((c) => !c)}
              zones={zones.data}
              zonesWithLots={zonesWithLots}
              selectedZone={selectedZone}
              lots={lots}
              stats={stats}
              selectedLot={selectedLot}
              hoveredZoneId={hoveredZoneId}
              hoveredLotId={hoveredLotId}
              onSelectZone={onSelectZone}
              onSelectLot={selectLot}
              onHoverZone={setHoveredZoneId}
              onHoverLot={setHoveredLotId}
              onBack={clear}
              onRetryLots={() => setLotsRetry((n) => n + 1)}
              onFilterChange={setMatchIds}
              top={TOP}
            />

            <MapLegend
              zoneMode={!!selectedZone && !!stats?.shapes}
              withLots={!!zonesWithLots}
              right={rightInset}
              satellite={basemap === "satellite"}
            />

            {tilesFailed && (
              <div style={{ right: rightInset + 12, top: TOP + 44 }} className="dz-glass-light absolute z-[1000] max-w-[240px] rounded-lg px-3 py-2 text-[11px] text-warning">
                <span className="sm:hidden">Fond de carte hors ligne</span>
                <span className="hidden sm:inline">
                  Fond de carte indisponible (connexion internet requise). Zones et lots restent affichés.
                </span>
              </div>
            )}

            {USE_MOCK && (
              <span className="pointer-events-none absolute bottom-1 left-1/2 z-[999] -translate-x-1/2 rounded bg-white/70 px-1.5 text-[10px] text-ink-muted">
                données locales (afi.sql)
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Compact key, top right. Browse: what the markers mean. Zone: how lots are colored. */
function MapLegend({
  zoneMode,
  withLots,
  right,
  satellite,
}: {
  zoneMode: boolean;
  withLots: boolean;
  right: number;
  satellite: boolean;
}) {
  return (
    <div
      style={{ right: right + 12, top: TOP }}
      className="dz-glass-light pointer-events-none absolute z-[1000] flex items-center gap-3 rounded-lg px-3 py-1.5 text-[11px] text-ink-muted transition-[right] duration-300">
      {zoneMode ? (
        <>
          <span className="inline-flex items-center gap-1.5">
            <span className="flex overflow-hidden rounded-sm">
              {["#bad4db", "#7fb3c9", "#2c89aa", "#17598b", "#0e3a5c"].map((c) => (
                <span key={c} className="h-2.5 w-2" style={{ background: c }} />
              ))}
            </span>
            Surface du lot
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-brand-700 bg-white" /> Non renseignée
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-accent" /> Sélection
          </span>
        </>
      ) : (
        <>
          <span className="hidden items-center gap-1.5 md:inline-flex">
            {satellite ? (
              <span className="h-2.5 w-3.5 rounded-sm border-2 border-[#3ddc84]" />
            ) : (
              <span className="h-2.5 w-3.5 rounded-sm border border-success/60 bg-[#c2e6c9]" />
            )}{" "}
            Tunisie
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border-2 border-white bg-brand-600 ring-1 ring-brand-600/40" /> Zone
          </span>
          {withLots && (
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-sky ring-2 ring-white" /> Plan des lots
            </span>
          )}
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <span className="grid h-4 w-4 place-items-center rounded-full bg-accent text-[9px] font-bold text-white ring-2 ring-accent/25">
              n
            </span>
            Groupe
          </span>
        </>
      )}
    </div>
  );
}
