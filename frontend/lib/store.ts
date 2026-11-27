// Shared UI state between the map and the chat (single source of truth for the selection).
import { create } from "zustand";
import type { ZoneId } from "./types";

export type Panel = "map" | "chat";

interface AppState {
  selectedZoneId: ZoneId | null;
  selectedLotId: number | string | null;
  /** Who made the last selection. Dalila only reacts to selections made on the map. */
  selectedBy: "map" | "chat";
  /** "chat" = the Dalila chat window is open (popped out from the bubble), "map" = closed. */
  panel: Panel;
  /** A question asked from outside the chat (Dalila's contextual card); the chat sends it once. */
  pendingQuestion: { id: number; text: string } | null;
  selectZone: (id: ZoneId | null) => void;
  selectLot: (id: number | string | null) => void;
  /** Select a zone and one of its lots in one step (used by chat "Localiser"). */
  focusLot: (zoneId: ZoneId, lotId: number | string) => void;
  clear: () => void;
  setPanel: (p: Panel) => void;
  /** Open the chat and ask this question. */
  askDalila: (text: string) => void;
  /** Called by the chat once it has sent the pending question. */
  takeQuestion: (id: number) => void;
}

let questionCounter = 0;

export const useMapStore = create<AppState>((set) => ({
  selectedZoneId: null,
  selectedLotId: null,
  selectedBy: "map",
  panel: "map", // the map is the first screen; Dalila opens from her bubble
  pendingQuestion: null,
  selectZone: (id) => set({ selectedZoneId: id, selectedLotId: null, selectedBy: "map" }),
  selectLot: (id) => set({ selectedLotId: id, selectedBy: "map" }),
  focusLot: (zoneId, lotId) => set({ selectedZoneId: zoneId, selectedLotId: lotId, selectedBy: "map" }),
  clear: () => set({ selectedZoneId: null, selectedLotId: null }),
  setPanel: (panel) => set({ panel }),
  askDalila: (text) => set({ panel: "chat", pendingQuestion: { id: ++questionCounter, text } }),
  takeQuestion: (id) => set((s) => (s.pendingQuestion?.id === id ? { pendingQuestion: null } : {})),
}));

/** Mark the current selection as made from the chat (so Dalila does not comment on her own action). */
export const markChatSelection = () => useMapStore.setState({ selectedBy: "chat" });
