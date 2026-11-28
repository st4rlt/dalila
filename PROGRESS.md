# Dalila 2.0 backend — progress

Demo: Sat 28 Nov 2026, 14:00 (ESPRIT). Feature freeze: Sat 10:00.

| # | Step | Target | Status |
|---|------|--------|--------|
| 1 | Folder structure, requirements.txt, .env.example, PROGRESS.md | | ✅ done |
| 2 | docker-compose (MariaDB 10.11 + afi.sql), real schema | | ✅ done |
| 3 | Fake /chat (SSE) + fake /zones, /zones/{id}, /zones/{id}/lots | 13:00 | ✅ done |
| 4 | Real map endpoints + search_lots, zone_details (AGENT owner) | 18:00 | ✅ done |
| 5 | LangGraph agent (OpenRouter Gemma 4 31B), topic guard, fallback (AGENT) | 20:00 | ✅ done |
| 6 | Language/script detection, arabizi, number guard, zones_near, compare_zones (AGENT) | 23:00 | ✅ done |
| 7 | Hybrid search (keyword 0.4 / semantic 0.6) over cahier_text + validated answers (SEARCH teammate + AGENT) | 18:00 v1, 20:00 full | ✅ done |
| 8a | Test runner + questions.csv, /feedback, /admin/unanswered, /admin/scores | Sat <10:00 | done |
| 8b | Ontology dalila.ttl + find_concept (spec BF16/17/20/22) | Sat <12:00 | done |

Team split, interface and sync points: see [TEAM.md](TEAM.md). BERT fine-tuning: dropped (27 Nov).

## Where we are (27 Nov, evening) — read this first in a new session
- **Not pushed:** step 8b. The user pushes only after seeing the test scores.
- **Running now:** the full LLM test run (`tests.run_tests`, 45 questions). Results are in
  `backend/tests/last_scores.json` (gitignored): per-language score + ids of the failed questions.
- **Next:**
  1. Read the scores and fix the weakest languages (prompt, `agent/language.py`, ontology labels in
     `ontology/core.ttl` then `scripts.build_ontology`).
  2. Rerun only those languages with `--lang`.
  3. Push after the user says yes: `git pull --rebase`, pytest, push.
- **Then, if time before the feature freeze (Sat 10:00):**
  - Spec items not done: learning loop (BF18/19/21: learn synonyms from badly-rated questions, auto-check, undo
    log); OWL reasoner check.
  - Spec deliverables (section 7): a metrics table (response time, numbers accuracy on the test set), a list of
    APIs and models with licence and cost, and a one-page note on known limits.
- **Credit:** OpenRouter has $5 (added 27 Nov). ~$0.002–0.003 per question. Stay on Gemma 4 31B, not Qwen
  (expensive output).
- **Known data issues:**
  - BIR EL KASSAA prixunitaire = 2022 (looks like a year, not a price): ask AFI.
  - The 9 tia.gov.tn links are down (hosting suspended, no Wayback copy). Their text is in chatbot_sources; the
    user said to keep the links.
- **Working rules (user):**
  - Small steps; stop after each one so the user can test.
  - Commit after each working step. Push only when the user approves.
  - Work in one session at a time, so two sessions never edit the same files.

## Notes
- Local Python is **3.10.11** (CLAUDE.md says 3.11+). All the libraries support 3.10, so the code stays 3.10-compatible.
- venv: `backend/.venv` (gitignored). `.env` lives at the repo root; copy it from `.env.example`.
- AFI contact for the fallback comes from the dump (chatbot_connaissances): +216 71 124 260, www.afi.nat.tn,
  9 et 13 rue Chott Mariem, Montplaisir, 1002 Tunis Belvédère.

## Database (real schema, checked 27 Nov)
`docker compose up -d` (first start imports afi.sql in ~30 s). Shell:
`docker exec -it dalila-db mariadb -uafi -pafi afi`

