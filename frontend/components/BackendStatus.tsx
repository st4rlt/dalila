"use client";

import { useCallback, useEffect, useState } from "react";
import { API_URL, USE_MOCK } from "@/lib/config";
import { pingBackend } from "@/lib/api";
import { cn } from "@/lib/cn";

type State = "checking" | "up" | "down";

/**
 * Data-mode indicator for the header. Demo and live are visibly different:
 *  - demo: copper outline "Démo · données locales" (no server is called for the data)
 *  - live: green dot "Données AFI en direct" when GET /health answers, amber "Serveur indisponible" otherwise.
 * Click to check the server again.
 */
export default function BackendStatus({ className }: { className?: string }) {
  const [state, setState] = useState<State>("checking");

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
        title="Mode démonstration : zones et lots extraits de la base AFI (afi.sql), servis localement et non mis à jour. Les réponses de Dalila sont préparées, sans intelligence artificielle."
        className={cn(
          "inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-md border border-accent/50 bg-accent-soft px-2.5 text-[12px] font-medium text-accent",
          className,
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />
        Démo<span className="hidden md:inline"> · données locales</span>
      </span>
    );
  }

  const label = state === "checking" ? "Connexion…" : state === "up" ? "Données AFI en direct" : "Serveur indisponible";
  return (
    <button
      type="button"
      onClick={check}
      title={`Serveur : ${API_URL} · cliquer pour revérifier`}
      className={cn(
        "inline-flex h-8 items-center gap-2 whitespace-nowrap rounded-md border px-2.5 text-[12px] font-medium",
        state === "down" ? "border-warning/40 bg-warning-soft text-warning" : "border-line bg-surface text-ink-muted hover:bg-canvas",
        className,
      )}
    >
      <span
        className={cn(
          "h-2 w-2 shrink-0 rounded-full",
          state === "checking" ? "animate-pulse bg-ink-faint" : state === "up" ? "bg-success" : "bg-warning",
        )}
        aria-hidden
      />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
