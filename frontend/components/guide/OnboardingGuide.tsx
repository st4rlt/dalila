"use client";

// Welcome tour, once per browser session (and on demand from the header "Guide" button).
// Each step lights up one part of the screen (element with data-tour="...") and explains it in one line.
import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { create } from "zustand";
import { Icon, type IconName } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

const SEEN_KEY = "dalila.guide.seen";

export const useGuide = create<{ open: boolean; start: () => void; stop: () => void }>((set) => ({
  open: false,
  start: () => set({ open: true }),
  stop: () => set({ open: false }),
}));

interface Step {
  target?: string; // data-tour value; none = centered card
  icon: IconName;
  title: string;
  text: string;
  extra?: "lots";
}

const STEPS: Step[] = [
  {
    icon: "compass",
    title: "Bienvenue sur la carte de l'AFI",
    text: "Trouvez un terrain industriel en Tunisie : zones, lots disponibles, prix et démarches. Visite rapide en 5 étapes.",
  },
  {
    target: "search",
    icon: "search",
    title: "Cherchez et filtrez",
    text: "Tapez un nom de zone ou de gouvernorat, puis affinez avec les filtres : gouvernorat, prix publié.",
  },
  {
    target: "map",
    icon: "pin",
    title: "Explorez la carte",
    text: "Chaque épingle est une zone industrielle ; un cercle numéroté regroupe plusieurs zones. Cliquez pour zoomer.",
  },
  {
    target: "map",
    icon: "grid",
    title: "Choisissez un lot",
    text: "Dans une zone, les lots sont colorés. Cliquez un lot : sa fiche s'affiche avec l'accès (autoroute, port) et les réseaux (gaz, électricité, télécom).",
    extra: "lots",
  },
  {
    target: "dalila",
    icon: "chat",
    title: "Demandez à Dalila",
    text: "Votre assistante répond en français, arabe, tunisien (même en arabizi), anglais, allemand et turc, avec ses sources.",
  },
  {
    target: "account",
    icon: "user",
    title: "Gardez vos conversations",
    text: "Créez un compte : Dalila s'adresse à vous par votre nom et vous retrouvez vos échanges dans « Historique ».",
  },
];

type Box = { x: number; y: number; w: number; h: number } | null;

function useTargetBox(target: string | undefined, step: number): Box {
  const [box, setBox] = useState<Box>(null);
  const measure = useCallback(() => {
    const el = target ? document.querySelector<HTMLElement>(`[data-tour="${target}"]`) : null;
    const r = el?.getBoundingClientRect();
    setBox(r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
  }, [target]);
  useLayoutEffect(() => {
    const f = requestAnimationFrame(measure); // after layout, so the lit area matches the element
    return () => cancelAnimationFrame(f);
  }, [measure, step]);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  return box;
}

export default function OnboardingGuide() {
  const { open, start, stop } = useGuide();
  const [step, setStep] = useState(0);

  // First visit in this browser session: start after the map has appeared.
  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      /* storage blocked: show it */
    }
    if (seen) return;
    const t = setTimeout(start, 900);
    return () => clearTimeout(t);
  }, [start]);

  const close = useCallback(() => {
    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* ignore */
    }
    stop();
    setStep(0);
  }, [stop]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setStep((s) => Math.min(s + 1, STEPS.length - 1));
      if (e.key === "ArrowLeft") setStep((s) => Math.max(s - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const s = STEPS[step];
  const box = useTargetBox(open ? s.target : undefined, step);
  if (!open) return null;

  const last = step === STEPS.length - 1;
  const pad = 8;
  const hole = box ? { left: box.x - pad, top: box.y - pad, width: box.w + 2 * pad, height: box.h + 2 * pad } : null;
  const card = cardPosition(hole);

  return (
    <div className="fixed inset-0 z-[2500]" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      {/* Dim everything except the lit part */}
      {hole ? (
        <div
          className="pointer-events-none absolute rounded-xl transition-all duration-300 ease-out"
          style={{ ...hole, boxShadow: "0 0 0 9999px rgb(17 44 36 / 0.55)", outline: "3px solid #fffdf8" }}
        />
      ) : (
        <div className="absolute inset-0 bg-[rgb(17_44_36/0.55)]" />
      )}
      <div className="absolute inset-0" onClick={close} aria-hidden />

      <div
        key={step}
        className="dz-panel-in absolute w-[min(360px,calc(100vw-32px))] rounded-2xl bg-surface p-5 shadow-[var(--shadow-pop)]"
        style={card}
      >
        <div className="flex items-start gap-3">
          {step === 0 ? (
            <Image src="/dalila.png" alt="" width={56} height={74} className="h-[74px] w-auto shrink-0" />
          ) : (
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
              <Icon name={s.icon} size={22} />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-ink-muted">
              Étape {step + 1} / {STEPS.length}
            </p>
            <h2 id="guide-title" className="text-[18px] font-bold leading-snug text-ink">
              {s.title}
            </h2>
          </div>
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-ink">{s.text}</p>
        {s.extra === "lots" && (
          <div className="mt-3 flex flex-wrap gap-3 text-[13px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-[#22a35a]" /> Disponible
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-[#d9463b]" /> Non disponible
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-accent" /> Votre choix
            </span>
          </div>
        )}

        <div className="mt-5 flex items-center gap-2">
          <div className="flex flex-1 gap-1.5" aria-hidden>
            {STEPS.map((_, i) => (
              <span key={i} className={cn("h-1.5 rounded-full transition-all", i === step ? "w-6 bg-brand-700" : "w-1.5 bg-line")} />
            ))}
          </div>
          {step > 0 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="h-9 rounded-md px-3 text-[13px] font-medium text-ink-muted hover:bg-subtle hover:text-ink">
              Retour
            </button>
          ) : (
            <button type="button" onClick={close} className="h-9 rounded-md px-3 text-[13px] font-medium text-ink-muted hover:bg-subtle hover:text-ink">
              Passer
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => (last ? close() : setStep(step + 1))}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-700 px-4 text-[13px] font-semibold text-white hover:bg-brand-800"
          >
            {last ? "C'est parti" : step === 0 ? "Commencer" : "Suivant"}
            {!last && <Icon name="send" size={15} />}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Put the card beside the lit part (right, left, below or above), or centered. */
function cardPosition(hole: { left: number; top: number; width: number; height: number } | null): React.CSSProperties {
  const W = 360;
  const M = 16;
  if (!hole || typeof window === "undefined") return { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Target in the lower half (Dalila's bubble): align the card's bottom with it, so it never leaves the screen.
  const lower = hole.top + hole.height / 2 > vh / 2;
  const vert: React.CSSProperties = lower
    ? { bottom: Math.max(M, vh - hole.top - hole.height) }
    : { top: Math.max(M, hole.top) };
  if (hole.left + hole.width + M + W <= vw - M && hole.width < vw * 0.6) return { left: hole.left + hole.width + M, ...vert };
  if (hole.left - M - W >= M && hole.width < vw * 0.6) return { left: hole.left - M - W, ...vert };
  if (hole.top + hole.height + 260 <= vh) return { left: Math.min(Math.max(M, hole.left), vw - W - M), top: hole.top + hole.height + M };
  // Big area (the map): card in its middle
  return { left: hole.left + hole.width / 2, top: hole.top + hole.height / 2, transform: "translate(-50%, -50%)" };
}
