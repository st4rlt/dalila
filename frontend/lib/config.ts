// Central frontend settings. NEXT_PUBLIC_* values are inlined at build time,
// so they must be read with literal property names.
export const API_URL: string = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"
).replace(/\/+$/, "");

export const USE_MOCK: boolean = process.env.NEXT_PUBLIC_USE_MOCK !== "false";

// Limits from the API contract (CLAUDE.md)
export const MAX_MESSAGE_CHARS = 500;
export const MAX_HISTORY = 20;
