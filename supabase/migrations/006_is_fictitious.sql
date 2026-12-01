-- 006 : marqueur de données fictives (reprises de miam-test), exclues des calculs (coût de revient, ventes, BP…)
alter table ingredients add column if not exists is_fictitious boolean not null default false;
alter table recipes     add column if not exists is_fictitious boolean not null default false;
create index if not exists ingredients_is_fictitious_idx on ingredients (is_fictitious) where is_fictitious;
create index if not exists recipes_is_fictitious_idx     on recipes (is_fictitious) where is_fictitious;
