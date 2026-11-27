"use client";

// Dalila reacts to what the user selects on the map: a short speech card next to her bubble
// with the real facts she has (zone, lots on the plan, lot number and surface) and 2-3
// one-click questions about that exact place. A click opens the chat and asks it.
// She stays quiet when the chat is open, when the selection came from the chat itself,
// after a dismissal, and she leaves on her own after a while.
import { useEffect, useState } from "react";
import Image from "next/image";
import { TypingDots } from "@/components/ui/Spinner";
import { statusStyle } from "@/components/map/mapUtils";
import { contextQuestions, reactionText, STATUS_LABEL, useSelectionFacts } from "@/lib/chat/context";
import { useMapStore } from "@/lib/store";

const SHOW_DELAY_MS = 450; // let the map fly first; skip selections the user passes through
const STAY_MS = 14000; // leaves on her own (paused while the pointer is on the card)

export function useDalilaReaction() {
  const facts = useSelectionFacts();
  const open = useMapStore((s) => s.panel === "chat");
  const selectedBy = useMapStore((s) => s.selectedBy);
  const key = facts.state === "none" ? null : facts.key;

  const [readyKey, setReadyKey] = useState<string | null>(null); // passed the show delay
  const [goneKey, setGoneKey] = useState<string | null>(null); // dismissed or expired
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => setReadyKey(key), SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [key]);

  const visible = !!key && readyKey === key && goneKey !== key && !open && selectedBy === "map";

  useEffect(() => {
    if (!visible || hovered || !key) return;
    const t = setTimeout(() => setGoneKey(key), STAY_MS);
    return () => clearTimeout(t);
  }, [visible, hovered, key]);

  return {
    visible,
    facts,
    dismiss: () => key && setGoneKey(key),
    setHovered,
  };
}

export default function DalilaReaction({ reaction }: { reaction: ReturnType<typeof useDalilaReaction> }) {
  const { visible, facts, dismiss, setHovered } = reaction;
  const askDalila = useMapStore((s) => s.askDalila);
  const setPanel = useMapStore((s) => s.setPanel);

  if (!visible || facts.state === "none") return null;

  const questions = facts.state === "ready" ? contextQuestions(facts.facts) : [];
  const lot = facts.state === "ready" ? facts.facts.lot : null;
  const text =
    facts.state === "ready"
      ? reactionText(facts.facts)
      : facts.state === "error"
        ? "Je n'arrive pas à lire cette zone pour l'instant."
        : null;

  return (
    <>
      {/* Phone / tablet: one slim line under the header, so the zone sheet stays fully visible */}
      <div
        role="status"
        aria-live="polite"
        className="dz-reaction fixed inset-x-3 top-[64px] z-[1500] flex items-center gap-2.5 rounded-lg border border-line bg-surface py-1.5 pl-1.5 pr-1.5 shadow-[var(--shadow-pop)] lg:hidden"
      >
        <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full border border-line bg-canvas">
          <Image src="/dalila-head.png" alt="" fill sizes="32px" className="object-cover" />
        </span>
        <p className="min-w-0 flex-1 truncate text-[13px] text-ink">{text ?? "Je regarde cette zone…"}</p>
        <button
          type="button"
          onClick={() => setPanel("chat")}
          className="h-8 shrink-0 rounded-md bg-brand-700 px-3 text-[12px] font-semibold text-white"
        >
          Demander
        </button>
        <button type="button" onClick={dismiss} aria-label="Masquer" className="grid h-8 w-7 shrink-0 place-items-center text-ink-muted">
          ✕
        </button>
      </div>

      {/* Desktop: a speech card beside her bubble */}
      <div
        role="status"
        aria-live="polite"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="dz-reaction fixed bottom-[30px] right-[100px] z-[1500] hidden w-[330px] rounded-lg rounded-br-xs border border-line bg-surface p-4 shadow-[var(--shadow-pop)] lg:block"
      >
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="dz-eyebrow flex flex-wrap items-baseline gap-x-2">
              <span>{lot ? "Lot sélectionné" : "Zone sélectionnée"}</span>
              {facts.state === "ready" && facts.facts.zone.name_ar && (
                <span dir="rtl" lang="ar" className="normal-case tracking-normal">
                  {facts.facts.zone.name_ar}
                </span>
              )}
            </p>
            {facts.state === "loading" ? (
              <p className="mt-1.5 flex items-center gap-2 text-[13px] text-ink-muted">
                <TypingDots /> Je regarde cette zone…
              </p>
            ) : (
              <p className="mt-1 text-[14px] leading-snug text-ink">{text}</p>
            )}
            {lot?.status && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: statusStyle(lot.status).text }}>
                <span className="h-2 w-2 rounded-full" style={{ background: statusStyle(lot.status).fill }} />
                {STATUS_LABEL[lot.status]}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Masquer"
            className="-mr-1 -mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-md text-[12px] text-ink-muted hover:bg-subtle hover:text-ink"
          >
            ✕
          </button>
        </div>

        {questions.length > 0 && (
          <div className="mt-3 flex flex-col items-start gap-1.5">
            {questions.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => askDalila(q)}
                className="max-w-full truncate rounded-md border border-line bg-canvas px-2.5 py-1.5 text-left text-[13px] font-medium text-brand-700 transition-colors hover:border-brand-500 hover:bg-brand-50"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
