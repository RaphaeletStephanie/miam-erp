/** Nomenclature multi-niveaux : COGS récursif, allergènes, explosion des besoins. Fonctions pures. */
import { effectiveYield, levelOf, unitWeightOf, type Level } from "./levels";
export type PurchaseUnit = "KG" | "L" | "PIECE";
export type RecipeKind = "PATON" | "COMPOSANT" | "PRODUIT_FINI" | "COFFRET" | "ABONNEMENT" | "KIT_ATELIER";
export type EngineIngredient = { id: string; name: string; purchase_unit: PurchaseUnit; unit_cost_ht: number; loss_pct: number; allergens: string[]; kind?: "INGREDIENT" | "EMBALLAGE" };
export type EngineRecipe = { id: string; name: string; kind: RecipeKind; yield_units: number; unit_weight_g?: number | null; yield_weight_g?: number | null; process_loss_pct?: number | null };
export type EngineItem = { recipe_id: string; ingredient_id: string | null; child_recipe_id: string | null; quantity: number };

export class BomError extends Error {}

export type Bom = {
  ingredients: Map<string, EngineIngredient>;
  recipes: Map<string, EngineRecipe>;
  items: Map<string, EngineItem[]>;
};

export function buildBom(ingredients: EngineIngredient[], recipes: EngineRecipe[], items: EngineItem[]): Bom {
  const byRecipe = new Map<string, EngineItem[]>();
  for (const it of items) {
    const l = byRecipe.get(it.recipe_id) ?? [];
    l.push(it);
    byRecipe.set(it.recipe_id, l);
  }
  return {
    ingredients: new Map(ingredients.map((i) => [i.id, { ...i, unit_cost_ht: Number(i.unit_cost_ht), loss_pct: Number(i.loss_pct) }])),
    recipes: new Map(recipes.map((r) => [r.id, { ...r, yield_units: Number(r.yield_units) || 1, process_loss_pct: Number(r.process_loss_pct ?? 0) }])),
    items: byRecipe,
  };
}

/** Coût d'une ligne ingrédient : quantité nette × (1 + % perte) × prix unitaire HT (prix au kg/L ramené au g/ml). */
export function ingredientLineCost(ing: EngineIngredient, quantity: number): number {
  const perUnit = ing.purchase_unit === "PIECE" ? ing.unit_cost_ht : ing.unit_cost_ht / 1000;
  return quantity * (1 + ing.loss_pct / 100) * perUnit;
}

/** COGS d'une unité de recette (coût du lot ÷ rendement réel, perte de fabrication déduite). Emballages = lignes ingrédient de type EMBALLAGE. */
export function unitCogs(bom: Bom, recipeId: string, memo = new Map<string, number>(), stack: string[] = []): number {
  const cached = memo.get(recipeId);
  if (cached !== undefined) return cached;
  if (stack.includes(recipeId)) throw new BomError(`Boucle de nomenclature : ${[...stack, recipeId].map((id) => bom.recipes.get(id)?.name ?? id).join(" → ")}`);
  const recipe = bom.recipes.get(recipeId);
  if (!recipe) throw new BomError(`Recette inconnue : ${recipeId}`);
  let batch = 0;
  for (const it of bom.items.get(recipeId) ?? []) {
    if (it.ingredient_id) {
      const ing = bom.ingredients.get(it.ingredient_id);
      if (!ing) throw new BomError(`Ingrédient inconnu dans « ${recipe.name} »`);
      batch += ingredientLineCost(ing, Number(it.quantity));
    } else if (it.child_recipe_id) {
      batch += Number(it.quantity) * unitCogs(bom, it.child_recipe_id, memo, [...stack, recipeId]);
    }
  }
  const v = batch / effectiveYield(recipe);
  memo.set(recipeId, v);
  return v;
}

