# Dalila 2.0 — limites connues et travail restant avant la production

## Ce qui marche (démo du 28/11/2026)
- **Questions et réponses**
  - Dalila répond en 8 langues (fr, en, ar, tunisien, algérien, libyen, de, tr), en lettres arabes et en arabizi.
  - Elle répond dans la langue et l'écriture de la question.
- **Faits et sources**
  - Les zones, lots, prix et commodités viennent de la base de l'AFI.
  - Les règles viennent des 23 cahiers des charges, des 85 réponses validées et des 150 extraits officiels, avec
    leur source citée.
- **Contrôles**
  - Tout chiffre affiché doit venir d'un outil : sinon, une nouvelle tentative, puis le contact de l'AFI.
  - Les questions hors sujet sont refusées poliment.
- **Ontologie**
  - Elle couvre les 9 familles de concepts, avec des synonymes dans les 8 langues.
  - Elle relie un besoin au bon service (« la banque me demande un papier » → attestation d'insertion d'hypothèque).
  - Elle relie un secteur à l'organisme compétent et aux zones utiles (pêche → APIA, zones près d'un port).
- **Jeu de test** : 45 questions, voir `Mesures.md`.

## Limites connues
1. **Apprentissage automatique non fait (BF18, BF19, BF21).**
   - Ce qui existe :
     - les questions sans réponse ou mal notées sont enregistrées et listées par `GET /admin/unanswered` ;
     - les avis 👍/👎 sont stockés.
   - Ce qui manque : rien n'est encore appris seul. Il faudrait :
     - proposer des synonymes à partir de ces questions ;
     - les ajouter à l'ontologie seulement si le jeu de test ne baisse pas ;
     - garder un journal des ajouts et pouvoir annuler un ajout.
2. **Voix.**
   - La reconnaissance vocale et la lecture des réponses ne sont pas encore branchées dans l'interface.
   - L'API vocale du navigateur reconnaît mal le tunisien et l'arabizi : il faudra un modèle vocal dédié (par exemple
     Whisper ajusté sur le dialecte).
3. **Jeu de test petit.**
   - 45 questions écrites par l'équipe.
   - Les questions du jury (8 langues, arabizi, voix) seront plus variées : le score réel sera plus bas.
4. **Noms de lieux.**
   - Les zones sont reconnues par une liste de noms et de variantes d'orthographe.
   - Une zone écrite d'une façon jamais vue n'est pas trouvée : Dalila demande alors de préciser.
   - Le nom « Ras El Marj » désigne deux zones (Ras El Morj et Ras El Marj II).
5. **Texte des cahiers des charges.** C'est un OCR de PDF scannés :
   - des symboles sont mal lus (m³ → m°) ;
   - certains articles manquent (par exemple les reculs à Korba).
   - Dalila cite l'article et renvoie au PDF ; si l'article manque, elle donne le contact de l'AFI.
6. **Données de la base à vérifier par l'AFI.**
   - BIR EL KASSAA a un prix de 2022 DT/m² (c'est plutôt une année).
   - Certaines zones n'ont pas de prix publié.
   - Sfax n'a aucun lot disponible visible sur la carte (ses lots libres sont dans des zones masquées).
7. **Sources officielles.**
   - Les 9 pages de tia.gov.tn ne répondent plus (hébergement suspendu, aucune copie dans les archives du web).
   - Leur texte, lu le 23/10/2026, est encore utilisé.
   - Il n'y a pas encore d'état des URL avec relance de la lecture (BF15).
8. **Dépendance à un service externe.**
   - Le modèle tourne sur OpenRouter : il faut Internet, et le service peut être lent ou indisponible.
   - En cas de panne, Dalila donne le contact de l'AFI au lieu d'une erreur.
9. **Sécurité de l'admin.**
   - `/admin/*` est protégé seulement par un jeton optionnel (`ADMIN_TOKEN`).
   - Il n'y a ni comptes, ni rôles, ni limite de débit sur `/chat`.

## Travail restant avant la production
| Priorité | Travail | Effort estimé |
|---|---|---|
| 1 | Boucle d'apprentissage contrôlée (BF18, BF19, BF21) : propositions, contrôle par le jeu de test, journal, annulation | 1 à 2 semaines |
| 1 | Modèle servi chez l'AFI (vLLM sur GPU) pour ne plus dépendre d'OpenRouter ni envoyer les questions dehors | 1 semaine |
| 1 | Jeu de test plus large, venant des vraies questions des investisseurs, et suivi du score à chaque changement | 1 semaine |
| 2 | Voix : reconnaissance du tunisien et de l'arabizi, lecture des réponses avec une voix tunisienne | 2 à 4 semaines |
| 2 | Comptes et rôles (agent de l'AFI, administrateur), limite de débit, journalisation des accès | 1 semaine |
| 2 | Lecture planifiée des sources officielles avec état des URL et relance (BF15), lecture des PDF | 1 semaine |
| 3 | Relire l'OCR des cahiers des charges, ou extraire les articles directement des PDF d'origine | 1 à 2 semaines |
| 3 | Corriger dans la base les prix manquants ou faux, et tenir les variantes de noms de zones avec l'AFI | Avec l'AFI |
| 3 | Services de l'AFI : compléter les fiches (pièces, frais, lieu de dépôt) depuis la page officielle | Avec l'AFI |
