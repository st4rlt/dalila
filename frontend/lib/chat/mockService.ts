// ChatService backed by the local demo engine. Streams the answer word by word to behave
// like the future SSE endpoint, so the UI code is the same in both cases.
import { answer, initialSuggestions } from "./mockEngine";
import type { ChatService } from "./types";

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("aborted", "AbortError"));
    });
  });

export const mockChatService: ChatService = {
  origin: "demo",

  async send({ message, context }, { onToken, onDone, onError }, signal) {
    try {
      await wait(450 + Math.random() * 350, signal); // "thinking"
      const result = await answer(message, context);
      // Stream text in small chunks (words + spaces)
      const chunks = result.text.match(/\S+\s*|\s+/g) ?? [];
      for (let i = 0; i < chunks.length; i += 2) {
        if (signal.aborted) return;
        onToken(chunks.slice(i, i + 2).join(""));
        await wait(28, signal);
      }
      onDone(result);
    } catch (e) {
      if ((e as DOMException)?.name === "AbortError") return;
      onError("unknown");
    }
  },

  suggestions: initialSuggestions,
};
