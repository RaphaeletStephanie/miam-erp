/** Consommations, pertes et écarts d'inventaire par article (MP, N1, N2, N3) — fonction pure. */
export type MovementLite = { ingredient_id: string | null; recipe_id: string | null; quantity: number; reason: string };
export type LossRow = { key: string; ingredientId: string | null; recipeId: string | null; consumed: number; produced: number; losses: number; inventoryGap: number; lossRate: number | null };

export const LOSS_REASONS = ["PERTE_CUISSON", "PERTE_FABRICATION", "INVENDU_JETE"] as const;

/**
 * consumed = sorties CONSOMMATION ; produced = entrées PRODUCTION_ENTREE ; losses = pertes cuisson /
 * fabrication / invendus jetés ; inventoryGap = somme des ajustements d'inventaire (négatif = manquant).
 * lossRate = pertes ÷ (consommé + pertes) ; null si rien de consommé.
 */
export function lossSummary(movements: MovementLite[]): LossRow[] {
  const m = new Map<string, LossRow>();
  for (const mv of movements) {
    const key = mv.ingredient_id ? `I:${mv.ingredient_id}` : `R:${mv.recipe_id}`;
    const row = m.get(key) ?? { key, ingredientId: mv.ingredient_id, recipeId: mv.recipe_id, consumed: 0, produced: 0, losses: 0, inventoryGap: 0, lossRate: null };
    const q = Number(mv.quantity);
    if (mv.reason === "CONSOMMATION") row.consumed += -q;
    else if (mv.reason === "PRODUCTION_ENTREE") row.produced += q;
    else if ((LOSS_REASONS as readonly string[]).includes(mv.reason)) row.losses += -q;
    else if (mv.reason === "INVENTAIRE") row.inventoryGap += q;
    m.set(key, row);
  }
  return [...m.values()]
    .map((r) => ({ ...r, lossRate: r.consumed + r.losses > 0 ? r.losses / (r.consumed + r.losses) : null }))
    .filter((r) => r.consumed || r.losses || r.inventoryGap);
}
