-- Amorçage production : uniquement des données validées ou des structures vides à compléter.
-- Aucune donnée fictive (règle projet). Les capacités/coûts équipements sont à saisir.

insert into profiles (display_name, email, specialty_profile, ui_preferences) values
  ('Raphaël',   'r.fradelin@hotmail.fr',          'VENTES_PILOTAGE', '{"home": "/ventes/pos"}'),
  ('Stéphanie', 'stephaniedogliani@outlook.fr',   'LABO_PRODUCTION', '{"home": "/production"}')
on conflict (email) do nothing;

insert into sales_points (name, type, pricing_mode, notes)
select 'Boutique Marsauceux', 'BOUTIQUE', 'VITRINE', 'Point de vente principal (comptoir, Click & Collect)'
where not exists (select 1 from sales_points where type = 'BOUTIQUE');

insert into equipments (name, type, status, notes)
select v.name, v.type::equipment_type, 'PROJET', 'Capacités, Capex et financement à saisir'
from (values ('Four ventilé', 'FOUR'), ('Pétrin', 'PETRIN'), ('Chambre froide', 'FROID'), ('Postes atelier', 'POSTE_ATELIER')) v(name, type)
where not exists (select 1 from equipments);

-- 6 formules d'abonnements goûters (prix TTC fournis par Raphaël ; composition à définir)
insert into recipes (name, kind, vat_rate, price_ttc, composition, notes)
select v.name, 'ABONNEMENT', 5.5, v.price, jsonb_build_object('gamme', v.gamme), 'Composition à définir'
from (values
  ('Le Petit Kiff', 5.99, 'ADULTES'), ('Le Miroir', 18.99, 'ADULTES'), ('Le Duo', 34.99, 'ADULTES'),
  ('Le Mercredi', 4.99, 'ENFANTS'), ('Le 7/7 Serein', 12.99, 'ENFANTS'), ('Le Week-end', 8.99, 'ENFANTS')
) v(name, price, gamme)
where not exists (select 1 from recipes where kind = 'ABONNEMENT');

-- Scénarios BP (hypothèses vides, paramètres par défaut modifiables)
insert into bp_scenarios (name, kind, horizon_months, is_active, settings)
select v.name, v.kind::scenario_kind, 36, v.active, '{"working_days": 22, "seasonality": [1,1,1,1,1,1,1,0,1,1,1,1], "vat_period": "MENSUEL", "opening_cash": 0, "purchase_vat": 5.5, "production_minutes_per_day": 360, "cookie_weight_g": 100, "supplier_payment_days": 30, "initial_stock_ht": 0, "corporate_tax": true}'::jsonb
from (values ('Réaliste', 'REALISTE', true), ('Pessimiste', 'PESSIMISTE', false), ('Optimiste', 'OPTIMISTE', false)) v(name, kind, active)
where not exists (select 1 from bp_scenarios);
