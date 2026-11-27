"use client";

import Image from "next/image";
import { TypingDots } from "@/components/ui/Spinner";
import type { ChatMessage } from "@/lib/chat/types";
import { cn } from "@/lib/cn";
import ChatBlocks from "./ChatBlocks";

export default function MessageBubble({
  message,
  onSuggest,
  busy,
}: {
  message: ChatMessage;
  onSuggest: (text: string) => void;
  busy: boolean;
}) {
  if (message.role === "user") {
    return (
      <div className="dalila-in flex justify-end">
        <p
          dir="auto"
          className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg rounded-br-sm bg-brand-700 px-3.5 py-2 text-sm leading-relaxed text-white"
        >
          {message.text}
        </p>
      </div>
    );
  }

  const pending = message.status === "pending";
  const error = message.status === "error";

  return (
    <div className="dalila-in flex items-start gap-2">
      <span className="relative mt-0.5 h-7 w-7 shrink-0 overflow-hidden rounded-full border border-white/80 bg-white">
        <Image src="/dalila.png" alt="" fill loading="eager" sizes="28px" className="object-cover object-top" />
      </span>
      <div className="min-w-0 max-w-[90%] flex-1">
        <div
          className={cn(
            "rounded-lg rounded-tl-sm border px-3.5 py-2 text-sm leading-relaxed",
            error ? "border-danger/30 bg-danger-soft text-ink" : "border-white/80 bg-white/65 text-ink shadow-[0_1px_2px_rgb(14_58_92/0.06)]",
          )}
        >
          {pending ? (
            <span className="inline-flex items-center gap-2 py-1 text-ink-muted">
              <TypingDots /> <span className="text-xs">Dalila écrit…</span>
            </span>
          ) : (
            <p dir="auto" className="whitespace-pre-line break-words">
              {message.text}
              {message.status === "streaming" && <span className="ms-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-brand-500 align-middle" />}
            </p>
          )}
          {message.status === "done" && <ChatBlocks blocks={message.blocks} onSuggest={onSuggest} disabled={busy} />}
        </div>
        {message.demo && message.status === "done" && (
          <p className="mt-1 px-1 text-[11px] text-ink-faint">Réponse de démonstration · données locales AFI</p>
        )}
      </div>
    </div>
  );
}
