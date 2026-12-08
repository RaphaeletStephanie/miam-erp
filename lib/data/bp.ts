import "server-only";
import { loadCatalog } from "./catalog";
import { normalizeSettings, finishedUnitsIn, htFromTtc, type BpAssumption, type BpInput, type Lever } from "@/lib/engine";
import type { getCtx } from "@/lib/session";
type Sb = Awaited<ReturnType<typeof getCtx>>["supabase"];

/** Construit l'entrée du moteur BP : hypothèses + couplage natif Module 1 (prix, COGS) et Module 2 (Capex, leasing, capacité). */
export async function loadBp(supabase: Sb, scenarioId?: string | null) {
  const { data: scenarios } = await supabase.from("bp_scenarios").select("*").order("created_at");
  const list = scenarios ?? [];
  const scenario = list.find((s) => s.id === scenarioId) ?? list.find((s) => s.is_active) ?? list[0];
  if (!scenario) return null;
  const [cat, aR, xR, lR, eR, wR] = await Promise.all([
    loadCatalog(supabase),
    supabase.from("bp_assumptions").select("*").eq("scenario_id", scenario.id).order("lever").order("created_at"),
    supabase.from("bp_expenses").select("*").eq("scenario_id", scenario.id).order("category"),
    supabase.from("bp_loans").select("*").eq("scenario_id", scenario.id).order("start_month"),
    supabase.from("equipments").select("*"),
    supabase.from("workshops").select("*"),
  ]);
  const settings = normalizeSettings(scenario.settings as never);
  const warnings: string[] = [];

  // Moyennes par canal issues du référentiel (COGS moyen pondéré par la prévision boutique, sinon simple)
  const avg = (rows: { price: number; cogs: number; w: number }[]) => {
    const r = rows.filter((x) => x.price > 0);
    const w = r.reduce((a, b) => a + (b.w || 1), 0);
    if (!w) return null;
    return { price: r.reduce((a, b) => a + b.price * (b.w || 1), 0) / w, ratio: r.reduce((a, b) => a + (b.cogs / b.price) * (b.w || 1), 0) / w };
  };
  const priced = cat.recipes.filter((r) => r.is_active && r.cogs != null);
  const channelAvg: Record<Lever, { price: number; ratio: number } | null> = {
    COMPTOIR: avg(priced.filter((r) => r.price_ttc != null && r.kind !== "ABONNEMENT").map((r) => ({ price: htFromTtc(r.price_ttc!, r.vat_rate), cogs: r.cogs!, w: r.daily_shop_forecast }))),
    VENTE_EN_LIGNE: avg(priced.filter((r) => r.price_ttc != null && r.kind === "COFFRET").map((r) => ({ price: htFromTtc(r.price_ttc!, r.vat_rate), cogs: r.cogs!, w: 1 }))),
    ABONNEMENT: avg(priced.filter((r) => r.kind === "ABONNEMENT" && r.price_ttc != null).map((r) => ({ price: htFromTtc(r.price_ttc!, r.vat_rate), cogs: r.cogs!, w: 1 }))),
    DISTRIBUTEUR: avg(priced.filter((r) => r.price_vending_ttc != null).map((r) => ({ price: htFromTtc(r.price_vending_ttc!, r.vat_rate), cogs: r.cogs!, w: 1 }))),
    REVENDEUR: avg(priced.filter((r) => r.price_wholesale_ht != null).map((r) => ({ price: r.price_wholesale_ht!, cogs: r.cogs!, w: 1 }))),
    ATELIER_B2C: avg((wR.data ?? []).filter((w) => w.audience_type === "B2C").map((w) => ({ price: w.price_ht, cogs: (w.kit_recipe_id ? cat.byId.get(w.kit_recipe_id)?.cogs ?? 0 : 0) + w.kit_extra_cost_ht, w: 1 }))),
    ATELIER_B2G: avg((wR.data ?? []).filter((w) => w.audience_type === "B2G").map((w) => ({ price: w.price_ht, cogs: ((w.kit_recipe_id ? cat.byId.get(w.kit_recipe_id)?.cogs ?? 0 : 0) + w.kit_extra_cost_ht) * (w.pricing === "FORFAIT" ? w.max_participants : 1), w: 1 }))),
  };

  const rawAssumptions = aR.data ?? [];
  const assumptions: (BpAssumption & { id: string; source: string })[] = rawAssumptions.map((a) => {
    const r = a.recipe_id ? cat.byId.get(a.recipe_id) : null;
    let price = a.unit_price_ht, ratio = a.cogs_ratio, source = "saisie";
    if (r) {
      const ph = a.lever === "DISTRIBUTEUR" && r.price_vending_ttc != null ? htFromTtc(r.price_vending_ttc, r.vat_rate)
        : a.lever === "REVENDEUR" ? r.price_wholesale_ht ?? r.price_showcase_ht
        : r.price_ttc != null ? htFromTtc(r.price_ttc, r.vat_rate) : null;
      if (price == null) price = ph;
      if (ratio == null && r.cogs != null && ph) ratio = r.cogs / ph;
      source = `Module 1 : ${r.name}`;
    }
    const ch = channelAvg[a.lever];
    if (price == null && ch) { price = ch.price; source = "moyenne canal (Module 1)"; }
    if (ratio == null && ch) ratio = ch.ratio;
    if (price == null) warnings.push(`« ${a.label} » : prix unitaire manquant`);
    if (ratio == null) warnings.push(`« ${a.label} » : COGS non disponible (composez les recettes ou saisissez un ratio)`);
    const ups = a.units_per_sale !== 1 || !r ? a.units_per_sale : finishedUnitsIn(cat.bom, r.id) || 1;
    return {
      id: a.id, source, lever: a.lever, label: a.label, start_month: a.start_month, volume_start: a.volume_start, volume_target: a.volume_target, ramp_months: a.ramp_months,
      monthly_factor: a.monthly_factor, unit_price_ht: price ?? 0, cogs_ratio: ratio ?? 0, units_per_sale: ups, vat_rate: a.vat_rate, extra_cost_per_sale_ht: Number(a.extra_cost_per_sale_ht ?? 0),
      payment_delay_days: a.payment_delay_days, rationale: a.rationale, monthly_override: Array.isArray(a.monthly_override) ? (a.monthly_override as (number | null)[]) : null,
    };
  });
  const equipments = (eR.data ?? []).map((e) => ({ ...e, financing: e.financing, amortization_months: e.amortization_months, commissioning_date: e.commissioning_date }));
  const input: BpInput = {
    start_date: scenario.start_date, horizon_months: scenario.horizon_months, settings, assumptions,
    expenses: (xR.data ?? []).map((x) => ({ ...x, yearly_amounts: Array.isArray(x.yearly_amounts) ? (x.yearly_amounts as (number | null)[]) : null })), loans: (lR.data ?? []).map((l) => ({ ...l })), equipments,
  };
  return { scenario, scenarios: list, sellable: cat.recipes.filter((r) => r.kind !== "PATON" && r.kind !== "COMPOSANT"), input, assumptions, raw: { assumptions: rawAssumptions, expenses: xR.data ?? [], loans: lR.data ?? [] }, cat, warnings, channelAvg };
}
