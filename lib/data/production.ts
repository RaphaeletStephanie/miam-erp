import "server-only";
import { loadCatalog, loadStock } from "./catalog";
import { planProduction, restockNeed, type Demand } from "@/lib/engine";
import type { getCtx } from "@/lib/session";
type Sb = Awaited<ReturnType<typeof getCtx>>["supabase"];

export const FINISHED_ZONES = ["VITRINE", "PREPARATION_ABONNEMENTS", "REASSORT_DISTRIBUTEURS", "EXPEDITION_B2B"] as const;

/** Agrège tous les canaux pour un jour J et calcule le plan pâtons / pétrins / fournées. */
export async function buildPlan(supabase: Sb, day: string) {
  const dayStart = new Date(day + "T00:00:00"), dayEnd = new Date(day + "T23:59:59");
  const [cat, stock, subsR, ordersR, sessR, eqR] = await Promise.all([
    loadCatalog(supabase),
    loadStock(supabase),
    supabase.from("subscriptions").select("id, formula_id").eq("status", "ACTIF").eq("next_delivery_date", day),
    supabase.from("orders").select("id, number, customer_name, order_items(recipe_id, quantity)").eq("channel", "REVENDEUR").in("doc_type", ["DEVIS", "BL"]).eq("status", "VALIDE").eq("due_date", day),
    supabase.from("workshop_sessions").select("id, workshops(kit_recipe_id, name), workshop_bookings(seats)").gte("starts_at", dayStart.toISOString()).lte("starts_at", dayEnd.toISOString()).neq("status", "ANNULEE"),
    supabase.from("equipments").select("*").neq("status", "MAINTENANCE"),
  ]);
  const demands: Demand[] = [];
  for (const r of cat.recipes) if (r.is_active && r.daily_shop_forecast > 0 && (r.kind === "PRODUIT_FINI" || r.kind === "COFFRET")) demands.push({ source: "BOUTIQUE", recipeId: r.id, qty: r.daily_shop_forecast });
  for (const s of subsR.data ?? []) demands.push({ source: "ABONNEMENTS", recipeId: s.formula_id, qty: 1 });
  for (const o of ordersR.data ?? []) for (const it of o.order_items ?? []) if (it.recipe_id) demands.push({ source: "REVENDEURS", recipeId: it.recipe_id, qty: it.quantity });
  for (const s of sessR.data ?? []) {
    const kit = (s.workshops as { kit_recipe_id: string | null } | null)?.kit_recipe_id;
    const seats = (s.workshop_bookings ?? []).reduce((a, b) => a + b.seats, 0);
    if (kit && seats) demands.push({ source: "ATELIERS", recipeId: kit, qty: seats });
  }
  // Réassort distributeurs / casiers : spires vides réparties sur les produits à prix distributeur.
  const vending = cat.recipes.filter((r) => r.is_active && r.price_vending_ttc != null && r.kind === "PRODUIT_FINI");
  const machines = (eqR.data ?? []).filter((e) => (e.type === "DISTRIBUTEUR" || e.type === "CASIER") && e.status === "ACTIF" && e.sales_point_id);
  const machineNeeds = machines.map((m) => {
    const inMachine = stock.rows.filter((r) => r.sales_point_id === m.sales_point_id && r.recipe_id).reduce((a, b) => a + b.quantity, 0);
    return { machine: m, stock: inMachine, need: restockNeed(inMachine, m.slots_capacity) };
  });
  if (vending.length) for (const mn of machineNeeds) if (mn.need > 0) {
    const per = Math.ceil(mn.need / vending.length);
    for (const v of vending) demands.push({ source: "DISTRIBUTEURS", recipeId: v.id, qty: per });
  }
  const finishedStock = stock.sum((r) => r.recipe_id != null && (FINISHED_ZONES as readonly string[]).includes(r.zone as string));
  const coldDough = stock.sum((r) => r.recipe_id != null && r.zone === "FROID_CRU");
  const frozen = stock.sum((r) => r.recipe_id != null && r.zone === "SURGELE");
  const eqs = eqR.data ?? [];
  const kneader = eqs.filter((e) => e.type === "PETRIN" && e.capacity_kg).reduce((a, e) => a + (e.capacity_kg ?? 0), 0) || null;
  const oven = eqs.find((e) => e.type === "FOUR" && e.trays_per_oven && e.cookies_per_tray);
  const ovens = eqs.filter((e) => e.type === "FOUR" && e.trays_per_oven && e.cookies_per_tray);
  const plan = planProduction(cat.bom, demands, finishedStock, coldDough, {
    kneaderKg: kneader,
    cookiesPerTray: oven?.cookies_per_tray ?? null,
    traysPerOven: ovens.reduce((a, e) => a + (e.trays_per_oven ?? 0), 0) || null,
    cycleMinutes: oven?.cycle_minutes ?? null,
  }, frozen);
  return { cat, stock, plan, demands, machineNeeds, sessions: sessR.data ?? [], orders: ordersR.data ?? [], subs: subsR.data ?? [] };
}
