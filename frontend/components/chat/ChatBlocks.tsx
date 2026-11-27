"use client";

// Structured parts of assistant answers: zone cards, lot lists, sources, suggestions.
import Button from "@/components/ui/Button";
import { PinIcon } from "@/components/ui/Icons";
import type { ChatBlock, LotCardData, ZoneCardData } from "@/lib/chat/types";
import { formatNumber } from "@/lib/chat/text";
import { markChatSelection, useMapStore } from "@/lib/store";

export default function ChatBlocks({
  blocks,
  onSuggest,
  disabled,
}: {
  blocks: ChatBlock[];
  onSuggest: (text: string) => void;
  disabled: boolean;
}) {
  if (!blocks.length) return null;
  return (
    <div className="mt-2 space-y-2">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "zones":
            return <ZoneCards key={i} zones={b.zones} more={b.more} />;
          case "lots":
            return <LotList key={i} zone={b.zone} lots={b.lots} more={b.more} />;
          case "lot":
            return <LotList key={i} zone={b.zone} lots={[b.lot]} more={0} />;
          case "source":
            return (
              <p key={i} className="text-xs text-ink-muted">
                <span className="font-semibold">Source :</span> {b.label}
              </p>
            );
          case "suggestions":
            return <SuggestionChips key={i} items={b.items} onPick={onSuggest} disabled={disabled} />;
        }
      })}
    </div>
  );
}

function useLocate() {
  const selectZone = useMapStore((s) => s.selectZone);
  const focusLot = useMapStore((s) => s.focusLot);
  const setPanel = useMapStore((s) => s.setPanel);
  // Phone/tablet: the chat covers the screen, so close it to show the map.
  // Desktop: the chat window floats beside the map and stays open.
  const showMap = () => {
    if (!window.matchMedia("(min-width: 1024px)").matches) setPanel("map");
  };
  return {
    zone: (z: ZoneCardData) => {
      selectZone(z.id);
      markChatSelection();
      showMap();
    },
    lot: (z: ZoneCardData, l: LotCardData) => {
      focusLot(z.id, l.id);
      markChatSelection();
      showMap();
    },
  };
}

function ZoneCards({ zones, more }: { zones: ZoneCardData[]; more: number }) {
  const locate = useLocate();
  const selectedZoneId = useMapStore((s) => s.selectedZoneId);
  return (
    <div className="space-y-1.5">
      {zones.map((z) => {
        const active = String(z.id) === String(selectedZoneId);
        return (
          <div
            key={String(z.id)}
            className={`flex items-center justify-between gap-2 rounded-md border bg-surface px-3 py-2 ${active ? "border-accent" : "border-line"}`}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{z.name_fr || z.name_ar}</p>
              <p className="text-xs text-ink-muted">
                {z.name_ar && (
                  <span dir="rtl" lang="ar">
                    {z.name_ar}
                  </span>
                )}
                {z.name_ar && z.shapes != null && <span className="mx-1.5">·</span>}
                {z.shapes == null ? "" : z.shapes > 0 ? `${formatNumber(z.shapes)} lots tracés` : "aucun tracé de lot"}
              </p>
            </div>
            <Button size="sm" variant="secondary" className="shrink-0 whitespace-nowrap" onClick={() => locate.zone(z)}>
              <PinIcon width={14} height={14} /> Voir sur la carte
            </Button>
          </div>
        );
      })}
      {more > 0 && <p className="px-1 text-xs text-ink-muted">… et {formatNumber(more)} autres sur la carte.</p>}
    </div>
  );
}

function LotList({ zone, lots, more }: { zone: ZoneCardData; lots: LotCardData[]; more: number }) {
  const locate = useLocate();
  const selectedLotId = useMapStore((s) => s.selectedLotId);
  return (
    <div className="overflow-hidden rounded-md border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-canvas px-3 py-1.5">
        <p className="truncate text-xs font-semibold text-ink-muted">Zone {zone.name_fr || zone.name_ar}</p>
      </div>
      <ul className="divide-y divide-line">
        {lots.map((l) => {
          const active = String(l.id) === String(selectedLotId);
          return (
            <li key={String(l.id)} className={`flex items-center justify-between gap-2 px-3 py-1.5 ${active ? "bg-accent-soft" : ""}`}>
              <span className="min-w-0 truncate text-sm">
                <span className="font-semibold text-ink">{l.num ? `Lot ${l.num}` : "Lot sans numéro"}</span>
                <span className="text-ink-muted">
                  {" · "}
                  {l.surface != null ? `${formatNumber(l.surface)} m²` : "surface non renseignée"}
                </span>
              </span>
              <Button size="sm" variant="ghost" className="shrink-0 text-brand-700" onClick={() => locate.lot(zone, l)}>
                <PinIcon width={14} height={14} /> Localiser
              </Button>
            </li>
          );
        })}
      </ul>
      {more > 0 && (
        <button
          type="button"
          onClick={() => locate.zone(zone)}
          className="w-full border-t border-line px-3 py-1.5 text-left text-xs font-medium text-brand-700 hover:bg-canvas"
        >
          Voir les {formatNumber(more)} autres lots sur la carte →
        </button>
      )}
    </div>
  );
}

export function SuggestionChips({
  items,
  onPick,
  disabled,
}: {
  items: string[];
  onPick: (text: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((s) => (
        <button
          key={s}
          type="button"
          disabled={disabled}
          onClick={() => onPick(s)}
          className="rounded-md border border-line bg-surface px-3 py-1.5 text-left text-[13px] font-medium text-brand-700 transition-colors hover:border-brand-500 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {s}
        </button>
      ))}
    </div>
  );
}
