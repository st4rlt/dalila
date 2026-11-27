// Chat model used by the UI. Independent of where answers come from (demo engine or POST /chat).
import type { ChatSource, ChatTag, ChatTurn, ZoneId } from "@/lib/types";

export interface ZoneCardData {
  id: ZoneId;
  name_fr: string;
  name_ar: string | null;
  shapes: number | null; // number of lot shapes on the map (null = unknown)
}

export interface LotCardData {
  id: number | string;
  num: string;
  surface: number | null; // m², from LOT_SUP_LOTIS when known
}

/** Structured pieces shown under a demo answer. Rendered as cards, never as raw JSON. */
export type ChatBlock =
  | { type: "zones"; zones: ZoneCardData[]; more: number }
  | { type: "lots"; zone: ZoneCardData; lots: LotCardData[]; more: number }
  | { type: "lot"; zone: ZoneCardData; lot: LotCardData }
  | { type: "source"; label: string }
  | { type: "suggestions"; items: string[] };

export type MessageStatus = "pending" | "streaming" | "done" | "error";

export type ChatErrorCode =
  | "backend_not_connected" // server unreachable
  | "network" // connection lost before the answer started
  | "interrupted" // stream cut after some text: the partial text is kept
  | "invalid" // HTTP 422
  | "server" // HTTP 500 / 503
  | "unknown";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  /** For backend answers: the exact `message` text, tags included (rendered as interactive parts). */
  text: string;
  blocks: ChatBlock[];
  status: MessageStatus;
  /** "demo" = local demo engine (no AI, local afi.sql data); "live" = backend answer. */
  origin: "demo" | "live" | null;
  tags?: ChatTag[];
  /** Backend sources. Empty array = the backend cited none. Undefined = not a backend answer. */
  sources?: ChatSource[];
  logId?: number | null;
  error?: ChatErrorCode;
}

/** What the map currently shows; used by the demo engine (the backend contract has no such field). */
export interface ChatContext {
  zoneId: ZoneId | null;
  lotId: number | string | null;
}

export interface ChatAnswer {
  text: string;
  blocks: ChatBlock[];
  tags?: ChatTag[];
  sources?: ChatSource[];
  logId?: number | null;
}

export interface ChatHandlers {
  onToken: (chunk: string) => void; // streamed text (SSE "token")
  onDone: (answer: ChatAnswer) => void; // final event (SSE "final")
  onError: (code: ChatErrorCode) => void;
}

/** One implementation per source: demo engine or SSE client for POST /chat. The UI only uses this. */
export interface ChatService {
  readonly origin: "demo" | "live";
  send(
    input: { message: string; history: ChatTurn[]; context: ChatContext },
    handlers: ChatHandlers,
    signal: AbortSignal,
  ): Promise<void>;
  suggestions(): Promise<string[]>;
}
