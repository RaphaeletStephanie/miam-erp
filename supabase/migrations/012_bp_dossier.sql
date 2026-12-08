-- 012 : Business Plan « dossier bancaire »
-- Justification de chaque hypothèse (affichée dans le dossier), montants mensuels par année pour les charges
-- (rémunérations notamment), présentation du scénario.
alter table bp_assumptions add column if not exists rationale text;
alter table bp_expenses add column if not exists rationale text;
alter table bp_expenses add column if not exists yearly_amounts jsonb; -- [an1, an2, … an5] montant mensuel (null = règle montant × hausse)
alter table bp_scenarios add column if not exists notes text;       -- présentation / contexte du scénario
