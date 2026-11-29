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
import { Icon, type IconName, amenityIcon, amenityName } from "@/components/ui/Icons";
import { type TKey, useT, zoneLabel } from "@/lib/i18n";
import { useMapStore } from "@/lib/store";
import { type SurfaceStats, STATUS_STYLE, fmt, fmtDec, formatArea, naturalCompare, normalize, statusStyle } from "./mapUtils";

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
  const { t, lang } = useT();

  // Desktop: hidden until a zone/lot is selected, a search or Favorites, or the chat opens.
  if (mode === "side" && collapsed) return null;

  return (
    <aside
      aria-label={selectedZone ? t("zone.label", { z: zoneLabel(selectedZone, lang) }) : t("panel.listLabel")}
      className={cn(
        "dz-panel absolute z-[1000] flex flex-col overflow-hidden bg-surface text-ink",
        mode === "side"
          ? "dz-panel-in dz-float bottom-3 start-3 top-3 rounded-[22px]"
          : cn("inset-x-0 bottom-0 rounded-t-xl border-t border-line shadow-[0_-8px_30px_rgb(40_33_20/0.14)]", collapsed ? "max-h-[124px]" : "h-[56%]"),
      )}
      style={mode === "side" ? { width: PANEL_WIDTH } : undefined}
    >
      {mode === "sheet" && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? t("panel.expand") : t("panel.collapse")}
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
  const query = useMapStore((s) => s.query);
  const setQuery = useMapStore((s) => s.setQuery);
  const favoritesOnly = useMapStore((s) => s.favoritesOnly);
  const setFavoritesOnly = useMapStore((s) => s.setFavoritesOnly);
  const favorites = useMapStore((s) => s.favorites);
  const toggleFavorite = useMapStore((s) => s.toggleFavorite);
  const [gouv, setGouv] = useState("");
  const [priced, setPriced] = useState(false);
  const [withPlan, setWithPlan] = useState(false);
  const { t, lang } = useT();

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
        if (favoritesOnly && !favorites.includes(String(z.id))) return false;
        return words.every((w) => key.includes(w));
      })
      .map(({ z }) => z)
      .sort((a, b) => naturalCompare(zoneLabel(a, lang), zoneLabel(b, lang)));
  }, [index, query, gouv, priced, withPlan, favoritesOnly, favorites, zonesWithLots, lang]);

  const active = query.trim() !== "" || gouv !== "" || priced || withPlan || favoritesOnly;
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
    setFavoritesOnly(false);
  };

  return (
    <>
      <header className={cn("shrink-0 px-5", mode === "side" ? "pt-5" : "pt-0")}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#e6f1f6] text-[#17598b]" aria-hidden>
              <Icon name="building" size={24} />
            </span>
            <div className="min-w-0">
              <h2 className="text-[20px] font-bold leading-tight text-ink">{t("panel.zones")}</h2>
              <p className="mt-0.5 text-[13px] text-ink-muted">
                {t("panel.zonesCount", { n: fmt.format(zones.length) })}
                {zonesWithLots ? t("panel.withPlan", { n: fmt.format(zonesWithLots.size) }) : ""}
              </p>
            </div>
          </div>
          {mode === "side" && <CollapseButton onClick={onToggle} />}
        </div>
        <div className="mt-4">
          <SearchField value={query} onChange={setQuery} placeholder={lang === "ar" ? t("panel.search") : `${t("panel.search")} · ابحث`} onFocus={collapsed ? onToggle : undefined} />
        </div>
      </header>

      {!hidden && (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-2 px-5 pt-3">
            {governorates.length > 0 && (
              <label
                className={cn(
                  "relative inline-flex h-9 items-center gap-1.5 rounded-full border ps-3 pe-2 text-[13px] font-medium transition-colors",
                  gouv ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-surface text-ink hover:border-ink-faint",
                )}
              >
                <Icon name="pin" size={15} />
                <select
                  value={gouv}
                  onChange={(e) => setGouv(e.target.value)}
                  aria-label={t("panel.governorate")}
                  className="max-w-[9.5rem] cursor-pointer appearance-none bg-transparent pe-4 focus:outline-none [&>option]:text-ink"
                >
                  <option value="">{t("panel.governorate")}</option>
                  {governorates.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
                <span className="pointer-events-none absolute end-2.5 text-[10px] opacity-70" aria-hidden>
                  ▼
                </span>
              </label>
            )}
            <Toggle active={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)} icon="star">
              {t("panel.favoritesOnly")}
            </Toggle>
            <Toggle active={priced} onClick={() => setPriced((v) => !v)} icon="tag">
              {t("panel.pricePublished")}
            </Toggle>
            {zonesWithLots && (
              <Toggle active={withPlan} onClick={() => setWithPlan((v) => !v)} icon="grid">
                {t("panel.lotPlan")}
              </Toggle>
            )}
            {active && (
              <button type="button" onClick={clearAll} className="inline-flex h-9 items-center gap-1 px-1 text-[12px] font-medium text-ink-muted hover:text-ink">
                <Icon name="x" size={13} /> {t("common.clear")}
              </button>
            )}
          </div>

          <ul className={cn("dz-scroll mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto px-3", mode === "sheet" && "pb-24")} onMouseLeave={() => onHoverZone(null)}>
            {list.map((z) => {
              const id = String(z.id);
              const fav = favorites.includes(id);
              return (
                <li key={id} className="relative">
                  <button
                    type="button"
                    onClick={() => onSelectZone(z.id)}
                    onMouseEnter={() => onHoverZone(z.id)}
                    onFocus={() => onHoverZone(z.id)}
                    className={cn(
                      "group grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-3 rounded-2xl p-2 pe-3 text-start transition-colors",
                      String(hoveredZoneId) === id ? "bg-[#eef6f8]" : "hover:bg-[#f5f9fa]",
                    )}
                  >
                    <ZoneThumb seed={z.governorate || z.name_fr} />
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-bold uppercase tracking-[0.01em] text-ink" dir="auto">{zoneLabel(z, lang)}</span>
                      {z.name_fr && z.name_ar && (
                        <span dir={lang === "ar" ? "ltr" : "rtl"} lang={lang === "ar" ? "fr" : "ar"} className="block truncate text-[12px] text-ink-muted">
                          {lang === "ar" ? z.name_fr : z.name_ar}
                        </span>
                      )}
                      <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-ink-muted">
                        <Icon name="pin" size={13} />
                        {z.governorate && <span>{z.governorate}</span>}
                        {z.governorate && <span aria-hidden>•</span>}
                        <span className={z.price_m2 != null ? "font-semibold text-ink" : ""}>
                          {z.price_m2 != null ? `${fmt.format(z.price_m2)} ${t("zone.priceUnit")}` : t("map.priceUnknown")}
                        </span>
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-2 self-stretch justify-between py-0.5">
                      <span className="h-6 w-6" aria-hidden />
                      {zonesWithLots?.has(id) && (
                        <span className="rounded-full bg-[#e3f4e8] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#1f8a4c]">{t("panel.plan")}</span>
                      )}
                    </span>
                  </button>
                  {/* Star outside the row button (no button inside a button) */}
                  <button
                    type="button"
                    onClick={() => toggleFavorite(z.id)}
                    aria-pressed={fav}
                    aria-label={fav ? t("panel.removeFav") : t("panel.addFav")}
                    title={fav ? t("panel.removeFav") : t("panel.addFav")}
                    className={cn(
                      "absolute end-3 top-2.5 grid h-7 w-7 place-items-center rounded-full transition-colors hover:bg-white",
                      fav ? "text-[#f0a500]" : "text-ink-faint hover:text-[#f0a500]",
                    )}
                  >
                    <Icon name="star" size={18} fill={fav ? "currentColor" : "none"} />
                  </button>
                </li>
              );
            })}
            {list.length === 0 && (
              <li className="px-5 py-10 text-center text-sm text-ink-muted">
                {favoritesOnly && favorites.length === 0 ? t("panel.noFavorites") : t("panel.noMatch")}
                <br />
                <button type="button" className="mt-2 font-medium text-brand-700 underline-offset-2 hover:underline" onClick={clearAll}>
                  {t("panel.clearFilters")}
                </button>
              </li>
            )}
          </ul>
          <Provenance className={mode === "sheet" ? "pe-24" : undefined}>
            {t(active ? "panel.zonesMatch" : "panel.zonesFooter", { n: fmt.format(list.length) })}
          </Provenance>
        </>
      )}
    </>
  );
}

