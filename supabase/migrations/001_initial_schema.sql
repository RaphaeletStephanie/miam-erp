-- M.I.A.M. ERP/POS — schéma initial (18 tables)
-- Règles : masses en grammes, coûts matières numeric(10,4), prix/totaux numeric(10,2).
-- Accès : les 2 co-gérants (profils avec e-mail) ont 100 % des droits ; aucune autre restriction.

create extension if not exists pgcrypto;

-- ============ ENUMS ============
create type specialty_profile as enum ('LABO_PRODUCTION','VENTES_PILOTAGE');
create type equipment_type as enum ('FOUR','PETRIN','FROID','POSTE_ATELIER','DISTRIBUTEUR','CASIER','AUTRE');
create type financing_mode as enum ('AUTOFINANCEMENT','EMPRUNT','LEASING');
create type equipment_status as enum ('PROJET','ACTIF','MAINTENANCE');
create type sales_point_type as enum ('BOUTIQUE','DISTRIBUTEUR','CASIER','REVENDEUR');
create type reseller_category as enum ('SUPERMARCHE','FROMAGERIE','CAVE_A_VIN','CLUB_SPORT','CINEMA','ASSOCIATION','EPICERIE','AUTRE');
create type pricing_mode as enum ('VITRINE','GROSSISTE');
create type ingredient_kind as enum ('INGREDIENT','EMBALLAGE');
create type purchase_unit as enum ('KG','L','PIECE');
create type recipe_kind as enum ('PATON','PRODUIT_FINI','COFFRET','ABONNEMENT','KIT_ATELIER');
create type sub_frequency as enum ('HEBDO','MENSUEL');
create type delivery_mode as enum ('CLICK_COLLECT','CASIER_AUTONOME','LIVRAISON');
create type subscription_status as enum ('ACTIF','PAUSE','RESILIE');
create type audience_type as enum ('B2C','B2G');
create type workshop_pricing as enum ('PAR_PERSONNE','FORFAIT');
create type session_status as enum ('PLANIFIEE','CONFIRMEE','REALISEE','ANNULEE');
create type payment_status as enum ('A_PAYER','ACOMPTE','PAYE','A_FACTURER','FACTURE');
create type stock_zone as enum ('RESERVE_SECHE','FROID_CRU','VITRINE','PREPARATION_ABONNEMENTS','REASSORT_DISTRIBUTEURS','EXPEDITION_B2B','DISTRIBUTEUR_AUTO','CASIER_AUTONOME');
create type movement_reason as enum ('RECEPTION','PRODUCTION_ENTREE','CONSOMMATION','PERTE_CUISSON','VENTE','TRANSFERT','INVENTAIRE','INVENDU_RECYCLE','INVENDU_OFFERT','INVENDU_JETE');
create type haccp_kind as enum ('RECEPTION','TEMPERATURE','NETTOYAGE','CLOTURE_CAISSE');
create type sales_channel as enum ('BOUTIQUE','ABONNEMENT','DISTRIBUTEUR','REVENDEUR','ATELIER_B2C','ATELIER_B2G');
create type doc_type as enum ('TICKET','RELEVE','DEVIS','BL','FACTURE');
create type order_status as enum ('BROUILLON','VALIDE','LIVRE','FACTURE','PAYE','ANNULE');
create type payment_method as enum ('ESPECES','CB','VIREMENT','MANDAT_ADMINISTRATIF','PRELEVEMENT');
create type consumption_mode as enum ('EMPORTER','SUR_PLACE');
create type scenario_kind as enum ('PESSIMISTE','REALISTE','OPTIMISTE','PLAN_A','PLAN_B');
create type bp_lever as enum ('COMPTOIR','ABONNEMENT','DISTRIBUTEUR','REVENDEUR','ATELIER_B2C','ATELIER_B2G');
create type expense_category as enum ('LOYER','ENERGIE','ASSURANCE','HONORAIRES','MARKETING','TELECOM','ENTRETIEN','REMUNERATION_GERANT','SALAIRE','AUTRE');
create type funding_kind as enum ('APPORT','PRET_HONNEUR','EMPRUNT_BANCAIRE','SUBVENTION');