- **zones** (185 rows; 50 with `zone_show=1`): `code_zone` int (no PK), `zone_libelle_francais`, `zone_libelle_arabe`,
  `gouv_id` 1–24, `zone_sup_total`, `zone_sup_amenager`, `prixunitaire` int (0 = unknown, 110 zones > 0),
  `zone_prix_prive`, `zone_lat`/`zone_long` **varchar** (36 zones empty), `zone_show`, `zone_type`, `zone_assainie`.
- **No governorate table.** `gouv_id` = 24 governorates in French alphabetical order (1 Tunis, 2 Ariana, 3 Ben Arous,
  4 Manouba, 5 Béja, 6 Bizerte, 7 Gabès, 8 Gafsa, 9 Jendouba, 10 Kairouan, 11 Kasserine, 12 Kébili, 13 Le Kef,
  14 Mahdia, 15 Médenine, 16 Monastir, 17 Nabeul, 18 Sidi Bouzid, 19 Siliana, 20 Sfax, 21 Sousse, 22 Tataouine,
  23 Tozeur, 24 Zaghouan). Hard-coded map in code.
- **lots** (6579): `LOT_ID` PK, `ZONE_ID` **varchar** (join with `CAST`), `LOT_NUM` varchar, `LOT_SUP_LOTIS` m²,
  `LOT_ETAT` (0–8, 96–101), `LOT_ETAT_INIT`, `LOT_NATURE`, `LOT_PROMOTEUR` (personal data, never expose), `LOT_CONTRAT_*`.
- **lots_kml** (5354): PK (`ZONE_ID`, `LOT_NUM`), `LOT_COORDINATES` = KML text `lng,lat,0 lng,lat,0 …`. 4231 lots match.
- **zone_commodites** (1501): `code_zone`, `zc_libelle_francais`/`_arabe` (e.g. A1 motorway), `zc_distance`, `zc_unite`, `value`.
- **zone_services** (1628): `code_zone`, `categorie` (bank, clinique, college, ecole, faculte, hospital, hotel, lycee,
  parking, poste, restaurant — 148 zones each), `nom`, `lat`, `lng`, `distance_km`.

## Lot status rule (decided 27 Nov)
- `available`: `LOT_ETAT = 1` AND `LOT_NATURE = 1` AND no `LOT_PROMOTEUR` AND no `LOT_CONTRAT_DATE`
- `auction`: not in the DB (last known auctions ended Oct 2026). Kept in the contract; Dalila sends people to AFI.
- `unavailable`: everything else.

## API for the frontend (details: http://localhost:8000/docs)
- `POST /chat` body `{message (≤500), history: [{role: "user"|"assistant", content}] (≤20), lang?}`.
  SSE events: `token` → `{"text": "..."}` (append), then one `final` →
  `{message, lang, script: "latin"|"arabic", tags, sources, log_id}`.
  - `tags`: `[{type: ZONE|LOT|CHOIX|PDF, raw, id, label, url}]`; `raw` is the exact text in `message` to replace.
  - `sources`: `[{title, ref, url}]`.
  - Bad input → 422 `{"error", "fields"}`. Server error → 500 `{"error"}` (never a stack trace).
- `GET /zones` → `[{id, name_fr, name_ar, governorate, lat, lng, price_m2}]` (`price_m2` null = unknown).
- `GET /zones/{id}` → zone fields + `surface_total_m2, surface_amenagee_m2,
  lots: {total, available, auction, unavailable}, amenities: [{label_fr, label_ar, distance, unit, value}],
  services: [{category, name, distance_km}], documents: [{title, url}]`. Unknown zone → 404.
  Amenities also have `kind_fr`/`kind_ar` (Aéroport, Port, Autoroute, Électricité...). DB down → 503.
- `GET /files/cahier_charges/<file>.pdf` serves the local scanned PDFs (23 zones). Other documents are listed
  only if `DOCS_BASE_URL` is set.
- `GET /zones/{id}/lots` → `[{id, num, surface, status: available|auction|unavailable, coordinates}]`.
  `coordinates` = GeoJSON geometry `{type: "Polygon", coordinates: [[[lng, lat], ...]]}` (or MultiPolygon),
  null if the lot has no shape. Matches `LotGeometry` in `frontend/lib/types.ts`.
