-- 008 : type et format de gâteau (facultatifs) pour distinguer les produits finis
alter table recipes add column if not exists cake_type text
  check (cake_type in ('COOKIE','SABLE','CAKE','BROWNIE','BLONDIE','TUILE','CRACKERS','BROOKIE','BISCUIT','MADELEINE'));
alter table recipes add column if not exists cake_format text
  check (cake_format in ('MINI','NORMAL','XL'));
create index if not exists recipes_cake_type_idx on recipes (cake_type);
