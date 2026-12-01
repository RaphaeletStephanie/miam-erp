-- Durcissement (conseiller sécurité Supabase) : search_path figé, pas d'exécution anonyme.
alter function public.orders_number() set search_path = public;
alter function public.orders_recompute() set search_path = public;
alter function public.inco_valid(text[]) set search_path = public;
alter function public.set_updated_at() set search_path = public;
alter function public.ingredients_price_trace() set search_path = public;
alter function public.recipe_allergens(uuid) set search_path = public;
alter function public.sessions_no_overlap() set search_path = public;
alter function public.bookings_guard() set search_path = public;
alter function public.order_items_totals() set search_path = public;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
