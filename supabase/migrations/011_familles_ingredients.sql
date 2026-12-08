-- 011 : familles d'ingrédients (remplacement en 1 clic, version économique, part bio) — 08/12/2026.
alter table public.ingredients add column if not exists family text;
comment on column public.ingredients.family is 'Famille d''ingrédients interchangeables (lib/engine/constants.ts INGREDIENT_FAMILIES). Null = non classé.';
create index if not exists ingredients_family_idx on public.ingredients (family);

-- Pré-remplissage à partir des noms (à valider dans le référentiel).
update public.ingredients set family = case
  when kind = 'EMBALLAGE' then null
  when name ilike 'beurre de cacahu%' or name ilike 'beurre de cacao%' then null
  when name ilike 'beurre%' then 'BEURRE'
  when name ilike 'sucre glace%' then 'SUCRE_GLACE'
  when name ilike '%muscovado%' or name ilike 'sucre de canne complet%' or name ilike '%panela%' then 'SUCRE_COMPLET'
  when name ilike '%cassonade%' or name ilike '%vergeoise%' or name ilike 'sucre roux%' then 'CASSONADE'
  when name ilike 'sucre%' then 'SUCRE'
  when name ilike 'farine de blé%' or name ilike 'farine de ble%' or lower(name) = 'farine' then 'FARINE_BLE'
  when name ilike 'farine%' or name ilike 'fécule%' then 'FARINE_AUTRE'
  when name ilike 'œuf%' or name ilike 'oeuf%' then 'OEUF'
  when name ilike '%chocolat blanc%' then 'CHOCOLAT_BLANC'
  when name ilike '%chocolat au lait%' or name ilike '%chocolat lait%' then 'CHOCOLAT_LAIT'
  when name ilike '%chocolat noir%' or name ilike 'gouttes chocolat%' or name ilike 'drops chocolat%' then 'CHOCOLAT_NOIR'
  when name ilike 'cacao%' then 'CACAO'
  when name ilike '%vanille%' then 'VANILLE'
  when name ilike 'sel%' or name ilike 'fleur de sel%' then 'SEL'
  when name ilike 'poudre à lever%' or name ilike 'levure chimique%' or name ilike 'levure sans gluten%' then 'POUDRE_LEVANTE'
  when name ilike 'bicarbonate%' then 'BICARBONATE'
  when name ilike 'crème%' then 'CREME'
  when name ilike 'miel%' or name ilike 'sirop%' then 'MIEL'
  when name ilike 'noix%' or name ilike 'cerneaux%' or name ilike 'noisette%' or name ilike 'amande%' or name ilike 'pistache%' then 'FRUITS_SECS'
  when name ilike 'cannelle%' or name ilike 'cardamome%' or name ilike 'gingembre en poudre%' or name ilike 'curcuma%' then 'EPICES'
  when lower(name) in ('eau', 'eau froide') then 'EAU'
  else null end
where family is null;