- `POST /feedback {log_id, useful: bool, comment?}` → `{"ok": true}` (stored in chatbot_logs.avis 1/0).
  Unknown log_id → 404. Use the `log_id` from the `final` event.
- `GET /admin/unanswered?limit=50` → `[{id, question, answer, lang, reason: no_answer|not_useful, comment,
  created_at}]` (Dalila 2 logs only, not yet handled).
- `GET /admin/scores` → `{tests: last run_tests.py result | null, live: {lang: {total, answered, useful,
  not_useful}}}`. If `ADMIN_TOKEN` is set in .env, `/admin/*` needs the header `X-Admin-Token`.

## Run
```
cd backend
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
.\.venv\Scripts\python -m pytest -q
.\.venv\Scripts\python -X utf8 -m tests.run_tests --dry      # language detection only, free
.\.venv\Scripts\python -X utf8 -m tests.run_tests            # 45 questions, 8 languages (uses OpenRouter)
.\.venv\Scripts\python -X utf8 -m scripts.build_ontology     # core.ttl + DB places -> ontology/dalila.ttl
```

## Log
- **Step 1** — `backend/` layout per CLAUDE.md (stub modules), `app/config.py` (settings from `.env`),
  `app/main.py` with `GET /health`, `requirements.txt`, `.env.example`.
- **Step 2** — `docker-compose.yml` (mariadb:10.11, imports `data/afi.sql`, healthcheck, volume `dalila-db`).
  Schema documented above. Open question: which `LOT_ETAT` values mean "available".
- **Step 3** — fake `/chat` (SSE via sse-starlette, `token` + `final` events), fake `/zones`, `/zones/{id}`,
  `/zones/{id}/lots` (3 real zones, invented lots), `app/schemas.py` (contract models), `app/tags.py` (tag parser),
  safe error handlers, `tests/test_api_contract.py` (5 tests pass).
- **Team merge (27 Nov)** — compared with the teammates' folders:
  - `retrieverv1/` (keyword place finder) was ahead of us → now `backend/agent/places.py` +
    `backend/data/gouvernorats.json` (24 governorates, fr/ar/arabizi names) + `backend/data/zonenames.json`
    (185 zones). `find_lot_and_gouv(msg)` → `{lot, gouvs, zones}`. `GOUV_NAMES` gives governorate names for
    `/zones`. Only change: data paths relative to the module. `tests/test_places.py` (15 tests).
    Use: step 4 (`search_lots` by place) and step 6 (arabizi).
  - `datavisualization/` (SQLite copy of afi.sql + row-count notebook): exploration only, nothing to take.
  - Both folders left untracked (not committed). 20 tests pass.
  - Fake zones now use the real Arabic names, coordinates and prices from the DB.
- **Step 4** — real map endpoints from MariaDB (`tools/db.py`): `/zones` = 50 zones with `zone_show=1`
  and coordinates, governorate names, price null when 0; `/zones/{id}` with lot counts, amenities (com_id → kind),
  services, documents (local cahier PDFs served at `/files/cahier_charges/`); `/zones/{id}/lots` = real lots
  (`LOT_NATURE=1`) with status + GeoJSON shape. Agent tools `search_lots(gouv_id, zone_id, min_surface,
  max_surface, limit)` → `{total_available, zones, lots}` and `zone_details(zone_id)` (compact). Counts match the
  old Dalila (Choutrana 145 lots / 0 available, Ras El Morj 54). Only map zones are searched: e.g. Sfax has 0
  available lots on the map (its 36 are in hidden zones). 28 tests pass.
