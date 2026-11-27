// Picks the chat implementation. This is the only switch point between demo and real backend.
import { USE_MOCK } from "@/lib/config";
import { mockChatService } from "./mockService";
import type { ChatService } from "./types";

/**
 * Placeholder for the real backend. Step 9 replaces it with an SSE client for POST /chat
 * ({message, history, lang?} in; streamed text then {message, lang, script, tags, sources, log_id})
 * once the backend's exact event format is known. Until then it reports "not connected".
 */
const backendChatService: ChatService = {
  demo: false,
  async send(_input, { onError }) {
    onError("backend_not_connected");
  },
  async suggestions() {
    return ["Quelles zones sont disponibles ?", "Comment utiliser Dalila ?"];
  },
};

export const chatService: ChatService = USE_MOCK ? mockChatService : backendChatService;
