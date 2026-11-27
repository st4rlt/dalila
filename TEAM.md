# Team split — backend (27–28 Nov)

Two people, each with Claude Code. **Start every Claude session with:**
"Read CLAUDE.md, TEAM.md and PROGRESS.md. I am the <AGENT | SEARCH> owner."

Feature freeze: **Sat 10:00**. After that, bug fixes and tests only. Demo Sat 14:00.

## Who owns what (only edit your own files)

| Owner | Files | Job |
|---|---|---|
| **AGENT** (ST4RLT) | `backend/app/*`, `backend/agent/*`, `backend/tools/db.py`, `backend/tests/test_api_*.py`, `test_places.py`, `test_db.py`, `test_guards.py` | map endpoints, DB tools, LangGraph agent, guards, language/arabizi |
| **SEARCH** (teammate) | `backend/tools/knowledge.py`, `backend/scripts/build_index.py`, `backend/tests/test_knowledge.py` | semantic + keyword search over cahiers des charges and validated answers |
| **FRONTEND** (Souhail) | `frontend/*` | map + chat UI |
| Shared (small edits, pull first) | `requirements.txt`, `app/config.py`, `.env.example`, `PROGRESS.md`, `tests/questions.csv` | add lines, don't rewrite |

## The one interface between AGENT and SEARCH

Already in `backend/tools/knowledge.py` as a stub (returns `[]`), so the agent can call it today:

```python
search_knowledge(query: str, k: int = 5, zone_id: int | None = None) -> list[KnowledgeHit]
# KnowledgeHit = {text, score, title, ref, url, zone_id}
# never raises (return [] on error); [] when nothing is relevant; text <= ~800 chars
```

- `title` + `ref` become the citation and the `sources` field of `/chat`
  (e.g. title "Cahier des charges Ras El Marj 2022", ref "art. 7-2, p. 4").
- Weights from `.env`: `KEYWORD_WEIGHT=0.4`, `SEMANTIC_WEIGHT=0.6` (`settings.keyword_weight`, `settings.semantic_weight`).
  Normalise both scores to 0–1 per query before mixing.
- Model: `intfloat/multilingual-e5-small` (`settings.embedding_model`). Prefix `"query: "` / `"passage: "`.
- Index in `search_index/` (gitignored): numpy vectors + BM25, no Chroma (teammate's hybirdseach.py approach).
  Each machine builds it from `backend/`: `.\.venv\Scripts\python -X utf8 -m scripts.build_index` (needs MariaDB up).
- **Status 27 Nov evening:** teammate's hybrid search (BM25 + e5, alpha 0.6) merged into `tools/knowledge.py`,
  extended to cahiers des charges (by article) + chatbot_sources + citations + zone filter + threshold
  (`MIN_SEMANTIC_SCORE=0.80`). His 12 test questions are in `tests/test_knowledge.py`. Tune weights/threshold there.
- Place names: `agent/places.py` (`find_lot_and_gouv`) already finds zones/governorates by keyword.
  If it finds an exact zone, pass its `zone_id` to `search_knowledge` to filter.
- **Change the signature only after telling the AGENT owner.** Adding fields is fine.

## Git: work on `main`, small commits, no waiting
1. Before starting and every ~45 min: `git pull --rebase origin main`
2. Before each push: `cd backend; .\.venv\Scripts\python -m pytest -q` must pass.
3. `git push origin main`. Add one line to the **Log** in `PROGRESS.md`.
4. Never commit `.env`, `chroma_db/`, `.db` files, or the `datavisualization/` / `retrieverv1/` folders.
5. Conflict in a shared file: keep both sides' lines.

## Timeline and sync points (5-minute check, then keep working)

| Time | AGENT | SEARCH |
|---|---|---|
| now → 18:00 | Step 4: real `/zones`, `/zones/{id}`, `/zones/{id}/lots`, `search_lots`, `zone_details` | First version: semantic search over `data/cahier_text/*.md` with citations |
| **18:00 sync 1** | push | push (even semantic-only). AGENT plugs it into the agent. |
| 18:00 → 20:00 | Step 5: LangGraph agent, topic guard, AFI-contact fallback | Add keyword score + 0.4/0.6 mix; index the 85 validated answers + 150 sources |
| **20:00 sync 2** | Test together: 5 questions (FR, AR, arabizi, EN, off-topic) | |
| 20:00 → 23:00 | Step 6: language/script, arabizi, number guard, `zones_near`, `compare_zones` | Write `tests/questions.csv`: ~40 questions, 8 languages, with expected tool and keywords |
| **23:00 sync 3** | Test runner on questions.csv, list of failures | Fix search failures from the list |
| Sat → 10:00 | Step 8 if time: ontology, `/feedback`, `/admin/unanswered` | Tune weights on the test set |
| **10:00 freeze** | bug fixes only | bug fixes only |

If you're blocked on the other person: use the stub / fake data and keep going. Don't wait.
