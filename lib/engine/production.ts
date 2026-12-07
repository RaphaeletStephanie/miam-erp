import { type Bom, type RecipeKind, explode } from "./bom";
import { isIntermediate, unitWeightOf } from "./levels";
import { bakingPlan, kneadingCycles } from "./capacity";

export type DemandSource = "BOUTIQUE" | "ABONNEMENTS" | "DISTRIBUTEURS" | "REVENDEURS" | "ATELIERS";
export type Demand = { source: DemandSource; recipeId: string; qty: number };

export type IntermediateLine = {
  recipeId: string; name: string; kind: "PATON" | "COMPOSANT";
  needed: number; freshStock: number; frozenStock: number; toThaw: number; toMake: number; massKg: number; weightKnown: boolean;
};

export type ProductionPlan = {
  finished: { recipeId: string; name: string; bySource: Partial<Record<DemandSource, number>>; total: number; inStock: number; toBake: number }[];
  /** N1 + N2, ordonnés du niveau le plus haut vers le plus bas (ordre de calcul des besoins). */
  intermediates: IntermediateLine[];
  /** Compatibilité : lignes N1 (pâtons) uniquement. */
  dough: IntermediateLine[];
  totalDoughKg: number;
  totalPrepKg: number;
  kneadingCycles: number | null;
  cookiesToBake: number;
  baking: { batches: number; trays: number; minutes: number } | null;
};

const STOP: RecipeKind[] = ["PATON", "COMPOSANT"];

/**
 * Ordre de calcul des préparations intermédiaires : une recette passe après toutes celles qui la
 * contiennent (hauteur décroissante dans le graphe N2 → N2 → N1).
 */
function intermediateOrder(bom: Bom): string[] {
  const height = new Map<string, number>();
  const h = (id: string, stack: string[] = []): number => {
    const known = height.get(id);
    if (known !== undefined) return known;
    if (stack.includes(id)) return 0;
    let v = 0;
    for (const it of bom.items.get(id) ?? []) {
      const c = it.child_recipe_id ? bom.recipes.get(it.child_recipe_id) : null;
      if (c && isIntermediate(c.kind)) v = Math.max(v, 1 + h(c.id, [...stack, id]));
    }
    height.set(id, v);
    return v;
  };
  const ids = [...bom.recipes.values()].filter((r) => isIntermediate(r.kind)).map((r) => r.id);
  return ids.sort((a, b) => h(b) - h(a) || (bom.recipes.get(a)?.name ?? "").localeCompare(bom.recipes.get(b)?.name ?? ""));
}

/**
 * Agrégation J-1/J-2 : (prévisions boutique + abonnements + réassort distributeurs + commandes B2B + kits ateliers)
 * − stock produits finis → produits à cuire (N3) → besoins N2 / N1 − stock frais (puis surgelé à décongeler)
 * → quantités à fabriquer, en cascade (un N2 à fabriquer génère ses propres besoins N1 / N2) → cycles pétrin.
 */
export function planProduction(
  bom: Bom,
  demands: Demand[],
  finishedStock: Map<string, number>,
  freshStock: Map<string, number>,
  equipment: { kneaderKg: number | null; cookiesPerTray: number | null; traysPerOven: number | null; cycleMinutes: number | null },
  frozenStock: Map<string, number> = new Map(),
): ProductionPlan {
  // 1. Ramener toute demande au niveau N3 (coffrets / abonnements / kits décomposés) ; N1/N2 vendus tels quels.
  const fin = new Map<string, Partial<Record<DemandSource, number>>>();
  const need = new Map<string, number>();
  const addNeed = (id: string, q: number) => need.set(id, (need.get(id) ?? 0) + q);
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
    else if (isIntermediate(r.kind)) addNeed(r.id, d.qty);
    else {
      const ex = explode(bom, r.id, d.qty, ["PRODUIT_FINI", ...STOP]);
      for (const [id, q] of ex.recipes) {
        if (bom.recipes.get(id)?.kind === "PRODUIT_FINI") add(id, q);
        else addNeed(id, q);
      }
    }
  }
  const finished = [...fin.entries()].map(([recipeId, bySource]) => {
    const total = Object.values(bySource).reduce((s, v) => s + (v ?? 0), 0);
    const inStock = Math.max(0, finishedStock.get(recipeId) ?? 0);
    return { recipeId, name: bom.recipes.get(recipeId)?.name ?? "?", bySource, total: Math.ceil(total - 1e-9), inStock, toBake: Math.max(0, Math.ceil(total - inStock - 1e-9)) };
  }).sort((a, b) => a.name.localeCompare(b.name));

  // 2. Besoins N1 / N2 directs des produits à cuire.
  for (const f of finished) {
    if (f.toBake <= 0) continue;
    const ex = explode(bom, f.recipeId, f.toBake, STOP);
    for (const [id, q] of ex.recipes) addNeed(id, q);
  }

  // 3. Cascade : du niveau le plus haut au plus bas, stock frais puis surgelé déduits.
  const intermediates: IntermediateLine[] = [];
  for (const id of intermediateOrder(bom)) {
    const needed = need.get(id) ?? 0;
    if (needed <= 1e-9) continue;
    const r = bom.recipes.get(id)!;
    const fresh = Math.max(0, freshStock.get(id) ?? 0);
    const frozen = Math.max(0, frozenStock.get(id) ?? 0);
    const afterFresh = Math.max(0, needed - fresh);
    const toThaw = Math.min(frozen, Math.ceil(afterFresh - 1e-9));
    const toMake = Math.max(0, Math.ceil(afterFresh - toThaw - 1e-9));
    if (toMake > 0) {
      const ex = explode(bom, id, toMake, STOP);
      for (const [cid, q] of ex.recipes) addNeed(cid, q);
    }
    const w = unitWeightOf(r);
    intermediates.push({ recipeId: id, name: r.name, kind: r.kind as "PATON" | "COMPOSANT", needed: Math.ceil(needed - 1e-9), freshStock: fresh, frozenStock: frozen, toThaw, toMake, massKg: ((w ?? 0) * toMake) / 1000, weightKnown: w != null });
  }
  const dough = intermediates.filter((x) => x.kind === "PATON");
  const totalDoughKg = dough.reduce((s, d) => s + d.massKg, 0);
  const totalPrepKg = intermediates.filter((x) => x.kind === "COMPOSANT").reduce((s, d) => s + d.massKg, 0);
  const cookiesToBake = finished.reduce((s, f) => s + f.toBake, 0);
  return {
    finished, intermediates, dough, totalDoughKg, totalPrepKg,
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
  const ex = explode(bom, productId, baked, ["PATON", "COMPOSANT"]);
  const dest = { ...destinations } as Record<string, number>;
  if (assigned < good) dest.VITRINE = (dest.VITRINE ?? 0) + (good - assigned);
  return {
    consumeDough: [...ex.recipes.entries()].map(([recipeId, qty]) => ({ recipeId, qty })),
    consumeIngredients: [...ex.ingredients.entries()].map(([ingredientId, qty]) => ({ ingredientId, qty })),
    produce: Object.entries(dest).filter(([, q]) => q > 0).map(([zone, qty]) => ({ zone, qty })),
    loss: failed,
  };
}
