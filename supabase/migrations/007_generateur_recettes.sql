-- 007 : générateur de recettes relié aux référentiels — unité de ligne (nomenclature), conversion
-- ingrédient (poids unitaire / densité), ingrédients à compléter, équipements liés à une recette.
-- Aucune suppression de données ; rétro-compatible avec les lignes existantes (recipe_items.unit
-- absent = déjà exprimée dans l'unité "moteur" de l'ingrédient, comme avant cette migration).

alter table recipe_items
  add column if not exists unit text check (unit is null or unit in ('g', 'kg', 'mL', 'L', 'piece')),
  add constraint recipe_items_unit_only_for_ingredient check (child_recipe_id is null or unit is null);

-- Lignes existantes : fige explicitement l'unité "moteur" déjà utilisée (g / mL / pièce selon
-- l'unité d'achat), pour que le générateur affiche une unité cohérente sans recalcul.
update recipe_items ri
set unit = case ing.purchase_unit when 'KG' then 'g' when 'L' then 'mL' when 'PIECE' then 'piece' end
from ingredients ing
where ri.ingredient_id = ing.id and ri.unit is null;

alter table ingredients
  add column if not exists unit_weight_g numeric(10,3) check (unit_weight_g is null or unit_weight_g > 0),
  add column if not exists density numeric(10,4) check (density is null or density > 0),
  add column if not exists needs_completion boolean not null default false;

create table if not exists recipe_equipments (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references recipes(id) on delete cascade,
  equipment_id uuid not null references equipments(id) on delete restrict,
  note text,
  created_at timestamptz not null default now(),
  unique (recipe_id, equipment_id)
);
create index if not exists recipe_equipments_recipe_id_idx on recipe_equipments(recipe_id);
create index if not exists recipe_equipments_equipment_id_idx on recipe_equipments(equipment_id);

-- RLS : mêmes règles que les autres tables (aucune restriction par rôle, accès total des 2 co-gérants).
alter table recipe_equipments enable row level security;
create policy co_gerants_all on recipe_equipments for all to authenticated using (is_co_gerant()) with check (is_co_gerant());
grant select, insert, update, delete on recipe_equipments to authenticated;
