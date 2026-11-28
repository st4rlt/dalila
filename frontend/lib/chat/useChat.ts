"use client";

// Conversation state for the chat UI. Talks only to `chatService` (demo engine or POST /chat).
import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_HISTORY, MAX_MESSAGE_CHARS } from "@/lib/config";
import { useMapStore } from "@/lib/store";
import { type SavedMessage, useAuth } from "@/lib/auth";
import type { ChatTurn } from "@/lib/types";
import { chatService } from "./service";
import type { ChatErrorCode, ChatMessage } from "./types";

let counter = 0;
const newId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Friendly texts only: never a raw error. */
export const ERROR_TEXT: Record<ChatErrorCode, string> = {
  backend_not_connected: "Je n'arrive pas à joindre le serveur de Dalila. Vérifiez votre connexion puis réessayez.",
  network: "La connexion a été coupée avant ma réponse. Réessayez dans un instant.",
  interrupted: "Ma réponse a été interrompue : le texte ci-dessus est incomplet. Réessayez pour la réponse complète.",
  invalid: "Votre message n'a pas pu être traité (500 caractères au maximum). Reformulez-le, s'il vous plaît.",
  server: "Le serveur a rencontré un problème. Réessayez dans un instant, ou contactez l'AFI.",
  unknown: "Désolée, je n'ai pas pu répondre. Veuillez réessayer.",
};

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const inFlight = useRef(false); // blocks double sends before React re-renders
  const messagesRef = useRef<ChatMessage[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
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
      if (!message || inFlight.current) return;
      inFlight.current = true;

      const { selectedZoneId, selectedLotId } = useMapStore.getState();
      // Contract: last 20 turns; only complete answers (errors and cut answers are not sent back).
      const history: ChatTurn[] = messagesRef.current
        .filter((m) => m.status === "done" && m.text && !m.error)
        .slice(-MAX_HISTORY)
        .map((m) => ({ role: m.role, content: m.text }));

      const userMsg: ChatMessage = { id: newId(), role: "user", text: message, blocks: [], status: "done", origin: null };
      const botId = newId();
      const botMsg: ChatMessage = { id: botId, role: "assistant", text: "", blocks: [], status: "pending", origin: chatService.origin };
      setMessages((list) => [...list, userMsg, botMsg]);

      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const finish = () => {
        if (abortRef.current === ctrl) inFlight.current = false;
      };
      chatService
        .send(
          { message, history, context: { zoneId: selectedZoneId, lotId: selectedLotId } },
          {
            onToken: (chunk) => patch(botId, (m) => ({ ...m, text: m.text + chunk, status: "streaming" })),
            onDone: (a) => {
              patch(botId, (m) => ({
                ...m,
                text: a.text,
                blocks: a.blocks,
                tags: a.tags,
                sources: a.sources,
                logId: a.logId,
                status: "done",
              }));
              finish();
            },
            onError: (code) => {
              // An interrupted stream keeps the partial text, clearly marked as incomplete.
              patch(botId, (m) => ({ ...m, status: "error", error: code, text: code === "interrupted" ? m.text : "" }));
              finish();
            },
          },
          ctrl.signal,
        )
        .finally(finish);
    },
    [patch],
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlight.current = false;
    setMessages([]);
    useAuth.getState().setSessionId(null); // the next question starts a new saved conversation
  }, []);

  /** Open a saved conversation (logged-in users): its messages come back, and new questions continue it. */
  const load = useCallback((saved: SavedMessage[], sessionId: string) => {
    abortRef.current?.abort();
    abortRef.current = null;
    inFlight.current = false;
    setMessages(
      saved.map((m) => ({
        id: newId(),
        role: m.role,
        text: m.role === "assistant" ? (m.final?.message ?? m.content) : m.content,
        blocks: [],
        status: "done" as const,
        origin: m.role === "assistant" ? ("live" as const) : null,
        ...(m.role === "assistant" && m.final ? { tags: m.final.tags, sources: m.final.sources, logId: m.final.log_id } : {}),
      })),
    );
    useAuth.getState().setSessionId(sessionId);
  }, []);

  return { messages, send, reset, load, busy, suggestions, origin: chatService.origin };
}
