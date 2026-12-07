/**
 * Les 3 niveaux de production MIAM* (décision du 07/12/2026) — fonctions pures.
 *   MP  = matières premières (table ingredients)
 *   N1  = Pâtes & pâtons            (recipes.kind = PATON)       ← MP uniquement
 *   N2  = Préparations & composants (recipes.kind = COMPOSANT)   ← MP, N1, N2
 *   N3  = Produits finis            (recipes.kind = PRODUIT_FINI)← MP, N1, N2
 *   Offres (hors niveaux) = coffrets, abonnements, kits atelier  ← N1, N2, N3, coffrets
 */
import type { Bom, EngineRecipe, RecipeKind } from "./bom";

export type Level = "MP" | "N1" | "N2" | "N3" | "OFFRE";

export const PRODUCTION_LEVELS: { level: Level; kind: RecipeKind; label: string; short: string }[] = [
  { level: "N1", kind: "PATON", label: "N1 · Pâtes & pâtons", short: "N1" },
  { level: "N2", kind: "COMPOSANT", label: "N2 · Préparations & composants", short: "N2" },
  { level: "N3", kind: "PRODUIT_FINI", label: "N3 · Produits finis", short: "N3" },
];
export const OFFER_KINDS: RecipeKind[] = ["COFFRET", "ABONNEMENT", "KIT_ATELIER"];
/** Recettes fabriquées puis stockées (frais / surgelé) avant d'entrer dans un niveau supérieur. */
export const INTERMEDIATE_KINDS: RecipeKind[] = ["PATON", "COMPOSANT"];
export const isIntermediate = (k: RecipeKind | string | null | undefined) => k === "PATON" || k === "COMPOSANT";

export function levelOf(kind: RecipeKind | string): Level {
  if (kind === "PATON") return "N1";
  if (kind === "COMPOSANT") return "N2";
  if (kind === "PRODUIT_FINI") return "N3";
  return "OFFRE";
}

/** Libellé court de catégorie (niveau ou type d'offre). */
export const KIND_LABELS: Record<RecipeKind, string> = {
  PATON: "N1 · Pâte / pâton",
  COMPOSANT: "N2 · Préparation / composant",
  PRODUIT_FINI: "N3 · Produit fini",
  COFFRET: "Offre · Coffret / pack",
  ABONNEMENT: "Offre · Formule abonnement",
  KIT_ATELIER: "Offre · Kit atelier",
};

/** Types de sous-recettes autorisés dans la nomenclature d'une recette de ce type. */
export function allowedChildKinds(kind: RecipeKind | string): RecipeKind[] {
  switch (kind) {
    case "PATON": return [];
    case "COMPOSANT": return ["PATON", "COMPOSANT"];
    case "PRODUIT_FINI": return ["PATON", "COMPOSANT"];
    default: return ["PATON", "COMPOSANT", "PRODUIT_FINI", "COFFRET"];
  }
}

export const canContain = (parent: RecipeKind | string, child: RecipeKind | string) => allowedChildKinds(parent).includes(child as RecipeKind);

/** Sous-recettes de `recipeId` qui ne respectent pas la règle des niveaux (ex. après un changement de niveau). */
export function levelViolations(bom: Bom, recipeId: string): string[] {
  const r = bom.recipes.get(recipeId);
  if (!r) return [];
  const out: string[] = [];
  for (const it of bom.items.get(recipeId) ?? []) {
    if (!it.child_recipe_id) continue;
    const c = bom.recipes.get(it.child_recipe_id);
    if (c && !canContain(r.kind, c.kind)) out.push(`${c.name} (${KIND_LABELS[c.kind]})`);
  }
  return out;
}

/** Sous-catégories par niveau (recipes.prep_category). */
export const PREP_CATEGORIES: Record<"PATON" | "COMPOSANT", [string, string][]> = {
  PATON: [["PATE_COOKIE", "Pâte à cookie"], ["PATE_SABLEE", "Pâte sablée"], ["PATE_SALEE", "Pâte salée / crackers"], ["APPAREIL", "Appareil (cake, brownie, madeleine)"], ["AUTRE", "Autre pâte"]],
  COMPOSANT: [["COEUR", "Cœur / insert"], ["GARNITURE", "Garniture / inclusion"], ["TOPPING", "Topping / décor"], ["PRALINE", "Praliné / pâte de fruits secs"], ["CARAMEL", "Caramel / sauce"], ["CREME", "Crème / ganache"], ["CRUMBLE", "Crumble / streusel"], ["GLACAGE", "Glaçage / nappage"], ["AUTRE", "Autre préparation"]],
};
export function prepCategories(kind: RecipeKind | string): [string, string][] {
  return kind === "PATON" || kind === "COMPOSANT" ? PREP_CATEGORIES[kind] : [];
}
export function prepCategoryLabel(kind: RecipeKind | string, code: string | null | undefined): string | null {
  if (!code) return null;
  return prepCategories(kind).find(([k]) => k === code)?.[1] ?? code;
}
export function parsePrepCategory(kind: RecipeKind | string, v: string | null | undefined): string | null {
  return v && prepCategories(kind).some(([k]) => k === v) ? v : null;
}

/** Poids d'une unité de recette (g) : poids unitaire saisi, sinon poids du lot ÷ rendement. */
export function unitWeightOf(r: Pick<EngineRecipe, "unit_weight_g" | "yield_weight_g" | "yield_units">): number | null {
  if (r.unit_weight_g && Number(r.unit_weight_g) > 0) return Number(r.unit_weight_g);
  if (r.yield_weight_g && Number(r.yield_weight_g) > 0) return Number(r.yield_weight_g) / (Number(r.yield_units) || 1);
  return null;
}

/** Rendement réel d'un lot : rendement × (1 − perte de fabrication). */
export function effectiveYield(r: Pick<EngineRecipe, "yield_units" | "process_loss_pct">): number {
  const y = Number(r.yield_units) || 1;
  const loss = Math.min(99, Math.max(0, Number(r.process_loss_pct ?? 0)));
  return y * (1 - loss / 100);
}

/** Unités possibles pour une ligne de sous-recette : unité(s) toujours, g / kg si le poids est connu. */
export type ChildUnit = "piece" | "g" | "kg";
export function compatibleChildUnits(r: Pick<EngineRecipe, "unit_weight_g" | "yield_weight_g" | "yield_units">): ChildUnit[] {
  return unitWeightOf(r) ? ["piece", "g", "kg"] : ["piece"];
}

/** Quantité d'une ligne de sous-recette (unité(s), g ou kg) → nombre d'unités de la sous-recette. */
export function convertChildQuantity(quantity: number, unit: string | null | undefined, r: Pick<EngineRecipe, "unit_weight_g" | "yield_weight_g" | "yield_units">): { value: number } | { value: null; reason: string } {
  if (!unit || unit === "piece") return { value: quantity };
  const w = unitWeightOf(r);
  if (!w) return { value: null, reason: "Poids du lot ou poids unitaire manquant sur la sous-recette." };
  if (unit === "g") return { value: quantity / w };
  if (unit === "kg") return { value: (quantity * 1000) / w };
  return { value: null, reason: `Unité non gérée pour une sous-recette : ${unit}` };
}