-- 14 allergènes majeurs INCO (règlement UE 1169/2011, annexe II)
create or replace function inco_valid(a text[]) returns boolean language sql immutable as $$
  select coalesce(a, '{}') <@ array['GLUTEN','CRUSTACES','OEUFS','POISSONS','ARACHIDES','SOJA','LAIT','FRUITS_A_COQUE','CELERI','MOUTARDE','SESAME','SULFITES','LUPIN','MOLLUSQUES']::text[]
$$;

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ============ 1. PROFILES ============
create table profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  email text unique,
  specialty_profile specialty_profile not null,
  ui_preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Accès : tout utilisateur connecté dont l'e-mail correspond à un profil co-gérant.
create or replace function is_co_gerant() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where lower(p.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
$$;

-- ============ 2. SALES_POINTS ============
create table sales_points (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type sales_point_type not null,
  reseller_category reseller_category,
  pricing_mode pricing_mode not null default 'GROSSISTE',
  discount_pct numeric(5,2) not null default 0 check (discount_pct between 0 and 100),
  address text,
  contact_name text,
  email text,
  phone text,
  payment_terms_days integer not null default 0 check (payment_terms_days >= 0),
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type <> 'REVENDEUR' or reseller_category is not null)
);

-- ============ 3. EQUIPMENTS ============
create table equipments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type equipment_type not null,
  status equipment_status not null default 'PROJET',
  sales_point_id uuid references sales_points(id) on delete set null,
  capex_ht numeric(10,2) not null default 0 check (capex_ht >= 0),
  financing financing_mode not null default 'AUTOFINANCEMENT',
  monthly_payment_ht numeric(10,2) not null default 0 check (monthly_payment_ht >= 0),
  amortization_months integer check (amortization_months > 0),
  commissioning_date date,
  capacity_kg numeric(8,2),
  trays_per_oven integer,
  cookies_per_tray integer,
  cycle_minutes integer,
  cold_bins integer,
  workstations integer,
  slots_capacity integer,
  maintenance_every_days integer,
  last_maintenance_at date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on equipments(type, status);

-- ============ 4. INGREDIENTS (et emballages) ============
create table ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind ingredient_kind not null default 'INGREDIENT',
  purchase_unit purchase_unit not null default 'KG',
  unit_cost_ht numeric(10,4) not null default 0 check (unit_cost_ht >= 0),   -- € HT par kg / L / pièce
  previous_unit_cost_ht numeric(10,4),
  price_updated_at timestamptz,
  price_history jsonb not null default '[]'::jsonb,                         -- [{at, cost, by}]
  loss_pct numeric(5,2) not null default 0 check (loss_pct >= 0 and loss_pct < 100),
  allergens text[] not null default '{}' check (inco_valid(allergens)),
  is_organic boolean not null default false,
  is_local boolean not null default false,
  supplier text,
  min_stock numeric(12,3) not null default 0,                                -- g / ml / pièces
  updated_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function ingredients_price_trace() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.unit_cost_ht is distinct from old.unit_cost_ht then
    new.previous_unit_cost_ht = old.unit_cost_ht;
    new.price_updated_at = now();
    new.price_history = coalesce(old.price_history, '[]'::jsonb)
      || jsonb_build_array(jsonb_build_object('at', now(), 'cost', new.unit_cost_ht, 'previous', old.unit_cost_ht, 'by', new.updated_by));
  elsif tg_op = 'INSERT' then
    new.price_updated_at = now();
    new.price_history = jsonb_build_array(jsonb_build_object('at', now(), 'cost', new.unit_cost_ht, 'by', new.updated_by));
  end if;
  return new;
end $$;
create trigger trg_ingredients_price before insert or update on ingredients for each row execute function ingredients_price_trace();

