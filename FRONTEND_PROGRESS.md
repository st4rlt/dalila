# Dalila frontend — progress

Demo: Sat 28 Nov 2026, 14:00 (ESPRIT). Feature freeze: Sat 10:00.
App: `frontend/` — Next.js 16.4 (App Router, Turbopack), React 19.3, TypeScript, Tailwind 4.

## Run it

```
cd frontend
npm install
copy .env.example .env.local     # first time only
npm run dev                      # http://localhost:3001  (port pinned: 3000 is used by another app on Jihed's laptop)
```
Checks: `npx tsc --noEmit` · `npm run lint` · `npm run build`
Pages: `/` (app) · `/design` (style guide of all base components, for the team)
Mock vs real backend: `NEXT_PUBLIC_USE_MOCK=true|false` and `NEXT_PUBLIC_API_URL` in `frontend/.env.local`, then restart `npm run dev`.

| Step | Title | Status |
|---|---|---|
| 1 | Project audit and frontend foundation | DONE (commit `adc40b3`, not pushed) |
| 2 | Layout and design system | DONE (committed locally, not pushed) |
| 3 | Map and zones | NOT STARTED |
| 4 | Chat + SSE streaming | NOT STARTED |
| 5 | Zone details and lots | NOT STARTED |
| 6 | Search / conversational UI | NOT STARTED |
| 7 | Sources and citations | NOT STARTED |
| 8 | Feedback and admin | NOT STARTED |
| 9 | Integration and demo readiness | NOT STARTED |

## Step 1 — Project audit and foundation — DONE

- Repo had no `frontend/` and no `backend/`. Scaffolded `frontend/` with create-next-app; added `leaflet`, `react-leaflet`, `zustand`, `@types/leaflet`.
- Env config: `lib/config.ts`, `.env.example` (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_USE_MOCK`).
- Service layer `lib/api.ts` (all backend calls) + `lib/mock.ts` (separate, empty on purpose) + contract types `lib/types.ts`.
- Committed locally as `adc40b3 feat(frontend): initialize Next.js frontend`. `.env.local` is git-ignored and was not committed.

## Step 2 — Layout and design system — DONE

**Implemented**
- Design tokens in `app/globals.css` (`@theme`, Tailwind 4): AFI charte colors (primary `#17598B`, blue `#0A6FA9`, teal `#2C89AA`, orange accent `#E94E1B`, green `#008D36`), neutrals, status colors, radii, shadows. Light theme only.
- Typography: **Arial** (the font the AFI charte requires), a system font. Arabic text falls back to Segoe UI / Tahoma. `next/font/google` (Geist) removed, so nothing is downloaded at build or run time.
- Base components in `components/ui/`: `Button` (primary/secondary/ghost/danger, sm/md/icon, loading), `Card` + `CardHeader`, `Input` + `Textarea` (`dir="auto"` for Arabic), `Badge` (tones + dot, for lot status), `Spinner` + `TypingDots`, `States` (Empty, Loading, Error, Skeleton), `Icons` (inline SVG, no icon library).
- App shell (`components/layout/AppShell.tsx`, `AppHeader.tsx`):
  - Header: AFI logo (unaltered, extracted from `assets/LOGO AFI.pdf`), Dalila avatar + name, backend status pill.
  - Desktop (≥1024px): map left, chat right (column 360–440px).
  - Tablet/phone: one panel at a time, switched by a "Carte / Dalila" toggle in the header. Chat shows first.
- `components/map/MapPanel.tsx`: empty map container with a clear placeholder (no data).
- `components/chat/ChatPanel.tsx`: header, welcome message, composer shown but disabled. No fake messages.
- `BackendStatus` kept, now a compact pill: green "Serveur connecté" / orange "Serveur hors ligne", "MOCK" tag in mock mode, click to re-check, API URL in the tooltip.
- `/design` style guide page.
- `package.json`: `dev` and `start` pinned to port 3001.
- Assets: `public/afi-logo.png` (new), `public/dalila.png` (mascot resized to 300×400, 91 KB, replaces the 746 KB original). Removed unused Next.js starter SVGs.

**Design decisions**
- shadcn/ui **not installed**. Our needs (button, card, input, badge, states) are covered by ~6 small files. shadcn would add Radix deps and setup time with little gain before the demo. Worth reconsidering only for the admin table or a dialog (step 8), if time allows.
- No gradients, minimal radius (6–10px), one shadow level, AFI blue as the only strong color; orange only for the mock tag.

**Files**: new `components/ui/*`, `components/layout/*`, `components/map/MapPanel.tsx`, `components/chat/ChatPanel.tsx`, `lib/cn.ts`, `app/design/page.tsx`, `public/afi-logo.png`, `public/dalila.png`. Modified `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `components/BackendStatus.tsx`, `package.json`. Deleted `public/dalila-mascot.png` and starter SVGs.
**Dependencies added**: none.

**Tests**: `tsc --noEmit` OK, `npm run lint` OK (0 warnings), `npm run build` OK. Browser at 1440×900, 1280×800, 768×1024, 375×812: no horizontal overflow, panel toggle works, all images load. No Google Fonts reference in source or build output.

**Known issues**
- Console shows `ERR_CONNECTION_REFUSED` for `localhost:8000`: the status ping, expected while there is no backend. It will disappear once the backend runs.
- The AFI logo is small in the header (44px tall), so its text is hard to read; the charte forbids altering it, and we only have the vertical version.
- The "N" button bottom-left is the Next.js dev indicator; it does not appear in `npm run build && npm start`.

**Status**: approved by Jihed on 27 Nov, committed locally as `feat(frontend): implement Dalila layout and design system` (not pushed).
