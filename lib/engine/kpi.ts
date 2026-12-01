import { htFromTtc } from "./margin";

export const DELIVERIES_PER_MONTH = { HEBDO: 52 / 12, MENSUEL: 1 } as const;

export type SubLite = { status: string; frequency: "HEBDO" | "MENSUEL"; start_date: string; end_date: string | null; price_ttc: number; vat_rate: number };

/** MRR HT (abonnements actifs) — hypothèse : prix de formule = prix par remise. */
export function mrrHt(subs: SubLite[]): number {
  return subs.filter((s) => s.status === "ACTIF").reduce((sum, s) => sum + htFromTtc(s.price_ttc, s.vat_rate) * DELIVERIES_PER_MONTH[s.frequency], 0);
}

/** Churn sur une période : résiliés pendant la période ÷ actifs au début. */
export function churnRate(subs: SubLite[], from: Date, to: Date): number | null {
  const activeAtStart = subs.filter((s) => new Date(s.start_date) < from && (!s.end_date || new Date(s.end_date) >= from)).length;
  if (!activeAtStart) return null;
  const churned = subs.filter((s) => s.end_date && new Date(s.end_date) >= from && new Date(s.end_date) <= to).length;
  return churned / activeAtStart;
}

export type ChannelLine = { channel: string; ht: number; cogs: number };
export function profitByChannel(lines: ChannelLine[], extraCosts: Record<string, number> = {}) {
  const map = new Map<string, { ht: number; cogs: number }>();
  for (const l of lines) {
    const c = map.get(l.channel) ?? { ht: 0, cogs: 0 };
    c.ht += l.ht; c.cogs += l.cogs;
    map.set(l.channel, c);
  }
  return [...map.entries()].map(([channel, v]) => {
    const extra = extraCosts[channel] ?? 0;
    const gross = v.ht - v.cogs;
    return { channel, ht: v.ht, cogs: v.cogs, gross, grossRate: v.ht ? gross / v.ht : null, extra, net: gross - extra };
  });
}

/** Marge brute réelle après casse = CA HT − COGS vendu − valeur des invendus jetés/offerts. */
export function realGrossMargin(revenueHt: number, soldCogs: number, wasteCogs: number) {
  const m = revenueHt - soldCogs - wasteCogs;
  return { margin: m, rate: revenueHt > 0 ? m / revenueHt : null };
}