- **Step 5** — LangGraph agent (`agent/graph.py`): `topic_guard` (keywords + place finder, no LLM call;
  off-topic → fixed refusal) → `agent` ⇄ `tools` (max 4 rounds) → answer. Tools for the LLM (`agent/tools.py`):
  `search_lots(governorate, zone, min/max_surface_m2)`, `zone_details(zone)`, `search_knowledge(question, zone)`
  (stub until SEARCH pushes); names resolved to ids by the place finder. Place hints injected in the prompt.
  LLM (`agent/llm.py`): free model, falls back to `LLM_FALLBACK_MODEL` (paid) on 429. Fallback text with AFI
  contact on any error or when all tools return NOT_FOUND. ZONE/LOT tags with ids not in tool results are
  replaced by their label. `/chat` runs the agent, then streams the finished answer in chunks (tags never split)
  so the number guard can check it in step 6. Each question logged in `chatbot_logs` (`provider='dalila2'`,
  `success=0` = unanswered) → `log_id`. Contract tests use a fake agent (no LLM cost). 46 tests pass.
  Tried: FR lots Monastir, price Choutrana, arabizi Gabès, Arabic Monastir, EN Sfax (none), documents (fallback),
  12x7 (refused). Cost of all tries: $0.0006. Known: arabizi answers mix in French words (step 6).
- **Step 6** — `agent/language.py`: keyword detection of fr, en, ar, tn, dz, ly, de, tr + script (latin/arabic);
  short messages ("ok") keep the last user language; one explicit LANGUAGE line per request in the prompt
  (arabizi: Latin letters only, Derja words, style example with N placeholders). `arabizi_to_arabic()` adds an
  Arabic-letter copy of arabizi queries for `search_knowledge`. Number guard (`agent/guards.py`): numbers in the
  answer (outside tags, links, AFI phone; integers < 10 ignored) must appear in tool results, the user's messages
  or the history; on mismatch the agent rewrites once, then fallback. New tools `zones_near(place)` (straight-line
  km, zones with available lots) and `compare_zones(zones)` (price, lots, surfaces, motorway/airport/port).
  Refusal + fallback texts in fr, en, ar, tn (arabizi), de, tr. 62 tests pass. Tried: arabizi Gabès/Choutrana/
  Monastir, Algerian arabizi, German, Turkish (Sfax → nearby zones), compare, total price (not computed).
  Total LLM cost so far: ~$0.004.
- **Step 7** — knowledge search merged from the SEARCH teammate's `retrieverv3` (BM25Okapi + e5-small, min-max
  normalised, alpha 0.6: his set top-1 11/12, recall@3 12/12 on the 85 answers). Extended in `tools/knowledge.py`
  + `scripts/build_index.py`: 2315 passages = 85 validated answers + 440 windows of chatbot_sources (TIA, APIA,
  APII, FIPA, SICAD, with URL) + 1790 cahier passages cut by ARTICLE (zone, year, page; table of contents
  dropped). Numpy exact search, no Chroma. Index in `search_index/` (gitignored, ~4 min to build, needs MariaDB).
  Threshold: e5 cosine ≥ 0.80, and ≥ 0.85 when no keyword is shared (off-topic → 0 hits). Zone = +0.15 boost,
  not a filter (DB "Ras El Morj" vs cahier "Ras El Marj"); the tool adds the zone name to the query. The agent
  writes the query in French (index is French). Model + index load in the background at server start (~25 s).
  Full index: teammate set top-1 9/12, recall@3 10/12. Tried: Ras El Marj height (art. 10 p. 36 + PDF),
  Kasserine height in arabizi, documents in arabizi, incentives in Arabic, mainlevée in English.
  Known: OCR gaps (e.g. Korba setbacks not found → honest AFI contact). 69 tests pass. LLM cost so far ~$0.01.
- **Step 8a** — `app/admin_routes.py`: POST /feedback, GET /admin/unanswered, GET /admin/scores (optional
  ADMIN_TOKEN). `tests/questions.csv`: 41 questions in fr, en, ar, tn (Arabic + arabizi), dz, ly, de, tr, with
  expected keywords from the DB (Choutrana 100 DT/m², Ras El Morj 54 lots) and 7 off-topic ones.
  `tests/run_tests.py` scores per language, writes `tests/last_scores.json`; `--dry` = detection only: language
  39/41, script 41/41. 75 tests pass. Full LLM run waits for the OpenRouter credit.
  Data note: BIR EL KASSAA has prixunitaire = 2022 in the DB (looks like a year, not a price) — ask AFI.
