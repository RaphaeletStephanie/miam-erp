-- Canal BP « Vente en ligne » distinct du comptoir + coût variable par vente (expédition, emballage d'envoi…)
alter type bp_lever add value if not exists 'VENTE_EN_LIGNE' after 'COMPTOIR';
alter table bp_assumptions add column if not exists extra_cost_per_sale_ht numeric(10,2) not null default 0;
comment on column bp_assumptions.extra_cost_per_sale_ht is 'Coût variable HT par vente hors matière (ex. expédition, carton d''envoi), ajouté aux achats consommés';