-- ============ 5. RECIPES (pâtons, produits finis, coffrets, abonnements, kits atelier) ============
create table recipes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind recipe_kind not null,
  vat_rate numeric(4,1) not null default 5.5 check (vat_rate in (5.5, 10, 20)),
  yield_units numeric(10,2) not null default 1 check (yield_units > 0),        -- nb d'unités produites par la recette (ex. pâtons par cycle)
  unit_weight_g numeric(10,2),                                                -- poids calibré (ex. 100 g)
  bake_loss_pct numeric(5,2) not null default 0 check (bake_loss_pct >= 0 and bake_loss_pct < 100),
  price_ttc numeric(10,2),                  -- boutique / formule abonnement (TTC)
  price_vending_ttc numeric(10,2),          -- distributeur / casier (TTC)
  price_showcase_ht numeric(10,2),          -- revendeur tarif d'appel / vitrine (HT)
  price_wholesale_ht numeric(10,2),         -- revendeur tarif grossiste (HT)
  feu_green_max numeric(5,4) not null default 0.28,
  feu_orange_max numeric(5,4) not null default 0.30,
  daily_shop_forecast integer not null default 0 check (daily_shop_forecast >= 0),
  composition jsonb not null default '{}'::jsonb,   -- composition libre (coffret/abonnement variable)
  shelf_life_days integer,
  is_active boolean not null default true,
  notes text,
  updated_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (feu_green_max <= feu_orange_max)
);
create index on recipes(kind);

-- ============ 6. RECIPE_ITEMS (nomenclature multi-niveaux) ============
create table recipe_items (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references recipes(id) on delete cascade,
  ingredient_id uuid references ingredients(id) on delete restrict,
  child_recipe_id uuid references recipes(id) on delete restrict,
  quantity numeric(12,3) not null check (quantity > 0),  -- g / ml / pièces (ingrédient) ou unités (sous-recette)
  position integer not null default 0,
  check ((ingredient_id is null) <> (child_recipe_id is null)),
  check (child_recipe_id is null or child_recipe_id <> recipe_id)
);
create index on recipe_items(recipe_id);
create index on recipe_items(child_recipe_id);

-- Union récursive des allergènes (niveau 1 -> 2 -> 3 -> 4)
create or replace function recipe_allergens(p_recipe uuid) returns text[] language sql stable as $$
  with recursive tree(rid, depth) as (
    select p_recipe, 0
    union
    select ri.child_recipe_id, t.depth + 1 from recipe_items ri join tree t on ri.recipe_id = t.rid
    where ri.child_recipe_id is not null and t.depth < 10
  )
  select coalesce(array_agg(distinct a order by a), '{}')
  from tree t join recipe_items ri on ri.recipe_id = t.rid
  join ingredients i on i.id = ri.ingredient_id, unnest(i.allergens) a
$$;

-- ============ 7. SUBSCRIPTIONS ============
create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  email text,
  phone text,
  formula_id uuid not null references recipes(id) on delete restrict,
  frequency sub_frequency not null default 'HEBDO',
  delivery_mode delivery_mode not null default 'CLICK_COLLECT',
  locker_sales_point_id uuid references sales_points(id) on delete set null,
  locker_code text,
  delivery_address text,
  allergens text[] not null default '{}' check (inco_valid(allergens)),
  status subscription_status not null default 'ACTIF',
  start_date date not null default current_date,
  end_date date,
  next_delivery_date date,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (delivery_mode <> 'CASIER_AUTONOME' or locker_sales_point_id is not null)
);
create index on subscriptions(status, next_delivery_date);