/* ----------------------------------------------------------------------------------------- */
/* Zone                                                                                        */
/* ----------------------------------------------------------------------------------------- */

const SERVICES = new Set(["bank", "clinique", "college", "ecole", "faculte", "hospital", "hotel", "lycee", "parking", "poste", "restaurant"]);

function ZoneView(props: ZonePanelProps & { zone: ZoneSummary }) {
  const { mode, collapsed, onToggle, zone, detail, lots, stats, selectedLot, onBack, onAsk, onSelectLot, onRetryDetail } = props;
  const d = detail?.state === "ready" ? detail.data : null;
  const lotData = useMemo(() => (lots?.state === "ready" ? lots.data : []), [lots]);
  const hidden = mode === "sheet" && collapsed;
  const { t, lang } = useT();
  const name = zoneLabel(zone, lang);
  const lat = d?.lat ?? zone.lat;
  const lng = d?.lng ?? zone.lng;

  return (
    <>
      <header className={cn("shrink-0 border-b border-line px-5 pb-4", mode === "side" ? "pt-4" : "pt-0")}>
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="-ms-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-medium text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <Chevron dir="left" small /> {t("nav.allZones")}
          </button>
          {mode === "side" && <CollapseButton onClick={onToggle} />}
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-3">
          <h2 className="min-w-0 text-[21px] font-semibold leading-tight text-ink" dir="auto">{name}</h2>
          {zone.name_fr && zone.name_ar && (
            <p dir={lang === "ar" ? "ltr" : "rtl"} lang={lang === "ar" ? "fr" : "ar"} className="shrink-0 text-[15px] text-ink-muted">
              {lang === "ar" ? zone.name_fr : zone.name_ar}
            </p>
          )}
        </div>
        {(zone.governorate || d?.governorate) && (
          <p className="mt-0.5 text-[13px] text-ink-muted">{t("map.gov", { g: zone.governorate || d?.governorate || "" })}</p>
        )}

        {!hidden && (
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => onAsk(t("q.zoneAbout", { z: name }))}
              className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-md bg-brand-700 px-3 text-[13px] font-semibold text-white hover:bg-brand-800"
            >
              <DalilaDot /> {t("header.ask")}
            </button>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line px-3 text-[13px] font-medium text-ink hover:bg-canvas"
            >
              {t("zone.directions")} <span aria-hidden>↗</span>
            </a>
          </div>
        )}
      </header>

      {!hidden && (
        <div className={cn("dz-scroll min-h-0 flex-1 overflow-y-auto", mode === "sheet" && "pb-24")}>
          {/* Essentials */}
          <section className="px-5 py-4" aria-label={t("zone.essentials")}>
            <dl className="grid grid-cols-3 gap-3">
              <Fact label={t("zone.price")} value={zone.price_m2 != null ? fmt.format(zone.price_m2) : "—"} unit={zone.price_m2 != null ? t("zone.priceUnit") : t("zone.notPublished")} />
              <Fact
                label={t("zone.lotsAvailable")}
                value={d ? fmt.format(d.lots.available) : detail?.state === "loading" ? "…" : "—"}
                unit={d ? t("zone.ofLots", { n: fmt.format(d.lots.total) }) : undefined}
                strong={!!d && d.lots.available > 0}
              />
              <Fact
                label={t("zone.surface")}
                value={d?.surface_total_m2 ? formatArea(d.surface_total_m2) : detail?.state === "loading" ? "…" : "—"}
                unit={d?.surface_amenagee_m2 ? t("zone.developed", { s: formatArea(d.surface_amenagee_m2) }) : d?.surface_total_m2 ? t("zone.total") : undefined}
              />
            </dl>
            {d && d.lots.total > 0 && <AvailabilityBar counts={d.lots} />}
            {detail?.state === "error" && (
              <p className="mt-3 text-[13px] text-danger">
                {detail.message}{" "}
                {onRetryDetail && (
                  <button type="button" onClick={onRetryDetail} className="font-medium underline">
                    {t("common.retry")}
                  </button>
                )}
              </p>
            )}
          </section>

          {/* Selected lot */}
          {selectedLot && <SelectedLot lot={selectedLot} lots={lotData} stats={stats} zoneName={name} onAsk={onAsk} onClear={() => onSelectLot(null)} />}

          <Section title={t("zone.lots")} count={lots?.state === "ready" ? lotData.length : undefined} defaultOpen>
            <LotList {...props} data={lotData} />
          </Section>

          <Section title={t("zone.access")} count={d?.amenities.length} loading={detail?.state === "loading"}>
            {d && d.amenities.length > 0 ? (
              <ul className="space-y-2">
                {d.amenities.map((a, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 text-[13px]">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
                        <Icon name={amenityIcon(a.kind_fr)} size={15} />
                      </span>
                      <span className="font-medium text-ink">{a.kind_fr ? amenityName(a.kind_fr) : (a.label_fr ?? t("zone.equipment"))}</span>
                      {a.kind_fr && a.label_fr && <span className="text-ink-muted"> · {a.label_fr}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-muted">{a.value ?? (a.distance != null ? `${fmt.format(a.distance)} ${a.unit ?? ""}` : "")}</span>
                  </li>
                ))}
              </ul>
            ) : (
              d && <Empty>{t("zone.noAccess")}</Empty>
            )}
          </Section>

          <Section title={t("zone.services")} count={d ? nearestServices(d).length : undefined} loading={detail?.state === "loading"}>
            {d && nearestServices(d).length > 0 ? (
              <ul className="space-y-2">
                {nearestServices(d).map((s) => (
                  <li key={s.category} className="flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="min-w-0 truncate">
                      <span className="font-medium text-ink">{SERVICES.has(s.category) ? t(`service.${s.category}` as TKey) : s.category}</span>
                      {s.name && <span className="text-ink-muted"> · {s.name}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-muted">
                      {s.distance_km != null ? `${fmtDec.format(s.distance_km)} km` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              d && <Empty>{t("zone.noServices")}</Empty>
            )}
          </Section>

          <Section title={t("zone.documents")} count={d?.documents.length} loading={detail?.state === "loading"}>
            {d && d.documents.length > 0 ? (
              <ul className="space-y-1.5">
                {d.documents.map((doc) => (
                  <li key={doc.url}>
                    <a href={doc.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[13px] font-medium text-brand-700 underline-offset-2 hover:underline">
                      <DocIcon /> <span dir="auto">{doc.title}</span> <span aria-hidden>↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              d && (
                <Empty>
                  {USE_MOCK ? t("zone.noDocsDemo") : t("zone.noDocs")}
                </Empty>
              )
            )}
          </Section>

          <NextStep zoneName={name} onAsk={onAsk} />

          <Provenance>
            {USE_MOCK ? t("zone.provDemo") : t("zone.provLive")}
          </Provenance>
        </div>
      )}
    </>
  );
}


function nearestServices(d: ZoneDetail) {
  // Services are sorted by category then distance: keep the nearest one per category.
  const seen = new Set<string>();
  return d.services.filter((s) => (seen.has(s.category) ? false : (seen.add(s.category), true)));
}

function AvailabilityBar({ counts }: { counts: ZoneDetail["lots"] }) {
  const { t } = useT();
  const parts = (["available", "auction", "unavailable"] as const).filter((k) => counts[k] > 0);
  return (
    <div className="mt-4">
      <div className="flex h-2 overflow-hidden rounded-full bg-subtle" role="img" aria-label={t("zone.statusBar")}>
        {parts.map((k) => (
          <span key={k} style={{ width: `${(counts[k] / counts.total) * 100}%`, background: STATUS_STYLE[k].fill }} />
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-muted">
        {parts.map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: STATUS_STYLE[k].fill }} />
            {fmt.format(counts[k])} {counts[k] > 1 ? STATUS_STYLE[k].plural : STATUS_STYLE[k].label.toLowerCase()}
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
  const { t } = useT();
  const st = statusStyle(lot.status);
  const name = lot.num ? t("lot.name", { n: lot.num }) : t("lot.noNumber");
  const share = lot.surface != null && stats?.total ? (lot.surface / stats.total) * 100 : null;
  return (
    <section className="mx-5 mb-4 border-s-[3px] border-accent bg-accent-soft/60 px-4 py-3" aria-label={t("lot.selected")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="dz-eyebrow">{t("lot.selected")}</p>
          <p className="mt-0.5 text-[18px] font-semibold leading-tight text-ink">{name}</p>
        </div>
        <button type="button" onClick={onClear} aria-label={t("lot.unselect")} className="grid h-8 w-8 place-items-center rounded-md text-ink-muted hover:bg-white hover:text-ink">
          ✕
        </button>
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
        <div>
          <dt className="sr-only">{t("zone.surface")}</dt>
          <dd className="font-medium tabular-nums text-ink">{lot.surface != null ? formatArea(lot.surface) : t("lot.surfaceUnknown")}</dd>
        </div>
        <div>
          <dt className="sr-only">{t("zone.availability")}</dt>
          <dd className="inline-flex items-center gap-1.5 font-medium" style={{ color: st.text }}>
            <span className="h-2 w-2 rounded-full" style={{ background: st.fill, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.15)" }} />
            {st.label}
          </dd>
        </div>
        {share != null && lots.length > 1 && (
          <div className="text-ink-muted">{t("lot.shareOf", { p: fmtDec.format(share) })}</div>
        )}
        {!lot.coordinates && <div className="text-ink-muted">{t("lot.noShape")}</div>}
      </dl>
      <button
        type="button"
        onClick={() => onAsk(lot.num ? t("q.lotAvailable", { l: lot.num, z: zoneName }) : t("q.zoneLots", { z: zoneName }))}
        className="mt-3 inline-flex items-center gap-2 text-[13px] font-semibold text-brand-700 underline-offset-2 hover:underline"
      >
        <DalilaDot /> {t("lot.askAbout")}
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
  const { t } = useT();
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
        <Spinner size="sm" /> {t("zone.lotsLoading")}
      </p>
    );
  if (lots?.state === "error")
    return (
      <p className="py-2 text-[13px] text-danger">
        {lots.message}{" "}
        {onRetryLots && (
          <button type="button" onClick={onRetryLots} className="font-medium underline">
            {t("common.retry")}
          </button>
        )}
      </p>
    );
  if (!data.length) return <Empty>{t("zone.noLots")}</Empty>;

  const max = stats?.max ?? 0;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <StatusSwitch value={status} onChange={setStatus} counts={counts} />
        <button
          type="button"
          onClick={() => setSort((s) => (s === "num" ? "surface" : "num"))}
          title={t("zone.sortChange")}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[12.5px] font-medium text-ink-muted hover:border-ink-faint hover:text-ink"
        >
          <Icon name="sort" size={14} /> {sort === "num" ? t("zone.sortNum") : t("zone.sortSurface")}
        </button>
        {data.length > 8 && (
          <div className="w-full">
            <SearchField value={query} onChange={setQuery} placeholder={t("zone.searchLot")} small />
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
                  "grid w-full grid-cols-[auto_1fr_auto] items-center gap-x-2.5 rounded-md px-2 py-2 text-start text-[13px] transition-colors",
                  sel ? "bg-accent-soft" : hov ? "bg-subtle" : "hover:bg-canvas",
                )}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: st.fill, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.18)" }} title={st.label} />
                <span className="min-w-0 truncate">
                  <span className={cn("font-medium", sel ? "text-accent" : "text-ink")}>{l.num ? t("lot.name", { n: l.num }) : t("lot.noNumberShort")}</span>
                  {!l.coordinates && <span className="text-[12px] text-ink-muted">{t("lot.noShapeShort")}</span>}
                </span>
                <span className={cn("tabular-nums", l.surface == null ? "text-ink-faint" : "text-ink-muted")}>
                  {l.surface != null ? formatArea(l.surface) : "—"}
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
        {list.length === 0 && <li className="px-2 py-3 text-[13px] text-ink-muted">{t("zone.noLotMatch")}</li>}
      </ul>
    </>
  );
}

function NextStep({ zoneName, onAsk }: { zoneName: string; onAsk: (q: string) => void }) {
  const contact = useAfiContact();
  const { t } = useT();
  return (
    <Section title={t("zone.nextStep")} defaultOpen>
      <p className="text-[13px] leading-relaxed text-ink">{t("zone.nextStepText")}</p>
      {contact && (
        <div className="mt-3 border-s-2 border-line ps-3">
          <p dir="auto" className="whitespace-pre-line text-[13px] leading-relaxed text-ink-muted">
            {contact.text.replace(/\n{2,}/g, "\n")}
          </p>
          <p className="mt-1.5 text-[11px] text-ink-muted">{t("zone.contactSource", { id: contact.id })}</p>
        </div>
      )}
      <button
        type="button"
        onClick={() => onAsk(t("q.zoneSteps", { z: zoneName }))}
        className="mt-3 inline-flex items-center gap-2 text-[13px] font-semibold text-brand-700 underline-offset-2 hover:underline"
      >
        <DalilaDot /> {t("zone.askSteps")}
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
          {count != null && <span className="ms-1.5 font-normal text-ink-muted">{fmt.format(count)}</span>}
        </span>
        <span className="flex items-center gap-2 text-ink-muted">
          {loading && <Spinner size="sm" />}
          <span className="transition-transform group-open:rotate-90 rtl:group-open:-rotate-90">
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
  const { t } = useT();
  return (
    <label
      className={cn(
        "flex items-center gap-2 border border-transparent bg-[#f1f5f7] focus-within:border-[#0f4c5c]/40 focus-within:bg-surface",
        small ? "h-7 rounded-md px-2.5" : "h-11 rounded-full px-4",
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
        <button type="button" onClick={() => onChange("")} aria-label={t("common.clear")} className="text-ink-muted hover:text-ink">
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
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors",
        active ? "border-[#0f4c5c] bg-[#0f4c5c] text-white" : "border-[#dfe7ea] bg-surface text-ink hover:border-[#0f4c5c]/40",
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
  const { t } = useT();
  const items = [
    { k: "all" as const, label: t("zone.filterAll"), dot: null },
    { k: "available" as const, label: t("zone.filterAvailable"), dot: STATUS_STYLE.available.fill },
    { k: "unavailable" as const, label: t("zone.filterUnavailable"), dot: STATUS_STYLE.unavailable.fill },
  ];
  return (
    <div role="radiogroup" aria-label={t("zone.availability")} className="inline-flex rounded-full border border-line bg-canvas p-0.5">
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
  const { t } = useT();
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t("panel.close")}
      title={t("panel.close")}
      className="-me-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink hover:bg-subtle"
    >
      <Icon name="x" size={20} />
    </button>
  );
}

// A small picture for each zone (we have no photos): AFI-colored landscape with factories.
const THUMB_COLORS = [
  ["#17598b", "#04b4e3"],
  ["#008d36", "#8fd18b"],
  ["#e94e1b", "#f7b267"],
  ["#0f4c5c", "#4fb3c8"],
  ["#5b6bbf", "#9fb3ff"],
];
function ZoneThumb({ seed }: { seed: string }) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [a, b] = THUMB_COLORS[h % THUMB_COLORS.length];
  return (
    <span className="relative h-[60px] w-[84px] shrink-0 overflow-hidden rounded-xl" style={{ background: `linear-gradient(160deg, ${b}, ${a})` }} aria-hidden>
      <svg viewBox="0 0 84 60" className="absolute inset-0 h-full w-full">
        <circle cx="66" cy="14" r="7" fill="#fff" opacity="0.55" />
        <path d="M0 44 18 34l14 6 16-10 14 8 22-10v32H0Z" fill="#fff" opacity="0.22" />
        <path d="M10 60V42h8v-5l7 4v-4l7 4v-4l7 4v19Zm34 0V38h12v22Zm16 0V46h14v14Z" fill="#fff" opacity="0.9" />
        <path d="M48 38v-8h4v8" fill="#fff" opacity="0.9" />
      </svg>
    </span>
  );
}

function Chevron({ dir, small }: { dir: "left" | "right"; small?: boolean }) {
  const s = small ? 13 : 16;
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="rtl:-scale-x-100" aria-hidden>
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