/** Union récursive des allergènes INCO (niveau 1 vers niveaux 2, 3, 4). */
export function recipeAllergens(bom: Bom, recipeId: string, stack: string[] = []): string[] {
  if (stack.includes(recipeId)) throw new BomError("Boucle de nomenclature");
  const out = new Set<string>();
  for (const it of bom.items.get(recipeId) ?? []) {
    if (it.ingredient_id) bom.ingredients.get(it.ingredient_id)?.allergens.forEach((a) => out.add(a));
    else if (it.child_recipe_id) recipeAllergens(bom, it.child_recipe_id, [...stack, recipeId]).forEach((a) => out.add(a));
  }
  return [...out].sort();
}

export type Requirements = { ingredients: Map<string, number>; recipes: Map<string, number> };

/**
 * Explose `qty` unités d'une recette jusqu'aux feuilles. Les recettes dont le type est dans `stopAt`
 * sont comptées comme besoin (ex. PATON) au lieu d'être explosées. Quantités ingrédients NETTES de perte incluse.
 */
export function explode(bom: Bom, recipeId: string, qty: number, stopAt: RecipeKind[] = [], acc?: Requirements, stack: string[] = []): Requirements {
  const res = acc ?? { ingredients: new Map(), recipes: new Map() };
  if (stack.includes(recipeId)) throw new BomError("Boucle de nomenclature");
  const recipe = bom.recipes.get(recipeId);
  if (!recipe) throw new BomError(`Recette inconnue : ${recipeId}`);
  const factor = qty / effectiveYield(recipe);
  for (const it of bom.items.get(recipeId) ?? []) {
    const q = Number(it.quantity) * factor;
    if (it.ingredient_id) {
      const ing = bom.ingredients.get(it.ingredient_id);
      const gross = q * (1 + (ing?.loss_pct ?? 0) / 100);
      res.ingredients.set(it.ingredient_id, (res.ingredients.get(it.ingredient_id) ?? 0) + gross);
    } else if (it.child_recipe_id) {
      const child = bom.recipes.get(it.child_recipe_id);
      if (child && stopAt.includes(child.kind)) res.recipes.set(child.id, (res.recipes.get(child.id) ?? 0) + q);
      else explode(bom, it.child_recipe_id, q, stopAt, res, [...stack, recipeId]);
    }
  }
  return res;
}

/**
 * Vérifie, avant tout enregistrement, si ajouter `childRecipeId` comme composant de `recipeId`
 * créerait une boucle (directe ou indirecte) — à partir des seuls liens recette → sous-recette
 * (pas besoin des ingrédients). Utilisable côté formulaire comme côté reprise, avant d'écrire en base.
 */
export function wouldCreateLoop(items: { recipe_id: string; child_recipe_id: string | null }[], recipeId: string, childRecipeId: string): boolean {
  if (childRecipeId === recipeId) return true;
  const children = new Map<string, string[]>();
  for (const it of items) {
    if (!it.child_recipe_id) continue;
    const l = children.get(it.recipe_id) ?? [];
    l.push(it.child_recipe_id);
    children.set(it.recipe_id, l);
  }
  const stack = [childRecipeId];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop() as string;
    if (cur === recipeId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    for (const next of children.get(cur) ?? []) stack.push(next);
  }
  return false;
}

/**
 * Vrai si la nomenclature de `recipeId` (sous-recettes comprises) utilise, directement ou non,
 * un ingrédient que `isUnreliable` juge non fiable (fictif, sans prix, à compléter…).
 * Utilisé pour propager le statut « coût non fiable » d'une sous-recette vers ses parents.
 */
export function recipeUsesUnreliableIngredient(bom: Bom, recipeId: string, isUnreliable: (ing: EngineIngredient) => boolean, stack: string[] = []): boolean {
  if (stack.includes(recipeId)) return false;
  for (const it of bom.items.get(recipeId) ?? []) {
    if (it.ingredient_id) {
      const ing = bom.ingredients.get(it.ingredient_id);
      if (ing && isUnreliable(ing)) return true;
    } else if (it.child_recipe_id) {
      if (recipeUsesUnreliableIngredient(bom, it.child_recipe_id, isUnreliable, [...stack, recipeId])) return true;
    }
  }
  return false;
}

