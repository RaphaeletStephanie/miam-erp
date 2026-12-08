-- 010 : gamme de cookies (objectifs de part matière) et nouvelle échelle matière (08/12/2026).
-- Gamme : CLASSIQUE (cible 20-23 %, max 25 %) · GOURMAND (23-27 %, max 30 %) · SIGNATURE (25-30 %, max 33 %).
alter table public.recipes add column if not exists gamme text
  check (gamme is null or gamme in ('CLASSIQUE', 'GOURMAND', 'SIGNATURE'));
comment on column public.recipes.gamme is 'Gamme commerciale (objectifs de part matière). Null = objectif moyen 25 %.';
-- Les seuils par recette ne sont plus utilisés (échelle globale 23/27/30/33 %) : alignement des valeurs par défaut.
alter table public.recipes alter column feu_green_max set default 0.27;
update public.recipes set feu_green_max = 0.27, feu_orange_max = 0.30;
comment on column public.recipes.feu_green_max is 'Obsolète depuis 010 : échelle matière globale (lib/engine/constants.ts).';
comment on column public.recipes.feu_orange_max is 'Obsolète depuis 010 : échelle matière globale (lib/engine/constants.ts).';
