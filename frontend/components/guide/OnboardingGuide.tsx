"use client";

// Welcome tour, once per browser session (and on demand from the header "Guide" button).
// Each step lights up one part of the screen (element with data-tour="...") and explains it in one line.
import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { create } from "zustand";
import { Icon, type IconName } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";
import { type TKey, useT } from "@/lib/i18n";

const SEEN_KEY = "dalila.guide.seen";

export const useGuide = create<{ open: boolean; start: () => void; stop: () => void }>((set) => ({
  open: false,
  start: () => set({ open: true }),
  stop: () => set({ open: false }),
}));

interface Step {
  target?: string; // data-tour value; none = centered card
  icon: IconName;
  extra?: "lots";
}

// Texts: guide.t0..t5 (title) and guide.x0..x5 (text) in lib/i18n.ts
const STEPS: Step[] = [
  { icon: "compass" },
  { target: "search", icon: "search" },
  { target: "map", icon: "pin" },
  { target: "map", icon: "grid", extra: "lots" },
  { target: "dalila", icon: "chat" },
  { target: "account", icon: "user" },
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
  const { t, dir } = useT();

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
      // Arrows follow the reading direction (right-to-left in Arabic)
      const next = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
      const prev = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
      if (e.key === next) setStep((s) => Math.min(s + 1, STEPS.length - 1));
      if (e.key === prev) setStep((s) => Math.max(s - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close, dir]);

  const s = STEPS[step];
  const box = useTargetBox(open ? s.target : undefined, step);
  if (!open) return null;

  const last = step === STEPS.length - 1;
  const pad = 8;
  const hole = box ? { left: box.x - pad, top: box.y - pad, width: box.w + 2 * pad, height: box.h + 2 * pad } : null;
  const card = cardPosition(hole, dir === "rtl");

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
            <p className="text-[12px] font-medium text-ink-muted">{t("guide.step", { i: step + 1, n: STEPS.length })}</p>
            <h2 id="guide-title" className="text-[18px] font-bold leading-snug text-ink">
              {t(`guide.t${step}` as TKey)}
            </h2>
          </div>
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-ink">{t(`guide.x${step}` as TKey)}</p>
        {s.extra === "lots" && (
          <div className="mt-3 flex flex-wrap gap-3 text-[13px]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-[#22a35a]" /> {t("status.available")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-[#d9463b]" /> {t("status.unavailable")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm bg-accent" /> {t("guide.yourPick")}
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
              {t("common.back")}
            </button>
          ) : (
            <button type="button" onClick={close} className="h-9 rounded-md px-3 text-[13px] font-medium text-ink-muted hover:bg-subtle hover:text-ink">
              {t("guide.skip")}
            </button>
          )}
          <button
            type="button"
            autoFocus
            onClick={() => (last ? close() : setStep(step + 1))}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-700 px-4 text-[13px] font-semibold text-white hover:bg-brand-800"
          >
            {last ? t("guide.done") : step === 0 ? t("guide.start") : t("guide.next")}
            {!last && <Icon name="send" size={15} className="rtl:-scale-x-100" />}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Put the card beside the lit part (right, left, below or above), or centered. */
function cardPosition(hole: { left: number; top: number; width: number; height: number } | null, rtl = false): React.CSSProperties {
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
  const right = hole.left + hole.width + M + W <= vw - M && hole.width < vw * 0.6 ? { left: hole.left + hole.width + M, ...vert } : null;
  const left = hole.left - M - W >= M && hole.width < vw * 0.6 ? { left: hole.left - M - W, ...vert } : null;
  // Reading side first: beside the target, toward the page's inside
  const beside = rtl ? (left ?? right) : (right ?? left);
  if (beside) return beside;
  if (hole.top + hole.height + 260 <= vh) return { left: Math.min(Math.max(M, hole.left), vw - W - M), top: hole.top + hole.height + M };
  // Big area (the map): card in its middle
  return { left: hole.left + hole.width / 2, top: hole.top + hole.height / 2, transform: "translate(-50%, -50%)" };
}
