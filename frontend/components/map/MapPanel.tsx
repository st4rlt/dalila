"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Button from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/States";
import { MapIcon } from "@/components/ui/Icons";
import { apiErrorText, getZoneDetail, getZoneIdsWithLots, getZoneLots, getZones } from "@/lib/api";
import { useMapStore } from "@/lib/store";
import type { Lot, ZoneDetail, ZoneId, ZoneSummary } from "@/lib/types";
import type { Basemap, MapInsets } from "./LeafletMap";
import ZonePanel, { PANEL_WIDTH } from "./ZonePanel";
import { STATUS_STYLE, surfaceStats } from "./mapUtils";
import { t, useT } from "@/lib/i18n";
import { cn } from "@/lib/cn";

// Leaflet touches `window`, so it is only loaded in the browser.
const LeafletMap = dynamic(() => import("./LeafletMap"), {
  ssr: false,
  loading: () => <LoadingState label={t("map.loading")} className="h-full" />,
});

type Load<T> = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; data: T };

const SIDE_PANEL_MIN_WIDTH = 1024; // below this width (tablets, phones) the panel becomes a bottom sheet
/** The header is docked above the map now (AppShell): nothing floats over the map's top edge. */
export const HEADER_INSET = 0;
const TOP = 12;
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

// Plan / Satellite, remembered in the browser (storage may be unavailable: then "plan").
const basemapListeners = new Set<() => void>();
function readBasemap(): Basemap {
  try {
    return localStorage.getItem(BASEMAP_KEY) === "satellite" ? "satellite" : "plan";
  } catch {
    return "plan";
  }
}
function writeBasemap(b: Basemap) {
  try {
    localStorage.setItem(BASEMAP_KEY, b);
  } catch {
    /* ignore */
  }
  basemapListeners.forEach((l) => l());
}
function useBasemap(): Basemap {
  return useSyncExternalStore(
    (cb) => {
      basemapListeners.add(cb);
      return () => basemapListeners.delete(cb);
    },
    readBasemap,
    () => "plan",
  );
}

