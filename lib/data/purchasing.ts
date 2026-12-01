import "server-only";
import { loadCatalog, loadStock } from "./catalog";
import { explode, netPurchaseNeed } from "@/lib/engine";
import type { getCtx } from "@/lib/session";
type Sb = Awaited<ReturnType<typeof getCtx>>["supabase"];

/** Besoin net = (stock mini + besoins confirmés + prévisionnel semaine) − stock physique, par ingrédient. */
export async function purchaseNeeds(supabase: Sb, days = 7, openDays = 6) {
  const today = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + days * 86400000);
  const endD = end.toISOString().slice(0, 10);
  const [cat, stock, subsR, ordR, sessR] = await Promise.all([
    loadCatalog(supabase), loadStock(supabase),
    supabase.from("subscriptions").select("formula_id, frequency, next_delivery_date").eq("status", "ACTIF").lte("next_delivery_date", endD),
    supabase.from("orders").select("order_items(recipe_id, quantity)").eq("channel", "REVENDEUR").in("doc_type", ["DEVIS", "BL"]).eq("status", "VALIDE").gte("due_date", today).lte("due_date", endD),
    supabase.from("workshop_sessions").select("workshops(kit_recipe_id), workshop_bookings(seats)").gte("starts_at", new Date().toISOString()).lte("starts_at", end.toISOString()).neq("status", "ANNULEE"),
  ]);
  const confirmed = new Map<string, number>(), forecast = new Map<string, number>();
  const add = (m: Map<string, number>, rid: string, q: number) => {
    if (!(q > 0) || !cat.byId.get(rid)) return;
    for (const [iid, v] of explode(cat.bom, rid, q).ingredients) m.set(iid, (m.get(iid) ?? 0) + v);
  };
  for (const s of subsR.data ?? []) add(confirmed, s.formula_id, s.frequency === "HEBDO" ? Math.max(1, Math.floor(days / 7)) : 1);
  for (const o of ordR.data ?? []) for (const i of o.order_items ?? []) if (i.recipe_id) add(confirmed, i.recipe_id, i.quantity);
  for (const s of sessR.data ?? []) {
    const kit = (s.workshops as { kit_recipe_id: string | null } | null)?.kit_recipe_id;
    if (kit) add(confirmed, kit, (s.workshop_bookings ?? []).reduce((a, b) => a + b.seats, 0));
  }
  for (const r of cat.recipes) if (r.is_active && r.daily_shop_forecast > 0) add(forecast, r.id, r.daily_shop_forecast * openDays);
  const physical = stock.sum((x) => x.ingredient_id != null);
  const lines = cat.ingredients.map((i) => {
    const phys = physical.get(i.id) ?? 0, conf = confirmed.get(i.id) ?? 0, fc = forecast.get(i.id) ?? 0;
    const need = netPurchaseNeed(i.min_stock, conf, fc, phys);
    const unitCost = i.purchase_unit === "PIECE" ? i.unit_cost_ht : i.unit_cost_ht / 1000;
    return { i, physical: phys, confirmed: conf, forecast: fc, need, value: need * unitCost };
  });
  return { lines, cat };
}
