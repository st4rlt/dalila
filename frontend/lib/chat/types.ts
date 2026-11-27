// Chat model used by the UI. Independent of where answers come from (mock engine or POST /chat).
import type { ChatTurn, ZoneId } from "@/lib/types";

export interface ZoneCardData {
  id: ZoneId;
  name_fr: string;
  name_ar: string;
  shapes: number | null; // number of lot shapes on the map (null = unknown)
}

export interface LotCardData {
  id: number | string;
  num: string;
  surface: number | null; // m², from LOT_SUP_LOTIS when known
}

/** Structured pieces shown under an assistant message. Rendered as cards, never as raw JSON. */
export type ChatBlock =
  | { type: "zones"; zones: ZoneCardData[]; more: number }
  | { type: "lots"; zone: ZoneCardData; lots: LotCardData[]; more: number }
  | { type: "lot"; zone: ZoneCardData; lot: LotCardData }
  | { type: "source"; label: string }
  | { type: "suggestions"; items: string[] };

export type MessageStatus = "pending" | "streaming" | "done" | "error";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  blocks: ChatBlock[];
  status: MessageStatus;
  demo: boolean; // true when the answer comes from the local demo engine, not from an AI model
}

/** What the map currently shows; sent with each question so answers can use it. */
export interface ChatContext {
  zoneId: ZoneId | null;
  lotId: number | string | null;
}

export interface ChatAnswer {
  text: string;
  blocks: ChatBlock[];
}

export interface ChatHandlers {
  onToken: (chunk: string) => void; // streamed text (like SSE text events)
  onDone: (answer: ChatAnswer) => void; // final event (like the SSE final event)
  onError: (code: "backend_not_connected" | "network" | "unknown") => void;
}

/**
 * One implementation per source. Today: the mock engine. Later: an SSE client for POST /chat
 * that maps {message, lang, script, tags, sources, log_id} to ChatAnswer. The UI only uses this.
 */
export interface ChatService {
  readonly demo: boolean;
  send(
    input: { message: string; history: ChatTurn[]; context: ChatContext },
    handlers: ChatHandlers,
    signal: AbortSignal,
  ): Promise<void>;
  suggestions(): Promise<string[]>;
}
