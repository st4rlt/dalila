// Client for POST /chat (backend/app/main.py, sse-starlette EventSourceResponse).
// Wire format (checked in the server code and backend/tests/test_api_contract.py):
//   event: token\r\ndata: {"text": "..."}\r\n\r\n      (many; tags are never split across tokens)
//   event: final\r\ndata: {message, lang, script, tags, sources, log_id}\r\n\r\n   (once, last)
//   ": ping ..." comment lines may appear (keep-alive) and are ignored.
// Errors before the stream: 422 {"error","fields"} (bad input), 500 {"error"} (never a stack trace).
// fetch + ReadableStream is used (EventSource cannot POST).
import type { ChatFinal, ChatTurn } from "@/lib/types";
import type { ChatErrorCode } from "./types";

export interface SseEvent {
  event: string;
  data: string;
}

/**
 * Incremental SSE parser: feed decoded text chunks of any size, get complete events.
 * Handles \r\n, \n and \r line endings, events split across chunks, multi-line data and comments.
 */
export class SseParser {
  private buffer = "";
  private event = "message";
  private data: string[] = [];

  push(chunk: string): SseEvent[] {
    this.buffer += chunk;
    const out: SseEvent[] = [];
    // Keep a trailing "\r" in the buffer: it may be the first half of "\r\n".
    for (;;) {
      const m = /\r\n|\n|\r(?!$)/.exec(this.buffer);
      if (!m) break;
      const line = this.buffer.slice(0, m.index);
      this.buffer = this.buffer.slice(m.index + m[0].length);
      const ev = this.line(line);
      if (ev) out.push(ev);
    }
    return out;
  }

  /** Call when the stream ends: returns a last event if the server did not end it with a blank line. */
  end(): SseEvent[] {
    const out: SseEvent[] = [];
    if (this.buffer) {
      const ev = this.line(this.buffer);
      this.buffer = "";
      if (ev) out.push(ev);
    }
    const ev = this.line("");
    if (ev) out.push(ev);
    return out;
  }

  private line(line: string): SseEvent | null {
    if (line === "") {
      if (!this.data.length) {
        this.event = "message";
        return null;
      }
      const ev = { event: this.event, data: this.data.join("\n") };
      this.event = "message";
      this.data = [];
      return ev;
    }
    if (line.startsWith(":")) return null; // comment / keep-alive
    const i = line.indexOf(":");
    const field = i === -1 ? line : line.slice(0, i);
    let value = i === -1 ? "" : line.slice(i + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") this.event = value;
    else if (field === "data") this.data.push(value);
    return null; // id / retry: not used
  }
}

export interface StreamHandlers {
  onToken: (text: string) => void;
  onFinal: (final: ChatFinal) => void;
  onError: (code: ChatErrorCode) => void;
}

/** POST /chat and dispatch the stream. Never throws. Exactly one of onFinal / onError is called. */
export async function streamChat(
  apiUrl: string,
  body: { message: string; history: ChatTurn[]; lang?: string; session_id?: string | null },
  h: StreamHandlers,
  signal: AbortSignal,
  token?: string | null,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${apiUrl}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    if (!signal.aborted) h.onError("backend_not_connected");
    return;
  }
  if (!res.ok || !res.body) {
    h.onError(res.status === 422 ? "invalid" : res.status >= 500 ? "server" : "unknown");
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  const parser = new SseParser();
  let gotToken = false;
  let done = false;

  const handle = (ev: SseEvent) => {
    if (done) return;
    try {
      if (ev.event === "token") {
        const text = (JSON.parse(ev.data) as { text?: unknown }).text;
        if (typeof text === "string") {
          gotToken = true;
          h.onToken(text);
        }
      } else if (ev.event === "final") {
        const f = JSON.parse(ev.data) as ChatFinal;
        done = true;
        h.onFinal({
          message: typeof f.message === "string" ? f.message : "",
          lang: f.lang,
          script: f.script,
          tags: Array.isArray(f.tags) ? f.tags : [],
          sources: Array.isArray(f.sources) ? f.sources : [],
          log_id: typeof f.log_id === "number" ? f.log_id : null,
          session_id: typeof f.session_id === "string" ? f.session_id : null,
        });
      }
    } catch {
      /* a malformed event is skipped; a missing final is reported below */
    }
  };

  try {
    for (;;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      for (const ev of parser.push(decoder.decode(value, { stream: true }))) handle(ev);
    }
    for (const ev of parser.push(decoder.decode())) handle(ev);
    for (const ev of parser.end()) handle(ev);
  } catch {
    if (signal.aborted) return;
  }
  if (!done && !signal.aborted) h.onError(gotToken ? "interrupted" : "network");
}
