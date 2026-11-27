# Dalila 2.0 backend — progress

Demo: Sat 28 Nov 2026, 14:00 (ESPRIT). Feature freeze: Sat 10:00.

| # | Step | Target | Status |
|---|------|--------|--------|
| 1 | Folder structure, requirements.txt, .env.example, PROGRESS.md | | ✅ done |
| 2 | docker-compose (MariaDB 10.11 + afi.sql), real schema | | ⏳ next |
| 3 | Fake /chat (SSE) + fake /zones, /zones/{id}, /zones/{id}/lots | 13:00 | |
| 4 | Real map endpoints + search_lots, zone_details (LOT_ETAT asked) | | |
| 5 | LangGraph agent (OpenRouter Gemma 4 31B), topic guard, fallback | 16:00 | |
| 6 | Language/script detection, arabizi, number guard, zones_near, compare_zones | 19:00 | |
| 7 | Chroma over cahier_text/*.md + 85 validated answers, citations | 21:00 | |
| 8 | Ontology + find_concept, /feedback, /admin/unanswered, test runner | Sat <10:00 | |

## Notes
- Local Python is **3.10.11** (CLAUDE.md says 3.11+). All the libraries support 3.10, so the code stays 3.10-compatible.
- venv: `backend/.venv` (gitignored). `.env` lives at the repo root; copy it from `.env.example`.
- AFI contact for the fallback comes from the dump (chatbot_connaissances): +216 71 124 260, www.afi.nat.tn,
  9 et 13 rue Chott Mariem, Montplaisir, 1002 Tunis Belvédère.

## Run
```
cd backend
.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

## Log
- **Step 1** — `backend/` layout per CLAUDE.md (stub modules), `app/config.py` (settings from `.env`),
  `app/main.py` with `GET /health`, `requirements.txt`, `.env.example`.
