/** Substitution d'ingrédients par famille, version économique, part bio. Fonctions pures. */
import { explode, unitCogs, unitPackagingCost, type Bom, type PurchaseUnit } from "./bom";
import { NON_AGRICULTURAL_FAMILIES, BIO_MIN_SHARE } from "./constants";

/** Métadonnées d'ingrédient utiles hors du moteur de coût. */
export type IngredientMeta = {
  id: string; name: string; family: string | null; purchase_unit: PurchaseUnit; unit_cost_ht: number;
  is_organic: boolean; is_fictitious: boolean; kind: string; unit_weight_g?: number | null; density?: number | null; supplier?: string | null;
};

/** Ingrédients de la même famille, même unité d'achat et même type, hors lui-même et hors FICTIF, du moins cher au plus cher. */
export function substitutesFor(ing: IngredientMeta, all: IngredientMeta[]): IngredientMeta[] {
  if (!ing.family) return [];
  return all
    .filter((x) => x.id !== ing.id && !x.is_fictitious && x.family === ing.family && x.purchase_unit === ing.purchase_unit && x.kind === ing.kind)
    .sort((a, b) => Number(a.unit_cost_ht) - Number(b.unit_cost_ht));
}

export type Swap = { recipeId: string; fromId: string; toId: string };

/** Copie de la nomenclature où, dans chaque recette visée, l'ingrédient `fromId` est remplacé par `toId` (quantités conservées). */
export function withSwaps(bom: Bom, swaps: Swap[]): Bom {
  if (!swaps.length) return bom;
  const items = new Map(bom.items);
  for (const s of swaps) {
    const lines = items.get(s.recipeId);
    if (!lines) continue;
    items.set(s.recipeId, lines.map((l) => (l.ingredient_id === s.fromId ? { ...l, ingredient_id: s.toId } : l)));
  }
  return { ...bom, items };
}

/** Coût complet et coût matière (hors emballages) d'une unité, avec remplacements éventuels. */
export function costWithSwaps(bom: Bom, recipeId: string, swaps: Swap[] = []): { cogs: number; material: number } {
  const b = withSwaps(bom, swaps);
  const cogs = unitCogs(b, recipeId, new Map());
  return { cogs, material: cogs - unitPackagingCost(b, recipeId, new Map()) };
}

/**
 * Part bio en poids des ingrédients agricoles d'une unité (règle européenne : ≥ 95 % pour vendre un produit comme bio).
 * Exclus : emballages, sel, eau, poudres levantes, bicarbonate. Ingrédients à la pièce sans poids unitaire : listés dans `unknown`.
 */
export function organicShare(bom: Bom, recipeId: string, meta: Map<string, IngredientMeta>): { share: number | null; organicG: number; totalG: number; unknown: string[] } {
  const req = explode(bom, recipeId, 1);
  let organicG = 0, totalG = 0;
  const unknown: string[] = [];
  for (const [id, q] of req.ingredients) {
    const m = meta.get(id);
    if (!m || m.kind === "EMBALLAGE" || (m.family && NON_AGRICULTURAL_FAMILIES.includes(m.family))) continue;
    let g: number | null = null;
    if (m.purchase_unit === "KG") g = q;
    else if (m.purchase_unit === "L") g = q * (m.density ? Number(m.density) : 1);
    else if (m.unit_weight_g) g = q * Number(m.unit_weight_g);
    if (g == null) { unknown.push(m.name); continue; }
    totalG += g;
    if (m.is_organic) organicG += g;
  }
  return { share: totalG > 0 ? organicG / totalG : null, organicG, totalG, unknown };
}

export const canBeSoldOrganic = (share: number | null) => share != null && share >= BIO_MIN_SHARE - 1e-9;

export type EconomyLine = { recipeId: string; fromId: string; toId: string; savingPerUnit: number; losesOrganic: boolean };

/**
 * Version économique : pour chaque ligne ingrédient des recettes `scope` (le produit et ses sous-recettes propres),
 * le substitut le moins cher de la même famille s'il est moins cher. Économie par unité du produit `recipeId`.
 * Le coût étant linéaire, les économies de lignes distinctes s'additionnent.
 */
export function economyPlan(bom: Bom, recipeId: string, scope: string[], all: IngredientMeta[]): { lines: EconomyLine[]; before: { cogs: number; material: number }; after: { cogs: number; material: number } } {
  const meta = new Map(all.map((m) => [m.id, m]));
  const before = costWithSwaps(bom, recipeId);
  const lines: EconomyLine[] = [];
  for (const rid of scope) {
    const seen = new Set<string>();
    for (const it of bom.items.get(rid) ?? []) {
      if (!it.ingredient_id || seen.has(it.ingredient_id)) continue;
      seen.add(it.ingredient_id);
      const m = meta.get(it.ingredient_id);
      if (!m) continue;
      const best = substitutesFor(m, all)[0];
      if (!best || Number(best.unit_cost_ht) >= Number(m.unit_cost_ht)) continue;
      const after = costWithSwaps(bom, recipeId, [{ recipeId: rid, fromId: m.id, toId: best.id }]);
      const saving = before.cogs - after.cogs;
      if (saving > 1e-9) lines.push({ recipeId: rid, fromId: m.id, toId: best.id, savingPerUnit: saving, losesOrganic: m.is_organic && !best.is_organic });
    }
  }
  lines.sort((a, b) => b.savingPerUnit - a.savingPerUnit);
  const after = costWithSwaps(bom, recipeId, lines.map(({ recipeId: r, fromId, toId }) => ({ recipeId: r, fromId, toId })));
  return { lines, before, after };
}
