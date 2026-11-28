"use client";

// Language menu in the header: flag + code, opens a short list (French, Arabic, English).
// French by default; the choice is remembered in the browser. Also keeps <html lang dir>
// in step (Arabic = right to left).
import { useEffect, useId, useRef, useState } from "react";
import { type Lang, LANGS, restoreLang, useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/cn";

export function useDocumentLang() {
  const lang = useLang((s) => s.lang);
  useEffect(() => restoreLang(), []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
}

export default function LanguageSwitch() {
  const { t, lang } = useT();
  const setLang = useLang((s) => s.setLang);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];

  // Close on a click outside or on Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (code: Lang) => {
    setLang(code);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t("header.language")} : ${current.name}`}
        title={t("header.language")}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-md border bg-surface px-2.5 text-[13px] font-semibold text-ink transition-colors hover:bg-canvas",
          open ? "border-brand-600" : "border-line",
        )}
      >
        <Flag lang={current.code} />
        <span className="hidden sm:inline" dir="ltr">
          {current.code.toUpperCase()}
        </span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cn("text-ink-muted transition-transform", open && "rotate-180")}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={t("header.language")}
          className="dz-panel-in absolute end-0 top-11 z-[1200] w-48 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow-pop)]"
        >
          {LANGS.map((l) => {
            const active = l.code === lang;
            return (
              <li key={l.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  lang={l.code}
                  onClick={() => pick(l.code)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-start text-[14px] transition-colors",
                    active ? "bg-brand-50 font-semibold text-brand-800" : "text-ink hover:bg-canvas",
                  )}
                >
                  <Flag lang={l.code} size={22} />
                  <span className="flex-1">{l.name}</span>
                  {active && (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-brand-700">
                      <path d="m5 12 5 5 9-10" />
                    </svg>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Small rounded flag: France (French), Tunisia (Arabic), United Kingdom (English). */
export function Flag({ lang, size = 20 }: { lang: Lang; size?: number }) {
  const id = useId().replace(/:/g, "");
  const box = { width: size, height: Math.round(size * 0.7) };
  return (
    <span
      className="inline-block shrink-0 overflow-hidden rounded-[3px] shadow-[0_0_0_1px_rgb(0_0_0/0.12)]"
      style={box}
      aria-hidden
    >
      {lang === "fr" && (
        <svg viewBox="0 0 30 20" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="10" height="20" fill="#002654" />
          <rect x="10" width="10" height="20" fill="#ffffff" />
          <rect x="20" width="10" height="20" fill="#ce1126" />
        </svg>
      )}
      {lang === "ar" && (
        <svg viewBox="0 0 30 20" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <rect width="30" height="20" fill="#e70013" />
          <circle cx="15" cy="10" r="5" fill="#ffffff" />
          <circle cx="15" cy="10" r="3.75" fill="#e70013" />
          <circle cx="15.95" cy="10" r="3" fill="#ffffff" />
          <polygon points={star(16.35, 10, 2.25, 0.9)} fill="#e70013" />
        </svg>
      )}
      {lang === "en" && (
        <svg viewBox="0 0 60 30" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
          <clipPath id={`${id}s`}>
            <path d="M0,0 v30 h60 v-30 z" />
          </clipPath>
          <clipPath id={`${id}t`}>
            <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
          </clipPath>
          <g clipPath={`url(#${id}s)`}>
            <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
            <path d="M0,0 L60,30 M60,0 L0,30" stroke="#ffffff" strokeWidth="6" />
            <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id}t)`} stroke="#c8102e" strokeWidth="4" />
            <path d="M30,0 v30 M0,15 h60" stroke="#ffffff" strokeWidth="10" />
            <path d="M30,0 v30 M0,15 h60" stroke="#c8102e" strokeWidth="6" />
          </g>
        </svg>
      )}
    </span>
  );
}

/** Five-pointed star, one point toward the hoist (as on the Tunisian flag). */
function star(cx: number, cy: number, outer: number, inner: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI + (i * Math.PI) / 5; // start pointing left
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(" ");
}
