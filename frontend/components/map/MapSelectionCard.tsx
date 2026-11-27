import Button from "@/components/ui/Button";
import type { Lot, ZoneSummary } from "@/lib/types";

type LotsLoad = { state: "loading" } | { state: "error" } | { state: "ready"; data: Lot[] } | null;

const fmt = new Intl.NumberFormat("fr-FR");

/**
 * Small card over the map for the current selection. Shows only data we actually have:
 * zone name (fr/ar), number of lot shapes, lot number and surface when known.
 * The full zone/lot panel comes in step 5.
 */
export default function MapSelectionCard({
  zone,
  lots,
  lot,
  onClose,
  onClearLot,
}: {
  zone: ZoneSummary;
  lots: LotsLoad;
  lot: Lot | null;
  onClose: () => void;
  onClearLot: () => void;
}) {
  const shapes = lots?.state === "ready" ? lots.data.filter((l) => l.coordinates).length : null;

  return (
    <div className="absolute inset-x-3 bottom-3 z-[1000] max-w-sm rounded-lg border border-line bg-surface p-3 shadow-[var(--shadow-pop)] sm:right-auto">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-brand-700">{zone.name_fr || "Zone"}</p>
          {zone.name_ar && (
            <p dir="rtl" lang="ar" className="truncate text-sm text-ink-muted">
              {zone.name_ar}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="-mr-1 -mt-1 rounded p-1 text-ink-faint hover:bg-subtle hover:text-ink"
        >
          ✕
        </button>
      </div>

      <p className="mt-2 text-xs text-ink-muted">
        {lots?.state === "loading" && "Chargement des lots…"}
        {lots?.state === "error" && "Les lots n'ont pas pu être chargés."}
        {shapes === 0 && "Aucun tracé de lot disponible pour cette zone."}
        {shapes != null && shapes > 0 && `${fmt.format(shapes)} lots tracés · cliquez sur un lot`}
      </p>

      {lot && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-md bg-accent-soft px-2.5 py-1.5 text-sm">
          <span className="min-w-0 truncate">
            <span className="font-semibold text-ink">{lot.num ? `Lot ${lot.num}` : "Lot sans numéro"}</span>
            {lot.surface != null && <span className="text-ink-muted"> · {fmt.format(lot.surface)} m²</span>}
          </span>
          <Button size="sm" variant="ghost" onClick={onClearLot}>
            Désélectionner
          </Button>
        </div>
      )}
    </div>
  );
}
