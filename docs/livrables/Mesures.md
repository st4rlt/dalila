# Dalila 2.0 — tableau de mesures

Jeu de test : `backend/tests/questions.csv`, 45 questions en 8 langues :
- 38 questions à répondre, dont 20 dont la bonne réponse est un chiffre de la base ;
- 7 questions hors sujet.

Mesure du 27/11/2026 à 21:36 avec `python -m tests.run_tests` (agent complet, modèle Gemma 4 31B via OpenRouter,
portable sans GPU). Résultat brut : `backend/tests/last_scores.json`.

## Résultat par langue

| Langue | Écriture | Questions | Réussies | Langue détectée | Écriture de la réponse | Temps médian (s) | Temps max (s) |
|---|---|---|---|---|---|---|---|
| Français | latine | 12 | 12 | 12/12 | 12/12 | 3,5 | 17,7 |
| Anglais | latine | 6 | 6 | 5/6 | 6/6 | 1,8 | 7,5 |
| Arabe | arabe | 5 | 5 | 5/5 | 5/5 | 2,6 | 3,7 |
| Tunisien | arabe + arabizi | 8 | 8 | 8/8 | 8/8 | 2,5 | 10,6 |
| Algérien | arabe + arabizi | 3 | 3 | 3/3 | 3/3 | 1,2 | 3,3 |
| Libyen | arabe + arabizi | 3 | 3 | 2/3 | 3/3 | 7,2 | 9,6 |
| Allemand | latine | 4 | 4 | 4/4 | 4/4 | 5,8 | 14,6 |
| Turc | latine | 4 | 4 | 4/4 | 4/4 | 2,4 | 3,9 |
| **Total** | | **45** | **45 (100 %)** | **43/45** | **45/45** | **2,7** | **17,7** |

Une question est réussie quand :
- l'écriture de la réponse est la bonne (arabizi → arabizi, lettres arabes → lettres arabes) ;
- et soit la réponse contient l'information attendue, soit c'est un refus poli pour une question hors sujet.

Les 2 langues mal détectées (une question anglaise courte, une question libyenne proche de l'arabe standard) ont
quand même reçu une bonne réponse, dans la bonne langue.

## Exactitude des chiffres

| Mesure | Résultat |
|---|---|
| Questions dont la réponse est un chiffre de la base (prix au m², nombre de lots) | 20 |
| Chiffre juste dans la réponse | **20/20** |
| Chiffre inventé par le modèle | 0 : le contrôle des chiffres bloque tout chiffre absent des résultats des outils (une nouvelle tentative, puis le contact de l'AFI) |
| Réponses remplacées par le contact de l'AFI | 0 |

## Temps de réponse

Le temps est mesuré du début de la question à la réponse complète, sans compter les refus hors sujet (≈ 0 s, ils
n'appellent pas le modèle).

| Mesure | Temps |
|---|---|
| Médiane | 2,7 s |
| 90 % des questions sous | 10,6 s |
| Maximum | 17,7 s (comparaison de deux zones : plusieurs outils à la suite) |

Dans l'interface, la réponse s'affiche en flux dès qu'elle est prête.

## Évolution

| Date | Score | Changement |
|---|---|---|
| 27/11, 1ʳᵉ mesure complète | 41/45 (91 %) | 4 échecs : des noms de zones écrits en lettres arabes n'étaient pas trouvés (« الشوطرانة » au lieu de « شطرانة », « ؟ » collé au mot) |
| 27/11, 21:36 | 45/45 (100 %) | Variantes d'orthographe arabe et ponctuation arabe corrigées ; modèle payant en premier (le modèle gratuit faisait attendre jusqu'à 45 s) |

## Coût mesuré

| Mesure | Valeur |
|---|---|
| Consommation OpenRouter depuis le début, tests compris | 0,058 $ |
| Coût moyen mesuré | ≈ 0,0005 $ par question |
| Un passage complet du jeu de test (45 questions) | ≈ 0,02 $ |

## Non mesuré

- **Reconnaissance vocale** : la voix n'est pas encore branchée dans l'interface, donc il n'y a pas de taux
  d'erreur à donner.
- **Questions du jury** : elles seront fournies le jour J et seront mesurées avec le même script.
