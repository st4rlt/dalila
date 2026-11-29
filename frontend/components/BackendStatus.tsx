"use client";

import { useCallback, useEffect, useState } from "react";
import { API_URL, USE_MOCK } from "@/lib/config";
import { pingBackend } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

type State = "checking" | "up" | "down";

/**
 * Data-mode indicator for the header. Demo and live are visibly different:
 *  - demo: copper outline "Démo · données locales" (no server is called for the data)
 *  - live: green dot "Données AFI en direct" when GET /health answers, amber "Serveur indisponible" otherwise.
 * Click to check the server again.
 */
export default function BackendStatus({ className }: { className?: string }) {
  const [state, setState] = useState<State>("checking");
  const { t } = useT();

  const check = useCallback(() => {
    if (USE_MOCK) return;
    setState("checking");
    pingBackend().then((ok) => setState(ok ? "up" : "down"));
  }, []);

  useEffect(() => {
    if (USE_MOCK) return;
    let alive = true;
    pingBackend().then((ok) => alive && setState(ok ? "up" : "down"));
    return () => {
      alive = false;
    };
  }, []);

  if (USE_MOCK) {
    return (
      <span
        title={t("status.demoTitle")}
        className={cn(
          "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-accent shadow-[0_2px_10px_rgb(15_50_60/0.10)]",
          className,
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
        {t("status.demo")}<span className="hidden md:inline">{t("status.localData")}</span>
      </span>
    );
  }

  const label = state === "checking" ? t("status.checking") : state === "up" ? t("status.up") : t("status.down");
  return (
    <button
      type="button"
      onClick={check}
      title={t("status.recheck", { url: API_URL })}
      className={cn(
        "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-[12.5px] font-semibold shadow-[0_2px_10px_rgb(15_50_60/0.10)]",
        state === "down" ? "bg-warning-soft text-warning" : "bg-white text-ink hover:bg-white/90",
        className,
      )}
    >
      <span
        className={cn(
          "h-2.5 w-2.5 shrink-0 rounded-full",
          state === "checking" ? "animate-pulse bg-ink-faint" : state === "up" ? "bg-success" : "bg-warning",
        )}
        aria-hidden
      />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
