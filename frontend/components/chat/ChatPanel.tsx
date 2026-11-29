"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { useChat } from "@/lib/chat/useChat";
import { useMapStore } from "@/lib/store";
import { useSelectionLabel } from "@/lib/useZones";
import { contextQuestions, useSelectionFacts } from "@/lib/chat/context";
import { cn } from "@/lib/cn";
import { useAuth } from "@/lib/auth";
import { Icon, type IconName } from "@/components/ui/Icons";
import { useT } from "@/lib/i18n";
import { speak, stopSpeaking } from "@/lib/tts";
import { listen } from "@/lib/stt";
import ChatHistory from "./ChatHistory";
import Composer from "./Composer";
import MessageBubble from "./MessageBubble";

export default function ChatPanel({ onClose, floating }: { onClose?: () => void; floating?: boolean } = {}) {
  const { messages, send, reset, load, busy, origin } = useChat();
  const user = useAuth((s) => s.user);
  const historyOpen = useAuth((s) => s.historyOpen);
  const setHistoryOpen = useAuth((s) => s.setHistoryOpen);
  const endRef = useRef<HTMLDivElement>(null);
  const demo = origin === "demo";
  const { t } = useT();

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

  // Voice conversation: a question asked with the microphone is answered aloud (only that one,
  // never typed questions or answers reopened from the history). A new question stops her talking.
  const arriving = useRef(new Set<string>());
  const voiceTurn = useRef(false);
  const sendTyped = (text: string) => {
    voiceTurn.current = false;
    send(text);
  };
  const sendSpoken = (text: string) => {
    voiceTurn.current = true;
    send(text);
  };
  useEffect(() => {
    if (busy) stopSpeaking();
  }, [busy]);
  useEffect(() => {
    if (!last || last.role !== "assistant") return;
    if (last.status === "pending" || last.status === "streaming") arriving.current.add(last.id);
    else if (arriving.current.delete(last.id)) {
      const spoken = voiceTurn.current;
      voiceTurn.current = false;
      if (last.status === "done" && spoken && last.origin === "live" && last.logId) {
        speak(last.id, last.logId, last.text);
      }
    }
  }, [last]);

  // "Réessayer" resends the user question that preceded a failed answer.
  const retryFor = (i: number) => {
    const q = [...messages.slice(0, i)].reverse().find((m) => m.role === "user");
    return q ? () => send(q.text) : undefined;
  };

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-hidden bg-surface",
        floating ? "dz-float relative rounded-[24px] max-lg:rounded-none max-lg:border-0" : "rounded-lg border border-line",
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-3.5 px-5 pb-3 pt-4">
        <span className="relative shrink-0">
          <span className="relative block h-[62px] w-[62px] overflow-hidden rounded-full bg-[#eef4f8] ring-2 ring-white shadow-[0_4px_12px_rgb(15_50_60/0.18)]">
            <Image src="/dalila-head.png" alt="" fill loading="eager" sizes="62px" className="object-cover" />
          </span>
          <span className="absolute bottom-0.5 end-0.5 h-3.5 w-3.5 rounded-full bg-[#22c55e] ring-2 ring-white" title={t("chat.online")} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[22px] font-bold leading-tight text-[#0f2e3a]">
            Dalila
            {demo ? (
              <span
                title={t("status.demoTitle")}
                className="whitespace-nowrap rounded border border-accent/40 bg-accent-soft px-1.5 py-px text-[11px] font-medium text-accent"
              >
                {t("chat.demoBadge")}
              </span>
            ) : null}
          </h2>
          <p className="truncate text-[13.5px] text-ink-muted">{t("chat.subtitle")}</p>
        </div>
        {user && (
          <button
            type="button"
            onClick={() => setHistoryOpen(!historyOpen)}
            aria-pressed={historyOpen}
            title={t("chat.history")}
            aria-label={t("chat.history")}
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
              stopSpeaking();
              reset();
              setHistoryOpen(false);
            }}
            title={t("chat.new")}
            aria-label={t("chat.new")}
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
            aria-label={t("chat.minimize")}
            title={t("chat.minimize")}
            className="hidden h-8 w-8 shrink-0 place-items-center rounded-full text-ink hover:bg-subtle lg:grid"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
              <path d="M6 12h12" />
            </svg>
          </button>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("chat.closeChat")}
            title={t("common.close")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink hover:bg-subtle lg:h-8 lg:w-8"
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
          <Welcome
            onPick={sendTyped}
            onTalk={async () => {
              const said = await listen();
              if (said) sendSpoken(said);
            }}
            demo={demo}
          />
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
      <Composer onSend={sendTyped} onVoice={sendSpoken} busy={busy} />
    </div>
  );
}

