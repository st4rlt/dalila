# Dalila 2.0 — AFI Agentic Hackathon

AI assistant for AFI's industrial-land map: answers investors in Tunisian (Arabic letters and arabizi),
French, English, Arabic and more, using only AFI's data.

- `docs/` — tech stack and team plan (`Dalila_Tech_Stack.pdf`), AFI spec, slides
- `data/afi.sql` — AFI demo database (MariaDB)
- `data/cahier_text/` — OCR text of the zone specifications (cahiers des charges)
- `data/cahier_charges/` — the original scanned PDFs (local only, not in Git; ask the team lead)
- `assets/` — AFI logo, brand guide, Dalila mascot
- `backend/` — FastAPI + LangGraph agent (see `CLAUDE.md`)
- `frontend/` — Next.js map + chat

Rules: never commit `.env` or API keys. This repo must stay **private** (AFI data).
