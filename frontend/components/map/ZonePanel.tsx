"use client";

// Floating panel over the map (Accent-style store locator): solid AFI-blue card with a large
// title, an underlined search field and a divided list. Two views:
//   - browse: every zone, searchable, filterable, synced with the markers on hover
//   - zone:   key figures, surface distribution (= the map legend), lots list, selected lot
// Shows only data we have; nothing is estimated.
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { Lot, ZoneId, ZoneSummary } from "@/lib/types";
import Spinner from "@/components/ui/Spinner";
import {
  type SurfaceStats,
  fmt,
  formatArea,
  naturalCompare,
  normalize,
  rampColor,
  surfaceColor,
  surfaceRank,
} from "./mapUtils";

type LotsLoad = { state: "loading" } | { state: "error" } | { state: "ready"; data: Lot[] } | null;
type Filter = "all" | "lots" | "price";
type ZoneSort = "name" | "price";
type LotSort = "num" | "surface";

export interface ZonePanelProps {
  mode: "side" | "sheet";
  collapsed: boolean;
  onToggle: () => void;
  zones: ZoneSummary[];
  zonesWithLots: Set<string> | null;
  selectedZone: ZoneSummary | null;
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
  /** Zones matching the search/filters (null = no search or filter active), mirrored on the map. */
  onFilterChange: (ids: Set<string> | null) => void;
  /** Distance from the top of the map (the floating header sits above). */
  top: number;
}

