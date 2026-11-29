"use client";

// The Leaflet map itself. Loaded only in the browser (see MapPanel: next/dynamic, ssr: false).
// Look: warm-grey base map (so the data stands out), forest-green zone markers that group into
// numbered clusters, lot shapes colored by availability (or by surface when no status is known).
// The side panel lives in MapPanel.
import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GeoJSON, MapContainer, Marker, Pane, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L, { type PathOptions } from "leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { Amenity, Lot, LotStatus, ZoneId, ZoneSummary } from "@/lib/types";
import { fmt, formatArea, statusStyle, surfaceColor } from "./mapUtils";
import { amenityIcon, amenityName, amenityShort, iconHtml } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";
import { t, useLang, useT, zoneLabel } from "@/lib/i18n";

const C = { brand: "#1f4d3f", ink: "#112c24", accent: "#9c5426", white: "#fffdf8" };
const TUNISIA_CENTER: [number, number] = [34.0, 9.5];
// Base map tiles, recolored in AFI blue by the #dalila-duotone filter (globals.css).
// OpenStreetMap France first: names in French only (the standard OSM style also writes
// Tifinagh/Amazigh and Arabic names in Algeria and Morocco). Standard OSM is the backup.
// (CARTO's lighter tiles now require an API key, so they are not used.)
// Satellite ("Google Earth" style): Esri World Imagery + Esri place names (Latin script only).
const SATELLITE = {
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
  attribution: "Imagerie &copy; Esri, Maxar, Earthstar Geographics, GIS User Community",
};

// Plan, country scale (zoom <= 8): Esri World Physical (blue sea, natural relief, no labels)
// + Esri place names. Closer (zoom >= 9): the street map below, unfiltered (vivid colors).
const PHYSICAL = {
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}",
  attribution: "Relief &copy; Esri, US National Park Service",
  maxZoom: 8,
};

