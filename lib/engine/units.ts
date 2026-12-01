/**
 * Unités de ligne (recipe_items.unit) et conversion vers l'unité « moteur » de l'ingrédient
 * (g pour un achat au kg, mL pour un achat au litre, pièce pour un achat à la pièce) — fonctions
 * pures, communes à l'application et au générateur de recettes autonome (bundle compilé depuis
 * ce même fichier, voir tsconfig.engine.json).
 */
export type LineUnit = "g" | "kg" | "mL" | "L" | "piece";
export const LINE_UNITS: LineUnit[] = ["g", "kg", "mL", "L", "piece"];

export type ConvertibleIngredient = {
  purchase_unit: "KG" | "L" | "PIECE";
  unit_weight_g?: number | null;
  density?: number | null;
};

const MASS_G: Partial<Record<LineUnit, number>> = { g: 1, kg: 1000 };
const VOL_ML: Partial<Record<LineUnit, number>> = { mL: 1, L: 1000 };

/** Unité « naturelle » de l'ingrédient : celle dans laquelle recipe_items.quantity est exprimée
 *  quand `unit` est absent (lignes saisies avant l'ajout de cette colonne). */
export function naturalUnit(purchaseUnit: ConvertibleIngredient["purchase_unit"]): LineUnit {
  return purchaseUnit === "KG" ? "g" : purchaseUnit === "L" ? "mL" : "piece";
}

export type Conversion = { value: number; exact: boolean } | { value: null; reason: string };

/**
 * Convertit une quantité saisie (valeur + unité) vers l'unité moteur de l'ingrédient.
 * `unit` absent = déjà exprimée dans l'unité naturelle (rétro-compatibilité).
 * Si la conversion est impossible (poids unitaire ou densité manquant), renvoie `value: null`
 * avec le motif — à l'appelant d'avertir sans bloquer la saisie.
 */
export function convertToEngineQuantity(quantity: number, unit: LineUnit | null | undefined, ing: ConvertibleIngredient): Conversion {
  const u = unit ?? naturalUnit(ing.purchase_unit);

  let grams: number | null = MASS_G[u] != null ? quantity * (MASS_G[u] as number) : null;
  if (grams == null && VOL_ML[u] != null && ing.density) grams = quantity * (VOL_ML[u] as number) * ing.density;
  if (grams == null && u === "piece" && ing.unit_weight_g) grams = quantity * ing.unit_weight_g;

  let ml: number | null = VOL_ML[u] != null ? quantity * (VOL_ML[u] as number) : null;
  if (ml == null && MASS_G[u] != null && ing.density) ml = (quantity * (MASS_G[u] as number)) / ing.density;
  if (ml == null && u === "piece" && ing.unit_weight_g && ing.density) ml = (quantity * ing.unit_weight_g) / ing.density;

  let pieces: number | null = u === "piece" ? quantity : null;
  if (pieces == null && grams != null && ing.unit_weight_g) pieces = grams / ing.unit_weight_g;

  const exact = u === naturalUnit(ing.purchase_unit);
  if (ing.purchase_unit === "KG") return grams != null ? { value: grams, exact } : { value: null, reason: "Poids unitaire ou densité manquant pour convertir." };
  if (ing.purchase_unit === "L") return ml != null ? { value: ml, exact } : { value: null, reason: "Densité manquante pour convertir." };
  return pieces != null ? { value: pieces, exact } : { value: null, reason: "Poids unitaire manquant pour convertir." };
}

/** Unités proposables dans le formulaire pour cet ingrédient (celles dont la conversion réussit). */
export function compatibleUnits(ing: ConvertibleIngredient): LineUnit[] {
  return LINE_UNITS.filter((u) => convertToEngineQuantity(1, u, ing).value != null);
}

/** Vocabulaire d'unités historique des fiches recette (sheet_ingredients : g, mg, kg, mL, cL, L,
 *  pièce…) ramené vers les unités acceptées par recipe_items.unit — pour l'écran de reprise. */
const LEGACY_UNITS: Record<string, { unit: LineUnit; factor: number }> = {
  g: { unit: "g", factor: 1 },
  kg: { unit: "kg", factor: 1 },
  mg: { unit: "g", factor: 0.001 },
  ml: { unit: "mL", factor: 1 },
  cl: { unit: "mL", factor: 10 },
  l: { unit: "L", factor: 1 },
  piece: { unit: "piece", factor: 1 },
  pièce: { unit: "piece", factor: 1 },
  pieces: { unit: "piece", factor: 1 },
  pièces: { unit: "piece", factor: 1 },
};

export function normalizeLegacyUnit(quantity: number, unit: string | null | undefined): { quantity: number; unit: LineUnit } {
  const f = LEGACY_UNITS[(unit ?? "g").trim().toLowerCase()];
  if (!f) return { quantity, unit: "g" };
  return { quantity: quantity * f.factor, unit: f.unit };
}
