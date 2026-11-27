"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import Button from "@/components/ui/Button";
import { RefreshIcon } from "@/components/ui/Icons";
import { useChat } from "@/lib/chat/useChat";
import { useMapStore } from "@/lib/store";
import { useSelectionLabel } from "@/lib/useZones";
import { cn } from "@/lib/cn";
import { SuggestionChips } from "./ChatBlocks";
import Composer from "./Composer";
import MessageBubble from "./MessageBubble";

export default function ChatPanel({ onClose, floating }: { onClose?: () => void; floating?: boolean } = {}) {
  const { messages, send, reset, busy, suggestions, demo } = useChat();
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the latest message in view (also while text streams in)
  const last = messages[messages.length - 1];
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, last?.text, last?.status]);

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-hidden",
        // Pop-out window: light "liquid glass" (the map shows through, blurred)
        floating
          ? "dz-glass-light relative rounded-xl max-lg:rounded-none max-lg:border-0"
          : "rounded-lg border border-line bg-surface shadow-[var(--shadow-panel)]",
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-white/60 px-4 py-3">
        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-white/80 bg-white">
          <Image src="/dalila.png" alt="" fill loading="eager" sizes="40px" className="object-cover object-top" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            Dalila
            {demo && (
              <span
                title="Réponses préparées à partir des données locales de l'AFI. Aucune IA n'est utilisée en mode démonstration."
                className="whitespace-nowrap rounded bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent"
              >
                Mode démo
              </span>
            )}
          </h2>
          <p className="truncate text-xs text-ink-muted">Zones, lots, prix et procédures</p>
        </div>
        {messages.length > 0 && (
          <Button size="sm" variant="ghost" onClick={reset} title="Effacer la conversation" className="shrink-0">
            <RefreshIcon width={16} height={16} />
            <span className={cn("hidden", !floating && "sm:inline")}>Nouvelle conversation</span>
          </Button>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la discussion"
            title="Fermer"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-white/60 text-ink hover:bg-white/80 lg:h-8 lg:w-8 lg:bg-transparent lg:text-ink-muted lg:hover:bg-white/60 lg:hover:text-ink"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4" aria-live="polite">
        {messages.length === 0 ? (
          <Welcome suggestions={suggestions} onPick={send} demo={demo} />
        ) : (
          <div className="space-y-4">
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} onSuggest={send} busy={busy} />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <SelectionContext />
      <Composer onSend={send} busy={busy} />
    </div>
  );
}

function Welcome({ suggestions, onPick, demo }: { suggestions: string[]; onPick: (s: string) => void; demo: boolean }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 text-center">
      <Image src="/dalila.png" alt="Dalila" loading="eager" width={96} height={128} className="h-28 w-auto" />
      <div>
        <p className="text-base font-semibold text-ink">Bonjour, je suis Dalila</p>
        <p className="mx-auto mt-1 max-w-xs text-sm text-ink-muted">
          L&apos;assistante de l&apos;Agence Foncière Industrielle. Posez-moi une question sur les zones industrielles et
          leurs lots, ou choisissez une suggestion.
        </p>
      </div>
      {suggestions.length > 0 && (
        <div className="flex max-w-sm justify-center">
          <SuggestionChips items={suggestions} onPick={onPick} disabled={false} />
        </div>
      )}
      {demo && (
        <p className="max-w-xs text-[11px] text-ink-faint">
          Mode démonstration : réponses préparées à partir des données locales de l&apos;AFI, sans intelligence
          artificielle.
        </p>
      )}
    </div>
  );
}

/** Shows what is selected on the map, so the user knows what "ce lot" / "cette zone" refers to. */
function SelectionContext() {
  const { zone, lot } = useSelectionLabel();
  const clear = useMapStore((s) => s.clear);
  if (!zone) return null;
  return (
    <div className="flex items-center gap-2 border-t border-white/60 bg-white/35 px-3 py-1.5 text-xs text-ink-muted">
      <span className="h-2 w-2 shrink-0 rounded-full bg-accent" />
      <span className="min-w-0 flex-1 truncate">
        Sur la carte : <span className="font-semibold text-brand-700">{zone}</span>
        {lot && (
          <>
            {" · "}
            <span className="font-semibold text-brand-700">Lot {lot}</span>
          </>
        )}
      </span>
      <button type="button" onClick={clear} className="shrink-0 rounded px-1 text-ink-faint hover:text-ink" aria-label="Effacer la sélection">
        ✕
      </button>
    </div>
  );
}
