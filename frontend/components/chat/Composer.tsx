"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Button from "@/components/ui/Button";
import { SendIcon } from "@/components/ui/Icons";
import { MAX_MESSAGE_CHARS } from "@/lib/config";

/** Message input. Enter sends, Shift+Enter adds a line. Grows up to ~5 lines. */
export default function Composer({ onSend, busy }: { onSend: (text: string) => void; busy: boolean }) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const canSend = value.trim().length > 0 && !busy;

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

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form onSubmit={submit} className="border-t border-line bg-surface p-3">
      <div className="flex items-end gap-2">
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
          placeholder="Écrivez votre question…"
          aria-label="Votre question"
          className="max-h-[120px] min-h-10 w-full resize-none overflow-hidden rounded-md border border-line bg-canvas px-3 py-2.5 text-[14px] leading-5 text-ink placeholder:text-ink-faint focus:border-brand-600 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-600/20"
        />
        <Button type="submit" size="icon" disabled={!canSend} aria-label="Envoyer" className="shrink-0">
          <SendIcon />
        </Button>
      </div>
      <p className="mt-1.5 flex justify-between px-0.5 text-[11px] text-ink-faint">
        <span>Entrée pour envoyer · Maj + Entrée pour aller à la ligne</span>
        {value.length > MAX_MESSAGE_CHARS - 100 && (
          <span>
            {value.length}/{MAX_MESSAGE_CHARS}
          </span>
        )}
      </p>
    </form>
  );
}
