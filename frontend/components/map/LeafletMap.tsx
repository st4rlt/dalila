"use client";

// The Leaflet map itself. Loaded only in the browser (see MapPanel: next/dynamic, ssr: false).
import "leaflet/dist/leaflet.css";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { CircleMarker, GeoJSON, MapContainer, TileLayer, Tooltip, useMap } from "react-leaflet";
import L, { type LatLngBoundsExpression, type PathOptions } from "leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { Lot, ZoneId, ZoneSummary } from "@/lib/types";

// Colors from the design tokens (app/globals.css)
const C = {
  brand: "#17598b",
  brandLight: "#2c89aa",
  accent: "#e94e1b",
  white: "#ffffff",
};

const TUNISIA_CENTER: [number, number] = [34.0, 9.5];

export interface LeafletMapProps {
  zones: ZoneSummary[];
  lots: Lot[] | null; // lots of the selected zone (null = none loaded)
  selectedZoneId: ZoneId | null;
  selectedLotId: number | string | null;
  onSelectZone: (id: ZoneId) => void;
  onSelectLot: (id: number | string) => void;
  onTileError: () => void;
}

type LotProps = { id: number | string; num: string };

export default function LeafletMap(props: LeafletMapProps) {
  const { zones, lots, selectedZoneId, selectedLotId, onSelectZone, onSelectLot, onTileError } = props;
  const tileErrorSent = useRef(false);

  const lotFeatures = useMemo<FeatureCollection<Geometry, LotProps> | null>(() => {
    if (!lots || lots.length === 0) return null;
    const features: Feature<Geometry, LotProps>[] = lots
      .filter((l) => l.coordinates)
      .map((l) => ({
        type: "Feature",
        geometry: l.coordinates as Geometry,
        properties: { id: l.id, num: l.num },
      }));
    return features.length ? { type: "FeatureCollection", features } : null;
  }, [lots]);

  const lotStyle = useCallback(
    (f?: Feature<Geometry, LotProps>): PathOptions => {
      const selected = f && String(f.properties.id) === String(selectedLotId);
      return selected
        ? { color: C.accent, weight: 3, fillColor: C.accent, fillOpacity: 0.45 }
        : { color: C.brand, weight: 1.2, fillColor: C.brandLight, fillOpacity: 0.18 };
    },
    [selectedLotId],
  );

  const onEachLot = useCallback(
    (f: Feature<Geometry, LotProps>, layer: L.Layer) => {
      const label = f.properties.num ? `Lot ${f.properties.num}` : "Lot sans numéro";
      layer.bindTooltip(label, { sticky: true, direction: "top", className: "dalila-tip" });
      layer.on("click", () => onSelectLot(f.properties.id));
    },
    [onSelectLot],
  );

  return (
    <MapContainer
      center={TUNISIA_CENTER}
      zoom={6}
      minZoom={5}
      className="h-full w-full"
      zoomControl
      scrollWheelZoom
      fadeAnimation={false} // tiles appear at once; no reliance on animation frames
      attributionControl
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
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

      {lotFeatures && (
        <GeoJSON
          key={String(selectedZoneId)} // new layer for each zone
          data={lotFeatures}
          style={lotStyle}
          onEachFeature={onEachLot}
        />
      )}

      {zones.map((z) => {
        const selected = String(z.id) === String(selectedZoneId);
        return (
          <CircleMarker
            key={String(z.id)}
            center={[z.lat, z.lng]}
            radius={selected ? 9 : 6}
            pathOptions={{
              color: C.white,
              weight: 2,
              fillColor: selected ? C.accent : C.brand,
              fillOpacity: 1,
            }}
            eventHandlers={{ click: () => onSelectZone(z.id) }}
          >
            <Tooltip direction="top" offset={[0, -6]} className="dalila-tip">
              {z.name_fr || z.name_ar}
            </Tooltip>
          </CircleMarker>
        );
      })}

      <ViewController zones={zones} lots={lotFeatures} selectedZoneId={selectedZoneId} />
      <ResizeWatcher />
    </MapContainer>
  );
}

/** Moves the view: all zones -> selected zone's lots (or its point). */
function ViewController({
  zones,
  lots,
  selectedZoneId,
}: {
  zones: ZoneSummary[];
  lots: FeatureCollection | null;
  selectedZoneId: ZoneId | null;
}) {
  const map = useMap();

  useEffect(() => {
    const go = (animate: boolean) => {
      const opts = animate ? { duration: 0.6 } : { animate: false };
      try {
        if (selectedZoneId == null) {
          if (!zones.length) return;
          const b: LatLngBoundsExpression = zones.map((z) => [z.lat, z.lng] as [number, number]);
          if (animate) map.flyToBounds(b, { padding: [30, 30], ...opts });
          else map.fitBounds(b, { padding: [30, 30], animate: false });
          return;
        }
        if (lots) {
          const bounds = L.geoJSON(lots).getBounds();
          if (bounds.isValid()) {
            if (animate) map.flyToBounds(bounds, { padding: [24, 24], ...opts });
            else map.fitBounds(bounds, { padding: [24, 24], animate: false });
            return;
          }
        }
        const z = zones.find((x) => String(x.id) === String(selectedZoneId));
        if (!z) return;
        if (animate) map.flyTo([z.lat, z.lng], 14, opts);
        else map.setView([z.lat, z.lng], 14, { animate: false });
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
    go(true);
  }, [map, zones, lots, selectedZoneId]);

  return null;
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
