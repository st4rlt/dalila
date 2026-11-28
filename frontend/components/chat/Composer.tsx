"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import Button from "@/components/ui/Button";
import { Icon, SendIcon } from "@/components/ui/Icons";
import Spinner from "@/components/ui/Spinner";
import { MAX_MESSAGE_CHARS } from "@/lib/config";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { listen, stopListening, sttSupported, useListen } from "@/lib/stt";

const noSubscribe = () => () => {};

/**
 * Message input. Enter sends, Shift+Enter adds a line. Grows up to ~5 lines.
 * The microphone records a spoken question; it is sent as soon as it is written down (`onVoice`).
 */
export default function Composer({
  onSend,
  onVoice,
  busy,
}: {
  onSend: (text: string) => void;
  onVoice?: (text: string) => void;
  busy: boolean;
}) {
  const [value, setValue] = useState("");
  const { t } = useT();
  const ref = useRef<HTMLTextAreaElement>(null);
  const canSend = value.trim().length > 0 && !busy;
  const canTalk = useSyncExternalStore(noSubscribe, sttSupported, () => false) && !!onVoice;
  const phase = useListen((s) => s.phase);
  const listenError = useListen((s) => s.error);
  const talking = phase !== "idle";
  const recording = phase === "recording";

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    el.style.overflowY = el.scrollHeight > 120 ? "auto" : "hidden";
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;
    onSend(value);
    setValue("");
    requestAnimationFrame(() => {
      if (ref.current) ref.current.style.height = "auto";
    });
  };

  const talk = async () => {
    const said = await listen();
    if (said && onVoice) onVoice(said);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form onSubmit={submit} className="border-t border-line bg-surface p-3">
      <div className="flex items-end gap-2">
        {talking ? (
          <ListeningBar />
        ) : (
          <textarea
            ref={ref}
            dir="auto"
            rows={1}
            value={value}
            maxLength={MAX_MESSAGE_CHARS}
            onChange={(e) => {
              setValue(e.target.value);
              resize();
            }}
            onKeyDown={onKeyDown}
            placeholder={t("chat.placeholder")}
            aria-label={t("chat.inputLabel")}
            className="max-h-[120px] min-h-10 w-full resize-none overflow-hidden rounded-md border border-line bg-canvas px-3 py-2.5 text-[14px] leading-5 text-ink placeholder:text-ink-faint focus:border-brand-600 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-600/20"
          />
        )}
        {canTalk && (
          <Button
            variant={recording ? "danger" : "secondary"}
            size="icon"
            disabled={busy || phase === "transcribing"}
            onClick={() => (recording ? stopListening(true) : talk())}
            aria-label={recording ? t("stt.send") : t("stt.start")}
            title={recording ? t("stt.send") : t("stt.start")}
            aria-pressed={recording}
            className={cn("shrink-0", recording && "dz-mic-live")}
          >
            {phase === "transcribing" ? (
              <Spinner size="sm" />
            ) : recording ? (
              <SendIcon className="rtl:-scale-x-100" />
            ) : (
              <Icon name="mic" size={19} />
            )}
          </Button>
        )}
        {!talking && (
          <Button type="submit" size="icon" disabled={!canSend} aria-label={t("chat.send")} className="shrink-0">
            <SendIcon className="rtl:-scale-x-100" />
          </Button>
        )}
      </div>
      <p className="mt-1.5 flex justify-between px-0.5 text-[11px] text-ink-faint" aria-live="polite">
        {listenError ? <span className="text-danger">{t(`stt.${listenError}`)}</span> : <span>{t("chat.enterHint")}</span>}
        {value.length > MAX_MESSAGE_CHARS - 100 && (
          <span>
            {value.length}/{MAX_MESSAGE_CHARS}
          </span>
        )}
      </p>
    </form>
  );
}

/** Shown instead of the text field while the visitor talks: live level, time, cancel. */
function ListeningBar() {
  const { t } = useT();
  const phase = useListen((s) => s.phase);
  const level = useListen((s) => s.level);
  const seconds = useListen((s) => s.seconds);
  const recording = phase === "recording";
  return (
    <div className="flex min-h-10 w-full items-center gap-2.5 rounded-md border border-brand-500 bg-brand-50 px-3" role="status">
      <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", recording ? "dz-rec-dot bg-danger" : "bg-brand-500")} aria-hidden />
      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-brand-800">
        {recording ? t("stt.listening") : t("stt.transcribing")}
      </span>
      {recording && (
        <>
          <span className="flex h-5 items-center gap-[3px]" aria-hidden>
            {[0.6, 1, 0.75, 0.9, 0.5].map((k, i) => (
              <span
                key={i}
                className="w-[3px] rounded-full bg-brand-600 transition-[height] duration-75"
                style={{ height: `${4 + Math.round(level * k * 16)}px` }}
              />
            ))}
          </span>
          <span className="w-8 text-end text-[12px] tabular-nums text-ink-muted">0:{String(seconds).padStart(2, "0")}</span>
          <button
            type="button"
            onClick={() => stopListening(false)}
            aria-label={t("stt.cancel")}
            title={t("stt.cancel")}
            className="grid h-7 w-7 place-items-center rounded-md text-ink-muted hover:bg-white/70 hover:text-ink"
          >
            <Icon name="x" size={15} />
          </button>
        </>
      )}
    </div>
  );
}
