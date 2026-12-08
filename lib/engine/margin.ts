import { FEU_DEFAULT, INFLATION_ALERT, MATIERE_SCALE, GAMMES, MATIERE_OBJECTIF_MOYEN, type MatiereLevel, type Gamme } from "./constants";

export type Feu = "VERT" | "ORANGE" | "ROUGE" | "NA";

export const htFromTtc = (ttc: number, vat: number) => ttc / (1 + vat / 100);
export const ttcFromHt = (ht: number, vat: number) => ht * (1 + vat / 100);

/** Ratio matière = COGS ÷ prix de vente HT du canal. */
export function materialRatio(cogs: number, priceHt: number | null | undefined): number | null {
  if (priceHt == null || !(priceHt > 0)) return null;
  return cogs / priceHt;
}

/** Feu tricolore (synthèse) : VERT ≤ 27 % ; ORANGE ]27 % ; 30 %] ; ROUGE > 30 %. */
export function feu(ratio: number | null, green: number = FEU_DEFAULT.green, orange: number = FEU_DEFAULT.orange): Feu {
  if (ratio == null || !isFinite(ratio)) return "NA";
  const r = Math.round(ratio * 1e6) / 1e6;
  if (r <= green) return "VERT";
  if (r <= orange) return "ORANGE";
  return "ROUGE";
}

/** Alerte inflation fournisseur : hausse > 5 % vs dernier prix. */
export function inflationAlert(previous: number | null | undefined, current: number): { alert: boolean; change: number | null } {
  if (previous == null || !(previous > 0)) return { alert: false, change: null };
  const change = current / previous - 1;
  return { alert: change > INFLATION_ALERT + 1e-9, change };
}

export type ChannelKey = "BOUTIQUE" | "DISTRIBUTEUR" | "REVENDEUR_VITRINE" | "REVENDEUR_GROSSISTE" | "ABONNEMENT";
export type PricedRecipe = {
  kind: string; vat_rate: number; price_ttc: number | null; price_vending_ttc: number | null;
  price_showcase_ht: number | null; price_wholesale_ht: number | null; feu_green_max?: number; feu_orange_max?: number;
};

/** Prix HT par canal (référentiel) — la remise revendeur éventuelle s'applique ensuite. */
export function channelPricesHt(r: PricedRecipe): Partial<Record<ChannelKey, number>> {
  const out: Partial<Record<ChannelKey, number>> = {};
  const vat = Number(r.vat_rate);
  if (r.kind === "ABONNEMENT") {
    if (r.price_ttc != null) out.ABONNEMENT = htFromTtc(Number(r.price_ttc), vat);
    return out;
  }
  if (r.price_ttc != null) out.BOUTIQUE = htFromTtc(Number(r.price_ttc), vat);
  if (r.price_vending_ttc != null) out.DISTRIBUTEUR = htFromTtc(Number(r.price_vending_ttc), vat);
  if (r.price_showcase_ht != null) out.REVENDEUR_VITRINE = Number(r.price_showcase_ht);
  if (r.price_wholesale_ht != null) out.REVENDEUR_GROSSISTE = Number(r.price_wholesale_ht);
  return out;
}

/** Niveau sur l'échelle matière à 5 niveaux (Excellent → Critique). */
export function matiereLevel(ratio: number | null | undefined): MatiereLevel {
  if (ratio == null || !isFinite(ratio)) return "NA";
  const r = Math.round(ratio * 1e6) / 1e6;
  return MATIERE_SCALE.find((s) => r <= s.max)?.key ?? "CRITIQUE";
}

/** Part matière cible d'une recette : cible haute de sa gamme, sinon objectif moyen (25 %). */
export const targetRatio = (gamme: Gamme | null | undefined) => (gamme ? GAMMES[gamme].target : MATIERE_OBJECTIF_MOYEN);
/** Position d'une part matière vs les objectifs de sa gamme. */
export function gammeStatus(ratio: number | null | undefined, gamme: Gamme | null | undefined): "SOUS" | "CIBLE" | "TOLERE" | "HORS" | "NA" {
  if (ratio == null || !isFinite(ratio) || !gamme) return "NA";
  const g = GAMMES[gamme], r = Math.round(ratio * 1e6) / 1e6;
  if (r < g.min) return "SOUS";
  if (r <= g.target) return "CIBLE";
  if (r <= g.max) return "TOLERE";
  return "HORS";
}

/** Feux par canal, calculés sur le coût MATIÈRE (hors emballages) selon l'échelle globale. */
export function channelFeux(r: PricedRecipe, materialCost: number): { channel: ChannelKey; priceHt: number; ratio: number | null; feu: Feu; level: MatiereLevel }[] {
  return (Object.entries(channelPricesHt(r)) as [ChannelKey, number][]).map(([channel, priceHt]) => {
    const ratio = materialRatio(materialCost, priceHt);
    return { channel, priceHt, ratio, feu: feu(ratio), level: matiereLevel(ratio) };
  });
}

/** Part matière moyenne pondérée : Σ coût matière × volume ÷ Σ prix HT × volume. */
export function weightedMaterialRatio(rows: { materialCost: number; priceHt: number; volume: number }[]): number | null {
  let c = 0, p = 0;
  for (const x of rows) if (x.volume > 0 && x.priceHt > 0) { c += x.materialCost * x.volume; p += x.priceHt * x.volume; }
  return p > 0 ? c / p : null;
}

/** Prix HT revendeur appliqué à un point de vente (mode vitrine/grossiste + remise %). */
export function resellerPriceHt(r: PricedRecipe, mode: "VITRINE" | "GROSSISTE", discountPct: number): number | null {
  const base = mode === "VITRINE" ? (r.price_showcase_ht ?? r.price_wholesale_ht) : (r.price_wholesale_ht ?? r.price_showcase_ht);
  if (base == null) return null;
  return Number(base) * (1 - discountPct / 100);
}

/** Pire feu (pour une synthèse). */
export function worstFeu(list: Feu[]): Feu {
  if (list.includes("ROUGE")) return "ROUGE";
  if (list.includes("ORANGE")) return "ORANGE";
  if (list.includes("VERT")) return "VERT";
  return "NA";
}
