/** Prix & marges par canal, fiche recette dérivée de la nomenclature. Fonctions pures (client et serveur). */
import { effectiveYield, unitWeightOf } from "./levels";
import type { Bom } from "./bom";

import { round2 } from "./constants";
export { round2 };
/** Arrondi au centime supérieur (prix plancher : ne jamais passer sous le seuil). */
export const ceil2 = (x: number) => Math.ceil(Math.round(x * 1e6) / 1e4) / 100;

export type PriceBasis = "HT" | "TTC";
export type ChannelDef = { key: "BOUTIQUE" | "DISTRIBUTEUR" | "REVENDEUR_VITRINE" | "REVENDEUR_GROSSISTE" | "ABONNEMENT"; field: "price_ttc" | "price_vending_ttc" | "price_showcase_ht" | "price_wholesale_ht"; basis: PriceBasis; label: string; reseller: boolean };

/** Canaux tarifaires d'une recette et colonne de référence stockée (TTC pour la vente directe, HT pour les revendeurs). */
export function channelDefs(kind: string): ChannelDef[] {
  if (kind === "ABONNEMENT") return [{ key: "ABONNEMENT", field: "price_ttc", basis: "TTC", label: "Formule (prix par box)", reseller: false }];
  return [
    { key: "BOUTIQUE", field: "price_ttc", basis: "TTC", label: kind === "COFFRET" ? "Boutique / en ligne" : "Boutique", reseller: false },
    { key: "DISTRIBUTEUR", field: "price_vending_ttc", basis: "TTC", label: "Distributeur automatique", reseller: false },
    { key: "REVENDEUR_VITRINE", field: "price_showcase_ht", basis: "HT", label: "Revendeur (vitrine)", reseller: true },
    { key: "REVENDEUR_GROSSISTE", field: "price_wholesale_ht", basis: "HT", label: "Revendeur (grossiste)", reseller: true },
  ];
}

/** Prix HT d'un canal à partir de la valeur stockée. */
export const toHt = (stored: number, basis: PriceBasis, vat: number) => (basis === "HT" ? stored : stored / (1 + vat / 100));
/** Valeur à stocker (arrondie au centime) à partir d'un prix HT. */
export const fromHt = (ht: number, basis: PriceBasis, vat: number) => round2(basis === "HT" ? ht : ht * (1 + vat / 100));

export type MarginLine = { priceHt: number; marginEur: number; marginRate: number; coef: number | null; ratio: number };
/** Marge brute matière d'un prix HT : € , taux (marge / prix), coefficient (prix / coût), part matière (coût / prix). */
export function marginLine(cogs: number, priceHt: number): MarginLine | null {
  if (!(priceHt > 0)) return null;
  return { priceHt, marginEur: priceHt - cogs, marginRate: (priceHt - cogs) / priceHt, coef: cogs > 0 ? priceHt / cogs : null, ratio: cogs / priceHt };
}

/** Prix HT minimal pour rester sous un seuil de part matière (ex. 28 % → feu vert). */
export const minPriceHt = (cogs: number, maxRatio: number) => (maxRatio > 0 ? cogs / maxRatio : NaN);

/** Prix stocké minimal (au centime supérieur) pour rester au vert sur un canal. */
export function minStoredPrice(cogs: number, maxRatio: number, basis: PriceBasis, vat: number): number {
  const ht = minPriceHt(cogs, maxRatio);
  return ceil2(basis === "HT" ? ht : ht * (1 + vat / 100));
}

/** Marge du revendeur s'il revend au prix public (TTC boutique) : (prix public HT − prix d'achat HT) / prix public HT. */
export function resellerMargin(publicTtc: number | null | undefined, vat: number, resellerHt: number): number | null {
  if (publicTtc == null || !(publicTtc > 0)) return null;
  const pub = publicTtc / (1 + vat / 100);
  return (pub - resellerHt) / pub;
}

/** Ligne de fiche recette dérivée de la nomenclature, pour UN lot de la recette. */
export type SheetLine =
  | { type: "ing"; id: string; name: string; qty: number; unit: "g" | "mL" | "pc"; packaging: boolean }
  | { type: "sub"; id: string; name: string; units: number; grams: number | null; lines: SheetLine[] };

const engineUnit = (pu: string) => (pu === "PIECE" ? "pc" : pu === "L" ? "mL" : "g") as "g" | "mL" | "pc";

/**
 * Ingrédients à peser pour un lot de `recipeId` : lignes directes et sous-recettes dépliées
 * (quantités ramenées à la part utilisée, perte de fabrication de la sous-recette incluse).
 * `factor` = nombre de lots (1 par défaut).
 */
export function sheetLines(bom: Bom, recipeId: string, factor = 1, depth = 0, stack: string[] = []): SheetLine[] {
  if (stack.includes(recipeId) || depth > 6) return [];
  const out: SheetLine[] = [];
  for (const it of bom.items.get(recipeId) ?? []) {
    const q = Number(it.quantity) * factor;
    if (it.ingredient_id) {
      const ing = bom.ingredients.get(it.ingredient_id);
      if (!ing) continue;
      out.push({ type: "ing", id: ing.id, name: ing.name, qty: q, unit: engineUnit(ing.purchase_unit), packaging: ing.kind === "EMBALLAGE" });
    } else if (it.child_recipe_id) {
      const child = bom.recipes.get(it.child_recipe_id);
      if (!child) continue;
      const w = unitWeightOf(child);
      out.push({ type: "sub", id: child.id, name: child.name, units: q, grams: w ? q * w : null, lines: sheetLines(bom, child.id, q / effectiveYield(child), depth + 1, [...stack, recipeId]) });
    }
  }
  return out;
}

/** Poids brut (g) des lignes d'un lot : ingrédients au g, sous-recettes au poids connu ; mL comptés 1 g/mL ; pièces exclues. */
export function rawBatchWeight(lines: SheetLine[]): { grams: number; complete: boolean } {
  let grams = 0, complete = true;
  for (const l of lines) {
    if (l.type === "ing") { if (l.packaging) continue; if (l.unit === "pc") complete = false; else grams += l.qty; }
    else if (l.grams != null) grams += l.grams;
    else { const sub = rawBatchWeight(l.lines); grams += sub.grams; complete = complete && sub.complete; }
  }
  return { grams, complete };
}

/** Contrôle du poids : cru par pièce formée, cuit estimé (perte cuisson), écart vs poids unitaire saisi (seuil 3 %). */
export function weightCheck(rawGrams: number, yieldUnits: number, bakeLossPct: number, unitWeight: number | null | undefined) {
  if (!(rawGrams > 0)) return null;
  const rawPerPiece = rawGrams / (Number(yieldUnits) || 1);
  const cooked = rawPerPiece * (1 - (Number(bakeLossPct) || 0) / 100);
  const gap = unitWeight && Number(unitWeight) > 0 ? Number(unitWeight) / cooked - 1 : null;
  return { rawPerPiece, cooked, gap, alert: gap != null && Math.abs(gap) > 0.03 };
}
