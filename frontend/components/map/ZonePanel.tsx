"use client";

// Discovery panel, docked on the left of the map (bottom sheet on phones). Two views:
//   - browse: search + governorate + filters, a calm list of zones
//   - zone:   essentials first (price, availability, surface), then details on request
//             (lots, access, services, documents, next official step)
// Shows only fields the API returns; nothing is estimated. Lot availability uses only the three
// documented statuses; a missing status is shown as "non renseigné", never as available.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { USE_MOCK } from "@/lib/config";
import { useAfiContact } from "@/lib/afiContact";
import type { Lot, ZoneDetail, ZoneId, ZoneSummary } from "@/lib/types";
import Spinner from "@/components/ui/Spinner";
import { Icon, type IconName, amenityIcon } from "@/components/ui/Icons";
import { type SurfaceStats, STATUS_STYLE, fmt, formatArea, naturalCompare, normalize, statusStyle } from "./mapUtils";

type Load<T> = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; data: T };
type LotsLoad = Load<Lot[]> | null;

export interface ZonePanelProps {
  mode: "side" | "sheet";
  collapsed: boolean;
  onToggle: () => void;
  zones: ZoneSummary[];
  zonesWithLots: Set<string> | null;
  selectedZone: ZoneSummary | null;
  detail: Load<ZoneDetail> | null;
  lots: LotsLoad;
  stats: SurfaceStats | null;
  selectedLot: Lot | null;
  hoveredZoneId: ZoneId | null;
  hoveredLotId: number | string | null;
  onSelectZone: (id: ZoneId) => void;
  onSelectLot: (id: number | string | null) => void;
  onHoverZone: (id: ZoneId | null) => void;
  onHoverLot: (id: number | string | null) => void;
  onBack: () => void;
  onRetryLots?: () => void;
  onRetryDetail?: () => void;
  onAsk: (question: string) => void;
  /** Zones matching the search/filters (null = no search or filter active), mirrored on the map. */
  onFilterChange: (ids: Set<string> | null) => void;
}

export const PANEL_WIDTH = 380;

export default function ZonePanel(props: ZonePanelProps) {
  const { mode, collapsed, onToggle, selectedZone } = props;

  if (mode === "side" && collapsed) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="dz-panel-in absolute left-3 top-3 z-[1000] inline-flex items-center gap-2 rounded-md border border-line bg-surface py-2 pl-2.5 pr-3.5 text-sm font-semibold text-ink shadow-[var(--shadow-pop)] hover:bg-canvas"
      >
        <Chevron dir="right" /> {selectedZone ? selectedZone.name_fr || selectedZone.name_ar : "Zones industrielles"}
      </button>
    );
  }

  return (
    <aside
      aria-label={selectedZone ? `Zone ${selectedZone.name_fr}` : "Liste des zones industrielles"}
      className={cn(
        "dz-panel absolute z-[1000] flex flex-col overflow-hidden bg-surface text-ink",
        mode === "side"
          ? "inset-y-0 left-0 border-r border-line"
          : cn("inset-x-0 bottom-0 rounded-t-xl border-t border-line shadow-[0_-8px_30px_rgb(40_33_20/0.14)]", collapsed ? "max-h-[124px]" : "h-[56%]"),
      )}
      style={mode === "side" ? { width: PANEL_WIDTH } : undefined}
    >
      {mode === "sheet" && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Agrandir le panneau" : "Réduire le panneau"}
          className="flex h-6 shrink-0 items-center justify-center"
        >
          <span className="h-1 w-10 rounded-full bg-line" />
        </button>
      )}
      {selectedZone ? <ZoneView {...props} zone={selectedZone} /> : <BrowseView {...props} />}
    </aside>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Browse                                                                                      */
/* ----------------------------------------------------------------------------------------- */