const TILES = [
  {
    url: "https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.fr/">OpenStreetMap France</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
  {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
];
const CLUSTER_PX = 44; // markers closer than this (screen px) are grouped
const CLUSTER_UNTIL_ZOOM = 12; // from this zoom on, every zone has its own marker

export type Basemap = "plan" | "satellite";

export interface MapInsets {
  top: number; // px hidden by the floating header
  left: number; // px hidden by the side panel (desktop)
  right: number; // px hidden by the Dalila chat window (desktop, when open)
  bottom: number; // px hidden by the bottom sheet (phone)
}

export interface LeafletMapProps {
  zones: ZoneSummary[];
  lots: Lot[] | null; // lots of the selected zone (null = none loaded)
  lotsLoading: boolean;
  zonesWithLots: Set<string> | null;
  surfaceBreaks: number[];
  selectedZoneId: ZoneId | null;
  selectedLotId: number | string | null;
  /** Access and utilities of the selected zone (shown as icons on the selected lot) */
  amenities: Amenity[] | null;
  hoveredZoneId: ZoneId | null;
  hoveredLotId: number | string | null;
  insets: MapInsets;
  basemap: Basemap;
  onBasemapChange: (b: Basemap) => void;
  onSelectZone: (id: ZoneId) => void;
  onSelectLot: (id: number | string) => void;
  onHoverZone: (id: ZoneId | null) => void;
  onHoverLot: (id: number | string | null) => void;
  onReset: () => void;
  onTileError: () => void;
}

type LotProps = { id: number | string; num: string; surface: number | null; status: LotStatus | null };

export default function LeafletMap(props: LeafletMapProps) {
  const tileErrorSent = useRef(false);
  const [tileSource, setTileSource] = useState(0);
  const tileStats = useRef({ ok: 0, err: 0 });
  const { onTileError, onReset } = props;
  const [resetTick, setResetTick] = useState(0);
  const reset = useCallback(() => {
    onReset();
    setResetTick((t) => t + 1); // refit even when nothing was selected
  }, [onReset]);

  const lotFeatures = useMemo<FeatureCollection<Geometry, LotProps> | null>(() => {
    if (!props.lots || props.lots.length === 0) return null;
    const features: Feature<Geometry, LotProps>[] = props.lots
      .filter((l) => l.coordinates)
      .map((l) => ({
        type: "Feature",
        geometry: l.coordinates as Geometry,
        properties: { id: l.id, num: l.num, surface: l.surface, status: l.status },
      }));
    return features.length ? { type: "FeatureCollection", features } : null;
  }, [props.lots]);

  return (
    // Leaflet positions its tiles and controls for left-to-right pages: keep the map itself LTR.
    <div dir="ltr" className="h-full w-full">
      <MapContainer
        center={TUNISIA_CENTER}
        zoom={6}
        minZoom={5}
        maxZoom={19}
        className="dalila-map h-full w-full"
        zoomControl={false}
        scrollWheelZoom
        fadeAnimation={false}
        attributionControl
      >
        {props.basemap === "satellite" ? (
          <>
            <TileLayer
              key="sat"
              attribution={SATELLITE.attribution}
              url={SATELLITE.url}
              maxNativeZoom={18}
              maxZoom={19}
              eventHandlers={{
                tileerror: () => {
                  if (!tileErrorSent.current) {
                    tileErrorSent.current = true;
                    onTileError();
                  }
                },
              }}
            />
            <TileLayer key="sat-labels" url={SATELLITE.labels} maxNativeZoom={18} maxZoom={19} />
          </>
        ) : (
          <>
          <TileLayer key="physical" url={PHYSICAL.url} attribution={PHYSICAL.attribution} maxNativeZoom={PHYSICAL.maxZoom} maxZoom={PHYSICAL.maxZoom} />
          {/* Place names under the neighbours' white veil: Tunisia's names read best */}
          <Pane name="place-labels" style={{ zIndex: 248, pointerEvents: "none" }}>
            <TileLayer key="physical-labels" url={SATELLITE.labels} maxNativeZoom={PHYSICAL.maxZoom} maxZoom={PHYSICAL.maxZoom} />
          </Pane>
          <TileLayer
            key={tileSource}
            minZoom={PHYSICAL.maxZoom + 1}
            attribution={TILES[tileSource].attribution}
            url={TILES[tileSource].url}
            subdomains="abc"
            maxZoom={19}
            eventHandlers={{
              tileload: () => {
                tileStats.current.ok++;
              },
              tileerror: () => {
                const t = tileStats.current;
                t.err++;
                // The French server does not answer at all: use the standard OSM tiles.
                if (tileSource < TILES.length - 1 && t.ok === 0 && t.err >= 3) {
                  tileStats.current = { ok: 0, err: 0 };
                  setTileSource((i) => i + 1);
                  return;
                }
                if (tileSource === TILES.length - 1 && !tileErrorSent.current) {
                  tileErrorSent.current = true;
                  onTileError();
                }
              },
            }}
          />
          </>
        )}

        {/* Neighbours softly veiled in white, Tunisia tinted green (multiply keeps relief and roads) */}
        <Pane name="countries-veil" style={{ zIndex: 249, pointerEvents: "none" }}>
          <CountriesLayer satellite={props.basemap === "satellite"} part="neighbours" />
        </Pane>
        <Pane
          name="countries"
          style={{ zIndex: 250, mixBlendMode: props.basemap === "satellite" ? "normal" : "multiply", pointerEvents: "none" }}
        >
          <CountriesLayer satellite={props.basemap === "satellite"} part="tunisia" />
        </Pane>

        {lotFeatures && <LotLayer {...props} features={lotFeatures} />}
        {lotFeatures && (
          <SelectedLotHighlight features={lotFeatures} selectedLotId={props.selectedLotId} amenities={props.amenities} />
        )}
        <ZoneLayer {...props} hasLotShapes={!!lotFeatures} />

        <BasemapMarker basemap={props.basemap} />
        <ViewController {...props} lotFeatures={lotFeatures} resetTick={resetTick} />
        <MapControls insets={props.insets} onReset={reset} basemap={props.basemap} onBasemapChange={props.onBasemapChange} />
        <ResizeWatcher />
      </MapContainer>
    </div>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* (old) calm duotone base map, kept unused for reference                                      */
/* ----------------------------------------------------------------------------------------- */

export function DuotoneFilter() {
  // 4 stops: dark text and roads -> charcoal green (readable), mid tones -> stone,
  // the light background -> ivory. Calm, so markers and lots carry the color.
  return (
    <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
      <filter id="dalila-duotone" colorInterpolationFilters="sRGB">
        <feColorMatrix
          type="matrix"
          values="0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0"
        />
        <feComponentTransfer>
          <feFuncR type="table" tableValues="0.16 0.36 0.66 0.957" />
          <feFuncG type="table" tableValues="0.19 0.38 0.66 0.945" />
          <feFuncB type="table" tableValues="0.17 0.35 0.62 0.918" />
        </feComponentTransfer>
      </filter>
    </svg>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Zones: markers + clusters                                                                   */
/* ----------------------------------------------------------------------------------------- */

// A classic map pin: everyone reads it as "a place you can click"
const PIN_SVG =
  '<svg viewBox="0 0 28 36" aria-hidden="true"><path d="M14 1C7 1 1.5 6.4 1.5 13.2 1.5 22.6 14 35 14 35s12.5-12.4 12.5-21.8C26.5 6.4 21 1 14 1Z" fill="currentColor" stroke="#fff" stroke-width="2"/><circle cx="14" cy="13" r="5" fill="#fff"/></svg>';

const iconCache = new Map<string, L.DivIcon>();
function cachedIcon(key: string, make: () => L.DivIcon): L.DivIcon {
  let icon = iconCache.get(key);
  if (!icon) {
    icon = make();
    iconCache.set(key, icon);
  }
  return icon;
}

function zoneIcon(state: "idle" | "hover" | "selected", hasLots: boolean): L.DivIcon {
  return cachedIcon(`z:${state}:${hasLots}`, () =>
    L.divIcon({
      className: "dz-wrap",
      html: `<div class="dz-pin dz-${state}">${PIN_SVG}${hasLots ? '<span class="dz-dot"></span>' : ""}</div>`,
      iconSize: [28, 36],
      iconAnchor: [14, 35], // the tip of the pin is on the zone
    }),
  );
}

function clusterIcon(count: number, hot: boolean): L.DivIcon {
  const size = count < 5 ? 38 : count < 15 ? 44 : 52;
  return cachedIcon(`c:${count}:${hot}`, () =>
    L.divIcon({
      className: "dz-wrap",
      html: `<div class="dz-cluster${hot ? " dz-cluster-hot" : ""}" style="width:${size}px;height:${size}px">${count}</div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    }),
  );
}

interface Cluster {
  key: string;
  lat: number;
  lng: number;
  zones: ZoneSummary[];
}

function ZoneLayer({
  zones,
  zonesWithLots,
  selectedZoneId,
  hoveredZoneId,
  hasLotShapes,
  onSelectZone,
  onHoverZone,
}: LeafletMapProps & { hasLotShapes: boolean }) {
  const map = useMap();
  const { t, lang } = useT();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

  const sel = selectedZoneId == null ? null : String(selectedZoneId);
  const hov = hoveredZoneId == null ? null : String(hoveredZoneId);

  // Greedy distance clustering in screen space at the current zoom (147 points: instant).
  const clusters = useMemo<Cluster[]>(() => {
    const items = zones
      .filter((z) => String(z.id) !== sel)
      .map((z) => ({ z, p: map.project([z.lat, z.lng], zoom) }));
    if (zoom >= CLUSTER_UNTIL_ZOOM) {
      return items.map(({ z }) => ({ key: String(z.id), lat: z.lat, lng: z.lng, zones: [z] }));
    }
    const used = new Array(items.length).fill(false);
    const out: Cluster[] = [];
    for (let i = 0; i < items.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      const group = [items[i]];
      for (let j = i + 1; j < items.length; j++) {
        if (!used[j] && items[i].p.distanceTo(items[j].p) < CLUSTER_PX) {
          used[j] = true;
          group.push(items[j]);
        }
      }
      const lat = group.reduce((a, g) => a + g.z.lat, 0) / group.length;
      const lng = group.reduce((a, g) => a + g.z.lng, 0) / group.length;
      out.push({ key: group.map((g) => String(g.z.id)).join("|"), lat, lng, zones: group.map((g) => g.z) });
    }
    return out;
  }, [zones, zoom, sel, map]);

  const selectedZone = sel ? zones.find((z) => String(z.id) === sel) : undefined;
  // Once the lots are drawn and we are close, the zone marker would only hide them.
  const hideSelected = hasLotShapes && zoom >= 15;

  return (
    <>
      {clusters.map((c) => {
        if (c.zones.length === 1) {
          const z = c.zones[0];
          const id = String(z.id);
          return (
            <Marker
              key={c.key}
              position={[z.lat, z.lng]}
              icon={zoneIcon(hov === id ? "hover" : "idle", !!zonesWithLots?.has(id))}
              zIndexOffset={hov === id ? 500 : 0}
              eventHandlers={{
                click: () => onSelectZone(z.id),
                mouseover: () => onHoverZone(z.id),
                mouseout: () => onHoverZone(null),
              }}
              title={zoneLabel(z, lang) || undefined}
            >
              <Tooltip direction="top" offset={[0, -34]} className="dalila-tip">
                <ZoneTip zone={z} />
              </Tooltip>
            </Marker>
          );
        }
        const hot = hov != null && c.zones.some((z) => String(z.id) === hov);
        return (
          <Marker
            key={c.key}
            position={[c.lat, c.lng]}
            icon={clusterIcon(c.zones.length, hot)}
            zIndexOffset={hot ? 500 : 0}
            eventHandlers={{
              click: () => {
                const b = L.latLngBounds(c.zones.map((z) => [z.lat, z.lng] as [number, number]));
                map.flyToBounds(b.pad(0.3), { duration: 0.6, maxZoom: CLUSTER_UNTIL_ZOOM });
              },
            }}
            title={t("map.nZones", { n: c.zones.length })}
          >
            <Tooltip direction="top" offset={[0, -16]} className="dalila-tip">
              <span dir="auto">
                <span className="font-semibold">{t("map.nZones", { n: c.zones.length })}</span>
                <span className="text-ink-muted">{t("map.clickZoom")}</span>
              </span>
            </Tooltip>
          </Marker>
        );
      })}

      {selectedZone && !hideSelected && (
        <Marker
          key={`sel-${sel}`}
          position={[selectedZone.lat, selectedZone.lng]}
          icon={zoneIcon("selected", !!zonesWithLots?.has(sel as string))}
          zIndexOffset={1000}
          interactive={false}
        />
      )}
    </>
  );
}

function ZoneTip({ zone }: { zone: ZoneSummary }) {
  const { t, lang, dir } = useT();
  return (
    <span className="block leading-snug" dir={dir}>
      <span className="block font-semibold">{zoneLabel(zone, lang)}</span>
      {zone.governorate && <span className="block font-normal text-ink-muted">{t("map.gov", { g: zone.governorate })}</span>}
      <span className="block font-normal text-ink-muted">
        {zone.price_m2 != null ? `${fmt.format(zone.price_m2)} ${t("zone.priceUnit")}` : t("map.priceUnknown")}
      </span>
    </span>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Countries: Tunisia in AFI green, neighbours in AFI blue and orange hues                     */
/* ----------------------------------------------------------------------------------------- */

// Light colors, drawn with mix-blend-mode: multiply over the blue base map, so roads and
// labels stay readable through the color. Neighbours alternate blue / orange so that two
// countries that touch never share a color.
const TUNISIA_FILL = "#9fd98a"; // vivid green (multiplied over the relief)

type CountryProps = { code: string; name: string };

function CountriesLayer({ satellite, part }: { satellite: boolean; part: "tunisia" | "neighbours" }) {
  const map = useMap();
  const [data, setData] = useState<FeatureCollection<Geometry, CountryProps> | null>(null);
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

  useEffect(() => {
    let alive = true;
    // Static asset (Natural Earth shapes), also served when the app uses the backend.
    fetch("/local-data/countries.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setData(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Strong at country scale, fainter once zoomed on a zone (lots must stay the focus;
  // Natural Earth coastlines are also less precise than the street map up close).
  const strength = zoom <= 8 ? 1 : zoom >= 14 ? 0.35 : 1 - ((zoom - 8) / 6) * 0.65;

  const style = useCallback(
    (f?: Feature<Geometry, CountryProps>): PathOptions => {
      const code = f?.properties.code ?? "";
      const tn = code === "tn";
      if (satellite) {
        // Real imagery: no color fill, just Tunisia's border in AFI green
        return { fill: false, stroke: tn, color: "#9fd3b4", weight: 2, opacity: 0.9 * Math.max(strength, 0.5), interactive: false };
      }
      if (tn) {
        return { fillColor: TUNISIA_FILL, fillOpacity: 0.85 * strength, color: "#2f8f4e", weight: 2, opacity: 0.8 * strength, interactive: false };
      }
      // Neighbours: a white veil, so Tunisia stands out (as in the AFI mockup)
      return { fillColor: "#ffffff", fillOpacity: 0.42 * strength, color: "#ffffff", weight: 1, opacity: 0.6 * strength, interactive: false };
    },
    [strength, satellite],
  );

  if (!data) return null;
  if (satellite && part === "neighbours") return null;
  // Not blended on satellite (multiply would darken the imagery)
  return (
    <GeoJSON
      key={`${satellite ? "sat" : "plan"}-${part}`}
      data={data}
      style={style}
      filter={(f: Feature<Geometry, CountryProps>) => (f.properties.code === "tn") === (part === "tunisia")}
      interactive={false}
    />
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Lots of the selected zone                                                                   */
/* ----------------------------------------------------------------------------------------- */

function LotLayer({
  features,
  selectedZoneId,
  selectedLotId,
  hoveredLotId,
  surfaceBreaks,
  onSelectLot,
  onHoverLot,
  basemap,
}: LeafletMapProps & { features: FeatureCollection<Geometry, LotProps> }) {
  const satellite = basemap === "satellite";
  const { lang } = useT(); // lot tooltips are built once per layer: rebuild it when the language changes
  const byStatus = useMemo(() => features.features.some((f) => f.properties.status != null), [features]);
  const ref = useRef<L.GeoJSON | null>(null);
  // Leaflet keeps the handlers it was given: read the latest callbacks through refs.
  const cb = useRef({ onSelectLot, onHoverLot });
  useEffect(() => {
    cb.current = { onSelectLot, onHoverLot };
  });

  const style = useCallback(
    (f?: Feature<Geometry, LotProps>): PathOptions => {
      if (!f) return {};
      const id = String(f.properties.id);
      if (id === String(selectedLotId)) {
        return { color: C.white, weight: 2.5, fillColor: C.accent, fillOpacity: 0.95, dashArray: undefined };
      }
      const hover = id === String(hoveredLotId);
      // Availability when the data has it (always with the backend), else surface classes.
      const { status, surface } = f.properties;
      const known = byStatus ? status != null : surface != null;
      const fill = byStatus ? statusStyle(status).fill : surfaceColor(surface, surfaceBreaks);
      return {
        // Thin dark outline: lots read as parcels on the warm base map whatever their fill
        color: hover ? C.accent : known ? "#3d4743" : C.brand,
        opacity: hover ? 1 : 0.75,
        weight: hover ? 2.5 : known ? 0.9 : 1,
        dashArray: known ? undefined : "3 3",
        fillColor: fill,
        fillOpacity: known ? (hover ? 0.95 : satellite ? 0.65 : 0.85) : satellite ? 0.35 : 0.55,
      };
    },
    [selectedLotId, hoveredLotId, surfaceBreaks, satellite, byStatus],
  );

  const onEach = useCallback((f: Feature<Geometry, LotProps>, layer: L.Layer) => {
    const { num, surface, id, status } = f.properties;
    const dir = useLang.getState().lang === "ar" ? "rtl" : "ltr";
    const label = `<span dir="${dir}"><b>${num ? escapeHtml(t("lot.name", { n: num })) : t("lot.noNumber")}</b>${
      surface != null ? ` · ${formatArea(surface)}` : `<span style="color:#56605b"> · ${t("lot.noSurface")}</span>`
    }${status ? `<br><span style="color:${statusStyle(status).text}">${statusStyle(status).label}</span>` : ""}</span>`;
    layer.bindTooltip(label, { sticky: true, direction: "top", className: "dalila-tip", offset: [0, -6] });
    layer.on({
      click: () => cb.current.onSelectLot(id),
      mouseover: () => cb.current.onHoverLot(id),
      mouseout: () => cb.current.onHoverLot(null),
    });
  }, []);

  // Keep the highlighted lot above its neighbours so its outline is fully visible.
  useEffect(() => {
    const g = ref.current;
    if (!g) return;
    const top = [hoveredLotId, selectedLotId].filter((x) => x != null).map(String);
    g.eachLayer((layer) => {
      const f = (layer as L.GeoJSON & { feature?: Feature<Geometry, LotProps> }).feature;
      if (f && top.includes(String(f.properties.id))) (layer as L.Path).bringToFront();
    });
  }, [hoveredLotId, selectedLotId]);

  return (
    <GeoJSON
      ref={ref}
      key={`${selectedZoneId}|${lang}`}
      data={features}
      style={style}
      onEachFeature={onEach}
      bubblingMouseEvents={false}
    />
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Selected lot: moving outline + a card with its name, status and the zone's key amenities   */
/* ----------------------------------------------------------------------------------------- */

// Most useful for an investor first; at most 6 badges on the map.
const AMENITY_ORDER = ["Autoroute", "Gaz", "Réseau", "Électricité", "Eau", "Port", "Aéroport", "Gare"];

function keyAmenities(amenities: Amenity[] | null): Amenity[] {
  if (!amenities) return [];
  const rank = (a: Amenity) => AMENITY_ORDER.findIndex((k) => (a.kind_fr ?? "").startsWith(k));
  return amenities
    .filter((a) => rank(a) >= 0 && a.value)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 6);
}

function lotCardIcon(p: LotProps, amenities: Amenity[] | null): L.DivIcon {
  const st = statusStyle(p.status);
  const chips = keyAmenities(amenities)
    .map(
      (a) =>
        `<span class="dz-chip" title="${escapeHtml(amenityName(a.kind_fr))}${a.label_fr ? ` · ${escapeHtml(a.label_fr)}` : ""}">${iconHtml(
          amenityIcon(a.kind_fr),
          13,
        )}<span>${escapeHtml(amenityShort(a.kind_fr))}</span><b>${escapeHtml(a.value ?? "")}</b></span>`,
    )
    .join("");
  return L.divIcon({
    className: "dz-wrap",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<div class="dz-lotcard" dir="${useLang.getState().lang === "ar" ? "rtl" : "ltr"}">
      <div class="dz-lotcard-head"><span class="dz-lotcard-mark">${iconHtml("pin", 14)}</span>${
        p.num ? escapeHtml(t("lot.name", { n: p.num })) : t("lot.noNumberShort")
      }</div>
      <div class="dz-lotcard-sub">${p.surface != null ? `${formatArea(p.surface)} · ` : ""}<span style="color:${st.text}"><i style="background:${st.fill}"></i>${st.label}</span></div>
      ${chips ? `<div class="dz-lotcard-chips">${chips}</div>` : ""}
    </div>`,
  });
}

function SelectedLotHighlight({
  features,
  selectedLotId,
  amenities,
}: {
  features: FeatureCollection<Geometry, LotProps>;
  selectedLotId: number | string | null;
  amenities: Amenity[] | null;
}) {
  const { lang } = useT();
  const f = useMemo(
    () => (selectedLotId == null ? null : features.features.find((x) => String(x.properties.id) === String(selectedLotId)) ?? null),
    [features, selectedLotId],
  );
  const top = useMemo(() => {
    if (!f) return null;
    const b = L.geoJSON(f).getBounds();
    return b.isValid() ? L.latLng(b.getNorth(), b.getCenter().lng) : null;
  }, [f]);
  if (!f || !top) return null;
  const id = String(f.properties.id);
  return (
    <>
      <GeoJSON
        key={`glow-${id}`}
        data={f}
        interactive={false}
        style={{ className: "dz-lot-glow", color: "#ffffff", weight: 3, opacity: 1, fill: false, dashArray: "8 6" }}
      />
      <Marker key={`card-${id}-${lang}`} position={top} icon={lotCardIcon(f.properties, amenities)} interactive={false} zIndexOffset={2000} />
    </>
  );
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/* ----------------------------------------------------------------------------------------- */
/* Camera                                                                                      */
/* ----------------------------------------------------------------------------------------- */

function ViewController({
  zones,
  lotFeatures,
  lotsLoading,
  zonesWithLots,
  selectedZoneId,
  selectedLotId,
  insets,
  resetTick,
}: LeafletMapProps & { lotFeatures: FeatureCollection<Geometry, LotProps> | null; resetTick: number }) {
  const map = useMap();
  const last = useRef<string>("");

  useEffect(() => {
    const zoneKey = selectedZoneId == null ? "" : String(selectedZoneId);
    const lotKey = selectedLotId == null ? "" : String(selectedLotId);
    // Lots are still loading for a zone that has some: wait, then fly once.
    if (zoneKey && lotsLoading && zonesWithLots?.has(zoneKey)) return;

    // Panel/sheet size is part of the target: when it changes, the selection is re-centered.
    const frame = `|${insets.top}:${insets.left}:${insets.right}:${insets.bottom}`;
    const target = (!zoneKey
      ? `all:${resetTick}:${zones.length}` // refit when the search changes what is shown
      : lotKey && lotFeatures
        ? `lot:${zoneKey}:${lotKey}`
        : `zone:${zoneKey}:${lotFeatures ? "shapes" : "point"}`) + frame;
    // Deselecting a lot keeps the current view (no jump back).
    if (!lotKey && last.current.startsWith(`lot:${zoneKey}:`)) {
      last.current = target;
      return;
    }
    if (target === last.current) return;

    const pad = {
      paddingTopLeft: [insets.left + 32, insets.top + 32] as [number, number],
      paddingBottomRight: [insets.right + 32, insets.bottom + 32] as [number, number],
    };

    const go = (animate: boolean) => {
      try {
        const fit = (b: L.LatLngBounds, maxZoom: number) =>
          animate
            ? map.flyToBounds(b, { ...pad, maxZoom, duration: 0.7 })
            : map.fitBounds(b, { ...pad, maxZoom, animate: false });

        if (!zoneKey) {
          if (!zones.length) return;
          fit(L.latLngBounds(zones.map((z) => [z.lat, z.lng] as [number, number])), 13);
        } else if (lotKey && lotFeatures) {
          const f = lotFeatures.features.find((x) => String(x.properties.id) === lotKey);
          if (f) fit(L.geoJSON(f).getBounds().pad(1.2), 18); // keep the neighbours in view
        } else if (lotFeatures) {
          const b = L.geoJSON(lotFeatures).getBounds();
          if (b.isValid()) fit(b, 17);
        } else {
          const z = zones.find((x) => String(x.id) === zoneKey);
          if (!z) return;
          // Center the point in the part of the map that the panel does not cover.
          const zoom = 14;
          const p = map.project([z.lat, z.lng], zoom);
          const center = map.unproject(L.point(p.x - insets.left / 2 + insets.right / 2, p.y + insets.bottom / 2 - insets.top / 2), zoom);
          if (animate) map.flyTo(center, zoom, { duration: 0.7 });
          else map.setView(center, zoom, { animate: false });
        }
        last.current = target;
      } catch {
        // Never let a view change break the page.
      }
    };

    // A hidden map (phone/tablet, chat panel shown) has size 0: wait until it becomes visible.
    const size = map.getSize();
    if (size.x === 0 || size.y === 0) {
      const onResize = () => {
        const s = map.getSize();
        if (s.x > 0 && s.y > 0) {
          map.off("resize", onResize);
          go(false);
        }
      };
      map.on("resize", onResize);
      return () => {
        map.off("resize", onResize);
      };
    }
    go(last.current !== "");
  }, [map, zones, lotFeatures, lotsLoading, zonesWithLots, selectedZoneId, selectedLotId, insets.top, insets.left, insets.right, insets.bottom, resetTick]);

  return null;
}

/* ----------------------------------------------------------------------------------------- */
/* Controls                                                                                    */
/* ----------------------------------------------------------------------------------------- */

function MapControls({
  insets,
  onReset,
  basemap,
  onBasemapChange,
}: {
  insets: MapInsets;
  onReset: () => void;
  basemap: Basemap;
  onBasemapChange: (b: Basemap) => void;
}) {
  const map = useMap();
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) {
      L.DomEvent.disableClickPropagation(ref.current);
      L.DomEvent.disableScrollPropagation(ref.current);
    }
  }, []);

  return (
    <div
      ref={ref}
      className="absolute z-[1000] flex flex-col items-end gap-2 transition-[right] duration-300"
      // Top right (the key is centered): the bottom-right corner belongs to Dalila (bubble, card, chat).
      // Phones (bottom sheet): a little lower, under Dalila's one-line reaction bar.
      style={{ top: insets.top + (insets.bottom ? 64 : 12), right: insets.right + 12 }}
    >
      {/* Plan / Satellite */}
      <div role="group" aria-label={t("map.basemap")} className="dz-float relative flex overflow-hidden rounded-full p-1 text-[12px] font-semibold">
        <BasemapButton active={basemap === "plan"} onClick={() => onBasemapChange("plan")} label={t("map.plan")}>
          <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14" />
        </BasemapButton>
        <BasemapButton active={basemap === "satellite"} onClick={() => onBasemapChange("satellite")} label={t("map.satellite")}>
          <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-9-9h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3Z" />
        </BasemapButton>
      </div>

      <div className="dz-float relative flex flex-col overflow-hidden rounded-2xl py-1">
        <CtrlButton label={t("map.zoomIn")} onClick={() => map.zoomIn()}>
          <path d="M12 5v14M5 12h14" />
        </CtrlButton>
        <CtrlButton label={t("map.zoomOut")} onClick={() => map.zoomOut()}>
          <path d="M5 12h14" />
        </CtrlButton>
        <CtrlButton label={t("map.overview")} onClick={onReset}>
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </CtrlButton>
      </div>
    </div>
  );
}

function BasemapButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={label}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 transition-colors",
        active ? "bg-[#0f4c5c] text-white shadow-sm" : "text-ink hover:bg-subtle",
      )}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

/** Tells the CSS which base map is shown (the blue duotone filter applies to "plan" only). */
function BasemapMarker({ basemap }: { basemap: Basemap }) {
  const map = useMap();
  useEffect(() => {
    map.getContainer().dataset.basemap = basemap;
  }, [map, basemap]);
  return null;
}

function CtrlButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-10 w-10 place-items-center text-[#0f4c5c] transition-colors hover:bg-subtle"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

/** Leaflet needs invalidateSize() when its container changes size (panel switch, resize). */
function ResizeWatcher() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}
