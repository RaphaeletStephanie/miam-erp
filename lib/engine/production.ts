import { type Bom, explode } from "./bom";
import { bakingPlan, kneadingCycles } from "./capacity";

export type DemandSource = "BOUTIQUE" | "ABONNEMENTS" | "DISTRIBUTEURS" | "REVENDEURS" | "ATELIERS";
export type Demand = { source: DemandSource; recipeId: string; qty: number };

export type ProductionPlan = {
  finished: { recipeId: string; name: string; bySource: Partial<Record<DemandSource, number>>; total: number; inStock: number; toBake: number }[];
  dough: { recipeId: string; name: string; needed: number; coldStock: number; toMake: number; doughKg: number }[];
  totalDoughKg: number;
  kneadingCycles: number | null;
  cookiesToBake: number;
  baking: { batches: number; trays: number; minutes: number } | null;
};

/**
 * Agrégation J-1/J-2 : (prévisions boutique + abonnements + réassort distributeurs + commandes B2B + kits ateliers)
 * − stock produits finis disponible → produits à cuire → pâtons nécessaires − stock froid → pâtons à faire → cycles pétrin.
 */
export function planProduction(
  bom: Bom,
  demands: Demand[],
  finishedStock: Map<string, number>,
  coldDoughStock: Map<string, number>,
  equipment: { kneaderKg: number | null; cookiesPerTray: number | null; traysPerOven: number | null; cycleMinutes: number | null },
): ProductionPlan {
  // 1. Ramener toute demande au niveau PRODUIT_FINI (coffrets / abonnements / kits décomposés).
  const fin = new Map<string, Partial<Record<DemandSource, number>>>();
  const directDough = new Map<string, number>();
  for (const d of demands) {
    if (!(d.qty > 0)) continue;
    const r = bom.recipes.get(d.recipeId);
    if (!r) continue;
    const add = (id: string, q: number) => {
      const cur = fin.get(id) ?? {};
      cur[d.source] = (cur[d.source] ?? 0) + q;
      fin.set(id, cur);
    };
    if (r.kind === "PRODUIT_FINI") add(r.id, d.qty);
    else if (r.kind === "PATON") directDough.set(r.id, (directDough.get(r.id) ?? 0) + d.qty);
    else {
      const ex = explode(bom, r.id, d.qty, ["PRODUIT_FINI", "PATON"]);
      for (const [id, q] of ex.recipes) {
        if (bom.recipes.get(id)?.kind === "PRODUIT_FINI") add(id, q);
        else directDough.set(id, (directDough.get(id) ?? 0) + q);
      }
    }
  }
  const finished = [...fin.entries()].map(([recipeId, bySource]) => {
    const total = Object.values(bySource).reduce((s, v) => s + (v ?? 0), 0);
    const inStock = Math.max(0, finishedStock.get(recipeId) ?? 0);
    return { recipeId, name: bom.recipes.get(recipeId)?.name ?? "?", bySource, total: Math.ceil(total - 1e-9), inStock, toBake: Math.max(0, Math.ceil(total - inStock - 1e-9)) };
  }).sort((a, b) => a.name.localeCompare(b.name));

  // 2. Pâtons nécessaires pour cuire.
  const doughNeed = new Map(directDough);
  for (const f of finished) {
    if (f.toBake <= 0) continue;
    const ex = explode(bom, f.recipeId, f.toBake, ["PATON"]);
    for (const [id, q] of ex.recipes) if (bom.recipes.get(id)?.kind === "PATON") doughNeed.set(id, (doughNeed.get(id) ?? 0) + q);
  }
  const dough = [...doughNeed.entries()].map(([recipeId, needed]) => {
    const r = bom.recipes.get(recipeId);
    const coldStock = Math.max(0, coldDoughStock.get(recipeId) ?? 0);
    const toMake = Math.max(0, Math.ceil(needed - coldStock - 1e-9));
    const weight = Number(r?.unit_weight_g ?? 0);
    return { recipeId, name: r?.name ?? "?", needed: Math.ceil(needed - 1e-9), coldStock, toMake, doughKg: (toMake * weight) / 1000 };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const totalDoughKg = dough.reduce((s, d) => s + d.doughKg, 0);
  const cookiesToBake = finished.reduce((s, f) => s + f.toBake, 0);
  return {
    finished, dough, totalDoughKg,
    kneadingCycles: kneadingCycles(totalDoughKg, equipment.kneaderKg),
    cookiesToBake,
    baking: bakingPlan(cookiesToBake, equipment.cookiesPerTray, equipment.traysPerOven, equipment.cycleMinutes),
  };
}

/** Besoin net d'achat = (stock mini + besoins confirmés + prévisionnel) − stock physique. */
export function netPurchaseNeed(minStock: number, confirmed: number, forecast: number, physical: number): number {
  return Math.max(0, minStock + confirmed + forecast - physical);
}

/** Backflushing d'une cuisson : mouvements à enregistrer (sans I/O). */
export function backflush(bom: Bom, productId: string, baked: number, failed: number, destinations: Partial<Record<string, number>>) {
  const good = Math.max(0, baked - failed);
  const assigned = Object.values(destinations).reduce<number>((s, v) => s + (v ?? 0), 0);
  if (assigned > good + 1e-9) throw new Error(`Répartition (${assigned}) supérieure aux produits réussis (${good})`);
  const ex = explode(bom, productId, baked, ["PATON"]);
  const dest = { ...destinations } as Record<string, number>;
  if (assigned < good) dest.VITRINE = (dest.VITRINE ?? 0) + (good - assigned);
  return {
    consumeDough: [...ex.recipes.entries()].map(([recipeId, qty]) => ({ recipeId, qty })),
    consumeIngredients: [...ex.ingredients.entries()].map(([ingredientId, qty]) => ({ ingredientId, qty })),
    produce: Object.entries(dest).filter(([, q]) => q > 0).map(([zone, qty]) => ({ zone, qty })),
    loss: failed,
  };
}
