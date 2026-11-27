# Dalila frontend — progress

Demo: Sat 28 Nov 2026, 14:00 (ESPRIT). Feature freeze: Sat 10:00.
App: `frontend/` — Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript, Tailwind 4.

| Step | Title | Status |
|---|---|---|
| 1 | Project audit and frontend foundation | TESTING |
| 2 | Layout and design system | NOT STARTED |
| 3 | Map and zones | NOT STARTED |
| 4 | Chat + SSE streaming | NOT STARTED |
| 5 | Zone details and lots | NOT STARTED |
| 6 | Search / conversational UI | NOT STARTED |
| 7 | Sources and citations | NOT STARTED |
| 8 | Feedback and admin | NOT STARTED |
| 9 | Integration and demo readiness | NOT STARTED |

## Step 1 — Project audit and foundation — TESTING

**Audit (27 Nov)**
- Repo had no `frontend/` and no `backend/` (only docs, data, assets). Only branch: `main`.
- Planned stack (docs/Dalila_Tech_Stack.pdf): Next.js + Tailwind + shadcn/ui, react-leaflet + OSM, zustand, Web Speech API.

**Implemented**
- Scaffolded `frontend/` with create-next-app (TS, Tailwind, ESLint, App Router).
- Installed `leaflet`, `react-leaflet`, `zustand`, `@types/leaflet`.
- API config via env: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_USE_MOCK` (`lib/config.ts`, `.env.example`).
- Central service layer `lib/api.ts` (zones, zone, lots, feedback, ping) with mock switch to `lib/mock.ts`.
- Contract types in `lib/types.ts` (from CLAUDE.md only).
- Placeholder home page with Dalila mascot + backend status banner.

**Files**: `frontend/**` (new), `frontend/.env.example`, `frontend/.gitignore` (+`!.env.example`), `FRONTEND_PROGRESS.md`. `.env.local` created locally, git-ignored.

**Tests**: `tsc --noEmit` OK, `npm run lint` OK, `npm run build` OK, dev server renders page with no console errors.

**Known issues**
- Port 3000 is taken on this laptop by another app, so dev runs on 3001. Backend CORS must allow it.
- No backend yet, so status shows "injoignable"; mock mode is on.
- Mock data is empty on purpose; step 3 fills it from real `afi.sql` rows.
- `next/font/google` (Geist) downloads fonts at build; review for offline demo in step 2.
- shadcn/ui not installed yet (decide in step 2).

**Remaining**: Jihed's test + OK, then commit.
