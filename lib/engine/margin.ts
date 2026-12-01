import { FEU_DEFAULT, INFLATION_ALERT } from "./constants";

export type Feu = "VERT" | "ORANGE" | "ROUGE" | "NA";

export const htFromTtc = (ttc: number, vat: number) => ttc / (1 + vat / 100);
export const ttcFromHt = (ht: number, vat: number) => ht * (1 + vat / 100);

/** Ratio matière = COGS ÷ prix de vente HT du canal. */
export function materialRatio(cogs: number, priceHt: number | null | undefined): number | null {
  if (priceHt == null || !(priceHt > 0)) return null;
  return cogs / priceHt;
}

/** Feu tricolore : VERT ≤ 28 % ; ORANGE ]28 % ; 30 %] ; ROUGE > 30 %. */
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

export function channelFeux(r: PricedRecipe, cogs: number): { channel: ChannelKey; priceHt: number; ratio: number | null; feu: Feu }[] {
  const g = r.feu_green_max != null ? Number(r.feu_green_max) : undefined;
  const o = r.feu_orange_max != null ? Number(r.feu_orange_max) : undefined;
  return (Object.entries(channelPricesHt(r)) as [ChannelKey, number][]).map(([channel, priceHt]) => {
    const ratio = materialRatio(cogs, priceHt);
    return { channel, priceHt, ratio, feu: feu(ratio, g, o) };
  });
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
