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
    <form onSubmit={submit} className="bg-surface px-4 pb-4 pt-2">
      <div className="flex items-end gap-2.5">
        <div className="flex min-h-12 min-w-0 flex-1 items-end gap-1 rounded-[26px] bg-white p-1 ps-4 shadow-[0_3px_12px_rgb(15_50_60/0.10)] ring-1 ring-black/5 focus-within:ring-2 focus-within:ring-[#0f4c5c]/30">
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
            className="max-h-[120px] min-h-10 w-full resize-none overflow-hidden bg-transparent py-2.5 text-[14.5px] leading-5 text-ink placeholder:text-ink-muted focus:outline-none dz-pill-input"
          />
        )}
        {canTalk && (
          <Button
            variant={recording ? "danger" : "ghost"}
            size="icon"
            disabled={busy || phase === "transcribing"}
            onClick={() => (recording ? stopListening(true) : talk())}
            aria-label={recording ? t("stt.send") : t("stt.start")}
            title={recording ? t("stt.send") : t("stt.start")}
            aria-pressed={recording}
            className={cn("shrink-0 rounded-full text-[#0f2e3a]", recording && "dz-mic-live text-white")}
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
        </div>
        {!talking && (
          <Button
            type="submit"
            size="icon"
            disabled={!canSend}
            aria-label={t("chat.send")}
            className="h-12 w-12 shrink-0 rounded-full bg-[#0f4c5c] hover:bg-[#0b3c48] disabled:bg-[#0f4c5c]/45"
          >
            <SendIcon className="rtl:-scale-x-100" />
          </Button>
        )}
      </div>
      <p className="mt-1.5 flex min-h-0 justify-between px-2 text-[11px] text-ink-faint empty:hidden" aria-live="polite">
        {listenError && <span className="text-danger">{t(`stt.${listenError}`)}</span>}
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
    <div className="flex min-h-10 w-full items-center gap-2.5 rounded-full bg-[#eef6f8] px-3" role="status">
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
