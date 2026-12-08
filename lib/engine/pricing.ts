/** Prix & marges par canal, fiche recette dérivée de la nomenclature. Fonctions pures (client et serveur). */
import { effectiveYield, unitWeightOf } from "./levels";
import type { Bom } from "./bom";

import { round2 } from "./constants";
export { round2 };
/** Arrondi au centime supérieur (prix plancher : ne jamais passer sous le seuil). */
export const ceil2 = (x: number) => Math.ceil(Math.round(x * 1e6) / 1e4) / 100;

export type PriceBasis = "HT" | "TTC";
export type ChannelDef = { key: "BOUTIQUE" | "DISTRIBUTEUR" | "REVENDEUR_VITRINE" | "REVENDEUR_GROSSISTE" | "ABONNEMENT"; field: "price_ttc" | "price_vending_ttc" | "price_showcase_ht" | "price_wholesale_ht"; basis: PriceBasis; label: string; reseller: boolean; gammePriced?: boolean };

/** Canaux tarifaires d'une recette et colonne de référence stockée (TTC pour la vente directe, HT pour les revendeurs). */
export function channelDefs(kind: string): ChannelDef[] {
  if (kind === "ABONNEMENT") return [{ key: "ABONNEMENT", field: "price_ttc", basis: "TTC", label: "Formule (prix par box)", reseller: false }];
  return [
    { key: "BOUTIQUE", field: "price_ttc", basis: "TTC", label: "Boutique (physique et en ligne)", reseller: false, gammePriced: kind === "PRODUIT_FINI" },
    { key: "DISTRIBUTEUR", field: "price_vending_ttc", basis: "TTC", label: "Distributeur automatique", reseller: false, gammePriced: kind === "PRODUIT_FINI" },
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

/** Part de chaque ingrédient direct (hors sous-recettes et emballages) dans le poids cru du lot. */
export function inclusionShares(lines: SheetLine[], rawGrams: number): { name: string; share: number }[] {
  if (!(rawGrams > 0)) return [];
  return lines.filter((l): l is Extract<SheetLine, { type: "ing" }> => l.type === "ing" && !l.packaging && l.unit !== "pc")
    .map((l) => ({ name: l.name, share: l.qty / rawGrams }));
}

/** Teneurs annoncées dans un texte : « 25 % de pépites » → 0,25 (ignore « noir 70 % », simple qualité d'ingrédient). */
export function percentsIn(text: string | null | undefined): number[] {
  return [...(text ?? "").matchAll(/(\d+(?:[.,]\d+)?)\s?%\s+d(?:e\s|'|’|u\s|es\s)/gi)].map((m) => Number(m[1].replace(",", ".")) / 100).filter((x) => x > 0 && x < 1);
}

export type AlertLevel = "CRITIQUE" | "ALERTE" | "INFO";
export type ProductAlert = { level: AlertLevel; title: string; detail: string };

/** Alertes d'une fiche produit, de la plus grave à la moins grave. Entrées déjà calculées (pas d'accès base). */
export function productAlerts(x: {
  channels: { label: string; ratio: number | null; priceHt: number; basis: "HT" | "TTC"; priceShown: number }[];
  gamme: { label: string; max: number } | null;
  weight: { cooked: number; unitWeight: number | null; gap: number | null; alert: boolean } | null;
  description: string | null;
  inclusions: { name: string; share: number }[];
  estimated: string[]; fictitious: string[]; incomplete: string[];
  costChange: number | null;
  notes: string | null;
  hasBom: boolean; hasPrice: boolean; sellable: boolean;
  /** Prix TTC fixé par la gamme et prix TTC actuels des canaux concernés. */
  gammePrice?: { label: string; priceTtc: number; channels: { label: string; ttc: number | null }[] } | null;
  /** Part bio en poids des ingrédients agricoles (seuil 95 %). */
  organic?: { share: number | null; unknown: string[] } | null;
}): ProductAlert[] {
  const out: ProductAlert[] = [];
  const fmtP = (v: number) => `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
  const eur = (v: number) => `${v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  if (!x.hasBom) out.push({ level: "ALERTE", title: "Nomenclature vide", detail: "Aucun coût calculable : ajoutez les composants." });
  if (x.sellable && x.hasBom && !x.hasPrice) out.push({ level: "ALERTE", title: "Aucun prix de vente", detail: "Renseignez au moins un canal pour calculer marge et part matière." });
  const crit = x.channels.filter((c) => c.ratio != null && c.ratio > 0.33), opt = x.channels.filter((c) => c.ratio != null && c.ratio > 0.3 && c.ratio <= 0.33);
  const list = (l: typeof crit) => l.map((c) => `${c.label} ${eur(c.priceShown)} ${c.basis} (${fmtP(c.ratio!)})`).join(" · ");
  if (crit.length) out.push({ level: "CRITIQUE", title: "Part matière critique (> 33 %)", detail: list(crit) });
  if (opt.length) out.push({ level: "ALERTE", title: "Part matière à optimiser (30 à 33 %)", detail: list(opt) });
  if (x.gamme) {
    const over = x.channels.filter((c) => c.ratio != null && c.ratio > x.gamme!.max && c.ratio <= 0.3);
    if (over.length) out.push({ level: "ALERTE", title: `Au-dessus du maximum gamme ${x.gamme.label} (${fmtP(x.gamme.max)})`, detail: list(over) });
  }
  if (x.gammePrice) {
    const g = x.gammePrice;
    const off = g.channels.filter((c) => c.ttc == null || Math.abs(c.ttc - g.priceTtc) > 0.005);
    if (off.length) out.push({ level: "ALERTE", title: `Prix différent du prix de gamme ${g.label} (${eur(g.priceTtc)} TTC)`, detail: off.map((c) => `${c.label} : ${c.ttc == null ? "non fixé" : `${eur(c.ttc)} TTC`}`).join(" · ") });
  }
  if (x.organic?.share != null && x.organic.share < 0.95 - 1e-9)
    out.push({ level: "ALERTE", title: "Non vendable comme bio", detail: `Part bio ${fmtP(x.organic.share)} des ingrédients agricoles (< 95 %) : ne pas utiliser la mention bio pour ce produit.` });
  if (x.organic?.unknown.length) out.push({ level: "INFO", title: "Part bio incomplète", detail: `Poids unitaire manquant pour : ${x.organic.unknown.join(", ")} (référentiel ingrédients).` });
  if (x.weight?.alert && x.weight.unitWeight != null && x.weight.gap != null)
    out.push({ level: "ALERTE", title: "Poids incohérent", detail: `Calcul ≈ ${x.weight.cooked.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} g cuit, contre ${x.weight.unitWeight.toLocaleString("fr-FR")} g saisis (écart ${x.weight.gap > 0 ? "+" : ""}${fmtP(x.weight.gap)}).` });
  const announced = percentsIn(x.description);
  if (announced.length && x.inclusions.length) {
    for (const a of announced) {
      if (x.inclusions.some((i) => Math.abs(i.share - a) <= 0.01)) continue;
      const best = [...x.inclusions].sort((p, q) => Math.abs(p.share - a) - Math.abs(q.share - a))[0];
      out.push({ level: "ALERTE", title: "Description ≠ recette", detail: `La description annonce ${fmtP(a)} ; ${best.name} pèse ${fmtP(best.share)} du lot cru.` });
    }
  }
  if (x.costChange != null && x.costChange > 0.05) out.push({ level: "ALERTE", title: "Hausse du coût matière", detail: `+${fmtP(x.costChange)} par rapport aux prix d'achat précédents.` });
  if (x.fictitious.length) out.push({ level: "ALERTE", title: "Ingrédients FICTIF", detail: `${x.fictitious.join(", ")} : exclus des calculs officiels.` });
  if (x.incomplete.length) out.push({ level: "INFO", title: "Ingrédients à compléter", detail: x.incomplete.join(", ") });
  if (x.estimated.length) out.push({ level: "INFO", title: "Prix d'achat estimés", detail: `${x.estimated.join(", ")} : devis à obtenir.` });
  if (/à valider|hypoth[eè]se/i.test(x.notes ?? "")) out.push({ level: "INFO", title: "Hypothèse à valider", detail: x.notes ?? "" });
  return out;
}

/** Fournisseur noté comme estimation (prix à confirmer par devis). */
export const isEstimatedSupplier = (supplier: string | null | undefined) => /estimation|devis à obtenir|à confirmer/i.test(supplier ?? "");
