-- Droits explicites : le rôle « authenticated » accède aux tables (filtrées par RLS : co-gérants uniquement). Aucun droit pour « anon ».
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
revoke all on all tables in schema public from anon;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