-- ============ 8. WORKSHOPS ============
create table workshops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  audience_type audience_type not null,
  pricing workshop_pricing not null default 'PAR_PERSONNE',
  price_ht numeric(10,2) not null default 0 check (price_ht >= 0),
  max_participants integer not null check (max_participants > 0),
  duration_minutes integer not null default 120 check (duration_minutes > 0),
  oven_minutes integer not null default 0,
  kit_recipe_id uuid references recipes(id) on delete set null,
  kit_extra_cost_ht numeric(10,2) not null default 0,
  required_equipment_ids uuid[] not null default '{}',
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============ 9. WORKSHOP_SESSIONS ============
create table workshop_sessions (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references workshops(id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity integer not null check (capacity >= 0),
  locked_equipment_ids uuid[] not null default '{}',
  client_name text,           -- école / collectivité (B2G) ou client privé
  group_label text,           -- classe / groupe / cycle
  status session_status not null default 'PLANIFIEE',
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index on workshop_sessions(starts_at);

-- Verrou : un équipement ne peut être bloqué par 2 séances qui se chevauchent.
create or replace function sessions_no_overlap() returns trigger language plpgsql as $$
declare v_conflict text;
begin
  if new.status = 'ANNULEE' then return new; end if;
  select w.name into v_conflict from workshop_sessions s join workshops w on w.id = s.workshop_id
  where s.id <> new.id and s.status <> 'ANNULEE'
    and tstzrange(s.starts_at, s.ends_at) && tstzrange(new.starts_at, new.ends_at)
    and s.locked_equipment_ids && new.locked_equipment_ids
  limit 1;
  if v_conflict is not null then
    raise exception 'Créneau indisponible : équipement déjà bloqué par l''atelier « % »', v_conflict using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_sessions_overlap before insert or update on workshop_sessions for each row execute function sessions_no_overlap();

-- ============ 10. WORKSHOP_BOOKINGS ============
create table workshop_bookings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references workshop_sessions(id) on delete cascade,
  participant_name text not null,
  contact text,
  seats integer not null default 1 check (seats > 0),
  allergens text[] not null default '{}' check (inco_valid(allergens)),
  payment_status payment_status not null default 'A_PAYER',
  amount_ttc numeric(10,2) not null default 0,
  deposit_ttc numeric(10,2) not null default 0,
  public_order_ref text,      -- bon de commande / mandat administratif (B2G)
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on workshop_bookings(session_id);

-- Blocage : allergène déclaré présent dans le kit, ou jauge dépassée.
create or replace function bookings_guard() returns trigger language plpgsql as $$
declare v_kit uuid; v_cap int; v_used int; v_conflict text[];
begin
  select w.kit_recipe_id, s.capacity into v_kit, v_cap
  from workshop_sessions s join workshops w on w.id = s.workshop_id where s.id = new.session_id;
  if v_kit is not null and cardinality(new.allergens) > 0 then
    select array(select unnest(recipe_allergens(v_kit)) intersect select unnest(new.allergens)) into v_conflict;
    if cardinality(v_conflict) > 0 then
      raise exception 'ALLERGÈNE BLOQUANT : % présent(s) dans le kit de l''atelier', array_to_string(v_conflict, ', ') using errcode = 'P0001';
    end if;
  end if;
  select coalesce(sum(seats), 0) into v_used from workshop_bookings where session_id = new.session_id and id <> new.id;
  if v_used + new.seats > v_cap then
    raise exception 'Jauge atteinte : % place(s) restante(s)', greatest(v_cap - v_used, 0) using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger trg_bookings_guard before insert or update on workshop_bookings for each row execute function bookings_guard();

-- ============ 11. ORDERS ============
create table orders (
  id uuid primary key default gen_random_uuid(),
  channel sales_channel not null,
  doc_type doc_type not null,
  number text unique,
  status order_status not null default 'VALIDE',
  sales_point_id uuid references sales_points(id) on delete set null,
  subscription_id uuid references subscriptions(id) on delete set null,
  session_id uuid references workshop_sessions(id) on delete set null,
  invoice_id uuid references orders(id) on delete set null,   -- BL rattaché à une facture groupée
  source_id uuid references orders(id) on delete set null,    -- devis d'origine d'un BL
  customer_name text,
  consumption consumption_mode not null default 'EMPORTER',
  payment_method payment_method,
  issued_at timestamptz not null default now(),
  due_date date,
  total_ht numeric(10,2) not null default 0,
  total_vat numeric(10,2) not null default 0,
  total_ttc numeric(10,2) not null default 0,
  total_cogs numeric(10,2) not null default 0,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on orders(channel, issued_at);
create index on orders(doc_type, status);

-- Numérotation continue par type de document et par année (DEV-2027-0001…)
create or replace function orders_number() returns trigger language plpgsql as $$
declare v_prefix text; v_year text; v_next int;
begin
  if new.number is not null then return new; end if;
  v_prefix := case new.doc_type when 'TICKET' then 'T' when 'RELEVE' then 'REL' when 'DEVIS' then 'DEV' when 'BL' then 'BL' else 'FAC' end;
  v_year := to_char(coalesce(new.issued_at, now()), 'YYYY');
  perform pg_advisory_xact_lock(hashtext('orders_number_' || v_prefix || v_year));
  select coalesce(max(split_part(number, '-', 3)::int), 0) + 1 into v_next
  from orders where number like v_prefix || '-' || v_year || '-%';
  new.number := v_prefix || '-' || v_year || '-' || lpad(v_next::text, 4, '0');
  return new;
end $$;
create trigger trg_orders_number before insert on orders for each row execute function orders_number();

-- ============ 12. ORDER_ITEMS ============
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  recipe_id uuid references recipes(id) on delete set null,
  label text not null,
  quantity numeric(10,2) not null check (quantity > 0),
  unit_price_ht numeric(10,4) not null check (unit_price_ht >= 0),
  vat_rate numeric(4,1) not null check (vat_rate in (5.5, 10, 20)),
  unit_cogs_ht numeric(10,4) not null default 0,    -- photographie du COGS à la vente
  total_ht numeric(10,2) generated always as (round(quantity * unit_price_ht, 2)) stored,
  total_vat numeric(10,2) generated always as (round(round(quantity * unit_price_ht, 2) * vat_rate / 100, 2)) stored
);
create index on order_items(order_id);

create or replace function orders_recompute() returns trigger language plpgsql as $$
declare v_id uuid := coalesce(new.order_id, old.order_id);
begin
  update orders o set
    total_ht = coalesce(t.ht, 0), total_vat = coalesce(t.vat, 0), total_ttc = coalesce(t.ht, 0) + coalesce(t.vat, 0), total_cogs = coalesce(t.cogs, 0)
  from (select sum(total_ht) ht, sum(total_vat) vat, round(sum(quantity * unit_cogs_ht), 2) cogs from order_items where order_id = v_id) t
  where o.id = v_id;
  return null;
end $$;
create trigger trg_order_items_totals after insert or update or delete on order_items for each row execute function orders_recompute();

-- ============ 13. STOCK_MOVEMENTS ============
create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid references ingredients(id) on delete restrict,
  recipe_id uuid references recipes(id) on delete restrict,
  zone stock_zone not null,
  sales_point_id uuid references sales_points(id) on delete set null,  -- distributeur / casier
  quantity numeric(12,3) not null check (quantity <> 0),               -- + entrée / − sortie (g, ml, pièces ou unités)
  reason movement_reason not null,
  lot_number text,
  expiry_date date,
  unit_cost_ht numeric(10,4),
  order_id uuid references orders(id) on delete set null,
  batch_ref text,                    -- lot de pâtons / fournée (traçabilité)
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  check ((ingredient_id is null) <> (recipe_id is null))
);
create index on stock_movements(zone, recipe_id);
create index on stock_movements(zone, ingredient_id);
create index on stock_movements(created_at);
create index on stock_movements(lot_number);

create view stock_levels with (security_invoker = true) as
select ingredient_id, recipe_id, zone, sales_point_id, sum(quantity)::numeric(12,3) as quantity
from stock_movements group by ingredient_id, recipe_id, zone, sales_point_id
having sum(quantity) <> 0;

-- ============ 14. HACCP_LOGS ============
create table haccp_logs (
  id uuid primary key default gen_random_uuid(),
  kind haccp_kind not null,
  equipment_id uuid references equipments(id) on delete set null,
  ingredient_id uuid references ingredients(id) on delete set null,
  lot_number text,
  expiry_date date,
  temperature_c numeric(5,2),
  is_compliant boolean not null default true,
  data jsonb not null default '{}'::jsonb,
  notes text,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create index on haccp_logs(kind, created_at);

-- ============ 15-18. BUSINESS PLAN ============
create table bp_scenarios (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind scenario_kind not null default 'REALISTE',
  start_date date not null default date '2027-09-01',
  horizon_months integer not null default 36 check (horizon_months between 12 and 60),
  settings jsonb not null default '{}'::jsonb,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table bp_assumptions (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references bp_scenarios(id) on delete cascade,
  lever bp_lever not null,
  label text not null,
  recipe_id uuid references recipes(id) on delete set null,
  start_month integer not null default 1 check (start_month between 1 and 60),
  volume_start numeric(12,2) not null default 0,
  volume_target numeric(12,2) not null default 0,
  ramp_months integer not null default 12 check (ramp_months >= 1),
  monthly_factor numeric(10,3) not null default 1,      -- ex. jours ouvrés/mois, livraisons/mois
  unit_price_ht numeric(10,2),                          -- null = prix du référentiel
  cogs_ratio numeric(6,4),                              -- null = COGS du référentiel (module 1)
  units_per_sale numeric(10,2) not null default 1,      -- cookies par vente (capacité)
  vat_rate numeric(4,1) not null default 5.5 check (vat_rate in (5.5, 10, 20)),
  payment_delay_days integer not null default 0,
  monthly_override jsonb,                               -- [v1..v60] volumes saisis manuellement
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on bp_assumptions(scenario_id);

create table bp_expenses (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references bp_scenarios(id) on delete cascade,
  category expense_category not null,
  label text not null,
  monthly_amount_ht numeric(10,2) not null default 0,
  vat_rate numeric(4,1) not null default 20 check (vat_rate in (0, 5.5, 10, 20)),
  social_charges_pct numeric(5,2) not null default 0,
  start_month integer not null default 1,
  end_month integer,
  annual_growth_pct numeric(5,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on bp_expenses(scenario_id);

create table bp_loans (
  id uuid primary key default gen_random_uuid(),
  scenario_id uuid not null references bp_scenarios(id) on delete cascade,
  kind funding_kind not null,
  label text not null,
  amount numeric(12,2) not null check (amount >= 0),
  annual_rate_pct numeric(6,3) not null default 0,
  duration_months integer not null default 0,
  deferral_months integer not null default 0,
  start_month integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on bp_loans(scenario_id);

-- ============ updated_at ============
do $$ declare t text; begin
  foreach t in array array['profiles','sales_points','equipments','ingredients','recipes','subscriptions','workshops','workshop_sessions','workshop_bookings','orders','bp_scenarios','bp_assumptions','bp_expenses','bp_loans'] loop
    execute format('create trigger trg_%1$s_updated before update on %1$s for each row execute function set_updated_at()', t);
  end loop;
end $$;

-- ============ RLS : accès total des 2 co-gérants ============
do $$ declare t text; begin
  foreach t in array array['profiles','sales_points','equipments','ingredients','recipes','recipe_items','subscriptions','workshops','workshop_sessions','workshop_bookings','orders','order_items','stock_movements','haccp_logs','bp_scenarios','bp_assumptions','bp_expenses','bp_loans'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy co_gerants_all on %I for all to authenticated using (is_co_gerant()) with check (is_co_gerant())', t);
  end loop;
end $$;

revoke execute on function is_co_gerant() from anon;
