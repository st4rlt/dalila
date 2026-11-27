# Dalila 2.0 — API et modèles utilisés

Un seul service payant : OpenRouter (crédit prépayé de 5 $). Tout le reste est libre et tourne sur un portable,
sans GPU. Versions : celles installées pour la démo (27/11/2026).

## Modèles

| Modèle | Rôle | Où il tourne | Licence | Coût |
|---|---|---|---|---|
| Google Gemma 4 31B (`google/gemma-4-31b-it`) | Agent : comprend la question, choisit les outils, rédige la réponse | OpenRouter (API compatible OpenAI) | Apache 2.0 (modèle ouvert) | 0,20 $ / M jetons en entrée, 0,40 $ / M en sortie : ≈ 0,0005 $ par question (mesuré) |
| Gemma 4 31B gratuit (`:free`) | Secours pendant le développement | OpenRouter | Apache 2.0 | 0 $, mais souvent saturé (erreur 429) : pas utilisé pour la démo |
| Qwen3.8-27B (option, non utilisé) | Alternative à Gemma | OpenRouter | Apache 2.0 | 0,06 $ / M en entrée, 1,96 $ / M en sortie (raisonnement coûteux) |
| `intfloat/multilingual-e5-small` | Recherche par le sens (vecteurs des 2 315 passages) | Local, CPU | MIT | 0 $ |

Pour passer chez l'AFI : servir le même modèle Gemma 4 avec vLLM sur un serveur GPU de l'AFI, qui expose la même API.
On change deux réglages dans `.env` (`OPENROUTER_BASE_URL`, `LLM_MODEL`), sans changer le code.

## Données et services externes

| Service | Usage | Licence / conditions | Coût |
|---|---|---|---|
| OpenRouter | Accès au modèle Gemma 4 | Service commercial, paiement à l'usage | Crédit prépayé de 5 $, limite de 5 $ sur la clé |
| Tuiles OpenStreetMap (`tile.openstreetmap.org`, `tile.openstreetmap.fr`) | Fond de carte | Données ODbL, attribution « © OpenStreetMap » obligatoire ; usage modéré | 0 $ |
| Base de l'AFI (`afi.sql`, copie de démonstration) | Zones, lots, commodités, connaissances validées, sources | Fournie par l'AFI pour le hackathon | — |
| Sources officielles (TIA, SICAD, FIPA, APII, APIA) | Extraits déjà lus, dans `chatbot_sources` | Citées dans les réponses ; pas de lecture automatique pendant la démo | 0 $ |

## Bibliothèques — backend (Python 3.10)

| Bibliothèque | Version | Usage | Licence |
|---|---|---|---|
| FastAPI | 0.162 | API HTTP (`/chat`, carte, avis, admin) | MIT |
| Uvicorn | 0.54 | Serveur | BSD-3 |
| sse-starlette | 3.5 | Réponse en flux (SSE) | BSD-3 |
| Pydantic, pydantic-settings | 2.14, 2.15 | Contrat de l'API, réglages `.env` | MIT |
| LangGraph | 1.2 | Graphe de l'agent (garde du sujet, outils, contrôle des chiffres) | MIT |
| langchain-core, langchain-openai | 1.7 | Appel du modèle et des outils | MIT |
| SQLAlchemy, PyMySQL | 2.0, 1.2 | Accès à MariaDB | MIT |
| sentence-transformers, PyTorch, transformers | 6.3, 2.14, 5.20 | Modèle e5 en local | Apache 2.0, BSD-3, Apache 2.0 |
| rank-bm25 | 0.2.2 | Recherche par mots-clés (poids 0,4 ; sens 0,6) | Apache 2.0 |
| NumPy | 2.2 | Recherche exacte dans les vecteurs | BSD-3 |
| rdflib | 7.6 | Ontologie OWL/RDF (Turtle), requêtes SPARQL | BSD-3 |
| pytest, httpx | 9.2, 0.29 | Tests | MIT, BSD-3 |

## Bibliothèques — frontend

| Bibliothèque | Version | Usage | Licence |
|---|---|---|---|
| Next.js, React | 16.4, 19.3 | Application web | MIT |
| Leaflet, react-leaflet | 1.9, 5.0 | Carte des zones et des lots | BSD-2, Hippocratic 2.1 |
| Zustand | 5.1 | État de l'interface | MIT |
| Tailwind CSS | 4.3 | Styles | MIT |

## Infrastructure

| Outil | Usage | Licence | Coût |
|---|---|---|---|
| MariaDB 10.11 (image Docker) | Base de l'AFI | GPL v2 | 0 $ |
| Docker Desktop | Lance MariaDB sur le portable | Gratuit pour l'usage personnel, l'éducation et les petites entreprises | 0 $ |

## Coût estimé

| Poste | Coût |
|---|---|
| Développement et tests jusqu'au 27/11, 21:36 (mesuré sur OpenRouter) | 0,058 $ |
| Jusqu'à la fin du hackathon (tests, démo, questions du jury : ≈ 600 questions) | ≈ 0,30 à 0,60 $ |
| En production chez l'AFI, via OpenRouter | ≈ 0,50 à 1 $ pour 1 000 questions |
| En production chez l'AFI, modèle servi sur son serveur (vLLM) | 0 $ par question, coût du serveur GPU uniquement |
