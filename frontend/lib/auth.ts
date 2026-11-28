// Accounts (POST /auth/register, /auth/login) and saved conversations (GET /chat/sessions).
// The token and user are remembered in this browser (localStorage; if storage is blocked, only for this tab).
import { create } from "zustand";
import { API_URL, USE_MOCK } from "./config";
import type { ChatFinal } from "./types";

export interface User {
  id: number;
  name: string;
  email: string;
}

export interface SessionSummary {
  id: string;
  title: string;
  updated_at: string;
}

export interface SavedMessage {
  role: "user" | "assistant";
  content: string;
  final: ChatFinal | null;
}

const KEY = "dalila.auth";

interface AuthState {
  user: User | null;
  token: string | null;
  /** Saved conversation the chat is writing to (null = a new one starts with the next question). */
  sessionId: string | null;
  setSessionId: (id: string | null) => void;
  /** Login / register window */
  dialog: null | "login" | "register";
  openDialog: (d: null | "login" | "register") => void;
  /** "Mes conversations" list shown inside the chat window */
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

function read(): { user: User | null; token: string | null } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v?.token && v?.user) return v;
  } catch {
    /* storage unavailable */
  }
  return { user: null, token: null };
}

function write(v: { user: User | null; token: string | null }) {
  try {
    if (v.token) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Friendly French error text from an auth response (never a raw error). */
export class AuthError extends Error {}

async function call<T>(path: string, init: RequestInit = {}, token?: string | null): Promise<T> {
  if (USE_MOCK) throw new AuthError("Les comptes nécessitent le serveur Dalila (mode démo actif).");
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new AuthError("Le serveur ne répond pas. Vérifiez la connexion.");
  }
  if (res.status === 401 && token) useAuth.getState().logout(); // token expired
  if (!res.ok) {
    let detail = "";
    try {
      const body = await res.json();
      detail = typeof body.detail === "string" ? body.detail : "";
    } catch {
      /* no body */
    }
    if (res.status === 422 && !detail) detail = "Vérifiez les champs : nom (2 caractères min.), e-mail valide, mot de passe de 8 caractères min.";
    throw new AuthError(detail || "Une erreur est survenue. Réessayez.");
  }
  return (await res.json()) as T;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  token: null,
  sessionId: null,
  setSessionId: (sessionId) => set({ sessionId }),
  dialog: null,
  openDialog: (dialog) => set({ dialog }),
  historyOpen: false,
  setHistoryOpen: (historyOpen) => set({ historyOpen }),
  login: async (email, password) => {
    const r = await call<{ token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    write(r);
    set({ user: r.user, token: r.token, sessionId: null });
  },
  register: async (name, email, password) => {
    const r = await call<{ token: string; user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    });
    write(r);
    set({ user: r.user, token: r.token, sessionId: null });
  },
  logout: () => {
    write({ user: null, token: null });
    set({ user: null, token: null, sessionId: null, historyOpen: false });
  },
}));

/** Read the remembered login once, in the browser (not during server rendering). */
export function restoreAuth() {
  const v = read();
  if (v.token) useAuth.setState({ user: v.user, token: v.token });
}

export function listSessions(): Promise<SessionSummary[]> {
  return call("/chat/sessions", {}, useAuth.getState().token);
}

export function getSession(id: string): Promise<{ id: string; title: string; messages: SavedMessage[] }> {
  return call(`/chat/sessions/${encodeURIComponent(id)}`, {}, useAuth.getState().token);
}

export function deleteSession(id: string): Promise<unknown> {
  return call(`/chat/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }, useAuth.getState().token);
}
