// Picks the chat implementation: the only switch point between demo mode and the real backend.
// In real mode there is NO silent fallback to demo answers: errors are shown as errors.
import { API_URL, USE_MOCK } from "@/lib/config";
import { useAuth } from "@/lib/auth";
import { mockChatService } from "./mockService";
import { streamChat } from "./sse";
import type { ChatService } from "./types";
import { t } from "@/lib/i18n";

const HISTORY_ITEM_MAX = 4000; // backend HistoryItem.content max_length

const backendChatService: ChatService = {
  origin: "live",
  async send({ message, history }, { onToken, onDone, onError }, signal) {
    // Logged in: the conversation is saved on the server and Dalila knows the user's name.
    const { token, sessionId, setSessionId } = useAuth.getState();
    await streamChat(
      API_URL,
      {
        message,
        history: history.map((h) => ({ role: h.role, content: h.content.slice(0, HISTORY_ITEM_MAX) })),
        ...(token && sessionId ? { session_id: sessionId } : {}),
      },
      {
        onToken,
        onFinal: (f) => {
          if (token && f.session_id) setSessionId(f.session_id);
          onDone({ text: f.message, blocks: [], tags: f.tags, sources: f.sources, logId: f.log_id });
        },
        onError,
      },
      signal,
      token,
    );
  },
  async suggestions() {
    // Generic starters; zone-specific questions come from the map selection (lib/chat/context.ts).
    return [t("q.s1"), t("q.s2"), t("q.s3"), t("q.s4")];
  },
};

export const chatService: ChatService = USE_MOCK ? mockChatService : backendChatService;
