import { round2 } from "./constants";

export type VatContext =
  | { channel: "BOUTIQUE"; consumption: "EMPORTER" | "SUR_PLACE" }
  | { channel: "ABONNEMENT" | "DISTRIBUTEUR" | "CASIER" | "REVENDEUR" | "ATELIER_B2C" | "ATELIER_B2G" | "LIVRAISON" };

/** TVA France (règles projet) : 5,5 % emporter/abonnements/distributeurs/casiers/B2B ; 10 % sur place ; 20 % ateliers et livraison isolée. */
export function vatRateFor(ctx: VatContext): 5.5 | 10 | 20 {
  switch (ctx.channel) {
    case "BOUTIQUE": return ctx.consumption === "SUR_PLACE" ? 10 : 5.5;
    case "ATELIER_B2C": case "ATELIER_B2G": case "LIVRAISON": return 20;
    default: return 5.5;
  }
}

export type VatLine = { quantity: number; unit_price_ht: number; vat_rate: number; unit_price_ttc?: number | null };

/** Totaux identiques au calcul SQL (arrondi par ligne). Si un prix TTC est fourni (caisse B2C), le TTC fait foi. */
export function lineTotals(l: VatLine) {
  if (l.unit_price_ttc != null) {
    const ttc = round2(l.quantity * l.unit_price_ttc);
    const ht = round2(ttc / (1 + l.vat_rate / 100));
    return { ht, vat: round2(ttc - ht), ttc };
  }
  const ht = round2(l.quantity * l.unit_price_ht);
  const vat = round2((ht * l.vat_rate) / 100);
  return { ht, vat, ttc: round2(ht + vat) };
}

export function documentTotals(lines: VatLine[]) {
  const byRate = new Map<number, { ht: number; vat: number }>();
  let ht = 0, vat = 0;
  for (const l of lines) {
    const t = lineTotals(l);
    ht += t.ht; vat += t.vat;
    const b = byRate.get(l.vat_rate) ?? { ht: 0, vat: 0 };
    b.ht = round2(b.ht + t.ht); b.vat = round2(b.vat + t.vat);
    byRate.set(l.vat_rate, b);
  }
  return { ht: round2(ht), vat: round2(vat), ttc: round2(ht + vat), byRate: [...byRate.entries()].sort((a, b) => a[0] - b[0]).map(([rate, v]) => ({ rate, ...v })) };
}

/** Prix TTC saisi en caisse → prix unitaire HT (4 décimales, comme en base). */
export function unitHtFromTtc(ttc: number, vat: number) {
  return Math.round((ttc / (1 + vat / 100)) * 10000) / 10000;
}
