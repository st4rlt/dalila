"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { useChat } from "@/lib/chat/useChat";
import { useMapStore } from "@/lib/store";
import { useSelectionLabel } from "@/lib/useZones";
import { contextQuestions, useSelectionFacts } from "@/lib/chat/context";
import { cn } from "@/lib/cn";
import { useAuth } from "@/lib/auth";
import { Icon } from "@/components/ui/Icons";
import ChatHistory from "./ChatHistory";
import Composer from "./Composer";
import MessageBubble from "./MessageBubble";

export default function ChatPanel({ onClose, floating }: { onClose?: () => void; floating?: boolean } = {}) {
  const { messages, send, reset, load, busy, suggestions, origin } = useChat();
  const user = useAuth((s) => s.user);
  const historyOpen = useAuth((s) => s.historyOpen);
  const setHistoryOpen = useAuth((s) => s.setHistoryOpen);
  const endRef = useRef<HTMLDivElement>(null);
  const demo = origin === "demo";

  // A question asked from outside the chat (Dalila's card, zone panel): send it once, when free.
  const pendingQuestion = useMapStore((s) => s.pendingQuestion);
  const takeQuestion = useMapStore((s) => s.takeQuestion);
  useEffect(() => {
    if (!pendingQuestion || busy) return;
    takeQuestion(pendingQuestion.id);
    send(pendingQuestion.text);
  }, [pendingQuestion, busy, send, takeQuestion]);

  // Keep the latest message in view (also while text streams in)
  const last = messages[messages.length - 1];
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, last?.text, last?.status]);

  // "Réessayer" resends the user question that preceded a failed answer.
  const retryFor = (i: number) => {
    const q = [...messages.slice(0, i)].reverse().find((m) => m.role === "user");
    return q ? () => send(q.text) : undefined;
  };

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-hidden bg-surface",
        floating ? "relative rounded-xl border border-line shadow-[var(--shadow-pop)] max-lg:rounded-none max-lg:border-0" : "rounded-lg border border-line",
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-line bg-canvas">
          <Image src="/dalila.png" alt="" fill loading="eager" sizes="40px" className="object-cover object-top" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            Dalila
            {demo ? (
              <span
                title="Réponses préparées à partir des données locales de l'AFI. Aucune IA n'est utilisée en mode démonstration."
                className="whitespace-nowrap rounded border border-accent/40 bg-accent-soft px-1.5 py-px text-[11px] font-medium text-accent"
              >
                Démo
              </span>
            ) : null}
          </h2>
          <p className="truncate text-[12px] text-ink-muted">Assistante foncière de l&apos;AFI</p>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => setHistoryOpen(!historyOpen)}
            aria-pressed={historyOpen}
            title="Mes conversations"
            aria-label="Mes conversations"
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium hover:bg-subtle hover:text-ink",
              historyOpen ? "bg-subtle text-ink" : "text-ink-muted",
            )}
          >
            <Icon name="history" size={17} />
          </button>
        )}
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              reset();
              setHistoryOpen(false);
            }}
            title="Nouvelle conversation"
            aria-label="Nouvelle conversation"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium text-ink-muted hover:bg-subtle hover:text-ink"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" />
            </svg>

          </button>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la discussion"
            title="Fermer"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-subtle hover:text-ink lg:h-8 lg:w-8"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="dz-scroll min-h-0 flex-1 overflow-y-auto px-4 py-5" aria-live="polite">
        {user && historyOpen ? (
          <ChatHistory
            onOpen={(saved, id) => {
              load(saved, id);
              setHistoryOpen(false);
            }}
            onNew={() => {
              reset();
              setHistoryOpen(false);
            }}
          />
        ) : messages.length === 0 ? (
          <Welcome suggestions={suggestions} onPick={send} demo={demo} />
        ) : (
          <div className="space-y-5">
            {messages.map((m, i) => (
              <MessageBubble key={m.id} message={m} onSuggest={send} onRetry={m.status === "error" ? retryFor(i) : undefined} busy={busy} />
            ))}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <SelectionContext onAsk={send} busy={busy} />
      <Composer onSend={send} busy={busy} />
    </div>
  );
}

