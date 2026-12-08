-- Rentabilité des ateliers : coûts de séance, temps et quote-part de charges fixes.
-- Règle (Raphaël, 08/12/2026) : la rentabilité se calcule toujours à l'effectif maximum de la fiche ;
-- un groupe plus petit ne change pas le prix (forfait) et économise seulement les kits et consommables.
alter table workshops
  add column if not exists prep_minutes integer not null default 0,
  add column if not exists staff_count integer not null default 1,
  add column if not exists labor_rate_ht numeric(10,2) not null default 0,
  add column if not exists oven_cost_per_hour_ht numeric(10,2) not null default 0,
  add column if not exists session_cost_ht numeric(10,2) not null default 0,
  add column if not exists overhead_per_session_ht numeric(10,2) not null default 0;
comment on column workshops.prep_minutes is 'Temps hors séance : préparation, installation, rangement, nettoyage (min)';
comment on column workshops.staff_count is 'Nombre d''animateurs pendant la séance';
comment on column workshops.labor_rate_ht is 'Coût horaire valorisé d''un animateur (HT, charges comprises) ; 0 = temps non valorisé';
comment on column workshops.oven_cost_per_hour_ht is 'Coût énergie du four par heure de cuisson (HT)';
comment on column workshops.session_cost_ht is 'Frais fixes par séance hors kits (linge, produits d''entretien, impression…)';
comment on column workshops.overhead_per_session_ht is 'Quote-part de charges fixes affectée à une séance (loyer, assurance…)';
