// Shared UI state between the map and the chat (single source of truth for the selection).
import { create } from "zustand";
import type { ZoneId } from "./types";

export type Panel = "map" | "chat";

interface AppState {
  selectedZoneId: ZoneId | null;
  selectedLotId: number | string | null;
  /** "chat" = the Dalila chat window is open (popped out from the bubble), "map" = closed. */
  panel: Panel;
  selectZone: (id: ZoneId | null) => void;
  selectLot: (id: number | string | null) => void;
  /** Select a zone and one of its lots in one step (used by chat "Localiser"). */
  focusLot: (zoneId: ZoneId, lotId: number | string) => void;
  clear: () => void;
  setPanel: (p: Panel) => void;
}

export const useMapStore = create<AppState>((set) => ({
  selectedZoneId: null,
  selectedLotId: null,
  panel: "map", // the map is the first screen; Dalila opens from her bubble
  selectZone: (id) => set({ selectedZoneId: id, selectedLotId: null }),
  selectLot: (id) => set({ selectedLotId: id }),
  focusLot: (zoneId, lotId) => set({ selectedZoneId: zoneId, selectedLotId: lotId }),
  clear: () => set({ selectedZoneId: null, selectedLotId: null }),
  setPanel: (panel) => set({ panel }),
}));