function Welcome({ suggestions, onPick, demo }: { suggestions: string[]; onPick: (s: string) => void; demo: boolean }) {
  const { zone } = useSelectionLabel();
  const user = useAuth((s) => s.user);
  const openDialog = useAuth((s) => s.openDialog);
  return (
    <div className="flex min-h-full flex-col justify-center gap-5">
      <div className="flex items-end gap-3">
        <Image src="/dalila.png" alt="Dalila" loading="eager" width={72} height={96} className="h-24 w-auto" />
        <div className="pb-1">
          <p className="text-[17px] font-semibold leading-snug text-ink" dir="auto">
            {user ? `Bonjour ${user.name}, je suis Dalila.` : "Bonjour, je suis Dalila."}
          </p>
          <p className="mt-1 text-[14px] leading-relaxed text-ink-muted">
            Je vous aide à trouver un terrain industriel de l&apos;AFI : zones, lots disponibles, prix et démarches.
          </p>
        </div>
      </div>

      <ol className="space-y-1.5 border-l-2 border-line pl-3 text-[13px] text-ink-muted">
        <li>
          <span className="font-medium text-ink">1.</span> Choisissez une zone sur la carte ou dans la liste.
        </li>
        <li>
          <span className="font-medium text-ink">2.</span> Explorez ses lots et leur disponibilité.
        </li>
        <li>
          <span className="font-medium text-ink">3.</span> Posez-moi vos questions{zone ? ` sur ${zone}` : ""}.
        </li>
      </ol>

      {suggestions.length > 0 && (
        <div>
          <p className="dz-eyebrow">Pour commencer</p>
          <div className="mt-2 flex flex-col items-start gap-1.5">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onPick(s)}
                className="max-w-full rounded-md border border-line bg-surface px-3 py-1.5 text-left text-[13px] font-medium text-brand-700 transition-colors hover:border-brand-500 hover:bg-brand-50"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {!user && !demo && (
        <button
          type="button"
          onClick={() => openDialog("login")}
          className="inline-flex items-center gap-2 self-start rounded-md bg-brand-50 px-3 py-2 text-[13px] font-medium text-brand-800 hover:bg-brand-100"
        >
          <Icon name="user" size={15} /> Connectez-vous pour retrouver vos conversations
        </button>
      )}

      <p className="text-[12px] leading-relaxed text-ink-muted">
        {demo
          ? "Mode démonstration : réponses préparées à partir des données locales de l'AFI, sans intelligence artificielle."
          : "Mes réponses s'appuient sur la base de l'AFI. Les sources sont indiquées sous chaque réponse ; confirmez toujours auprès de l'AFI avant de décider."}
      </p>
    </div>
  );
}

/**
 * What is selected on the map, so the user knows what "ce lot" / "cette zone" refers to,
 * and Dalila's questions about that place (same as her card next to the bubble).
 */
function SelectionContext({ onAsk, busy }: { onAsk: (q: string) => void; busy: boolean }) {
  const { zone, lot } = useSelectionLabel();
  const facts = useSelectionFacts();
  const clear = useMapStore((s) => s.clear);
  if (!zone) return null;
  const questions = facts.state === "ready" ? contextQuestions(facts.facts) : [];
  return (
    <div className="border-t border-line bg-canvas">
      <div className="flex items-center gap-2 px-4 pt-2 text-[12px] text-ink-muted">
        <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          Sur la carte : <span className="font-semibold text-ink">{zone}</span>
          {lot && <span className="font-semibold text-ink"> · Lot {lot}</span>}
        </span>
        <button type="button" onClick={clear} className="shrink-0 rounded px-1 text-ink-muted hover:text-ink" aria-label="Effacer la sélection">
          ✕
        </button>
      </div>
      {questions.length > 0 && (
        <div className="dz-scroll flex gap-1.5 overflow-x-auto px-4 pb-2 pt-1.5" aria-label={`Questions sur ${zone}`}>
          {questions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busy}
              onClick={() => onAsk(q)}
              className="shrink-0 whitespace-nowrap rounded-md border border-line bg-surface px-2.5 py-1 text-[12px] font-medium text-brand-700 transition-colors hover:border-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