export default function ZonePanel(props: ZonePanelProps) {
  const { mode, collapsed, onToggle, selectedZone, top } = props;

  if (mode === "side" && collapsed) {
    return (
      <button
        type="button"
        onClick={onToggle}
        style={{ top }}
        className="dz-panel-in absolute left-3 z-[1000] inline-flex items-center gap-2 rounded-lg py-2 pl-3 pr-4 text-sm font-semibold text-white dz-glass hover:brightness-110"
      >
        <Chevron dir="right" /> {selectedZone ? selectedZone.name_fr || selectedZone.name_ar : "Zones industrielles"}
      </button>
    );
  }

  return (
    <aside
      style={mode === "side" ? { top } : undefined}
      aria-label={selectedZone ? `Zone ${selectedZone.name_fr}` : "Liste des zones industrielles"}
      className={cn(
        "dz-panel dz-glass dz-panel-in absolute z-[1000] flex flex-col overflow-hidden text-white",
        mode === "side"
          ? "bottom-3 left-3 w-[min(340px,calc(100%-24px))] rounded-xl"
          : cn("inset-x-0 bottom-0 rounded-t-2xl", collapsed ? "max-h-[132px]" : "h-[58%]"),
      )}
    >
      {mode === "sheet" && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Agrandir le panneau" : "Réduire le panneau"}
          className="flex h-5 shrink-0 items-center justify-center"
        >
          <span className="h-1 w-10 rounded-full bg-white/40" />
        </button>
      )}
      {selectedZone ? <ZoneView {...props} zone={selectedZone} /> : <BrowseView {...props} />}
    </aside>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Browse                                                                                      */
/* ----------------------------------------------------------------------------------------- */

function BrowseView({
  mode,
  collapsed,
  onToggle,
  zones,
  zonesWithLots,
  hoveredZoneId,
  onSelectZone,
  onHoverZone,
  onFilterChange,
}: ZonePanelProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<ZoneSort>("name");

  const priced = useMemo(() => zones.filter((z) => z.price_m2 != null).length, [zones]);
  const index = useMemo(
    () => zones.map((z) => ({ z, key: normalize(`${z.name_fr} ${z.name_ar} ${z.id}`) })),
    [zones],
  );

  const list = useMemo(() => {
    const q = normalize(query);
    const words = q ? q.split(" ") : [];
    const out = index
      .filter(({ z, key }) => {
        if (filter === "lots" && !zonesWithLots?.has(String(z.id))) return false;
        if (filter === "price" && z.price_m2 == null) return false;
        return words.every((w) => key.includes(w));
      })
      .map(({ z }) => z);
    out.sort((a, b) =>
      sort === "price"
        ? (a.price_m2 ?? Infinity) - (b.price_m2 ?? Infinity) || naturalCompare(a.name_fr, b.name_fr)
        : naturalCompare(a.name_fr || a.name_ar, b.name_fr || b.name_ar),
    );
    return out;
  }, [index, query, filter, sort, zonesWithLots]);

  const active = query.trim() !== "" || filter !== "all";
  useEffect(() => {
    onFilterChange(active ? new Set(list.map((z) => String(z.id))) : null);
  }, [active, list, onFilterChange]);
  useEffect(() => () => onFilterChange(null), [onFilterChange]); // leaving the list view shows every zone

  return (
    <>
      <header className={cn("shrink-0 px-5", mode === "side" ? "pt-5" : "pt-1")}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55">AFI · Tunisie</p>
            <h2 className="mt-1 text-[26px] font-light uppercase leading-[1.02] tracking-tight">
              Zones
              <br />
              industrielles
            </h2>
          </div>
          {mode === "side" && <CollapseButton onClick={onToggle} />}
        </div>

        {!(mode === "sheet" && collapsed) && (
          <dl className="mt-4 grid grid-cols-3 border-y border-white/15 py-2.5">
            <Stat value={fmt.format(zones.length)} label="zones" />
            <Stat value={zonesWithLots ? fmt.format(zonesWithLots.size) : "—"} label="plans de lots" />
            <Stat value={fmt.format(priced)} label="prix publiés" />
          </dl>
        )}
      </header>

      <div className={cn("shrink-0 px-5", mode === "sheet" && collapsed ? "pb-3 pt-1" : "pt-3")}>
        <SearchField value={query} onChange={setQuery} placeholder="Rechercher une zone · ابحث" onFocus={collapsed ? onToggle : undefined} />
        {!(mode === "sheet" && collapsed) && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex gap-1" role="group" aria-label="Filtrer">
              <Chip active={filter === "all"} onClick={() => setFilter("all")}>Toutes</Chip>
              <Chip active={filter === "lots"} onClick={() => setFilter("lots")} disabled={!zonesWithLots}>
                Plan des lots
              </Chip>
              <Chip active={filter === "price"} onClick={() => setFilter("price")}>Prix publié</Chip>
            </div>
            <button
              type="button"
              onClick={() => setSort((s) => (s === "name" ? "price" : "name"))}
              className="shrink-0 text-[11px] font-medium text-white/60 underline-offset-2 hover:text-white hover:underline"
              title="Changer le tri"
            >
              {sort === "name" ? "A → Z" : "Prix ↑"}
            </button>
          </div>
        )}
      </div>

      {!(mode === "sheet" && collapsed) && (
        <>
          <ul
            className={cn("dz-scroll mt-2 min-h-0 flex-1 overflow-y-auto px-2", mode === "sheet" && "pb-20")}
            onMouseLeave={() => onHoverZone(null)}>
            {list.map((z) => {
              const id = String(z.id);
              const hasLots = !!zonesWithLots?.has(id);
              return (
                <li key={id} className="border-b border-white/10 last:border-0">
                  <button
                    type="button"
                    onClick={() => onSelectZone(z.id)}
                    onMouseEnter={() => onHoverZone(z.id)}
                    onFocus={() => onHoverZone(z.id)}
                    className={cn(
                      "group flex w-full flex-col gap-0.5 rounded-md px-3 py-2.5 text-left transition-colors",
                      String(hoveredZoneId) === id ? "bg-white/12" : "hover:bg-white/8",
                    )}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[13px] font-bold uppercase tracking-wide">{z.name_fr || z.name_ar}</span>
                      {z.name_fr && z.name_ar && (
                        <span dir="rtl" lang="ar" className="shrink-0 truncate text-xs text-white/60">
                          {z.name_ar}
                        </span>
                      )}
                    </span>
                    <span className="flex items-center gap-2 text-[11px] text-white/65">
                      <span>{z.price_m2 != null ? `${fmt.format(z.price_m2)} DT/m²` : "Prix non publié"}</span>
                      {hasLots && (
                        <span className="inline-flex items-center gap-1 text-white/80">
                          <span className="h-1.5 w-1.5 rounded-full bg-sky" /> Plan des lots
                        </span>
                      )}
                      <span className="ml-auto opacity-0 transition-opacity group-hover:opacity-100">
                        <Chevron dir="right" small />
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {list.length === 0 && (
              <li className="px-3 py-8 text-center text-sm text-white/70">
                Aucune zone ne correspond.
                <br />
                <button type="button" className="mt-2 underline" onClick={() => { setQuery(""); setFilter("all"); }}>
                  Effacer la recherche
                </button>
              </li>
            )}
          </ul>
          <footer className={cn("shrink-0 border-t border-white/15 px-5 py-2.5 text-[11px] text-white/55", mode === "sheet" && "pr-24")}>
            {fmt.format(list.length)} {list.length > 1 ? "zones affichées" : "zone affichée"} · cliquez pour voir les lots
          </footer>
        </>
      )}
    </>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Zone detail                                                                                 */
/* ----------------------------------------------------------------------------------------- */

function ZoneView({
  mode,
  collapsed,
  onToggle,
  zone,
  lots,
  stats,
  selectedLot,
  hoveredLotId,
  onSelectLot,
  onHoverLot,
  onBack,
  onRetryLots,
}: ZonePanelProps & { zone: ZoneSummary }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<LotSort>("num");
  const listRef = useRef<HTMLUListElement>(null);
  const data = useMemo(() => (lots?.state === "ready" ? lots.data : []), [lots]);

  const list = useMemo(() => {
    const q = normalize(query);
    const out = data.filter((l) => !q || normalize(l.num).includes(q));
    out.sort((a, b) =>
      sort === "surface" ? (b.surface ?? -1) - (a.surface ?? -1) || naturalCompare(a.num, b.num) : naturalCompare(a.num, b.num),
    );
    return out;
  }, [data, query, sort]);

  // A lot clicked on the map (or chosen in the chat) scrolls into view in the list.
  useEffect(() => {
    if (!selectedLot || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-lot="${CSS.escape(String(selectedLot.id))}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedLot]);

  const hidden = mode === "sheet" && collapsed;
  const maxSurface = stats?.max ?? 0;

  return (
    <>
      <header className={cn("shrink-0 px-5", mode === "side" ? "pt-4" : "pt-1")}>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="-ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60 hover:text-white"
          >
            <Chevron dir="left" small /> Toutes les zones
          </button>
          {mode === "side" && <CollapseButton onClick={onToggle} />}
        </div>
        <h2 className="mt-2 text-[24px] font-light uppercase leading-[1.05] tracking-tight">{zone.name_fr || zone.name_ar}</h2>
        {zone.name_fr && zone.name_ar && (
          <p dir="rtl" lang="ar" className="mt-0.5 text-right text-sm text-white/70">
            {zone.name_ar}
          </p>
        )}
      </header>

      {!hidden && (
        <div className={cn("dz-scroll mt-3 min-h-0 flex-1 overflow-y-auto", mode === "sheet" && "pb-20")}>
          {/* Key figures */}
          <dl className="mx-5 grid grid-cols-2 overflow-hidden rounded-lg border border-white/15 bg-white/[0.06] [&>div]:border-white/12 [&>div:nth-child(-n+2)]:border-b [&>div:nth-child(odd)]:border-r">
            <Figure label="Prix" value={zone.price_m2 != null ? `${fmt.format(zone.price_m2)}` : "—"} unit={zone.price_m2 != null ? "DT/m²" : "non publié"} />
            <Figure
              label="Lots tracés"
              value={lots?.state === "ready" ? fmt.format(stats?.shapes ?? 0) : "…"}
              unit={stats && stats.withSurface < stats.shapes ? `${fmt.format(stats.withSurface)} avec surface` : undefined}
            />
            <Figure label="Surface des lots" value={stats?.withSurface ? formatArea(stats.total) : "—"} unit={stats?.withSurface ? "cumulée" : undefined} />
            <Figure label="Lot médian" value={stats?.withSurface ? formatArea(stats.median) : "—"} unit={stats?.withSurface ? `${formatArea(stats.min)} – ${formatArea(stats.max)}` : undefined} />
          </dl>

          <a
            href={`https://www.google.com/maps/search/?api=1&query=${zone.lat},${zone.lng}`}
            target="_blank"
            rel="noreferrer"
            className="mx-5 mt-2 inline-flex items-center gap-1 text-[11px] text-white/60 hover:text-white"
          >
            {zone.lat.toFixed(4)}, {zone.lng.toFixed(4)} · Itinéraire ↗
          </a>

          {/* Distribution = legend of the lot colors on the map */}
          {stats && stats.withSurface > 0 && (
            <section className="mx-5 mt-4" aria-label="Répartition des surfaces">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">Répartition des surfaces</p>
              <div className="mt-2 flex h-12 items-end gap-1">
                {stats.counts.map((c, i) => (
                  <div key={i} className="flex h-full flex-1 flex-col justify-end" title={`${fmt.format(c)} lots ≤ ${formatArea(stats.breaks[i])}`}>
                    <div
                      className="rounded-t-sm"
                      style={{
                        height: `${Math.max(6, (c / Math.max(...stats.counts)) * 100)}%`,
                        background: rampColor(i, stats.breaks.length),
                        boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 0.35)",
                      }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-white/55">
                <span>{formatArea(stats.min)}</span>
                <span>{formatArea(stats.max)}</span>
              </div>
            </section>
          )}

          {/* Selected lot */}
          {selectedLot && (
            <section className="mx-5 mt-4 rounded-lg bg-accent p-3 shadow-lg">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/75">Lot sélectionné</p>
                  <p className="mt-0.5 text-xl font-bold leading-tight">
                    {selectedLot.num ? `Lot ${selectedLot.num}` : "Lot sans numéro"}
                  </p>
                </div>
                <button type="button" onClick={() => onSelectLot(null)} aria-label="Désélectionner le lot" className="rounded p-1 text-white/80 hover:bg-white/15 hover:text-white">
                  ✕
                </button>
              </div>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                <MiniFigure label="Surface" value={selectedLot.surface != null ? formatArea(selectedLot.surface) : "n.c."} />
                <MiniFigure
                  label="Rang"
                  value={(() => {
                    const r = surfaceRank(selectedLot, data);
                    return r && stats ? `${r}ᵉ / ${stats.withSurface}` : "—";
                  })()}
                />
                <MiniFigure
                  label="Part"
                  value={selectedLot.surface != null && stats?.total ? `${((selectedLot.surface / stats.total) * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %` : "—"}
                />
              </dl>
            </section>
          )}

          {/* Lots */}
          <section className="mt-4" aria-label="Lots">
            <div className="flex items-center justify-between px-5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">Lots</p>
              {data.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSort((s) => (s === "num" ? "surface" : "num"))}
                  className="text-[11px] font-medium text-white/60 hover:text-white hover:underline"
                >
                  {sort === "num" ? "Par numéro" : "Plus grands d'abord"}
                </button>
              )}
            </div>

            {lots?.state === "loading" && (
              <p className="flex items-center gap-2 px-5 py-6 text-sm text-white/70">
                <Spinner size="sm" /> Chargement des lots…
              </p>
            )}
            {lots?.state === "error" && (
              <p className="px-5 py-4 text-sm text-white/80">
                Les lots n&apos;ont pas pu être chargés.{" "}
                {onRetryLots && (
                  <button type="button" onClick={onRetryLots} className="underline">
                    Réessayer
                  </button>
                )}
              </p>
            )}
            {lots?.state === "ready" && data.length === 0 && (
              <p className="px-5 py-4 text-sm leading-relaxed text-white/70">
                Aucun tracé de lot n&apos;est disponible pour cette zone. Demandez à Dalila pour plus d&apos;informations.
              </p>
            )}

            {data.length > 8 && (
              <div className="px-5 pt-2">
                <SearchField value={query} onChange={setQuery} placeholder="N° de lot" small />
              </div>
            )}

            {data.length > 0 && (
              <ul ref={listRef} className="mt-1 px-2 pb-3" onMouseLeave={() => onHoverLot(null)}>
                {list.map((l) => {
                  const id = String(l.id);
                  const sel = selectedLot && String(selectedLot.id) === id;
                  const hov = String(hoveredLotId) === id;
                  return (
                    <li key={id} data-lot={id}>
                      <button
                        type="button"
                        onClick={() => onSelectLot(sel ? null : l.id)}
                        onMouseEnter={() => onHoverLot(l.id)}
                        onFocus={() => onHoverLot(l.id)}
                        aria-pressed={!!sel}
                        className={cn(
                          "grid w-full grid-cols-[1fr_auto] items-center gap-x-3 rounded-md px-3 py-1.5 text-left text-[12px] transition-colors",
                          sel ? "bg-accent" : hov ? "bg-white/12" : "hover:bg-white/8",
                        )}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-[3px] ring-1 ring-white/40"
                            style={{ background: sel ? "#fff" : surfaceColor(l.surface, stats?.breaks ?? []) }}
                          />
                          <span className="truncate font-semibold">{l.num ? `Lot ${l.num}` : "Sans numéro"}</span>
                          {!l.coordinates && <span className="text-[10px] text-white/50">(sans tracé)</span>}
                        </span>
                        <span className={cn("tabular-nums", l.surface == null && "text-white/45")}>
                          {l.surface != null ? formatArea(l.surface) : "n.c."}
                        </span>
                        {maxSurface > 0 && (
                          <span className="col-span-2 mt-1 h-[2px] overflow-hidden rounded bg-white/10">
                            <span
                              className="block h-full rounded bg-white/50"
                              style={{ width: `${((l.surface ?? 0) / maxSurface) * 100}%` }}
                            />
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
                {list.length === 0 && <li className="px-3 py-4 text-sm text-white/70">Aucun lot ne correspond.</li>}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Small parts                                                                                 */
/* ----------------------------------------------------------------------------------------- */

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="px-1 first:pl-0">
      <dd className="text-lg font-bold leading-none tabular-nums">{value}</dd>
      <dt className="mt-1 text-[10px] uppercase tracking-wider text-white/55">{label}</dt>
    </div>
  );
}

function Figure({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="px-3 py-2.5">
      <dt className="text-[10px] uppercase tracking-wider text-white/55">{label}</dt>
      <dd className="mt-0.5 text-base font-bold leading-tight tabular-nums">{value}</dd>
      {unit && <dd className="truncate text-[10px] text-white/60">{unit}</dd>}
    </div>
  );
}

function MiniFigure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-white/75">{label}</dt>
      <dd className="font-bold tabular-nums">{value}</dd>
    </div>
  );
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
    <label className="flex items-center gap-2 border-b border-white/35 pb-1.5 focus-within:border-white">
      <input
        type="search"
        dir="auto"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={onFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn(
          "dz-search min-w-0 flex-1 bg-transparent text-white placeholder:text-white/45 focus:outline-none",
          small ? "text-xs" : "text-sm",
        )}
      />
      {value ? (
        <button type="button" onClick={() => onChange("")} aria-label="Effacer" className="text-white/60 hover:text-white">
          ✕
        </button>
      ) : (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-white/60" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      )}
    </label>
  );
}

function Chip({ active, onClick, disabled, children }: { active: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40",
        active ? "border-white bg-white text-brand-700" : "border-white/30 text-white/80 hover:border-white/70 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

function CollapseButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Réduire le panneau"
      title="Réduire le panneau"
      className="-mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
    >
      <Chevron dir="left" />
    </button>
  );
}

function Chevron({ dir, small }: { dir: "left" | "right"; small?: boolean }) {
  const s = small ? 12 : 16;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={dir === "left" ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} />
    </svg>
  );
}
