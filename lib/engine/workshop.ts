/**
 * Rentabilité d'une séance d'atelier.
 * Règle (Raphaël, 08/12/2026) : calcul de référence à l'effectif maximum de la fiche.
 * Un groupe plus petit ne change pas le prix d'un forfait ; il économise les kits et consommables par participant.
 */
export type WorkshopCostInput = {
  pricing: "FORFAIT" | "PAR_PERSONNE";
  price_ht: number;
  max_participants: number;
  duration_minutes: number;
  prep_minutes: number;
  staff_count: number;
  labor_rate_ht: number;
  oven_minutes: number;
  oven_cost_per_hour_ht: number;
  kit_extra_cost_ht: number;
  session_cost_ht: number;
  overhead_per_session_ht: number;
};
export type KitCost = { cogs: number | null; materialCost: number | null } | null;

export type WorkshopProfit = {
  participants: number;
  revenue: number;
  kitPerParticipant: number;
  kit: number;
  extra: number;
  variable: number;
  energy: number;
  session: number;
  directMargin: number;
  hours: number;
  labor: number;
  overhead: number;
  fullCost: number;
  net: number;
  netRate: number | null;
  materialRatio: number | null;
  costPerParticipant: number | null;
  revenuePerParticipant: number | null;
  earnedPerHour: number | null;
  breakEvenPriceHt: number;
  savingPerAbsent: number;
  missing: string[];
};

const n = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;

export function workshopProfit(w: WorkshopCostInput, kit: KitCost, participants: number = w.max_participants): WorkshopProfit {
  const p = Math.max(0, Math.round(n(participants)));
  const price = n(w.price_ht);
  const revenue = w.pricing === "FORFAIT" ? price : price * p;
  const kitPerParticipant = n(kit?.cogs);
  const kitCost = kitPerParticipant * p;
  const extra = n(w.kit_extra_cost_ht) * p;
  const variable = kitCost + extra;
  const energy = (n(w.oven_minutes) / 60) * n(w.oven_cost_per_hour_ht);
  const session = n(w.session_cost_ht);
  const directMargin = revenue - variable - energy - session;
  const hours = ((n(w.duration_minutes) + n(w.prep_minutes)) / 60) * Math.max(0, n(w.staff_count));
  const labor = hours * n(w.labor_rate_ht);
  const overhead = n(w.overhead_per_session_ht);
  const fullCost = variable + energy + session + labor + overhead;
  const net = revenue - fullCost;
  const material = kit?.materialCost != null ? n(kit.materialCost) * p : null;
  const missing: string[] = [];
  if (!kit || kit.cogs == null) missing.push("Kit participant non chiffré");
  if (!(n(w.labor_rate_ht) > 0)) missing.push("Temps non valorisé (coût horaire à 0)");
  if (n(w.oven_minutes) > 0 && !(n(w.oven_cost_per_hour_ht) > 0)) missing.push("Énergie du four non chiffrée");
  if (!(n(w.overhead_per_session_ht) > 0)) missing.push("Quote-part de charges fixes à 0");
  const fixedPart = energy + session + labor + overhead;
  return {
    participants: p, revenue, kitPerParticipant, kit: kitCost, extra, variable, energy, session, directMargin, hours, labor, overhead, fullCost, net,
    netRate: revenue > 0 ? net / revenue : null,
    materialRatio: material != null && revenue > 0 ? material / revenue : null,
    costPerParticipant: p > 0 ? fullCost / p : null,
    revenuePerParticipant: p > 0 ? revenue / p : null,
    earnedPerHour: hours > 0 ? (directMargin - overhead) / hours : null,
    breakEvenPriceHt: w.pricing === "FORFAIT" ? fullCost : p > 0 ? fullCost / p : fixedPart,
    savingPerAbsent: kitPerParticipant + n(w.kit_extra_cost_ht),
    missing,
  };
}
