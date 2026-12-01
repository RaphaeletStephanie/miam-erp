-- Prix TTC exact en caisse (B2C) : le TTC fait foi, HT et TVA en sont déduits (pas d'écart d'un centime).
alter table order_items drop column total_ht, drop column total_vat;
alter table order_items
  add column unit_price_ttc numeric(10,2),
  add column total_ht numeric(10,2) not null default 0,
  add column total_vat numeric(10,2) not null default 0;

create or replace function order_items_totals() returns trigger language plpgsql as $$
declare v_ttc numeric;
begin
  if new.unit_price_ttc is not null then
    v_ttc := round(new.quantity * new.unit_price_ttc, 2);
    new.total_ht := round(v_ttc / (1 + new.vat_rate / 100), 2);
    new.total_vat := v_ttc - new.total_ht;
    new.unit_price_ht := round(new.unit_price_ttc / (1 + new.vat_rate / 100), 4);
  else
    new.total_ht := round(new.quantity * new.unit_price_ht, 2);
    new.total_vat := round(new.total_ht * new.vat_rate / 100, 2);
  end if;
  return new;
end $$;
create trigger trg_order_items_compute before insert or update on order_items for each row execute function order_items_totals();