function Welcome({ onPick, onTalk, demo }: { onPick: (s: string) => void; onTalk: () => void; demo: boolean }) {
  const user = useAuth((s) => s.user);
  const openDialog = useAuth((s) => s.openDialog);
  const setListOpen = useMapStore((s) => s.setListOpen);
  const { t } = useT();
  const actions: { icon: IconName; label: string; onClick: () => void }[] = [
    { icon: "compass", label: t("chat.actZones"), onClick: () => setListOpen(true) },
    { icon: "chart", label: t("chat.actCompare"), onClick: () => onPick(t("chat.qCompare")) },
    { icon: "file", label: t("chat.actProcedures"), onClick: () => onPick(t("chat.qProcedures")) },
    { icon: "send", label: t("chat.actTalk"), onClick: onTalk },
  ];
  return (
    <div className="flex min-h-full flex-col gap-5">
      {/* Greeting bubble */}
      <div className="flex items-start gap-3">
        <span className="relative mt-1 h-11 w-11 shrink-0 overflow-hidden rounded-full bg-[#eef4f8] ring-2 ring-white shadow-sm">
          <Image src="/dalila-head.png" alt="" fill sizes="44px" className="object-cover" />
        </span>
        <div className="rounded-[18px] rounded-ss-md bg-[#eef3f7] px-4 py-3 text-[15px] leading-snug text-[#0f2e3a]" dir="auto">
          <p className="font-semibold">{user ? t("chat.greetHiName", { name: user.name.split(" ")[0] }) : t("chat.greetHi")}</p>
          <p className="font-medium">{t("chat.howHelp")}</p>
        </div>
      </div>

      {/* Quick actions */}
      <div className="flex flex-col items-start gap-2.5 ps-14">
        {actions.map((a) => (
          <button
            key={a.label}
            type="button"
            onClick={a.onClick}
            className="inline-flex max-w-full items-center gap-3 rounded-full bg-white py-2 pe-5 ps-3 text-start text-[14px] font-medium text-[#0f2e3a] shadow-[0_3px_10px_rgb(15_50_60/0.10)] ring-1 ring-black/5 transition hover:-translate-y-px hover:shadow-[0_6px_16px_rgb(15_50_60/0.16)]"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#17598b]">
              <Icon name={a.icon} size={20} />
            </span>
            {a.label}
          </button>
        ))}
      </div>

      <div className="mt-auto space-y-3">
        {!user && !demo && (
          <button
            type="button"
            onClick={() => openDialog("login")}
            className="inline-flex items-center gap-2 rounded-full bg-[#eef4f8] px-3.5 py-2 text-[13px] font-medium text-[#0f4c5c] hover:bg-[#e2edf3]"
          >
            <Icon name="user" size={15} /> {t("auth.loginHint")}
          </button>
        )}
        <p className="text-[12px] leading-relaxed text-ink-muted">{demo ? t("chat.footDemo") : t("chat.footLive")}</p>
      </div>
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
  const { t, lang } = useT();
  if (!zone) return null;
  const questions = facts.state === "ready" ? contextQuestions(facts.facts, lang) : [];
  return (
    <div className="border-t border-line bg-canvas">
      <div className="flex items-center gap-2 px-4 pt-2 text-[12px] text-ink-muted">
        <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          {t("chat.onMap")} <span className="font-semibold text-ink">{zone}</span>
          {lot && <span className="font-semibold text-ink"> · {t("lot.name", { n: lot })}</span>}
        </span>
        <button type="button" onClick={clear} className="shrink-0 rounded px-1 text-ink-muted hover:text-ink" aria-label={t("chat.clearSel")}>
          ✕
        </button>
      </div>
      {questions.length > 0 && (
        <div className="dz-scroll flex gap-1.5 overflow-x-auto px-4 pb-2 pt-1.5" aria-label={t("chat.questionsAbout", { z: zone })}>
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
