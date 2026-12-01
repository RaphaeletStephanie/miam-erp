/**
 * Fiabilité du coût d'une ligne / recette : un ingrédient fictif, sans prix, marqué
 * `needs_completion`, ou une conversion d'unité impossible, rend le coût affiché non fiable
 * — sans jamais bloquer la saisie (le coût est tout de même calculé, au mieux).
 */
export type CostReliability = { unreliable: boolean; reasons: string[] };

export type ReliabilityIngredient = {
  is_fictitious?: boolean | null;
  needs_completion?: boolean | null;
  unit_cost_ht: number;
};

/** Un ingrédient rend tout coût qui en dépend non fiable : fictif, à compléter, ou sans prix. */
export function isIngredientPriceUnreliable(ing: ReliabilityIngredient): boolean {
  return !!ing.is_fictitious || !!ing.needs_completion || !(ing.unit_cost_ht > 0);
}

export function lineCostReliability(ing: ReliabilityIngredient, conversionOk: boolean): CostReliability {
  const reasons: string[] = [];
  if (ing.is_fictitious) reasons.push("ingrédient fictif");
  if (ing.needs_completion) reasons.push("ingrédient à compléter (sans prix)");
  else if (!(ing.unit_cost_ht > 0)) reasons.push("prix non renseigné");
  if (!conversionOk) reasons.push("conversion d'unité impossible");
  return { unreliable: reasons.length > 0, reasons };
}

export function recipeCostUnreliable(lines: CostReliability[]): boolean {
  return lines.some((l) => l.unreliable);
}