export default function MapPanel() {
  const [zones, setZones] = useState<Load<ZoneSummary[]>>({ state: "loading" });
  const [zonesWithLots, setZonesWithLots] = useState<Set<string> | null>(null);
  // Results are stored with the zone they belong to, so a stale result is never shown for another zone.
  const [lotsResult, setLotsResult] = useState<{ zoneId: string; load: Load<Lot[]> } | null>(null);
  const [detailResult, setDetailResult] = useState<{ zoneId: string; load: Load<ZoneDetail> } | null>(null);
  const [lotsRetry, setLotsRetry] = useState(0);
  const [detailRetry, setDetailRetry] = useState(0);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [hoveredZoneId, setHoveredZoneId] = useState<ZoneId | null>(null);
  const [hoveredLotId, setHoveredLotId] = useState<number | string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const listOpen = useMapStore((s) => s.listOpen);
  const setListOpen = useMapStore((s) => s.setListOpen);
  const [matchIds, setMatchIds] = useState<Set<string> | null>(null);
  const basemap = useBasemap();
  const { selectedZoneId, selectedLotId, selectZone, selectLot, clear, askDalila } = useMapStore();
  const chatOpen = useMapStore((s) => s.panel === "chat");
  const desktop = useIsDesktop();
  const rightInset = chatOpen && desktop ? CHAT_WINDOW_INSET : 0;
  const { t, dir } = useT();
  const rtl = dir === "rtl";

  // Side panel or bottom sheet, from the map's own width.
  const boxRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  const [sheetHeight, setSheetHeight] = useState(0);
  const [boxHeight, setBoxHeight] = useState(0);
  const [boxWidth, setBoxWidth] = useState(0);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === 0) return;
      setWide(el.clientWidth >= SIDE_PANEL_MIN_WIDTH);
      setBoxHeight(el.clientHeight);
      setBoxWidth(el.clientWidth);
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
      .catch((e) => setZones({ state: "error", message: apiErrorText(e) }));
  }, []);

  useEffect(() => {
    let alive = true;
    getZones()
      .then((data) => alive && setZones({ state: "ready", data }))
      .catch((e) => alive && setZones({ state: "error", message: apiErrorText(e) }));
    getZoneIdsWithLots()
      .then((ids) => alive && setZonesWithLots(ids ? new Set(ids) : null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Lots (GET /zones/{id}/lots) and details (GET /zones/{id}) of the selected zone
  useEffect(() => {
    if (selectedZoneId == null) return;
    let alive = true;
    const zoneId = String(selectedZoneId);
    getZoneLots(selectedZoneId)
      .then((data) => alive && setLotsResult({ zoneId, load: { state: "ready", data } }))
      .catch((e) => alive && setLotsResult({ zoneId, load: { state: "error", message: apiErrorText(e) } }));
    return () => {
      alive = false;
    };
  }, [selectedZoneId, lotsRetry]);
  useEffect(() => {
    if (selectedZoneId == null) return;
    let alive = true;
    const zoneId = String(selectedZoneId);
    getZoneDetail(selectedZoneId)
      .then((data) => alive && setDetailResult({ zoneId, load: { state: "ready", data } }))
      .catch((e) => alive && setDetailResult({ zoneId, load: { state: "error", message: apiErrorText(e) } }));
    return () => {
      alive = false;
    };
  }, [selectedZoneId, detailRetry]);

  const zoneList = useMemo(() => (zones.state === "ready" ? zones.data : []), [zones]);
  const selectedZone = zoneList.find((z) => String(z.id) === String(selectedZoneId)) ?? null;
  const forZone = <T,>(r: { zoneId: string; load: Load<T> } | null): Load<T> | null =>
    selectedZoneId == null ? null : r?.zoneId === String(selectedZoneId) ? r.load : { state: "loading" };
  const lots = forZone(lotsResult);
  const detail = forZone(detailResult);
  const activeLots = lots?.state === "ready" ? lots.data : null;
  const selectedLot = activeLots?.find((l) => String(l.id) === String(selectedLotId)) ?? null;
  const shownZones = useMemo(() => (matchIds ? zoneList.filter((z) => matchIds.has(String(z.id))) : zoneList), [zoneList, matchIds]);
  const stats = useMemo(() => (activeLots ? surfaceStats(activeLots) : null), [activeLots]);
  const lotsHaveStatus = !!activeLots?.some((l) => l.status != null && l.coordinates);

  const onSelectZone = useCallback(
    (id: ZoneId) => {
      setHoveredZoneId(null);
      setCollapsed(false);
      selectZone(id);
    },
    [selectZone],
  );

  // Panel on the reading side (left, or right in Arabic); Dalila's window on the other side.
  // Desktop: a floating card, shown only after a selection, a search, Favorites or while chatting.
  const panelInset = wide && listOpen ? PANEL_WIDTH + 24 : 0;
  const insets: MapInsets = useMemo(
    () => ({
      top: HEADER_INSET,
      left: rtl ? rightInset : panelInset,
      right: rtl ? panelInset : rightInset,
      // Before the sheet is measured, assume its open height (56% of the map).
      bottom: wide ? 0 : sheetHeight || Math.round(boxHeight * 0.56),
    }),
    [wide, sheetHeight, boxHeight, rightInset, panelInset, rtl],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div ref={boxRef} className="relative min-h-0 flex-1 bg-canvas">
        {zones.state === "loading" && <LoadingState label={t("map.loadingZones")} className="absolute inset-0" />}

        {zones.state === "error" && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <ErrorState
              title={t("map.unavailable")}
              description={t("map.zonesNotLoaded", { msg: zones.message })}
              action={
                <Button size="sm" variant="secondary" onClick={loadZones}>
                  {t("common.retry")}
                </Button>
              }
            />
          </div>
        )}

        {zones.state === "ready" && zones.data.length === 0 && (
          <EmptyState
            className="absolute inset-0"
            icon={<MapIcon width={36} height={36} />}
            title={t("map.noZones")}
            description={t("map.noZonesText")}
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
              amenities={detail?.state === "ready" ? detail.data.amenities : null}
              hoveredZoneId={hoveredZoneId}
              hoveredLotId={hoveredLotId}
              insets={insets}
              basemap={basemap}
              onBasemapChange={writeBasemap}
              onSelectZone={onSelectZone}
              onSelectLot={selectLot}
              onHoverZone={setHoveredZoneId}
              onHoverLot={setHoveredLotId}
              onReset={clear}
              onTileError={() => setTilesFailed(true)}
            />

            <ZonePanel
              mode={wide ? "side" : "sheet"}
              collapsed={wide ? !listOpen : collapsed}
              onToggle={() => (wide ? setListOpen(!listOpen) : setCollapsed((c) => !c))}
              zones={zones.data}
              zonesWithLots={zonesWithLots}
              selectedZone={selectedZone}
              detail={detail}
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
              onRetryDetail={() => setDetailRetry((n) => n + 1)}
              onAsk={askDalila}
              onFilterChange={setMatchIds}
            />

            {/* Key, top right: only what the map currently shows */}
            {wide && (
              <MapLegend
                zoneMode={!!selectedZone && !!stats?.shapes}
                byStatus={lotsHaveStatus}
                withLots={!!zonesWithLots}
                left={insets.left}
                right={insets.right}
                compact={boxWidth - insets.left - insets.right < 900}
                satellite={basemap === "satellite"}
              />
            )}

            {tilesFailed && (
              <div
                style={{ left: insets.left + 12, top: TOP }}
                className="dz-glass-light absolute z-[1000] max-w-[260px] rounded-md px-3 py-2 text-[12px] text-warning"
              >
                <span className="sm:hidden">{t("map.tilesOffShort")}</span>
                <span className="hidden sm:inline">{t("map.tilesOff")}</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Map key. Top center: what the markers mean. Bottom center (zone view): what the lot colors mean. */
function MapLegend({
  zoneMode,
  byStatus,
  withLots,
  left,
  right,
  compact,
  satellite,
}: {
  zoneMode: boolean;
  byStatus: boolean;
  withLots: boolean;
  left: number;
  right: number;
  /** Little free width (panel + chat open): key on the left, essentials only, so Plan/Satellite fits. */
  compact: boolean;
  satellite: boolean;
}) {
  const { t } = useT();
  const box = { left: left + 12, right: right + 12 };
  return (
    <>
      <div
        style={{ ...box, top: TOP }}
        className={cn("pointer-events-none absolute z-[1000] flex transition-[left,right] duration-300", compact ? "justify-start rtl:justify-end" : "justify-center")}
      >
        <div className="dz-float flex items-center gap-1 rounded-full px-2 py-1.5 text-[13px] font-medium text-ink">
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
            <svg width="12" height="15" viewBox="0 0 28 36" aria-hidden className="text-[#0f4c5c]">
              <path d="M14 1C7 1 1.5 6.4 1.5 13.2 1.5 22.6 14 35 14 35s12.5-12.4 12.5-21.8C26.5 6.4 21 1 14 1Z" fill="currentColor" />
              <circle cx="14" cy="13" r="5" fill="#fff" />
            </svg>
            {t("map.legend.zone")}
          </span>
          <span className="h-5 w-px bg-line" aria-hidden />
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
            <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-[#1f9a55] text-[9px] font-bold text-white ring-2 ring-[#1f9a55]/25">n</span>
            {t("map.legend.group")}
          </span>
          {withLots && !compact && (
            <>
              <span className="h-5 w-px bg-line" aria-hidden />
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
                <span className="h-2.5 w-2.5 rounded-full bg-sky ring-2 ring-white" /> {t("map.legend.plan")}
              </span>
            </>
          )}
          {!satellite && !compact && (
            <>
              <span className="hidden h-5 w-px bg-line xl:block" aria-hidden />
              <span className="hidden items-center gap-1.5 rounded-full px-2.5 py-1 xl:inline-flex">
                <span className="h-3 w-4 rounded-sm border border-[#2f8f4e]/60 bg-[#9fd98a]" /> {t("map.legend.tunisia")}
              </span>
            </>
          )}
        </div>
      </div>

      {zoneMode && (
        <div style={{ ...box, bottom: 16 }} className="pointer-events-none absolute z-[1000] flex justify-center transition-[left,right] duration-300">
          <div className="dz-float flex items-center gap-4 rounded-full px-4 py-2 text-[13px] font-medium text-ink">
            {byStatus ? (
              (["available", "auction", "unavailable"] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full" style={{ background: STATUS_STYLE[k].fill }} /> {STATUS_STYLE[k].label}
                </span>
              ))
            ) : (
              <span>{t("map.legend.bySurface")}</span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-accent" /> {t("map.legend.selection")}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
