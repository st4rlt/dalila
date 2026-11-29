// One small icon set for the whole app (no icon library). Simple outline icons, 24x24, stroke = currentColor.
// `Icon` is for React; `iconHtml` gives the same icon as an HTML string for Leaflet markers.
import type { SVGProps } from "react";
import { type TKey, t, useLang } from "@/lib/i18n";

export const ICONS = {
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14",
  chat: "M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z",
  send: "M5 12h13M12 5l7 7-7 7",
  refresh: "M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4",
  pin: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 2-3.5-3.5",
  factory: "M3 21V10l5 3v-3l5 3v-3l5 3V4h3v17H3Zm4-4h2m4 0h2",
  tag: "M3 12V4h8l10 10-8 8L3 12Zm4.5-4.5h.01",
  grid: "M4 4h16v16H4V4Zm0 8h16M12 4v16",
  check: "M5 12.5 10 17 19 7",
  x: "M6 6l12 12M18 6 6 18",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0",
  logout: "M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 8l-4 4 4 4M5 12h10",
  history: "M4 12a8 8 0 1 0 2.3-5.6M4 4v3.5h3.5M12 8v4l3 2",
  plus: "M12 5v14M5 12h14",
  star: "m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9L12 3.5Z",
  bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2ZM10 20.5a2 2 0 0 0 4 0",
  chevronDown: "m6 9 6 6 6-6",
  home: "M4 11 12 4l8 7v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1V11Z",
  heart: "M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z",
  building: "M4 21V5l8-2v18M12 8h8v13M7 8h2m-2 4h2m-2 4h2m6-4h2m-2 4h2M2 21h20",
  sliders: "M4 7h10m4 0h2M4 17h4m4 0h8M14 5v4m-6 6v4",
  chart: "M5 20V11m5 9V5m5 15v-7m5 7V9",
  file: "M6 3h8l4 4v14H6V3Zm8 0v4h4M9 13h6m-6 4h4",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.5-12.5-2 5-5 2 2-5 5-2Z",
  sort: "M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4",
  speakerOff: "M4 9h3l5-4v14l-5-4H4V9Zm12 1 5 5m0-5-5 5",
  stop: "M7 7h10v10H7V7Z",
  mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Zm-7 9a7 7 0 0 0 14 0M12 19v3",
  // amenities
  plane: "M16 10h4a2 2 0 0 1 0 4h-4l-4 7H9l2-7H7l-2 2H2l2-4-2-4h3l2 2h4L9 3h3l4 7Z",
  port: "M12 9v12m-8-8a8 8 0 0 0 16 0m1 0h-2M5 13H3m9-4a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  train: "M7 3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm-3 8h16M8 21l2-4m6 4-2-4",
  highway: "M5 21 10 3m9 18L14 3m-2 3v2m0 3v2m0 3v2",
  road: "M12 3v18m-7-15h11l3 2.5-3 2.5H5V6Z",
  bolt: "M13 3 5 14h6l-1 7 8-11h-6l1-7Z",
  water: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z",
  gas: "M12 21a6 6 0 0 0 6-6c0-4-3-6-3-10-2 1-4 3-4 6-1-1-2-2-2-3-2 2-3 4-3 7a6 6 0 0 0 6 6Z",
  signal: "M2 9a14 14 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01",
  wrench: "M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15 12l-2.5-.5L12 9l2.5-2.5Z",
  pipe: "M3 7h9a6 6 0 0 1 6 6v8M3 11h9a2 2 0 0 1 2 2v8",
} as const;

export type IconName = keyof typeof ICONS;

type P = Omit<SVGProps<SVGSVGElement>, "name"> & { name: IconName; size?: number };

export function Icon({ name, size = 18, strokeWidth = 1.9, ...rest }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...rest}
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export function iconHtml(name: IconName, size = 14): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
}

/** Icon for an amenity kind from GET /zones/{id} (kind_fr). */
export function amenityIcon(kindFr: string | null): IconName {
  const k = (kindFr ?? "").toLowerCase();
  if (k.includes("aéroport")) return "plane";
  if (k.includes("port")) return "port";
  if (k.includes("gare")) return "train";
  if (k.includes("autoroute")) return "highway";
  if (k.includes("route")) return "road";
  if (k.includes("téléphon") || k.includes("fibre") || k.includes("télécom")) return "signal"; // before "eau" (réseau)
  if (k.includes("électricité")) return "bolt";
  if (k.startsWith("eau")) return "water";
  if (k.includes("gaz")) return "gas";
  if (k.includes("maintenance")) return "wrench";
  if (k.includes("assainissement")) return "pipe";
  return "pin";
}

/** Short label for a map badge ("Autoroute", "Gaz", "Télécom"...), in the interface language. */
export function amenityShort(kindFr: string | null): string {
  const lang = useLang.getState().lang;
  if (lang !== "fr") return amenityName(kindFr);
  const k = kindFr ?? "";
  if (k.startsWith("Gare")) return "Train";
  if (k.startsWith("Route")) return "Route";
  if (k.startsWith("Eau")) return "Eau";
  if (k.startsWith("Gaz")) return "Gaz";
  if (k.startsWith("Réseau")) return "Télécom";
  if (k.startsWith("Assainissement")) return "Assainissement";
  return k || "Équipement";
}

/** Full amenity name: the AFI wording in French, a translated one otherwise. */
export function amenityName(kindFr: string | null): string {
  const lang = useLang.getState().lang;
  if (lang === "fr") return kindFr ?? "Équipement";
  const icon = amenityIcon(kindFr);
  return icon === "pin" && kindFr ? kindFr : t(`amenity.${icon}` as TKey);
}

// Kept for existing imports
export const MapIcon = (p: Omit<SVGProps<SVGSVGElement>, "name">) => <Icon size={20} {...p} name="map" />;
export const ChatIcon = (p: Omit<SVGProps<SVGSVGElement>, "name">) => <Icon size={20} {...p} name="chat" />;
export const SendIcon = (p: Omit<SVGProps<SVGSVGElement>, "name">) => <Icon size={20} {...p} name="send" />;
export const RefreshIcon = (p: Omit<SVGProps<SVGSVGElement>, "name">) => <Icon size={20} {...p} name="refresh" />;
export const PinIcon = (p: Omit<SVGProps<SVGSVGElement>, "name">) => <Icon size={20} {...p} name="pin" />;
