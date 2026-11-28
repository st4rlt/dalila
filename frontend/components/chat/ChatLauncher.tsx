"use client";

// Floating Dalila bubble (her head) in the bottom-right corner. A click pops the chat out:
// a floating window on desktop, full screen on phone. The chat stays mounted while closed,
// so the conversation is kept.
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useMapStore } from "@/lib/store";
import ChatPanel from "./ChatPanel";
import DalilaReaction, { useDalilaReaction } from "./DalilaReaction";

const GREETING_KEY = "dalila.greeting.dismissed";

export default function ChatLauncher() {
  const open = useMapStore((s) => s.panel === "chat");
  const setPanel = useMapStore((s) => s.setPanel);
  const [greeting, setGreeting] = useState(false);
  const reaction = useDalilaReaction();
  const windowRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);

  // A small "Une question ?" hint next to the bubble, once per browser session.
  useEffect(() => {
    let dismissed = false;
    try {
      dismissed = sessionStorage.getItem(GREETING_KEY) === "1";
    } catch {
      /* storage unavailable: show it */
    }
    if (dismissed) return;
    const t = setTimeout(() => setGreeting(true), 1200);
    return () => clearTimeout(t);
  }, []);

  const dismissGreeting = () => {
    setGreeting(false);
    try {
      sessionStorage.setItem(GREETING_KEY, "1");
    } catch {
      /* ignore */
    }
  };

  // Focus moves into the window when it opens, back to the bubble when it closes.
  // On touch screens the text field is not focused: the keyboard would cover the chat.
  useEffect(() => {
    if (open && !wasOpen.current) {
      if (window.matchMedia("(pointer: fine)").matches) {
        windowRef.current?.querySelector<HTMLTextAreaElement>("textarea")?.focus({ preventScroll: true });
      }
    } else if (!open && wasOpen.current) {
      bubbleRef.current?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  // Phone/tablet (full-screen chat): the phone's Back button closes the chat instead of
  // leaving the app. Opening adds a history entry; Back removes it and closes the window.
  useEffect(() => {
    if (!open || window.matchMedia("(min-width: 1024px)").matches) return;
    history.pushState({ dalilaChat: true }, "");
    const onPop = () => setPanel("map");
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // Closed with the ✕ (not with Back): remove the entry we added.
      if ((history.state as { dalilaChat?: boolean } | null)?.dalilaChat) history.back();
    };
  }, [open, setPanel]);

  // Escape closes the window
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPanel("map");
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setPanel]);

  const toggle = () => {
    dismissGreeting();
    setPanel(open ? "map" : "chat");
  };

  return (
    <>
      {/* Chat window */}
      <div
        ref={windowRef}
        role="dialog"
        aria-label="Discuter avec Dalila"
        aria-hidden={!open}
        className={cn(
          "dz-chat-window fixed z-[1500] flex flex-col",
          // phone/tablet: full screen; desktop: floating window above the bubble
          "inset-0 lg:inset-auto lg:bottom-[104px] lg:right-6 lg:h-[min(660px,calc(100dvh-196px))] lg:w-[400px]",
          open ? "dz-chat-open" : "dz-chat-closed",
        )}
      >
        <ChatPanel onClose={() => setPanel("map")} floating />
      </div>

      {/* Greeting hint */}
      {greeting && !open && !reaction.visible && (
        <div className="dz-greeting fixed bottom-[42px] max-lg:hidden right-[100px] z-[1500] flex items-center gap-2 dz-glass-light rounded-lg rounded-br-xs py-2 pl-3.5 pr-2 text-sm">
          <button type="button" onClick={toggle} className="text-left text-ink">
            <span className="font-bold text-brand-700">Une question ?</span>
            <span className="text-ink-muted"> Demandez à Dalila</span>
          </button>
          <button
            type="button"
            onClick={dismissGreeting}
            aria-label="Masquer"
            className="grid h-6 w-6 place-items-center rounded-md text-xs text-ink-faint hover:bg-white/60 hover:text-ink"
          >
            ✕
          </button>
        </div>
      )}

      {/* Dalila reacts to the zone or lot selected on the map */}
      <DalilaReaction reaction={reaction} />

      {/* Bubble: Dalila's head */}
      <button
        ref={bubbleRef}
        data-tour="dalila"
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={open ? "Fermer la discussion avec Dalila" : "Ouvrir la discussion avec Dalila"}
        title={open ? "Fermer" : "Demander à Dalila"}
        className={cn(
          // Glass rim around a solid (opaque) head
          "dz-bubble dz-glass-light fixed bottom-6 right-6 z-[1600] h-[72px] w-[72px] rounded-full p-[6px]",
          reaction.visible && "dz-bubble-notice",
          open && "max-lg:hidden", // on phone the window is full screen and has its own close button
        )}
      >
        <span className="relative block h-full w-full overflow-hidden rounded-full bg-white shadow-[0_2px_8px_rgb(14_58_92/0.3)] ring-1 ring-brand-700/40">
          <Image
            src="/dalila-head.png"
            alt=""
            fill
            sizes="60px"
            className={cn("object-cover transition-transform duration-300", open && "scale-90 opacity-0")}
          />
          {/* Close icon replaces the face while the window is open */}
          <span
            className={cn(
              "absolute inset-0 grid place-items-center bg-brand-700 text-white transition-opacity duration-300",
              open ? "opacity-100" : "opacity-0",
            )}
            aria-hidden
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </span>
        </span>
      </button>
    </>
  );
}
