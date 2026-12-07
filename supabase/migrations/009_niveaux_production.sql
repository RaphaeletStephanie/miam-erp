-- 009 : 3 niveaux de production (07/12/2026)
--   N1 Pâtes & pâtons = PATON · N2 Préparations & composants = COMPOSANT (nouveau) · N3 Produits finis = PRODUIT_FINI
--   Offres (hors niveaux) = COFFRET, ABONNEMENT, KIT_ATELIER.
-- Stock frais / surgelé des N1 et N2, pertes de fabrication, sous-recettes saisies en g / kg.
-- Additive : aucune donnée supprimée ; les pâtons existants restent PATON (= N1).

alter type recipe_kind add value if not exists 'COMPOSANT' after 'PATON';
alter type stock_zone add value if not exists 'SURGELE' after 'FROID_CRU';
alter type movement_reason add value if not exists 'PERTE_FABRICATION' after 'PERTE_CUISSON';
alter type movement_reason add value if not exists 'CONGELATION';
alter type movement_reason add value if not exists 'DECONGELATION';

alter table recipes
  add column if not exists prep_category text,                                                        -- sous-catégorie N1 / N2 (liste dans lib/engine/levels.ts)
  add column if not exists yield_weight_g numeric(12,2) check (yield_weight_g is null or yield_weight_g > 0), -- poids d'un lot (g)
  add column if not exists process_loss_pct numeric(5,2) not null default 0 check (process_loss_pct >= 0 and process_loss_pct < 100), -- perte de fabrication
  add column if not exists shelf_life_frozen_days integer check (shelf_life_frozen_days is null or shelf_life_frozen_days >= 0); -- DDM surgelé

-- Lignes de sous-recette : unité(s) (null / piece), g ou kg (converties via le poids unitaire de la sous-recette).
alter table recipe_items drop constraint if exists recipe_items_unit_only_for_ingredient;
alter table recipe_items add constraint recipe_items_child_unit check (child_recipe_id is null or unit is null or unit in ('piece', 'g', 'kg'));

create index if not exists recipes_prep_category_idx on recipes (prep_category);