function BrowseView({ mode, collapsed, onToggle, zones, zonesWithLots, hoveredZoneId, onSelectZone, onHoverZone, onFilterChange }: ZonePanelProps) {
  const [query, setQuery] = useState("");
  const [gouv, setGouv] = useState("");
  const [priced, setPriced] = useState(false);
  const [withPlan, setWithPlan] = useState(false);

  const governorates = useMemo(
    () => [...new Set(zones.map((z) => z.governorate).filter((g): g is string => !!g))].sort(naturalCompare),
    [zones],
  );
  const index = useMemo(
    () => zones.map((z) => ({ z, key: normalize(`${z.name_fr} ${z.name_ar ?? ""} ${z.governorate ?? ""} ${z.id}`) })),
    [zones],
  );

  const list = useMemo(() => {
    const words = normalize(query).split(" ").filter(Boolean);
    return index
      .filter(({ z, key }) => {
        if (gouv && z.governorate !== gouv) return false;
        if (priced && z.price_m2 == null) return false;
        if (withPlan && !zonesWithLots?.has(String(z.id))) return false;
        return words.every((w) => key.includes(w));
      })
      .map(({ z }) => z)
      .sort((a, b) => naturalCompare(a.name_fr || a.name_ar || "", b.name_fr || b.name_ar || ""));
  }, [index, query, gouv, priced, withPlan, zonesWithLots]);

  const active = query.trim() !== "" || gouv !== "" || priced || withPlan;
  useEffect(() => {
    onFilterChange(active ? new Set(list.map((z) => String(z.id))) : null);
  }, [active, list, onFilterChange]);
  useEffect(() => () => onFilterChange(null), [onFilterChange]); // leaving the list view shows every zone

  const hidden = mode === "sheet" && collapsed;
  const clearAll = () => {
    setQuery("");
    setGouv("");
    setPriced(false);
    setWithPlan(false);
  };

  return (
    <>
      <header className={cn("shrink-0 px-5", mode === "side" ? "pt-5" : "pt-0")}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[19px] font-semibold leading-tight text-ink">Zones industrielles</h2>
            <p className="mt-1 text-[13px] text-ink-muted">
              {fmt.format(zones.length)} zones sur la carte
              {zonesWithLots ? ` · ${fmt.format(zonesWithLots.size)} avec plan des lots` : ""}
            </p>
          </div>
          {mode === "side" && <CollapseButton onClick={onToggle} />}
        </div>
        <div className="mt-4" data-tour="search">
          <SearchField value={query} onChange={setQuery} placeholder="Nom de zone ou gouvernorat · ابحث" onFocus={collapsed ? onToggle : undefined} />
        </div>
      </header>

      {!hidden && (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-2 px-5 pt-3">
            {governorates.length > 0 && (
              <label
                className={cn(
                  "relative inline-flex h-9 items-center gap-1.5 rounded-full border pl-3 pr-2 text-[13px] font-medium transition-colors",
                  gouv ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface text-ink hover:border-ink-faint",
                )}
              >
                <Icon name="pin" size={15} />
                <select
                  value={gouv}
                  onChange={(e) => setGouv(e.target.value)}
                  aria-label="Gouvernorat"
                  className="max-w-[9.5rem] cursor-pointer appearance-none bg-transparent pr-4 focus:outline-none [&>option]:text-ink"
                >
                  <option value="">Gouvernorat</option>
                  {governorates.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-2.5 text-[10px] opacity-70" aria-hidden>
                  ▼
                </span>
              </label>
            )}
            <Toggle active={priced} onClick={() => setPriced((v) => !v)} icon="tag">
              Prix publié
            </Toggle>
            {zonesWithLots && (
              <Toggle active={withPlan} onClick={() => setWithPlan((v) => !v)} icon="grid">
                Plan des lots
              </Toggle>
            )}
            {active && (
              <button type="button" onClick={clearAll} className="inline-flex h-9 items-center gap-1 px-1 text-[12px] font-medium text-ink-muted hover:text-ink">
                <Icon name="x" size={13} /> Effacer
              </button>
            )}
          </div>

          <ul className={cn("dz-scroll mt-3 min-h-0 flex-1 overflow-y-auto border-t border-line", mode === "sheet" && "pb-24")} onMouseLeave={() => onHoverZone(null)}>
            {list.map((z) => {
              const id = String(z.id);
              return (
                <li key={id} className="border-b border-line/70">
                  <button
                    type="button"
                    onClick={() => onSelectZone(z.id)}
                    onMouseEnter={() => onHoverZone(z.id)}
                    onFocus={() => onHoverZone(z.id)}
                    className={cn(
                      "group grid w-full grid-cols-[1fr_auto] items-center gap-x-3 px-5 py-3 text-left transition-colors",
                      String(hoveredZoneId) === id ? "bg-subtle" : "hover:bg-canvas",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-[14px] font-semibold text-ink">{z.name_fr || z.name_ar}</span>
                        {z.name_fr && z.name_ar && (
                          <span dir="rtl" lang="ar" className="shrink-0 truncate text-[13px] text-ink-muted">
                            {z.name_ar}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 flex items-center gap-2 text-[12px] text-ink-muted">
                        {z.governorate && <span>{z.governorate}</span>}
                        {z.governorate && <span aria-hidden>·</span>}
                        <span className={z.price_m2 != null ? "font-medium text-ink" : ""}>
                          {z.price_m2 != null ? `${fmt.format(z.price_m2)} DT/m²` : "Prix non publié"}
                        </span>
                        {zonesWithLots?.has(id) && (
                          <span className="inline-flex items-center gap-1" title="Plan des lots disponible">
                            <span className="h-1.5 w-1.5 rounded-full bg-sky" aria-hidden /> plan
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="text-ink-faint opacity-0 transition-opacity group-hover:opacity-100">
                      <Chevron dir="right" small />
                    </span>
                  </button>
                </li>
              );
            })}
            {list.length === 0 && (
              <li className="px-5 py-10 text-center text-sm text-ink-muted">
                Aucune zone ne correspond à ces critères.
                <br />
                <button type="button" className="mt-2 font-medium text-brand-700 underline-offset-2 hover:underline" onClick={clearAll}>
                  Effacer les filtres
                </button>
              </li>
            )}
          </ul>
          <Provenance className={mode === "sheet" ? "pr-24" : undefined}>
            {fmt.format(list.length)} {list.length > 1 ? "zones" : "zone"}
            {active ? " correspondent" : ""} · choisissez une zone pour voir ses lots
          </Provenance>
        </>
      )}
    </>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Zone                                                                                        */
/* ----------------------------------------------------------------------------------------- */

const SERVICE_LABEL: Record<string, string> = {
  bank: "Banque",
  clinique: "Clinique",
  college: "Collège",
  ecole: "École",
  faculte: "Faculté",
  hospital: "Hôpital",
  hotel: "Hôtel",
  lycee: "Lycée",
  parking: "Parking",
  poste: "Poste",
  restaurant: "Restaurant",
};

function ZoneView(props: ZonePanelProps & { zone: ZoneSummary }) {
  const { mode, collapsed, onToggle, zone, detail, lots, stats, selectedLot, onBack, onAsk, onSelectLot, onRetryDetail } = props;
  const d = detail?.state === "ready" ? detail.data : null;
  const lotData = useMemo(() => (lots?.state === "ready" ? lots.data : []), [lots]);
  const hidden = mode === "sheet" && collapsed;
  const name = zone.name_fr || zone.name_ar || "";
  const lat = d?.lat ?? zone.lat;
  const lng = d?.lng ?? zone.lng;

  return (
    <>
      <header className={cn("shrink-0 border-b border-line px-5 pb-4", mode === "side" ? "pt-4" : "pt-0")}>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="-ml-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-medium text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <Chevron dir="left" small /> Toutes les zones
          </button>
          {mode === "side" && <CollapseButton onClick={onToggle} />}
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-3">
          <h2 className="min-w-0 text-[21px] font-semibold leading-tight text-ink">{name}</h2>
          {zone.name_fr && zone.name_ar && (
            <p dir="rtl" lang="ar" className="shrink-0 text-[15px] text-ink-muted">
              {zone.name_ar}
            </p>
          )}
        </div>
        {(zone.governorate || d?.governorate) && (
          <p className="mt-0.5 text-[13px] text-ink-muted">Gouvernorat de {zone.governorate || d?.governorate}</p>
        )}

        {!hidden && (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => onAsk(`Que savez-vous sur ${name} ?`)}
              className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-md bg-brand-700 px-3 text-[13px] font-semibold text-white hover:bg-brand-800"
            >
              <DalilaDot /> Demander à Dalila
            </button>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 text-[13px] font-medium text-ink hover:bg-canvas"
            >
              Itinéraire <span aria-hidden>↗</span>
            </a>
          </div>
        )}
      </header>

      {!hidden && (
        <div className={cn("dz-scroll min-h-0 flex-1 overflow-y-auto", mode === "sheet" && "pb-24")}>
          {/* Essentials */}
          <section className="px-5 py-4" aria-label="L'essentiel">
            <dl className="grid grid-cols-3 gap-3">
              <Fact label="Prix" value={zone.price_m2 != null ? fmt.format(zone.price_m2) : "—"} unit={zone.price_m2 != null ? "DT/m²" : "non publié"} />
              <Fact
                label="Lots disponibles"
                value={d ? fmt.format(d.lots.available) : detail?.state === "loading" ? "…" : "—"}
                unit={d ? `sur ${fmt.format(d.lots.total)} lots` : undefined}
                strong={!!d && d.lots.available > 0}
              />
              <Fact
                label="Surface"
                value={d?.surface_total_m2 ? formatArea(d.surface_total_m2) : detail?.state === "loading" ? "…" : "—"}
                unit={d?.surface_amenagee_m2 ? `${formatArea(d.surface_amenagee_m2)} aménagés` : d?.surface_total_m2 ? "totale" : undefined}
              />
            </dl>
            {d && d.lots.total > 0 && <AvailabilityBar counts={d.lots} />}
            {detail?.state === "error" && (
              <p className="mt-3 text-[13px] text-danger">
                {detail.message}{" "}
                {onRetryDetail && (
                  <button type="button" onClick={onRetryDetail} className="font-medium underline">
                    Réessayer
                  </button>
                )}
              </p>
            )}
          </section>

          {/* Selected lot */}
          {selectedLot && <SelectedLot lot={selectedLot} lots={lotData} stats={stats} zoneName={name} onAsk={onAsk} onClear={() => onSelectLot(null)} />}

          <Section title="Lots" count={lots?.state === "ready" ? lotData.length : undefined} defaultOpen>
            <LotList {...props} data={lotData} />
          </Section>

          <Section title="Accès et infrastructures" count={d?.amenities.length} loading={detail?.state === "loading"}>
            {d && d.amenities.length > 0 ? (
              <ul className="space-y-2">
                {d.amenities.map((a, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 text-[13px]">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                        <Icon name={amenityIcon(a.kind_fr)} size={15} />
                      </span>
                      <span className="font-medium text-ink">{a.kind_fr ?? a.label_fr ?? "Équipement"}</span>
                      {a.kind_fr && a.label_fr && <span className="text-ink-muted"> · {a.label_fr}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-muted">{a.value ?? (a.distance != null ? `${fmt.format(a.distance)} ${a.unit ?? ""}` : "")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              d && <Empty>Aucune information d&apos;accès dans la base AFI pour cette zone.</Empty>
            )}
          </Section>

          <Section title="Services à proximité" count={d ? nearestServices(d).length : undefined} loading={detail?.state === "loading"}>
            {d && nearestServices(d).length > 0 ? (
              <ul className="space-y-2">
                {nearestServices(d).map((s) => (
                  <li key={s.category} className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="min-w-0 truncate">
                      <span className="font-medium text-ink">{SERVICE_LABEL[s.category] ?? s.category}</span>
                      {s.name && <span className="text-ink-muted"> · {s.name}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-muted">
                      {s.distance_km != null ? `${s.distance_km.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              d && <Empty>Aucun service répertorié autour de cette zone.</Empty>
            )}
          </Section>

          <Section title="Documents officiels" count={d?.documents.length} loading={detail?.state === "loading"}>
            {d && d.documents.length > 0 ? (
              <ul className="space-y-1.5">
                {d.documents.map((doc) => (
                  <li key={doc.url}>
                    <a href={doc.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[13px] font-medium text-brand-700 underline-offset-2 hover:underline">
                      <DocIcon /> {doc.title} <span aria-hidden>↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              d && (
                <Empty>
                  {USE_MOCK
                    ? "En mode démo, les documents ne sont pas disponibles : le serveur AFI les fournit (cahiers des charges scannés)."
                    : "Aucun document publié pour cette zone."}
                </Empty>
              )
            )}
          </Section>

          <NextStep zoneName={name} onAsk={onAsk} />

          <Provenance>
            {USE_MOCK ? "Démo : données locales extraites de la base AFI (non mises à jour)." : "Données de la base AFI, via le serveur Dalila."}
          </Provenance>
        </div>
      )}
    </>
  );
}

/** "disponible" -> "disponibles" (not "aux enchères") */
const plural = (label: string, n: number) => (n > 1 && !label.endsWith("s") ? `${label}s` : label);

function nearestServices(d: ZoneDetail) {
  // Services are sorted by category then distance: keep the nearest one per category.
  const seen = new Set<string>();
  return d.services.filter((s) => (seen.has(s.category) ? false : (seen.add(s.category), true)));
}

function AvailabilityBar({ counts }: { counts: ZoneDetail["lots"] }) {
  const parts = (["available", "auction", "unavailable"] as const).filter((k) => counts[k] > 0);
  return (
    <div className="mt-4">
      <div className="flex h-2 overflow-hidden rounded-full bg-subtle" role="img" aria-label="Répartition des lots par statut">
        {parts.map((k) => (
          <span key={k} style={{ width: `${(counts[k] / counts.total) * 100}%`, background: STATUS_STYLE[k].fill }} />
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
        {parts.map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: STATUS_STYLE[k].fill }} />
            {fmt.format(counts[k])} {plural(STATUS_STYLE[k].label.toLowerCase(), counts[k])}
          </span>
        ))}
      </p>
    </div>
  );
}

function SelectedLot({
  lot,
  lots,
  stats,
  zoneName,
  onAsk,
  onClear,
}: {
  lot: Lot;
  lots: Lot[];
  stats: SurfaceStats | null;
  zoneName: string;
  onAsk: (q: string) => void;
  onClear: () => void;
}) {
  const st = statusStyle(lot.status);
  const name = lot.num ? `Lot ${lot.num}` : "Lot sans numéro";
  const share = lot.surface != null && stats?.total ? (lot.surface / stats.total) * 100 : null;
  return (
    <section className="mx-5 mb-4 border-l-[3px] border-accent bg-accent-soft/60 px-4 py-3" aria-label="Lot sélectionné">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="dz-eyebrow">Lot sélectionné</p>
          <p className="mt-0.5 text-[18px] font-semibold leading-tight text-ink">{name}</p>
        </div>
        <button type="button" onClick={onClear} aria-label="Désélectionner le lot" className="grid h-8 w-8 place-items-center rounded-md text-ink-muted hover:bg-white hover:text-ink">
          ✕
        </button>
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
        <div>
          <dt className="sr-only">Surface</dt>
          <dd className="font-medium tabular-nums text-ink">{lot.surface != null ? formatArea(lot.surface) : "Surface non renseignée"}</dd>
        </div>
        <div>
          <dt className="sr-only">Statut</dt>
          <dd className="inline-flex items-center gap-1.5 font-medium" style={{ color: st.text }}>
            <span className="h-2 w-2 rounded-full" style={{ background: st.fill, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.15)" }} />
            {st.label}
          </dd>
        </div>
        {share != null && lots.length > 1 && (
          <div className="text-ink-muted">{share.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} % de la surface lotie</div>
        )}
        {!lot.coordinates && <div className="text-ink-muted">Pas de tracé sur le plan</div>}
      </dl>
      <button
        type="button"
        onClick={() => onAsk(lot.num ? `Le lot ${lot.num} à ${zoneName} est-il disponible ?` : `Quels lots sont disponibles à ${zoneName} ?`)}
        className="mt-3 inline-flex items-center gap-2 text-[13px] font-semibold text-brand-700 underline-offset-2 hover:underline"
      >
        <DalilaDot /> Poser une question sur ce lot
      </button>
    </section>
  );
}

function LotList({
  data,
  lots,
  stats,
  selectedLot,
  hoveredLotId,
  onSelectLot,
  onHoverLot,
  onRetryLots,
}: ZonePanelProps & { data: Lot[] }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | "available" | "unavailable">("all");
  const [sort, setSort] = useState<"num" | "surface">("num");
  const listRef = useRef<HTMLUListElement>(null);
  const counts = useMemo(
    () => ({
      all: data.length,
      available: data.filter((l) => l.status === "available").length,
      unavailable: data.filter((l) => l.status === "unavailable").length,
    }),
    [data],
  );

  const list = useMemo(() => {
    const q = normalize(query);
    const out = data.filter((l) => (!q || normalize(l.num).includes(q)) && (status === "all" || l.status === status));
    out.sort((a, b) => (sort === "surface" ? (b.surface ?? -1) - (a.surface ?? -1) || naturalCompare(a.num, b.num) : naturalCompare(a.num, b.num)));
    return out;
  }, [data, query, status, sort]);

  // A lot clicked on the map (or chosen in the chat) scrolls into view in the list.
  useEffect(() => {
    if (!selectedLot || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-lot="${CSS.escape(String(selectedLot.id))}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedLot]);

  if (lots?.state === "loading")
    return (
      <p className="flex items-center gap-2 py-2 text-[13px] text-ink-muted">
        <Spinner size="sm" /> Chargement des lots…
      </p>
    );
  if (lots?.state === "error")
    return (
      <p className="py-2 text-[13px] text-danger">
        {lots.message}{" "}
        {onRetryLots && (
          <button type="button" onClick={onRetryLots} className="font-medium underline">
            Réessayer
          </button>
        )}
      </p>
    );
  if (!data.length) return <Empty>Aucun lot n&apos;est enregistré pour cette zone. Demandez à Dalila ou contactez l&apos;AFI.</Empty>;

  const max = stats?.max ?? 0;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <StatusSwitch value={status} onChange={setStatus} counts={counts} />
        <button
          type="button"
          onClick={() => setSort((s) => (s === "num" ? "surface" : "num"))}
          title="Changer le tri"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] font-medium text-ink-muted hover:border-ink-faint hover:text-ink"
        >
          <Icon name="sort" size={14} /> {sort === "num" ? "N°" : "Surface"}
        </button>
        {data.length > 8 && (
          <div className="w-full">
            <SearchField value={query} onChange={setQuery} placeholder="Chercher un n° de lot" small />
          </div>
        )}
      </div>
      <ul ref={listRef} className="-mx-2 mt-2" onMouseLeave={() => onHoverLot(null)}>
        {list.map((l) => {
          const id = String(l.id);
          const sel = selectedLot && String(selectedLot.id) === id;
          const hov = String(hoveredLotId) === id;
          const st = statusStyle(l.status);
          return (
            <li key={id} data-lot={id}>
              <button
                type="button"
                onClick={() => onSelectLot(sel ? null : l.id)}
                onMouseEnter={() => onHoverLot(l.id)}
                onFocus={() => onHoverLot(l.id)}
                aria-pressed={!!sel}
                className={cn(
                  "grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-2.5 rounded-md px-2 py-2 text-left text-[13px] transition-colors",
                  sel ? "bg-accent-soft" : hov ? "bg-subtle" : "hover:bg-canvas",
                )}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: st.fill, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.18)" }} title={st.label} />
                <span className="min-w-0 truncate">
                  <span className={cn("font-medium", sel ? "text-accent" : "text-ink")}>{l.num ? `Lot ${l.num}` : "Sans numéro"}</span>
                  {!l.coordinates && <span className="text-[12px] text-ink-muted"> · sans tracé</span>}
                </span>
                <span className={cn("tabular-nums", l.surface == null ? "text-ink-faint" : "text-ink-muted")}>
                  {l.surface != null ? formatArea(l.surface) : "n.c."}
                </span>
                {max > 0 && l.surface != null && (
                  <span className="col-start-2 col-end-4 mt-1 h-[2px] overflow-hidden rounded bg-subtle">
                    <span className="block h-full rounded bg-brand-200" style={{ width: `${(l.surface / max) * 100}%` }} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="px-2 py-3 text-[13px] text-ink-muted">Aucun lot ne correspond.</li>}
      </ul>
    </>
  );
}

function NextStep({ zoneName, onAsk }: { zoneName: string; onAsk: (q: string) => void }) {
  const contact = useAfiContact();
  return (
    <Section title="Prochaine étape" defaultOpen>
      <p className="text-[13px] leading-relaxed text-ink">
        La disponibilité d&apos;un lot, son prix définitif et les conditions d&apos;attribution se confirment auprès de l&apos;AFI.
      </p>
      {contact && (
        <div className="mt-3 border-l-2 border-line pl-3">
          <p dir="auto" className="whitespace-pre-line text-[13px] leading-relaxed text-ink-muted">
            {contact.text.replace(/\n{2,}/g, "\n")}
          </p>
          <p className="mt-1.5 text-[11px] text-ink-muted">Source : réponse validée par l&apos;AFI (base de connaissances n° {contact.id})</p>
        </div>
      )}
      <button
        type="button"
        onClick={() => onAsk(`Quelles sont les démarches pour obtenir un lot à ${zoneName} ?`)}
        className="mt-3 inline-flex items-center gap-2 text-[13px] font-semibold text-brand-700 underline-offset-2 hover:underline"
      >
        <DalilaDot /> Demander les démarches à Dalila
      </button>
    </Section>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Small parts                                                                                 */
/* ----------------------------------------------------------------------------------------- */

function Section({
  title,
  count,
  loading,
  defaultOpen,
  children,
}: {
  title: string;
  count?: number;
  loading?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={defaultOpen} className="group border-t border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5 text-[14px] font-semibold text-ink hover:bg-canvas [&::-webkit-details-marker]:hidden">
        <span>
          {title}
          {count != null && <span className="ml-1.5 font-normal text-ink-muted">{fmt.format(count)}</span>}
        </span>
        <span className="flex items-center gap-2 text-ink-muted">
          {loading && <Spinner size="sm" />}
          <span className="transition-transform group-open:rotate-90">
            <Chevron dir="right" small />
          </span>
        </span>
      </summary>
      <div className="px-5 pb-4">{children}</div>
    </details>
  );
}

function Fact({ label, value, unit, strong }: { label: string; value: string; unit?: string; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-ink-muted">{label}</dt>
      <dd className={cn("mt-0.5 text-[19px] font-semibold leading-tight tabular-nums", strong ? "text-success" : "text-ink")}>{value}</dd>
      {unit && <dd className="truncate text-[12px] text-ink-muted">{unit}</dd>}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-[13px] leading-relaxed text-ink-muted">{children}</p>;
}

function Provenance({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("shrink-0 border-t border-line px-5 py-2.5 text-[11px] text-ink-muted", className)}>{children}</p>;
}

function SearchField({
  value,
  onChange,
  placeholder,
  small,
  onFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  small?: boolean;
  onFocus?: () => void;
}) {
  return (
    <label
      className={cn(
        "flex items-center gap-2 rounded-md border border-line bg-canvas px-2.5 focus-within:border-brand-600 focus-within:bg-surface",
        small ? "h-7" : "h-10",
      )}
    >
      <svg width={small ? 12 : 15} height={small ? 12 : 15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-ink-muted" aria-hidden>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        type="search"
        dir="auto"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn("dz-search min-w-0 flex-1 bg-transparent text-ink placeholder:text-ink-faint focus:outline-none", small ? "text-[12px]" : "text-[14px]")}
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Effacer" className="text-ink-muted hover:text-ink">
          ✕
        </button>
      )}
    </label>
  );
}

function Toggle({ active, onClick, children, icon }: { active: boolean; onClick: () => void; children: ReactNode; icon?: IconName }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors",
        active ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface text-ink hover:border-ink-faint",
      )}
    >
      {active ? <Icon name="check" size={15} /> : icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

/** All / available / not available: one tap, colors match the map. */
function StatusSwitch({
  value,
  onChange,
  counts,
}: {
  value: "all" | "available" | "unavailable";
  onChange: (v: "all" | "available" | "unavailable") => void;
  counts: { all: number; available: number; unavailable: number };
}) {
  const items = [
    { k: "all" as const, label: "Tous", dot: null },
    { k: "available" as const, label: "Disponibles", dot: STATUS_STYLE.available.fill },
    { k: "unavailable" as const, label: "Non dispo.", dot: STATUS_STYLE.unavailable.fill },
  ];
  return (
    <div role="radiogroup" aria-label="Disponibilité" className="inline-flex rounded-full border border-line bg-canvas p-0.5">
      {items.map((it) => (
        <button
          key={it.k}
          type="button"
          role="radio"
          aria-checked={value === it.k}
          onClick={() => onChange(it.k)}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium transition-colors",
            value === it.k ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink",
          )}
        >
          {it.dot && <span className="h-2.5 w-2.5 rounded-full" style={{ background: it.dot }} />}
          {it.label}
          <span className="tabular-nums text-ink-faint">{fmt.format(counts[it.k])}</span>
        </button>
      ))}
    </div>
  );
}

function CollapseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Réduire le panneau"
      title="Réduire le panneau"
      className="-mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-subtle hover:text-ink"
    >
      <Chevron dir="left" />
    </button>
  );
}

function Chevron({ dir, small }: { dir: "left" | "right"; small?: boolean }) {
  const s = small ? 13 : 16;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={dir === "left" ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} />
    </svg>
  );
}

/** Small mark that means "this asks Dalila". */
function DalilaDot() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
    </svg>
  );
}

function DocIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
    </svg>
  );
}
