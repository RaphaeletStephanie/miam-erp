# Changelog
## 1.0.3 — 2026-12-01
- Générateur de recettes autonome : connexion intégrée à la page, configuration Supabase (URL + clé publishable) dans le fichier, page exclue du proxy, route `/api/generateur-config` supprimée. Il ne dépend plus du code de l'outil ; session toujours partagée (cookies).
- Landing : la carte « Générateur recettes » redevient un lien vers la page.
## 1.0.2 — 2026-12-01
- Migration `006_is_fictitious` : marqueur `is_fictitious` sur `ingredients` et `recipes`.
- Données fictives exclues de tous les calculs (`excludeFictitious`, `lib/engine/fictitious.ts`, testé) via `loadCatalog` ; visibles dans le référentiel (`withFictitious: true`) et dans le générateur (mention « Fictive »).
- Reprise de miam-test (01/12/2026) : 84 matières → `ingredients` (prix le plus récent, réel prioritaire), 38 recettes (étapes, fiche ingrédients, DDM, ustensiles) + 268 lignes de nomenclature, toutes marquées fictives. Identifiants conservés.
- Règle levée : données fictives autorisées en base si marquées (CLAUDE.md).
## 1.0.1 — 2026-12-01
- Générateur de recettes intégré (`public/generateur-recettes.html`) : même connexion que l'outil (session Supabase partagée par cookies, page protégée par le proxy) ; carte « Générateur recettes » de la landing = formulaire de connexion qui ouvre le générateur.
- Enregistrement dans le schéma miam-erp : `recipes` (fiche : `sheet_ingredients`, `steps`, `utensils`, DDM, `tips`, type Produit fini / Pâton), `recipe_items` (lignes ingrédients converties en g/ml ; sous-recettes saisies dans l'outil conservées), `ingredients` (retrouvé par nom, sinon créé à 0 € HT à compléter).
- Config publique servie par `/api/generateur-config` (URL + clé publishable, aucun secret dans le dépôt).
## 1.0.0 — 2026-12-01
Nouvelle application (remplace le prototype et l'ancien dépôt `miam`, conservé intact).
- Schéma Supabase 18 tables + RLS co-gérants, seed (profils, boutique, équipements, 6 formules, scénarios BP).
- Moteur `lib/engine` testé (26 tests).
- Modules 1 à 7 : Référentiel, Équipements, Production (plan J-2, backflushing, planning croisé), Ventes (POS, abonnements, distributeurs, revendeurs Devis→BL→Facture groupée, ateliers B2C/B2G), Stocks/HACCP/Clôture, Pilotage flash & réappro, Business Plan 3-5 ans multi-scénarios + export JSON/Markdown.
- Repris de l'existant : charte crème/brun (tokens), clients Supabase SSR, proxy d'authentification, conventions de formatage FR.
