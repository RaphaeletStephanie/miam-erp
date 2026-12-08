# Changelog
## 1.2.0 — 2026-12-08
- **Rentabilité des ateliers** (migration `014_rentabilite_ateliers`, à appliquer) : temps hors séance, animateurs, coût horaire, énergie four / h, frais fixes de séance, quote-part de charges fixes.
- Règle (Raphaël) : rentabilité toujours calculée à l'effectif maximum de la fiche ; un groupe plus petit ne change pas un forfait, il économise kits et consommables.
- Moteur `lib/engine/workshop.ts` (`workshopProfit`, testé) ; écran `/ventes/ateliers/[id]` : indicateurs, détail par poste, « et si » prix / effectif, résultat selon l'effectif, données manquantes signalées.
## 1.1.0 — 2026-12-07
- **3 niveaux de production** (migration `009_niveaux_production`, appliquée) : N1 Pâtes & pâtons (`PATON`), N2 Préparations & composants (`COMPOSANT`, nouveau), N3 Produits finis (`PRODUIT_FINI`) ; coffrets / abonnements / kits = offres hors niveaux. Règle de nomenclature : N1 ← MP ; N2 ← MP, N1, N2 ; N3 ← MP, N1, N2 ; offres ← N1, N2, N3, coffrets (contrôlée à l'ajout, dans le générateur et signalée ⚠ si une recette existante la viole).
- Recettes : sous-catégorie N1 / N2 (`prep_category`), poids du lot (`yield_weight_g`), perte de fabrication (`process_loss_pct`, réduit le rendement réel), DDM surgelé (`shelf_life_frozen_days`). Sous-recettes saisissables en unités, g ou kg (`recipe_items.unit`).
- Moteur (`lib/engine/levels.ts`, `losses.ts`, `bom.ts`, `production.ts`, testés) : coût de revient par niveau (`costBreakdown`), coût au kg, plan de production en cascade N3 → N2 → N1 avec stock frais puis surgelé (à décongeler) déduits, cuisson qui consomme N1 + N2, synthèse consommations / pertes / écarts d'inventaire.
- Stocks : zone `SURGELE`, mouvements `PERTE_FABRICATION`, `CONGELATION`, `DECONGELATION` ; production : fabrication N1/N2 (frais ou surgelé, pertes), congélation / décongélation ; stocks : vue N1/N2 frais / surgelé et pertes & écarts sur 30 jours.
- Référentiel Recettes & Produits : un encart par niveau + offres ; **sélection multiple** par encart (supprimer avec confirmation — recettes utilisées ailleurs signalées et archivables en 1 clic —, archiver, réactiver, marquer / retirer FICTIF, changer de niveau, changer type / format, dupliquer, export CSV).
- Générateur de recettes : choix N1 / N2 / N3, sous-recettes N1 + N2 selon la règle des niveaux, unités g / kg pour les sous-recettes.
## 1.0.4 — 2026-12-01
- Migration `007_generateur_recettes` : `recipe_items.unit` (g/kg/mL/L/pièce), `ingredients.unit_weight_g` / `density` (conversion poids ↔ volume ↔ pièce), `ingredients.needs_completion`, table `recipe_equipments` (équipements liés à une recette, RLS identique).
- Moteur (`lib/engine/units.ts`, `reliability.ts`, `match.ts`, `bom.ts`) : conversion d'unité vers l'unité moteur de l'ingrédient (`convertToEngineQuantity`, `compatibleUnits`), détection de boucle avant écriture (`wouldCreateLoop`), statut « coût non fiable » (`lineCostReliability`, `recipeUsesUnreliableIngredient`), correspondance approchée (`similarity`, `bestMatch`) — testés (18 nouveaux tests).
- `lib/data/catalog.ts` et la fiche recette (`/referentiel/recettes/[id]`) appliquent désormais cette conversion avant tout calcul de coût (cohérence avec le générateur, aucune formule divergente).
- Générateur de recettes : formulaire relié aux référentiels (ingrédients avec autocomplétion, fictifs visibles avec badge, bio/fournisseur en lecture seule), unités compatibles + conversion automatique (avertissement si impossible), création d'ingrédient manquant (`needs_completion`, sans prix), sous-recettes de type Pâton avec blocage de boucle, allergènes en direct (lecture seule), équipements (sélection multiple → `recipe_equipments`), coût de revient en direct via le moteur compilé (`npm run build:engine`, servi en `/engine/*.js`, aucune duplication), mode secours hors-ligne (ingrédients en texte libre « à lier »). `recipe_items` = source de vérité, `sheet_ingredients` régénéré pour l'affichage.
- Écran « Reprise des recettes » (`/referentiel/recettes/reprise`, lien depuis le référentiel et le générateur) : recettes à fiche non reliée au référentiel, proposition d'ingrédient le plus proche avec score, validation/correction/création ligne par ligne, texte d'origine conservé.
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
