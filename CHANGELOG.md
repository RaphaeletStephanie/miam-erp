# Changelog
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
