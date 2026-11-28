"use client";

// FR · ع · EN switch. French by default; the choice is remembered in the browser.
// Also keeps <html lang dir> in step (Arabic = right to left).
import { useEffect } from "react";
import { LANGS, restoreLang, useLang, useT } from "@/lib/i18n";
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
  return (
    <div role="group" aria-label={t("header.language")} dir="ltr" className="inline-flex h-9 shrink-0 items-center rounded-md border border-line bg-surface p-0.5">
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          lang={l.code}
          title={l.name}
          aria-pressed={lang === l.code}
          onClick={() => setLang(l.code)}
          className={cn(
            "h-full min-w-8 rounded px-2 text-[12px] font-semibold transition-colors",
            lang === l.code ? "bg-brand-700 text-white" : "text-ink-muted hover:bg-canvas hover:text-ink",
            l.code === "ar" && "text-[14px]",
          )}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
