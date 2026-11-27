"use client";

// Conversation state for the chat UI. Talks only to `chatService` (mock today, POST /chat later).
import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_HISTORY, MAX_MESSAGE_CHARS } from "@/lib/config";
import { useMapStore } from "@/lib/store";
import type { ChatTurn } from "@/lib/types";
import { chatService } from "./service";
import type { ChatMessage } from "./types";

let counter = 0;
const newId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

const ERROR_TEXT: Record<string, string> = {
  backend_not_connected:
    "Le serveur de Dalila n'est pas encore connecté. Réessayez plus tard, ou utilisez le mode démonstration.",
  network: "La connexion a été interrompue. Vérifiez votre réseau puis réessayez.",
  unknown: "Désolée, je n'ai pas pu répondre. Veuillez réessayer.",
};

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const busy = messages.some((m) => m.status === "pending" || m.status === "streaming");

  useEffect(() => {
    let alive = true;
    chatService
      .suggestions()
      .then((s) => alive && setSuggestions(s))
      .catch(() => {});
    return () => {
      alive = false;
      abortRef.current?.abort();
    };
  }, []);

  const patch = useCallback((id: string, update: (m: ChatMessage) => ChatMessage) => {
    setMessages((list) => list.map((m) => (m.id === id ? update(m) : m)));
  }, []);

  const send = useCallback(
    (raw: string) => {
      const message = raw.trim().slice(0, MAX_MESSAGE_CHARS);
      if (!message || busy) return;

      const { selectedZoneId, selectedLotId } = useMapStore.getState();
      const history: ChatTurn[] = messages
        .filter((m) => m.status === "done" && m.text)
        .slice(-MAX_HISTORY)
        .map((m) => ({ role: m.role, content: m.text }));

      const userMsg: ChatMessage = { id: newId(), role: "user", text: message, blocks: [], status: "done", demo: false };
      const botId = newId();
      const botMsg: ChatMessage = { id: botId, role: "assistant", text: "", blocks: [], status: "pending", demo: chatService.demo };
      setMessages((list) => [...list, userMsg, botMsg]);

      const ctrl = new AbortController();
      abortRef.current = ctrl;
      chatService.send(
        { message, history, context: { zoneId: selectedZoneId, lotId: selectedLotId } },
        {
          onToken: (chunk) => patch(botId, (m) => ({ ...m, text: m.text + chunk, status: "streaming" })),
          onDone: (a) => patch(botId, (m) => ({ ...m, text: a.text, blocks: a.blocks, status: "done" })),
          onError: (code) =>
            patch(botId, (m) => ({ ...m, text: ERROR_TEXT[code] ?? ERROR_TEXT.unknown, status: "error", demo: false })),
        },
        ctrl.signal,
      );
    },
    [busy, messages, patch],
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
  }, []);

  return { messages, send, reset, busy, suggestions, demo: chatService.demo };
}