- **Step 8b** — ontology. `ontology/core.ttl` (hand-written, OWL 2 + SKOS): the 9 families of spec IV.5 (Lieu, Lot,
  Secteur, Commodité, Démarche, Incitation, Organisme, Projet, Service AFI), labels in fr/en/ar/de/tr + Tunisian
  (`aeb`, arabizi `aeb-Latn`), Algerian (`arq-Latn`), Libyan (`ayl`); links to the DB by id (comId, codeZone,
  gouvId, connaissanceId). `scripts/build_ontology.py` adds 24 governorates + 50 visible zones -> `ontology/dalila.ttl`
  (1504 triples, committed). `tools/ontology.py`: label matching (accents, Arabic letter forms and prefixes, plural /
  Turkish suffixes), `describe`, `sparql`. Agent: concept hints in the system prompt (free, no LLM call) +
  tool `find_concept` (sector -> body + useful amenities + zones nearest to that amenity via
  `db.zones_by_amenity`; service -> AFI validated answer, cited). Spec examples tried live: "projet de pêche" -> APIA
  + Gabès (port), "el bank 7ab menni wra9a ... kridi" -> attestation d'insertion d'hypothèque, 50 DT, in arabizi.
  CHOIX tags inside a sentence are turned back into text. 104 tests pass. Not done: learning loop (BF18/19/21),
  OWL reasoner check (rdflib parse + SPARQL per family only).
- **Test run 1 (27 Nov night)** — first full LLM run: 41/45 = 91 % (fr 12/12, en 6/6, de 4/4, tr 4/4, ar 4/5,
  tn 7/8, dz 2/3, ly 2/3). All 4 failures: zone names in Arabic letters not found. Fixed in `agent/places.py`:
  Arabic punctuation "؟،؛" split from words ("المرج؟"); a word of 5+ letters also matches with one inner long vowel
  dropped ("الشوطرانة" -> DB "شطرانة"); a full vowel skeleton was tried and dropped (false hits: "مطار" -> Mateur,
  "ميزانية" -> Mazouna). Rerun ar/tn/dz/ly: 19/19. Runner fixed (Tag objects crashed it; errors no longer stop the
  run). `.env`: paid Gemma is now primary (the free one made answers wait up to 45 s): most answers 1-5 s, max 13 s.
- **Deliverables (spec section 7)** — `docs/livrables/` (French, for the jury): `Mesures.md` (final run 27/11
  21:36: 45/45, numbers 20/20, 0 fallback, median 2.7 s, p90 10.6 s, max 17.7 s; language detected 43/45),
  `API_et_modeles.md` (models, services, libraries with licence, cost), `Limites_et_travail_restant.md`
  (one page). Runner now reports time and number accuracy. Real OpenRouter usage so far: $0.058
  (~$0.0005 per question). `chromadb` removed from requirements (unused).
- **New sources (28 Nov)** — AFI website: `scripts/fetch_afi_site.py` reads 20 public French pages of www.afi.nat.tn
  (presentation, missions, services, legal framework, contact, hours, zones, partners, Marhba label...) -> 17 pages
  with text in `data/afi_site/*.md` (org chart is an image; the REST API is closed by the site's security, so plain
  HTML pages, 1.5 s apart). AFI PDFs in `data/documents/` (in Git, served at `/files/documents/`): acquisition form,
  Loi 2016-71 (investment law), AFI Mag hors-série Feb 2025 (names the PDG, Kais Mejri, p. 4); text by page in
  `data/documents_text/*.md` (`scripts/extract_documents.py`, needs pdftotext). Indexed by `build_index.py`:
  website cut by heading (cited "<page> (site AFI)" + link), PDFs by page (cited "p. N", law "art. N, p. N").
  Re-run `scripts.build_index` after pulling.
