-- 005 : fiche recette (saisie labo) — champs descriptifs, ingrédients libres, étapes, ustensiles, DDM
alter table recipes
  add column if not exists description text,
  add column if not exists yield_label text not null default 'cookies',
  add column if not exists prep_min integer check (prep_min is null or prep_min >= 0),
  add column if not exists bake_min integer check (bake_min is null or bake_min >= 0),
  add column if not exists bake_temp_c integer check (bake_temp_c is null or bake_temp_c between 0 and 400),
  add column if not exists rest_min integer check (rest_min is null or rest_min >= 0),
  add column if not exists sheet_ingredients jsonb not null default '[]'::jsonb, -- [{qty, unit, name, usage}]
  add column if not exists steps jsonb not null default '[]'::jsonb,             -- ["étape 1", ...]
  add column if not exists tips text,
  add column if not exists ddm_value integer check (ddm_value is null or ddm_value > 0),
  add column if not exists ddm_unit text check (ddm_unit is null or ddm_unit in ('JOURS','SEMAINES','MOIS')),
  add column if not exists utensils text[] not null default '{}';
