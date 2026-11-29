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
  /** Desktop: the zones panel shows only after a selection, a search, Favorites, or while chatting. */
  listOpen: boolean;
  /** Search text shared by the header search and the panel search. */
  query: string;
  /** Show only the zones the visitor starred. */
  favoritesOnly: boolean;
  /** Starred zone ids (kept in this browser). */
  favorites: string[];
  setListOpen: (open: boolean) => void;
  setQuery: (q: string) => void;
  setFavoritesOnly: (on: boolean) => void;
  toggleFavorite: (id: ZoneId) => void;
  /** Home: no selection, no panel, all zones. */
  goHome: () => void;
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
const FAV_KEY = "dalila.favorites";

function saveFavorites(ids: string[]) {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(ids));
  } catch {
    /* storage unavailable: favorites last for this visit */
  }
}

/** Read the starred zones once, in the browser. */
export function restoreFavorites() {
  try {
    const ids = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]");
    if (Array.isArray(ids)) useMapStore.setState({ favorites: ids.map(String) });
  } catch {
    /* ignore */
  }
}

export const useMapStore = create<AppState>((set) => ({
  selectedZoneId: null,
  selectedLotId: null,
  selectedBy: "map",
  panel: "map", // the map is the first screen; Dalila opens from her bubble
  pendingQuestion: null,
  listOpen: false,
  query: "",
  favoritesOnly: false,
  favorites: [],
  selectZone: (id) => set((s) => ({ selectedZoneId: id, selectedLotId: null, selectedBy: "map", listOpen: id != null || s.listOpen })),
  selectLot: (id) => set((s) => ({ selectedLotId: id, selectedBy: "map", listOpen: id != null || s.listOpen })),
  focusLot: (zoneId, lotId) => set({ selectedZoneId: zoneId, selectedLotId: lotId, selectedBy: "map", listOpen: true }),
  clear: () => set({ selectedZoneId: null, selectedLotId: null }),
  setPanel: (panel) => set((s) => ({ panel, listOpen: panel === "chat" || s.listOpen })),
  askDalila: (text) => set({ panel: "chat", listOpen: true, pendingQuestion: { id: ++questionCounter, text } }),
  setListOpen: (listOpen) => set({ listOpen }),
  setQuery: (query) => set((s) => ({ query, listOpen: query.trim() !== "" || s.listOpen })),
  setFavoritesOnly: (favoritesOnly) => set((s) => ({ favoritesOnly, listOpen: favoritesOnly || s.listOpen, selectedZoneId: favoritesOnly ? null : s.selectedZoneId, selectedLotId: favoritesOnly ? null : s.selectedLotId })),
  toggleFavorite: (id) =>
    set((s) => {
      const k = String(id);
      const favorites = s.favorites.includes(k) ? s.favorites.filter((f) => f !== k) : [...s.favorites, k];
      saveFavorites(favorites);
      return { favorites };
    }),
  goHome: () => set({ selectedZoneId: null, selectedLotId: null, listOpen: false, favoritesOnly: false, query: "" }),
  takeQuestion: (id) => set((s) => (s.pendingQuestion?.id === id ? { pendingQuestion: null } : {})),
}));

/** Mark the current selection as made from the chat (so Dalila does not comment on her own action). */
export const markChatSelection = () => useMapStore.setState({ selectedBy: "chat" });
