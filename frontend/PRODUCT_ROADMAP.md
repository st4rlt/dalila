# Dalila — product choices and frontend roadmap

Written 27 Nov 2026, from commit `ecf1ee6` (PR #1). Frontend only. The 50 ideas come from Jihed's brief.

## The three choices

| | Idea | Decision |
|---|---|---|
| **A. Mandatory** | **#49 Transparent data sources and availability** | Must be part of Dalila. She speaks for a public agency: every number, availability label and source must show where it comes from (AFI database, validated AFI answer, cahier des charges article), and demo data must always look different from real data. One wrong price or "free" lot that is already sold costs more trust than any design can earn. It is also a hard rule in `CLAUDE.md`. Needs the real `sources` and `tags` of `POST /chat` (backend integration step), so it is not built today. |
| **B. Rejected** | **#4 Animated facial expressions** | We have one static mascot image. Expressions mean drawing or generating new artwork; a moving face in front of investors reads as a toy, not a public-service tool, and it is the fastest way to look uncanny. Personality comes cheaper and safer from what Dalila says and when she speaks (#6, #7, #8). |
| **C. Built now** | **#7 Contextual reactions to selected zones and lots** | The moment that turns "a map with a chatbot" into a companion: select a zone or a lot and Dalila notices it, tells you the facts she really has, and offers 2–3 one-click questions about that place. Reuses the existing store, data layer and chat; no new dependency, no backend change; works with demo data and with the real API. |

## Roadmap for the other 47 ideas

### P1 — Next (frontend work on data and endpoints that already exist)
| # | Idea | Why now / depends on |
|---|---|---|
| 21 | Deep Dalila ↔ map integration | Real `/chat` `tags` (`ZONE`, `LOT`) → fly to and highlight on the map. Needs the SSE client (`lib/chat/service.ts`). |
| 26 | Highlight matching zones | Zones returned by `search_lots` / tags lit on the map. Same dependency as #21. |
| 29 | Rich zone-detail experience | `GET /zones/{id}` already returns amenities, services, documents, lot counts. |
| 17 | Contextual suggestions | Extend #7: follow-up chips from `[[CHOIX:…]]` tags and the last answer. |
| 8 | Animated thinking state | Small, improves perceived speed while the LLM works (a few seconds). |
| 19 | Arabic, French, English with proper RTL | Backend answers in the user's language; UI labels still French only. |
| 45 | Intelligent empty states | e.g. "no lot plan for this zone → ask Dalila about its documents". |
| 46 | Accessibility | Keyboard path through map, panel and chat; contrast on glass surfaces. |
| 47 | Complete mobile-first experience | Bottom sheet + full-screen chat exist; polish gestures and sizes. |
| 48 | Contextual help from Dalila | Short tips the first time a feature is used. |
| 22 | Interactive zone cards | Chat cards with key figures (price, lots, documents) from `/zones/{id}`. |
| 2 | Interactive welcome experience | First-visit welcome that starts on the map, not on an empty chat. |

### P2 — After the demo (needs backend search features or more design time)
| # | Idea | Depends on |
|---|---|---|
| 14 | Natural-language search | Agent `search_lots` (exists) + results shown as map filters. |
| 11 | Understand the user's project type | Agreed list of project types with AFI. |
| 12 | Ask one question at a time | Guided flow on top of #11. |
| 13 | Visual project-selection cards | Same as #11. |
| 15 | Summarize the search intent | Structured criteria from the agent. |
| 16 | Edit search preferences | Same as #15. |
| 18 | Visual search journey progress | Guided flow (#12). |
| 20 | Search priorities from available criteria | Ranking rules agreed with AFI. |
| 23 | Zone comparison | Backend `compare_zones` (planned). |
| 24 | Interactive lot explorer | Real lot status (backend rule exists) + filters. |
| 25 | Guided map exploration | Content: what to show first. |
| 27 | Redesigned visual filters | Governorate / surface / price filters mirroring `search_lots`. |
| 28 | Geographic discovery by region | Governorate names (backend has them; local data does not). |
| 30 | Map focus mode | Design only. |
| 43 | Immersive zone details | Photos/documents from AFI (not in the data). |
| 50 | Guided next steps from AFI procedures | Validated procedure texts (knowledge search). |
| 6 | Consistent personality and multilingual tone | Backend prompt + UI copy guide. |
| 10 | Guided storytelling | Content + design. |
| 9 | Elegant success moments | After real actions exist (save, contact). |
| 44 | Smooth micro-interactions | Polish pass. |
| 41 | Premium AFI design system consolidation | Merge the glass / panel styles into documented tokens. |
| 42 | Dynamic layouts by journey | After #11–#18. |

### P3 — Later (accounts, consent, storage or new assets)
| # | Idea | Depends on |
|---|---|---|
| 31 | "My project with Dalila" workspace | User accounts, storage. |
| 32 | Saved zones | Storage (local first, then account). |
| 33 | Saved lots | Same. |
| 34 | Recent activity timeline | Same. |
| 35 | Remembers preferences, with consent | Consent flow + #40. |
| 36 | Resume previous search | Storage. |
| 37 | Smart follow-up suggestions (memory) | #35. |
| 38 | Personalized dashboard | Accounts. |
| 39 | Comparison workspace | #23 + storage. |
| 40 | Privacy and memory controls | Required before any of #31–#39. |
| 1 | Living Dalila avatar | New artwork. |
| 3 | Floating companion across the interface | Partly exists (bubble + #7); more needs a multi-page product. |
| 5 | Voice interaction | Web Speech API (planned in the tech stack); Tunisian recognition is weak. |
