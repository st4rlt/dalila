"use client";

import { useCallback, useEffect, useState } from "react";
import { API_URL, USE_MOCK } from "@/lib/config";
import { pingBackend } from "@/lib/api";
import { cn } from "@/lib/cn";

type State = "checking" | "up" | "down";

/**
 * Compact backend status pill for the header.
 * Shows whether the API answers and whether mock mode is on. Click to re-check.
 */
export default function BackendStatus({ className }: { className?: string }) {
  const [state, setState] = useState<State>("checking");

  const check = useCallback(() => {
    setState("checking");
    pingBackend().then((ok) => setState(ok ? "up" : "down"));
  }, []);

  useEffect(() => {
    let alive = true;
    pingBackend().then((ok) => alive && setState(ok ? "up" : "down"));
    return () => {
      alive = false;
    };
  }, []);

  const label = state === "checking" ? "Vérification…" : state === "up" ? "Serveur connecté" : "Serveur hors ligne";
  const dot = state === "checking" ? "bg-ink-faint" : state === "up" ? "bg-success" : "bg-warning";

  return (
    <button
      type="button"
      onClick={check}
      title={`API : ${API_URL} · Mode : ${USE_MOCK ? "mock (données locales)" : "backend réel"} · cliquer pour revérifier`}
      className={cn(
        "inline-flex h-8 items-center gap-2 rounded-full border border-line bg-surface px-3 text-xs text-ink-muted",
        "hover:bg-canvas",
        className,
      )}
    >
      <span className={cn("h-2 w-2 shrink-0 rounded-full", dot, state === "checking" && "animate-pulse")} />
      <span className="hidden sm:inline">{label}</span>
      {USE_MOCK && (
        <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
          Mock
        </span>
      )}
    </button>
  );
}