/** Composants directs d'un coffret / pack (sous-recettes uniquement) : pour la décomposition au POS. */
export function directChildren(bom: Bom, recipeId: string): { recipeId: string; qty: number }[] {
  const r = bom.recipes.get(recipeId);
  const y = r?.yield_units ?? 1;
  return (bom.items.get(recipeId) ?? []).filter((i) => i.child_recipe_id).map((i) => ({ recipeId: i.child_recipe_id as string, qty: Number(i.quantity) / y }));
}

/** Nombre de produits finis (cookies) contenus dans une unité de recette. */
export function finishedUnitsIn(bom: Bom, recipeId: string): number {
  const r = bom.recipes.get(recipeId);
  if (!r) return 0;
  if (r.kind === "PRODUIT_FINI") return 1;
  if (r.kind === "PATON" || r.kind === "COMPOSANT") return 0;
  return Array.from(explode(bom, recipeId, 1, ["PRODUIT_FINI", "PATON", "COMPOSANT"]).recipes.entries()).reduce((s, [id, q]) => s + (bom.recipes.get(id)?.kind === "PRODUIT_FINI" ? q : 0), 0);
}

/** Décomposition du coût d'une unité de recette par niveau : MP directes, N1, N2, N3, offres. */
export function costBreakdown(bom: Bom, recipeId: string): Record<Level, number> {
  const out: Record<Level, number> = { MP: 0, N1: 0, N2: 0, N3: 0, OFFRE: 0 };
  const r = bom.recipes.get(recipeId);
  if (!r) throw new BomError(`Recette inconnue : ${recipeId}`);
  const y = effectiveYield(r);
  for (const it of bom.items.get(recipeId) ?? []) {
    if (it.ingredient_id) {
      const ing = bom.ingredients.get(it.ingredient_id);
      if (ing) out.MP += ingredientLineCost(ing, Number(it.quantity)) / y;
    } else if (it.child_recipe_id) {
      const c = bom.recipes.get(it.child_recipe_id);
      if (c) out[levelOf(c.kind)] += (Number(it.quantity) * unitCogs(bom, c.id)) / y;
    }
  }
  return out;
}

/** Coût au kg d'une recette (N1 / N2 surtout) ; null si le poids unitaire est inconnu. */
export function costPerKg(bom: Bom, recipeId: string): number | null {
  const r = bom.recipes.get(recipeId);
  const w = r ? unitWeightOf(r) : null;
  return w ? (unitCogs(bom, recipeId) / w) * 1000 : null;
}

/** Part emballages du coût d'une unité (récursif : emballages des sous-recettes inclus). */
export function unitPackagingCost(bom: Bom, recipeId: string, memo = new Map<string, number>(), stack: string[] = []): number {
  const cached = memo.get(recipeId);
  if (cached !== undefined) return cached;
  if (stack.includes(recipeId)) throw new BomError("Boucle de nomenclature");
  const recipe = bom.recipes.get(recipeId);
  if (!recipe) throw new BomError(`Recette inconnue : ${recipeId}`);
  let batch = 0;
  for (const it of bom.items.get(recipeId) ?? []) {
    if (it.ingredient_id) {
      const ing = bom.ingredients.get(it.ingredient_id);
      if (ing?.kind === "EMBALLAGE") batch += ingredientLineCost(ing, Number(it.quantity));
    } else if (it.child_recipe_id) batch += Number(it.quantity) * unitPackagingCost(bom, it.child_recipe_id, memo, [...stack, recipeId]);
  }
  const v = batch / effectiveYield(recipe);
  memo.set(recipeId, v);
  return v;
}

/** Coût par ingrédient (feuille) d'une unité de recette, perte incluse, trié décroissant. */
export function ingredientContributions(bom: Bom, recipeId: string): { id: string; name: string; packaging: boolean; cost: number }[] {
  const req = explode(bom, recipeId, 1);
  return [...req.ingredients.entries()].map(([id, gross]) => {
    const ing = bom.ingredients.get(id)!;
    const perUnit = ing.purchase_unit === "PIECE" ? ing.unit_cost_ht : ing.unit_cost_ht / 1000;
    return { id, name: ing.name, packaging: ing.kind === "EMBALLAGE", cost: gross * perUnit };
  }).sort((a, b) => b.cost - a.cost);
}
