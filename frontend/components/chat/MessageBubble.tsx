"use client";

import Image from "next/image";
import { Icon } from "@/components/ui/Icons";
import Spinner, { TypingDots } from "@/components/ui/Spinner";
import { TTS_AVAILABLE, speak, stopSpeaking, useSpeech } from "@/lib/tts";
import { errorText } from "@/lib/chat/useChat";
import { useT } from "@/lib/i18n";
import type { ChatMessage } from "@/lib/chat/types";
import type { ChatSource } from "@/lib/types";
import { cn } from "@/lib/cn";
import ChatBlocks from "./ChatBlocks";
import RichAnswer from "./RichAnswer";

export default function MessageBubble({
  message,
  onSuggest,
  onRetry,
  busy,
}: {
  message: ChatMessage;
  onSuggest: (text: string) => void;
  onRetry?: () => void;
  busy: boolean;
}) {
  const { t } = useT();
  if (message.role === "user") {
    return (
      <div className="dalila-in flex justify-end">
        <p dir="auto" className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg rounded-ee-xs bg-brand-700 px-3.5 py-2 text-[14px] leading-relaxed text-white">
          {message.text}
        </p>
      </div>
    );
  }

  const { status, origin } = message;
  const pending = status === "pending";
  const streaming = status === "streaming";
  const done = status === "done";
  const live = origin === "live";

  return (
    <div className="dalila-in flex items-start gap-2.5">
      <span className="relative mt-0.5 h-7 w-7 shrink-0 overflow-hidden rounded-full border border-line bg-surface">
        <Image src="/dalila.png" alt="" fill loading="eager" sizes="28px" className="object-cover object-top" />
      </span>
      <div className="min-w-0 flex-1">
        {pending ? (
          <p className="inline-flex items-center gap-2 py-1.5 text-[13px] text-ink-muted" aria-live="polite">
            <TypingDots /> {live ? t("chat.thinkingLive") : t("chat.thinking")}
          </p>
        ) : (
          <div className="text-[14px] leading-relaxed text-ink">
            {live ? (
              <RichAnswer text={message.text} tags={done ? message.tags : undefined} streaming={streaming} onChoice={onSuggest} busy={busy} />
            ) : (
              message.text && (
                <p dir="auto" className="whitespace-pre-line break-words">
                  {message.text}
                  {streaming && <span className="ms-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-brand-500 align-middle" />}
                </p>
              )
            )}
            {done && <ChatBlocks blocks={message.blocks} onSuggest={onSuggest} disabled={busy} />}
          </div>
        )}

        {status === "error" && message.error && (
          <div role="alert" className={cn("mt-2 rounded-md border px-3 py-2 text-[13px]", "border-danger/25 bg-danger-soft text-ink")}>
            {errorText(message.error)}
            {onRetry && (
              <button type="button" onClick={onRetry} disabled={busy} className="ms-2 font-semibold text-brand-700 underline underline-offset-2 disabled:opacity-50">
                {t("common.retry")}
              </button>
            )}
          </div>
        )}

        {done && live && <Sources sources={message.sources ?? []} />}
        {done && live && message.logId && TTS_AVAILABLE && <SpeakButton id={message.id} logId={message.logId} text={message.text} />}
        {done && origin === "demo" && (
          <p className="mt-2 text-[11px] text-ink-muted">{t("chat.demoAnswer")}</p>
        )}
      </div>
    </div>
  );
}

/** Dalila reads this answer aloud (Gemini voice, Tunisian when the answer is in Tunisian). */
function SpeakButton({ id, logId, text }: { id: string; logId: number; text: string }) {
  const { t } = useT();
  const playing = useSpeech((s) => s.playingId === id);
  const loading = useSpeech((s) => s.loadingId === id);
  const failed = useSpeech((s) => s.failedId === id);
  const label = failed ? t("tts.error") : loading ? t("tts.loading") : playing ? t("tts.stop") : t("tts.listen");
  return (
    <button
      type="button"
      onClick={() => (playing ? stopSpeaking() : speak(id, logId, text))}
      aria-pressed={playing}
      title={label}
      className={cn(
        "mt-2 inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[12px] font-medium transition-colors",
        playing ? "border-brand-500 bg-brand-50 text-brand-800" : "border-line text-ink-muted hover:border-brand-500 hover:text-brand-700",
        failed && "border-danger/30 text-danger",
      )}
    >
      {loading ? <Spinner size="sm" /> : <Icon name={failed ? "speakerOff" : playing ? "stop" : "speaker"} size={15} />}
      <span>{label}</span>
    </button>
  );
}

const isHttpUrl = (u?: string | null) => {
  if (!u) return false;
  try {
    const p = new URL(u);
    return p.protocol === "http:" || p.protocol === "https:";
  } catch {
    return false;
  }
};

/** #49: where the answer comes from. An empty list is said plainly, never hidden. */
function Sources({ sources }: { sources: ChatSource[] }) {
  const { t } = useT();
  if (!sources.length) {
    return (
      <p className="mt-2.5 flex items-center gap-1.5 text-[12px] text-ink-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-ink-faint" aria-hidden />
        {t("chat.noSource")}
      </p>
    );
  }
  return (
    <div className="mt-2.5 border-s-2 border-brand-200 ps-3">
      <p className="dz-eyebrow">{sources.length > 1 ? t("chat.sources") : t("chat.source")}</p>
      <ul className="mt-1 space-y-0.5">
        {sources.map((s, i) => (
          <li key={i} className="text-[12px] leading-snug text-ink-muted">
            {isHttpUrl(s.url) ? (
              <a href={s.url!} target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline underline-offset-2">
                <span dir="auto">{s.title}</span> ↗
              </a>
            ) : (
              <span className="font-medium text-ink">{s.title}</span>
            )}
            {s.ref && <span> · {s.ref}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
