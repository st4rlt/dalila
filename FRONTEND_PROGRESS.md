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
Regenerate local map data after `data/afi.sql` changes: `npm run data:local` (in `frontend/`).

| Step | Title | Status |
|---|---|---|
| 1 | Project audit and frontend foundation | DONE (commit `adc40b3`, not pushed) |
| 2 | Layout and design system | DONE (commit `f131f0b`, not pushed) |
| 3 | Map and zones (+ 3b Accent-style redesign) | TESTING (not committed) |
| 4 | Chat MVP (demo mode, no backend) | TESTING (not committed) |
| T | Transformation: new design + backend contract (zones, details, lots, SSE chat, sources) | TESTING (not committed) |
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
- Typography: **Verdana** (team choice since step 3c; Arial, the charte font, stays as a fallback), a system font. Arabic: **Tajawal** (since step 3d), served locally from `public/fonts/`. Arabic text falls back to Segoe UI / Tahoma. `next/font/google` (Geist) removed, so nothing is downloaded at build or run time.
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
- No gradients, minimal radius (2–8px since step 3e), one shadow level, AFI blue as the only strong color; orange only for the mock tag.

**Files**: new `components/ui/*`, `components/layout/*`, `components/map/MapPanel.tsx`, `components/chat/ChatPanel.tsx`, `lib/cn.ts`, `app/design/page.tsx`, `public/afi-logo.png`, `public/dalila.png`. Modified `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `components/BackendStatus.tsx`, `package.json`. Deleted `public/dalila-mascot.png` and starter SVGs.
**Dependencies added**: none.

**Tests**: `tsc --noEmit` OK, `npm run lint` OK (0 warnings), `npm run build` OK. Browser at 1440×900, 1280×800, 768×1024, 375×812: no horizontal overflow, panel toggle works, all images load. No Google Fonts reference in source or build output.

**Known issues**
- Console shows `ERR_CONNECTION_REFUSED` for `localhost:8000`: the status ping, expected while there is no backend. It will disappear once the backend runs.
- The AFI logo is small in the header (44px tall), so its text is hard to read; the charte forbids altering it, and we only have the vertical version.
- The "N" button bottom-left is the Next.js dev indicator; it does not appear in `npm run build && npm start`.

**Status**: approved by Jihed on 27 Nov, committed locally as `feat(frontend): implement Dalila layout and design system` (not pushed).

## Step 3 — Map and zones — TESTING

**SQL inspected (`data/afi.sql`, phpMyAdmin dump, MariaDB 10.11)**
| Table | Rows | Geographic content |
|---|---|---|
| `zones` | 185 | One **point** per zone: `zone_lat`, `zone_long` (varchar). 147 valid points in Tunisia; 38 empty or broken (e.g. 930904 Menzel Bourguiba 2 has lat = lng = 37.146805). Also `code_zone` (id), `zone_libelle_francais`, `zone_libelle_arabe`, `gouv_id`, `prixunitaire`, `zone_show` (50 zones = 1). |
| `zone_kml` | **0** | Table exists (`zone_id`, `kml_content`) but is empty: **no zone boundaries** in the data. |
| `lots_kml` | 5,354 | Lot **polygons** for 86 zones: `ZONE_ID`, `LOT_NUM`, `LOT_COORDINATES` = KML coordinate string `lng,lat,alt lng,lat,alt …`. All points in Tunisia, ~44k points, rings closed except 2 (closed by the script). Altitude ignored. 9 shapes have a blank `LOT_NUM`. |
| `lots` | 6,579 | No geometry. `LOT_ID`, `ZONE_ID`, `LOT_NUM`, `LOT_SUP_LOTIS` (surface), `LOT_ETAT` (codes 0–8, 96–101). 4 `ZONE_ID`s not in `zones` (300, 930509, 9310051, 932107X). |
| `zone_commodites`, `zone_services`, `zone_documents`, `zone_indicateurs` | — | No coordinates (used later for zone details). |

- Join: `lots_kml` ↔ `lots` on `ZONE_ID` + trimmed `LOT_NUM`: 4,218 / 5,354 shapes match a lot row. The rest keep their number but have no surface or status.
- Every `lots_kml.ZONE_ID` exists in `zones` and every such zone has a valid point.
- **Not in the data:** governorate names (only `gouv_id`, no lookup table) and the meaning of `LOT_ETAT` codes (no lookup table). So the map shows neither; the backend must define them.

**Data-source decisions**
- `scripts/build-local-data.mjs` (+ `scripts/sqlDump.mjs`, a small SQL INSERT parser) converts `afi.sql` at build time into `public/local-data/` (1.8 MB): `zones.json` (147 zones, `GET /zones` shape) and `lots/<zoneId>.json` (86 files, `GET /zones/{id}/lots` shape, `coordinates` = GeoJSON Polygon) + `lots/index.json`. Fields not in the data are `null` (governorate; `price_m2` when `prixunitaire` = 0; surface/status for unmatched shapes). `status` keeps the raw `LOT_ETAT` code. No private columns (e.g. `LOT_PROMOTEUR`) are exported.
- `lib/mock.ts` reads these files only when `NEXT_PUBLIC_USE_MOCK=true`; `lib/api.ts` calls the backend otherwise. The map only talks to `lib/api.ts`. The header shows "données locales (afi.sql)" and the MOCK tag in local mode, so the backend is never presented as connected.
- `lib/types.ts`: `governorate`, `surface`, `status` are nullable; `Lot.coordinates` typed as GeoJSON Polygon/MultiPolygon (CLAUDE.md: lots_kml parsed to GeoJSON). The backend must send GeoJSON there.

**Implemented**
- `components/map/LeafletMap.tsx` (browser-only via `next/dynamic`, `ssr: false`): OpenStreetMap tiles, zones as AFI-blue circle markers with name tooltip, selected zone in orange; lot polygons of the selected zone (blue outline, light teal fill), selected lot in orange; lot number tooltip; fit to all zones on load, fly to the zone's lots on selection (or to its point when it has no shapes); `ResizeObserver` → `invalidateSize()`; view changes wait until a hidden map becomes visible (fixes a crash on tablet/phone, see below); no fade animation.
- `components/map/MapPanel.tsx`: loads zones/lots through `lib/api.ts`; loading, error (with "Réessayer"), empty ("Données cartographiques pas encore disponibles") states; "Toutes les zones" reset; tile-failure notice ("Fond de carte indisponible (connexion internet requise)"); legend.
- `components/map/MapSelectionCard.tsx`: selected zone (FR + AR name), number of lot shapes or "Aucun tracé de lot disponible pour cette zone", selected lot number + surface (m²) when known.
- `lib/store.ts` (zustand): `selectedZoneId`, `selectedLotId`, `selectZone`, `selectLot`, `clear`, ready for the chat's `[[ZONE:id:nom]]` tags.
- `app/globals.css`: Leaflet controls and tooltips in the AFI style.

**Files**: new `components/map/LeafletMap.tsx`, `components/map/MapSelectionCard.tsx`, `lib/store.ts`, `scripts/sqlDump.mjs`, `scripts/build-local-data.mjs`, `public/local-data/**`; modified `components/map/MapPanel.tsx`, `lib/mock.ts`, `lib/types.ts`, `lib/api.ts` (ZoneId type, URL-encoded ids), `app/globals.css`, `package.json` (`data:local` script). Chat, header and layout untouched. No backend files touched. **No new dependencies** (`@types/geojson` was already installed with `@types/leaflet`).

**Tests**
- `npm run build` OK, `npm run lint` OK (0 warnings), `npx tsc --noEmit` OK.
- Browser, mock mode: 1440×900, 1280×800, 900×800, 768×1024, 375×812. 147 markers; Ben Arous (930201) shows 131 lot shapes aligned with OSM streets; lot "115 bis" shows 6 911 m², checked against the SQL row (LOT_ID 1538). Bounamcha Tataouine shows "Aucun tracé de lot disponible". No horizontal overflow; map fills its panel at every width; panel switch works.
- Bug found and fixed: on tablet/phone the map starts hidden (chat first), Leaflet had a 0×0 container and `flyToBounds` threw "Invalid LatLng (NaN, NaN)", crashing the page. View changes now wait for a visible size.
- Backend down (`NEXT_PUBLIC_USE_MOCK=false`, nothing on :8000): "Carte indisponible" error card with "Réessayer"; no crash.
- Console: only `ERR_CONNECTION_REFUSED` from the status ping to :8000 (expected, no backend).

**Known limitations**
- **Tiles need internet** (tile.openstreetmap.org). Not tested offline. Without internet the markers and lot shapes still draw (local data), and a notice says the base map is unavailable; that notice was not exercised in a real offline test. For an offline demo we would need local tiles (not done).
- No zone boundaries exist in the data (zone_kml is empty), so zones are points.
- 38 zones without valid coordinates are not on the map.
- Lot status colors are not shown: `LOT_ETAT` meanings are unknown.
- The "empty data" state was checked by code review only (afi.sql has zones, so it was not triggered in the browser).
- OSM tile usage policy: fine for a demo, not for production traffic.

**How to test**
1. `cd frontend` → `npm run dev` → http://localhost:3001 (mock mode, default).
2. See 147 blue dots over Tunisia. Hover a dot: zone name.
3. Click a dot in Tunis (e.g. Ben Arous): the map zooms to its lots; the card shows "131 lots tracés". Click a lot: it turns orange, the card shows "Lot … · … m²". "Désélectionner", ✕ or "Toutes les zones" go back.
4. Click a dot in the far south (e.g. Tataouine): "Aucun tracé de lot disponible pour cette zone".
5. Narrow the window below 1024 px: use "Carte" in the header; the map fills the panel.
6. Optional: set `NEXT_PUBLIC_USE_MOCK=false` in `.env.local`, restart: "Carte indisponible" + "Réessayer" (no backend yet). Set it back to `true`.

### Step 3b — Map redesign (Accent-style locator) — TESTING (not committed)

Reference: awwwards.com "Store Locator: Interactive Map — Accent".
- **Base map** recolored in AFI blue (duotone SVG filter `#dalila-duotone` on the OSM tile pane). Same OSM tiles, no API key. CARTO tiles were tried and rejected: they now require an API key.
- **Markers**: navy AFI disc with a factory glyph; small sky dot = the zone has a lot plan; nearby zones merge into numbered clusters (own code, no new dependency; click = zoom in). Selected zone in orange with a pulse ring.
- **Floating panel** (`components/map/ZonePanel.tsx`) replaces the old header and `MapSelectionCard` (now unused, can be deleted):
  - Browse: big title, 3 counts (zones / lot plans / published prices), search FR + Arabic (accents and Arabic diacritics ignored), filters "Plan des lots" / "Prix publié", sort A→Z or price. Hovering a row highlights its marker and the other way round. The map shows only the zones that match the search and zooms to them.
  - Zone: price/m², lot shapes, cumulated lot surface, median lot (min–max), Google Maps link, surface histogram (also the map legend), lot list (search by number, sort by number or size, surface bar), selected-lot card (surface, rank by size, share of the zone's lot surface).
- **Lots colored by surface** (5 quantile classes, AFI blues); unknown surface = white, dashed outline; selected lot orange. The map flies to a lot when it is chosen (map, list or chat "Localiser") and keeps the panel's area free.
- Custom zoom / "vue d'ensemble" controls, compact legend top right.
- Below 720 px of map width the panel becomes a bottom sheet (handle to open/close).
- Files: new `components/map/ZonePanel.tsx`, `components/map/mapUtils.ts`; rewritten `LeafletMap.tsx`, `MapPanel.tsx`; `lib/api.ts` + `getZoneIdsWithLots()` (local data only, `null` with the backend: the contract has no such endpoint); `app/globals.css` (map styles). Store, chat and contract types untouched.
- Checks: `tsc`, `lint`, `build` OK. Tested 1440×900, 1280×800, 390×844: search (FR + AR), filters, zone → lot, chat "Localiser" on phone, panel collapse. No console errors.
- Data notes: one zone has `prixunitaire` = 2022 (probably a year typed as a price), shown as is. Some lots have surface 0 in afi.sql: listed as "0 m²", drawn as unknown.

### Step 3c — Dalila bubble, AFI colors, Verdana — TESTING (not committed)

- **Dalila bubble**: her head (`public/dalila-head.png`, cropped from `assets/dalila-mascot.png`) in the bottom-right corner. A click pops the chat out: a floating 400 px window on desktop, full screen on phone/tablet (with a close button). Escape closes it. A "Une question ? Demandez à Dalila" hint shows once per browser session (desktop only). The chat stays mounted while closed, so the conversation is kept.
- **Layout**: the map now takes the whole page. The header's "Carte / Dalila" switch is gone (the bubble replaces it). `store.panel` now means "chat window open" (`"chat"`) or closed (`"map"`, the default). Chat "Localiser" closes the window on phone/tablet only; on desktop it stays open and the map keeps the lot in the free space between the zone panel and the chat window.
- **AFI colors on the map**: Tunisia in AFI green, neighbouring countries in AFI blue and orange hues (two countries that touch never share a color), blended over the blue base map so roads and labels stay readable. The colors fade when zoomed in on a zone so the lots stay the focus. Shapes: `public/local-data/countries.json` (106 KB), from Natural Earth (public domain) via the `world-atlas` npm package (10m for Tunisia and Malta, 50m for the others), extracted once; not a project dependency.
- **AFI strip**: thin bar in the logo colors (blue, sky, green, yellow, orange) under the header.
- **Font**: Verdana everywhere (Arabic text keeps Segoe UI / Tahoma).
- Files: new `components/chat/ChatLauncher.tsx`, `public/dalila-head.png`, `public/local-data/countries.json`; changed `AppShell.tsx`, `AppHeader.tsx`, `ChatPanel.tsx` (optional `onClose`, `floating`), `ChatBlocks.tsx`, `lib/store.ts`, `LeafletMap.tsx`, `MapPanel.tsx`, `ZonePanel.tsx`, `app/globals.css`.
- Checks: `tsc`, `lint`, `build` OK; 1440×900 and 390×844 (bubble, window, Localiser from the chat, greeting), no console errors.

### Step 3d — Tajawal, softer neighbours, marker colors, phone fixes — TESTING (not committed)

- **Arabic font: Tajawal** (SIL Open Font License), weights 400/500/700, Arabic letters only, served from `public/fonts/` (files from `@fontsource/tajawal`, license in `public/fonts/Tajawal-OFL.txt`). Listed right after Verdana, so every Arabic word uses it, even inside French text. Still works offline.
- **Countries**: Tunisia keeps its AFI green; the neighbours' blue and orange are now muted so Tunisia stands out.
- **Marker colors** (AFI palette, no green: green means Tunisia): zones in AFI blue `#0A6FA9`, groups (clusters) in AFI orange `#E94E1B`, selected zone in navy with an AFI yellow ring. Legend updated. Selected lot stays orange.
- **No Amazigh (Tifinagh) writing**: it came from the standard OpenStreetMap tiles, which label Algeria and Morocco in Tifinagh + Arabic. The map now uses OpenStreetMap France tiles (French names only); standard OSM is used only if the French server does not answer at all.
- **Phone: the chat closes**:
  - Root cause on Jihed's laptop: the dev server kept serving the old `globals.css` (Turbopack missed the change), so the rule that hides the window (`.dz-chat-closed`) was missing. Fix: stop the server, delete `frontend/.next`, start again.
  - Also fixed in code: the phone's Back button now closes the chat instead of leaving the app; the text field is no longer focused on touch screens (the keyboard covered the chat); bigger ✕ on phone.
- Checks: `tsc`, `lint`, `build` OK; desktop 1440×900 and Pixel 7 emulation (open, ✕, Back), no console errors.

### Step 3e — Glass zone panel, smaller corners — TESTING (not committed)

- **Zone panel "liquid glass"** (`.dz-glass` in `globals.css`, used by `ZonePanel.tsx`): translucent AFI blue (72–84 % opacity, darker toward the bottom), the map behind blurred (`backdrop-filter: blur(22px) saturate(150%)`), a light rim, a soft top sheen. Easier on the eyes than the flat blue; white text stays readable. Key figures box made translucent to match. Browsers without `backdrop-filter` get the solid AFI blue.
- **Smaller corners everywhere** (soft, never sharp): theme radii now 2–8 px (`--radius-xs` 2, `sm` 3, `md` 4, `lg` 6, `xl` 7, `2xl` 8). Pill shapes (filter chips, chat suggestions, legend, zoom buttons, status pill, badges, small icon buttons) now use 4–6 px corners. Circles stay circles: Dalila's bubble and avatars, markers, dots, spinner.
- Checks: `tsc`, `lint`, `build` OK; screenshots 1440×900 (zone view, chat open).

### Step 3f — Satellite view, glass header — TESTING (not committed)

- **Plan / Satellite switch** (glass buttons above the zoom controls; the choice is remembered in the browser):
  - Satellite = Esri World Imagery ("Google Earth" style, no API key) + Esri place names on top. Those names are in Latin script only (mostly English: "Tunisia", "Tripoli"); no Amazigh.
  - On satellite: no blue filter and no country colors (they would darken the photo), only Tunisia's border as a green line; lots slightly more see-through so the ground shows.
  - Imagery stops at zoom 18 and is enlarged at 19.
- **Glass header**: the map now fills the whole screen and the header floats over its top edge as a light "liquid glass" bar (same recipe as the zone panel, white tint so the AFI logo stays on a light background), with the AFI color strip along its bottom edge. Legend, zoom/basemap buttons and the offline notice use the same light glass. The zone panel, legend and camera keep clear of the header (`HEADER_INSET` in `MapPanel.tsx`).
- Phone: offline notice shortened to "Fond de carte hors ligne".
- Files: `LeafletMap.tsx`, `MapPanel.tsx`, `ZonePanel.tsx`, `AppShell.tsx`, `AppHeader.tsx`, `globals.css`.
- Checks: `tsc`, `lint`, `build` OK; 1440×900 (plan, satellite, reload keeps satellite) and Pixel 7, no console errors.

### Step 3g — Glass Dalila pop-ups, more transparency — TESTING (not committed)

- **Dalila pop-ups in light glass**: the chat window (messages, answer cards, suggestions, input field and the "Sur la carte" line all semi-transparent) and the "Une question ?" hint. On phone the full-screen chat is glass too.
- **Dalila bubble**: glass rim (the old white ring), her head fully opaque inside.
- **Header**: top margin 8 → 12 px (`HEADER_INSET` 64 → 68).
- **20 % more transparency on every glass surface** (opacity × 0.8): blue glass 58–67 %, light glass 53–64 %. Blur raised 22 → 26 px, and a soft text shadow in the blue glass, so text stays readable.
- Files: `globals.css`, `AppHeader.tsx`, `MapPanel.tsx`, `ChatPanel.tsx`, `ChatLauncher.tsx`, `MessageBubble.tsx`, `Composer.tsx`, `ChatBlocks.tsx`.
- Checks: `tsc`, `lint`, `build` OK; 1440×900 (bubble, chat with an answer) and Pixel 7, no console errors.

### Step 3h — Readable map labels, bevelled header, bigger logo — TESTING (not committed)

- **Map labels readable again in "Plan"**: the blue duotone filter now has 4 stops, so dark map text and roads become a deep AFI navy instead of a mid blue (stays readable under the country colors); Tunisia's green is lighter (`#c2e6c9`). Tuned on the real OSM France tiles.
- **Header bevel** (Photoshop "bevel & emboss" look, `.dz-bevel`): light upper/left inner edge, shaded lower/right inner edge, inner glow on top and shade at the bottom, on top of the light glass.
- **AFI logo ×1.33** (40 → 53 px high); header 56 → 64 px high to fit it (`HEADER_INSET` 68 → 76).
- Files: `LeafletMap.tsx`, `MapPanel.tsx`, `AppHeader.tsx`, `ChatLauncher.tsx`, `globals.css`.
- Checks: `tsc`, `lint`, `build` OK, no console errors.

## Step 4 — Chat MVP (demo mode, no backend) — TESTING

**What works**
- Welcome screen (mascot, intro, suggestion chips built from real zone names, "Mode démonstration" notice).
- User / assistant bubbles, `dir="auto"` (Arabic renders RTL), subtle entrance animation (off with reduced motion).
- Composer: Enter sends, Shift+Enter new line, grows to ~5 lines, send disabled when empty/whitespace or while Dalila answers, 500-char limit (contract).
- "Dalila écrit…" typing dots, then the text streams word by word, then cards appear. Auto-scroll to the latest message.
- "Nouvelle conversation" clears the chat (and cancels a pending answer).
- Structured answers (no raw JSON): zone cards (FR + AR name, number of lot shapes, "Voir sur la carte"), lot lists (number, surface or "surface non renseignée", "Localiser", "Voir les N autres lots sur la carte"), source line, follow-up suggestion chips.
- Labels: "MODE DÉMO" badge in the chat header (tooltip: no AI is used), "Réponse de démonstration · données locales AFI" under each demo answer.

**Mock conversation engine** (`lib/chat/mockEngine.ts`, keyword rules, French answers)
| Question type | Answer, and where the facts come from |
|---|---|
| Zone name in the message (FR or AR, e.g. "Ben Arous", "بن عروس", "Mghira", "Sfax") | Zone card(s). Exact name first, then name without numbering (Mghira → 5 zones), then a place word inside a name (Sfax → Ghriba Sfax). Lot-shape count from local lots. |
| "lots" + zone, or "lots" with a zone selected on the map | Count of lot shapes + first 6 lots (natural order) with surface when known |
| "surface", "ce lot", "le lot" | Selected lot's number and surface (`LOT_SUP_LOTIS`); otherwise asks to click a lot |
| "cette zone", "la zone" | Selected zone card; otherwise asks to pick one |
| "Quelles zones…", "zones disponibles" | "147 zones, 86 with lot shapes" + 6 zone cards; says availability is not in the demo data |
| "Je cherche un terrain…" without a known name | Asks for a zone/city name, with suggestions |
| Prix, disponibilité, statut, vendu, réservé… | Says it is not in the demo data + AFI contact |
| Contact | Validated AFI answer `chatbot_connaissances` #3, quoted as is, source shown |
| "Qu'est-ce que l'AFI ?" | Validated AFI answer `chatbot_connaissances` #4, quoted as is, source shown |
| "Comment utiliser Dalila ?", aide | What the demo can do + suggestions |
| Bonjour / salut / مرحبا, merci | Greeting + suggestions / thanks |
| Anything else (e.g. weather) | "Je n'ai pas compris" + what it can do + suggestions; for Arabic text it says the demo mainly understands French and zone names |

Never stated: prices, availability, status meanings, zone characteristics. Every number shown comes from local AFI data.

**Local AFI data used**: `public/local-data/zones.json`, `lots/<zoneId>.json`, `lots/index.json`, and new `knowledge.json` (2 validated answers, ids 3 and 4, exported by `npm run data:local`). Read through `lib/mock.ts` (cached per zone).

**Zustand integration** (`lib/store.ts`, single source of truth): added `focusLot(zoneId, lotId)` (select zone + lot together) and `panel` / `setPanel` (phone/tablet panel, used by the header and by chat buttons, so "Voir sur la carte" / "Localiser" switch to the map on small screens). The chat reads the current selection when a question is sent (context sent with each question) and shows it in a chip above the input ("Sur la carte : BEN AROUS · Lot 115", ✕ to clear). Clicking a lot on the map updates the chip, so "quelle est la surface de ce lot ?" answers about it.

**Architecture / future backend**
- `lib/chat/types.ts`: `ChatMessage`, `ChatBlock` (zones, lots, lot, source, suggestions), `ChatService` interface (`send(input, {onToken, onDone, onError}, signal)`, `suggestions()`), mirroring the contract (streamed text, then a final event).
- `lib/chat/mockService.ts`: mock `ChatService` (delay, word-by-word streaming, abortable).
- `lib/chat/service.ts`: the only switch: `USE_MOCK ? mockChatService : backendChatService`. `backendChatService` currently answers "Le serveur de Dalila n'est pas encore connecté". Step 9: replace it with an SSE client for `POST /chat` that maps `tags` (`[[ZONE:id:nom]]`, `[[LOT:id:nom]]`, `[[CHOIX:texte]]`, `[[PDF:url:libelle]]`) and `sources` to `ChatBlock`s; no UI change needed.
- `lib/chat/useChat.ts`: conversation state (messages, busy, send, reset, history capped at 20, message at 500 chars).
- UI: `components/chat/ChatPanel.tsx`, `MessageBubble.tsx`, `ChatBlocks.tsx`, `Composer.tsx`. No conversation logic in components.

**Files**: new `lib/chat/{types,text,mockEngine,mockService,service,useChat}.ts`, `lib/useZones.ts`, `components/chat/{ChatBlocks,MessageBubble,Composer}.tsx`, `public/local-data/knowledge.json`; modified `components/chat/ChatPanel.tsx`, `components/layout/AppShell.tsx` (panel from store), `components/layout/AppHeader.tsx` (Panel type), `lib/store.ts`, `lib/mock.ts`, `scripts/build-local-data.mjs`, `app/globals.css`. Map files unchanged. No new dependencies. No backend files.

**Tests** (dev server, mock mode, no backend running)
- `npx tsc --noEmit` OK, `npm run lint` OK (0 warnings), `npm run build` OK.
- 15 questions run in the browser (table above): all gave the expected answer type. Checked against SQL: Ben Arous lot 1 = 10 214 m², lot 2 = 4 998 m² (LOT_ID 2032, 2542).
- Real keyboard: Shift+Enter inserted a new line ("Bonjour\nquelle est la surface de ce lot ?"), Enter sent it. Empty / spaces-only: send disabled.
- Chat → map: "Voir sur la carte" selects and zooms the zone; "Localiser" selects and highlights the lot; map card and chat chip agree.
- Map → chat: clicked lot 115 on the map, asked "quelle est la surface de ce lot ?" → "Le lot 115 … 4 200 m²".
- Phone 375×812: welcome, suggestion → lots answer → "Localiser" switches to the map with the lot highlighted; back to "Dalila" keeps the conversation; "Nouvelle conversation" clears it. Tablet 768×1024 and desktop 1280×800 / 1440×900: no horizontal overflow.
- Console: no errors except the expected `ERR_CONNECTION_REFUSED` of the status ping to :8000.

**Known limitations**
- Keyword matching, not language understanding: rephrased questions may fall to "Je n'ai pas compris". Answers are in French only (Arabic zone names are recognised; Arabic/Tunisian sentences are not).
- `backendChatService` is a placeholder: with `NEXT_PUBLIC_USE_MOCK=false` the chat shows "serveur pas encore connecté" (code path only, not tested in the browser this step).
- The source line shows the knowledge-base id, not a document/article (step 7).
- No feedback buttons yet (step 8).

**How to test**
1. `cd frontend` → `npm run dev` → http://localhost:3001.
2. Click "Quelles zones sont disponibles ?" → 6 zone cards → "Voir sur la carte".
3. Type "Afficher les lots de Ben Arous" + Enter → lot list → "Localiser" on a lot.
4. Click another lot on the map, then ask "Quelle est la surface de ce lot ?".
5. Try "Mghira", "Je cherche une zone à Sfax", "بن عروس", "Quel est le prix ?", "Qu'est-ce que l'AFI ?", "Comment contacter l'AFI ?", "Quelle est la météo ?".
6. Shift+Enter for a new line; "Nouvelle conversation" to clear.
7. Narrow the window to phone size and repeat 3: "Localiser" switches to the map.

## Creative pass — Dalila reacts to the map (idea #7) — TESTING (not committed)

Brief: pick 1 mandatory, 1 rejected, 1 to build from 50 ideas. Choices and the roadmap for the other 47: `frontend/PRODUCT_ROADMAP.md`. Mandatory: #49 transparent sources and availability. Rejected: #4 animated facial expressions. Built: #7 contextual reactions.

**What it does**
- Select a zone or a lot on the map (marker, zone list, lot list or lot shape): after ~0.5 s a light-glass speech card appears next to Dalila's bubble, and the bubble pulses twice.
  - Zone: "BEN AROUS : 131 lots sur le plan." (or "je n'ai pas encore le plan des lots"), Arabic name, questions "Que savez-vous sur …", "Afficher les lots de …" (only if the zone has lots), "Quel est le prix du terrain à … ?".
  - Lot: "Vous regardez le lot 2 de BEN AROUS : 4 998 m²." (surface only when > 0), questions "Quelle est la surface de ce lot ?", "Ce lot est-il disponible ?", "Afficher les lots de …". With the real backend, the lot status is shown as "Statut (base AFI)" only for its documented values (available / auction / unavailable); local data has no status meaning, so none is shown.
  - Loading ("Je regarde cette zone…") and error ("Je n'arrive pas à lire cette zone") states.
- One click on a question opens the chat and asks it (`store.askDalila` → `pendingQuestion`, sent by the chat when it is free). "Poser une autre question sur …" just opens the chat.
- The card stays quiet when the chat is open, when the selection came from the chat itself ("Localiser", "Voir sur la carte"), after ✕, and leaves on its own after 14 s (paused while the pointer is on it). It replaces the "Une question ?" hint while shown. Reduced motion: no animation.
- Inside the chat, the "Sur la carte : …" line now has the same contextual questions as chips.
- Supporting fix: the demo engine now answers a zone price question with the published `prixunitaire` (the same figure the zone panel already shows) instead of "prices are not in the data". Lot prices and availability are still never stated.

**Files**: new `components/chat/DalilaReaction.tsx`, `lib/chat/context.ts`, `frontend/PRODUCT_ROADMAP.md`; changed `components/chat/ChatLauncher.tsx` (card + bubble pulse), `components/chat/ChatPanel.tsx` (pending question, contextual chips), `components/chat/ChatBlocks.tsx` (marks chat-made selections), `lib/store.ts` (`selectedBy`, `pendingQuestion`, `askDalila`, `takeQuestion`, `markChatSelection`; existing actions unchanged), `lib/chat/mockEngine.ts` (zone price), `app/globals.css` (`.dz-reaction`, `.dz-bubble-notice`). Map, zone panel, layout, API layer and backend untouched. **No new dependencies.**

**Tests**: `tsc` OK, `npm run build` OK. `npm run lint`: 1 error, **pre-existing** in `components/map/MapPanel.tsx:62` (setState in effect for the saved basemap, from `ecf1ee6`; confirmed on the clean tree) — not touched. Browser (mock mode): zone from the list → zone card; lot from the panel → lot card (Ben Arous lot 1 = 10 214 m², lot 2 = 4 998 m², lot 4 = 7 943 m², lot 5 = 7 976 m², as in afi.sql); chip → chat opens and answers; card hidden while chat open; in-chat chips answer; "Localiser" from the chat and closing the chat → no card; price question on Ariana Aéroport → 100 DT/m²; 1440×900 (card next to the bubble, no overlap) and 375×812 (card above the bubble, no horizontal overflow). No console errors (except the expected status ping to :8000).

**Limits**
- With `NEXT_PUBLIC_USE_MOCK=false`, the questions go to the chat, which still answers "serveur pas encore connecté": the SSE client for the real `POST /chat` (backend now ready) is the next frontend task.
- The reaction text is built in the frontend from data facts; the backend could later send its own short summary.
- On phone the card covers part of the zone sheet for up to 14 s (✕ closes it).

## Transformation — new design + backend contract integration (27 Nov, evening) — TESTING (not committed)

### Audit (backend code read, not only docs)
- **Endpoints** (`backend/app/main.py`, `map_routes.py`, `schemas.py`): `GET /health` → `{status}`; `GET /zones` → `ZoneOut[]` `{id:int, name_fr, name_ar|null, governorate|null, lat, lng, price_m2|null}` (backend: only `zone_show = 1`, 50 zones); `GET /zones/{id}` → `ZoneDetail` (+ `surface_total_m2`, `surface_amenagee_m2`, `lots{total,available,auction,unavailable}`, `amenities[{kind_fr,kind_ar,label_fr,label_ar,distance,unit,value}]`, `services[{category,name,distance_km}]`, `documents[{title,url}]`), 404 unknown zone, 503 DB down; `GET /zones/{id}/lots` → `LotOut[]` `{id:int, num, surface|null, status: available|auction|unavailable, coordinates: GeoJSON Polygon|MultiPolygon|null}` (only `LOT_NATURE = 1`).
- **POST /chat**: body `{message 1..500, history ≤20 × {role, content ≤4000}, lang?}`; sse-starlette stream, CRLF, `event: token` / `data: {"text"}` (tags never split), then one `event: final` / `data: {message, lang, script: latin|arabic, tags, sources, log_id}`; 422 `{error, fields}`, 500 `{error}`.
- **Tags** (`app/tags.py`): `{type: ZONE|LOT|CHOIX|PDF, raw, id?, label, url?}`; the agent replaces ZONE/LOT tags whose id is not in tool results by their label. **Sources**: `{title, ref?, url?}`; today only "Base de données AFI · zones et lots" when DB tools ran; `search_knowledge` is still a stub (returns []), so many answers have no source.
- **Status rule**: available = `LOT_ETAT 1 AND LOT_NATURE 1 AND no promoter AND no contract date`; `auction` exists in the contract but is never produced (0).
- **Mismatches / missing**: no endpoint for "zones that have lot shapes"; `/chat` has no "map selection" field (contextual questions must name the zone and lot); backend `/zones` has 50 zones vs 147 with coordinates in afi.sql; documents need local PDFs or `DOCS_BASE_URL`; `zone_show = 0` zones can appear in answers but not on the map.

### Design direction
Calm, warm, credible: ivory surfaces (`#f5f2eb` / `#fffdf8`), charcoal-green ink (`#1d2622`, 13.9:1), deep forest green for actions and selection (`#1f4d3f`, 8.6:1), sand/stone neutrals, one copper accent (`#9c5426`, 5.1:1) only for what the user picked. Status colors: available green, auction amber, not available stone. AFI identity kept through the logo and its 5-color strip under the header (used once). System fonts (Segoe UI / Helvetica / Arial), Tajawal for Arabic, nothing downloaded. Glass and blue duotone removed; one soft shadow level; small radii.

### What changed
- **Layout**: docked header (logo, product name, breadcrumb "Toutes les zones › Zone › Lot", data-mode badge, "Demander à Dalila") → map with a docked discovery panel on the left (≥ 1024 px) or a bottom sheet (tablet, phone). Map controls moved top right (the bottom-right corner belongs to Dalila).
- **Discovery panel** (`ZonePanel.tsx`, rewritten): search (FR/AR/governorate), governorate select, "Prix publié", "Plan des lots" (demo only); calm list (name, Arabic name, governorate · price). Zone view = progressive disclosure: name, governorate, primary actions (Demander à Dalila, Itinéraire), essentials (price, available lots / total, surface + developed), availability bar; then collapsible sections: Lots (status dot, surface, "Disponibles" filter, sort, search), Accès et infrastructures, Services à proximité (nearest per category), Documents officiels, Prochaine étape (validated AFI contact n° 3, source shown). Selected lot card in copper with status and "Poser une question sur ce lot".
- **Map**: warm-grey base map, forest-green zone markers, quiet ivory clusters, copper selected zone; lots colored by **status** (fallback: surface classes when no status), dark thin outlines, status in tooltips; legend adapts (markers / statuses).
- **Dalila**: new welcome (3-step journey, starters, honest data note); messages without heavy bubbles; thinking text ("Dalila consulte les données de l'AFI…"); backend answers rendered from the exact `message` with tags as chips/links/choice buttons; **sources under every live answer**, "Aucune source citée…" when the list is empty; demo answers labeled "Réponse de démonstration · données locales AFI, sans IA"; friendly errors with "Réessayer"; interrupted streams keep the partial text, marked incomplete. Reaction #7 refined: desktop card beside the bubble (facts: lots / available, lot surface and status), phone/tablet one-line bar under the header (never over the zone sheet).
- **Backend integration**: `lib/api.ts` (`getZones`, `getZoneDetail`, `getZoneLots`, friendly `apiErrorText` for 0/404/503), `lib/types.ts` aligned with `schemas.py`, `lib/chat/sse.ts` (fetch + ReadableStream parser: CRLF/LF/CR, chunk boundaries, comments, multi-line data; one of final/error always called), `lib/chat/service.ts` real `POST /chat` (no fallback to demo answers in live mode), history ≤ 20 and content ≤ 4000, double-send guard.
- **Demo data** (`scripts/build-local-data.mjs`, rewritten): same shapes and rules as the backend (`LOT_NATURE = 1`, status rule, governorate names from `backend/data/gouvernorats.json`, amenities kinds, services); new `details/<id>.json`; a lots file for every zone; `countries.json` is no longer deleted by the script. Personal data (promoter, contracts) only used to compute the status, never written.

### Files
New: `lib/chat/sse.ts`, `components/chat/RichAnswer.tsx`, `lib/afiContact.ts`, `public/local-data/details/*` (147). Rewritten: `components/map/ZonePanel.tsx`, `components/map/MapPanel.tsx`, `components/layout/AppHeader.tsx`, `AppShell.tsx`, `components/BackendStatus.tsx`, `components/chat/ChatPanel.tsx`, `MessageBubble.tsx`, `lib/api.ts`, `lib/mock.ts`, `lib/types.ts`, `lib/chat/types.ts`, `service.ts`, `useChat.ts`, `scripts/build-local-data.mjs`, `app/globals.css` (tokens + styles). Modified: `LeafletMap.tsx`, `mapUtils.ts`, `DalilaReaction.tsx`, `ChatBlocks.tsx`, `Composer.tsx`, `mockEngine.ts`, `mockService.ts`, `context.ts`, `store.ts`, `public/local-data/lots/*`, `zones.json`. Removed: `components/map/MapSelectionCard.tsx` (unused). No backend file touched. No new dependency.

### Tests (actually run)
- `npx tsc --noEmit` OK, `npm run lint` OK (0 problems; the earlier `MapPanel.tsx:62` error is gone because the basemap preference now uses `useSyncExternalStore`), `npm run build` OK.
- **SSE contract test** (Node script against a local server writing the exact sse-starlette format): 20 streams with random 1–23-byte chunking (UTF-8, CRLF and JSON split) → tokens == final message, tags/sources/log_id parsed; 422 → "invalid"; 500 → "server"; stream cut before final → "interrupted" with partial text; server down → "backend_not_connected"; parser edge cases. All passed.
- **Live mode in the browser** against a **local contract fake** (not the real backend: no Python/MariaDB on this laptop; same routes/shapes/SSE, data from local-data): zones/details/lots loaded through the API, header "Données AFI en direct"; answer with ZONE/LOT/PDF/CHOIX tags → zone and lot chips select on the map (breadcrumb "Toutes les zones › BEN AROUS › Lot 2"), PDF link, choice buttons send; sources shown; empty sources → honest line; unknown zone id → plain label; `javascript:` URL not linked; 500 → error + Réessayer; cut stream → partial text + "interrompue" + Réessayer (retry resends); server stopped → "Serveur indisponible", map error card, chat "Je n'arrive pas à joindre le serveur". **Not tested against the real backend.**
- **Demo mode**: zone/lot selection, details (Ariana Aéroport: 100 DT/m², 1 available / 159, 11 amenities, 11 services), reaction card/bar, chat chips → answers with lot status and the rule note.
- **Layouts** (DOM measurements, no horizontal overflow at every size): 1920×1080, 1440×900, 1366×768 (panel, legend, controls, Dalila card and chat window do not overlap; controls shift left when the chat opens), 768×1024 and 390×844 / 360×740 (bottom sheet, one-line Dalila bar under the header, controls below it, full-screen chat). Screenshots on desktop are cropped by the browser tool at this DPI, so desktop checks are measurements, not pictures.
- Not tested: real offline map tiles (no network cut possible here), real keyboard on a phone, real backend.

### Known limits / next steps
- Real backend not run locally: test `NEXT_PUBLIC_USE_MOCK=false` on a machine with the backend before the demo.
- Sources are mostly empty until `search_knowledge` is implemented (SEARCH owner); the UI says so plainly.
- Backend proposals (for the backend owner, not done): optional `zone_ids_with_shapes` (or `has_lots` in `/zones`), and optional context field in `/chat` for the selected zone/lot.
- On phones, the bubble can cover the right end of the last list row (list has bottom padding so every row can be scrolled clear).
