/**
 * Business Plan dynamique (3 à 5 ans) — fonction pure.
 * Entrées déjà résolues : prix/COGS issus du Module 1, équipements du Module 2.
 */
import { round2 } from "./constants";
import { dailyCookieCapacity, type CapacityEquipment } from "./capacity";

export type Lever = "COMPTOIR" | "VENTE_EN_LIGNE" | "ABONNEMENT" | "DISTRIBUTEUR" | "REVENDEUR" | "ATELIER_B2C" | "ATELIER_B2G";
export const LEVER_LABEL: Record<Lever, string> = {
  COMPTOIR: "Boutique / comptoir", VENTE_EN_LIGNE: "Vente en ligne", ABONNEMENT: "Abonnements goûters", DISTRIBUTEUR: "Distributeurs & casiers",
  REVENDEUR: "Revendeurs B2B", ATELIER_B2C: "Ateliers B2C", ATELIER_B2G: "Ateliers scolaires B2G",
};
/** Unité de volume de chaque levier (pour le point mort). */
export const LEVER_UNIT: Record<Lever, string> = {
  COMPTOIR: "ventes / jour", VENTE_EN_LIGNE: "commandes / jour", ABONNEMENT: "abonnés actifs", DISTRIBUTEUR: "machines actives",
  REVENDEUR: "points de vente", ATELIER_B2C: "ateliers / mois", ATELIER_B2G: "séances / mois",
};

export type BpSettings = {
  working_days: number;
  seasonality: number[];           // 12 coefficients (janvier → décembre)
  vat_period: "MENSUEL" | "TRIMESTRIEL";
  opening_cash: number;
  purchase_vat: number;            // TVA sur achats matières (%)
  production_minutes_per_day: number;
  cookie_weight_g: number;
  supplier_payment_days: number;
  initial_stock_ht: number;
  corporate_tax: boolean;
};
export const DEFAULT_SETTINGS: BpSettings = {
  working_days: 22, seasonality: [1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1], vat_period: "MENSUEL", opening_cash: 0,
  purchase_vat: 5.5, production_minutes_per_day: 360, cookie_weight_g: 100, supplier_payment_days: 30, initial_stock_ht: 0, corporate_tax: true,
};
export function normalizeSettings(s: Partial<BpSettings> | null | undefined): BpSettings {
  const out = { ...DEFAULT_SETTINGS, ...(s ?? {}) } as BpSettings;
  if (!Array.isArray(out.seasonality) || out.seasonality.length !== 12) out.seasonality = DEFAULT_SETTINGS.seasonality;
  out.seasonality = out.seasonality.map((v) => Number(v) || 0);
  return out;
}

export type BpAssumption = {
  lever: Lever; label: string; start_month: number; volume_start: number; volume_target: number; ramp_months: number;
  monthly_factor: number; unit_price_ht: number; cogs_ratio: number; units_per_sale: number; vat_rate: number;
  /** Coût variable HT par vente hors matière (expédition…) */ extra_cost_per_sale_ht?: number;
  payment_delay_days: number; monthly_override?: (number | null)[] | null; rationale?: string | null;
};
/** `yearly_amounts[y]` (optionnel) = montant mensuel de l'année y+1 ; prioritaire sur montant × hausse annuelle. */
export type BpExpense = { category: string; label: string; monthly_amount_ht: number; vat_rate: number; social_charges_pct: number; start_month: number; end_month: number | null; annual_growth_pct: number; yearly_amounts?: (number | null)[] | null; rationale?: string | null };
export type BpLoan = { kind: "APPORT" | "PRET_HONNEUR" | "EMPRUNT_BANCAIRE" | "SUBVENTION"; label: string; amount: number; annual_rate_pct: number; duration_months: number; deferral_months: number; start_month: number };
export type BpEquipment = CapacityEquipment & { name: string; capex_ht: number; financing: "AUTOFINANCEMENT" | "EMPRUNT" | "LEASING"; monthly_payment_ht: number; amortization_months: number | null; commissioning_date: string | null };

export type BpInput = { start_date: string; horizon_months: number; settings: BpSettings; assumptions: BpAssumption[]; expenses: BpExpense[]; loans: BpLoan[]; equipments: BpEquipment[] };

export const PAYROLL = new Set(["REMUNERATION_GERANT", "SALAIRE"]);

/** Montant mensuel (HT, ou net pour une rémunération) d'une charge au mois m : 0 hors période ; montant de l'année saisi sinon montant × (1 + hausse)^(année − 1). */
export function expenseAt(e: BpExpense, m: number): number {
  if (m < e.start_month || (e.end_month != null && m > e.end_month)) return 0;
  const y = Math.floor((m - 1) / 12);
  const ya = Array.isArray(e.yearly_amounts) ? e.yearly_amounts.filter((v) => v != null && isFinite(Number(v))) : [];
  if (Array.isArray(e.yearly_amounts) && ya.length) {
    for (let i = Math.min(y, e.yearly_amounts.length - 1); i >= 0; i--) { const v = e.yearly_amounts[i]; if (v != null && isFinite(Number(v))) return Number(v); }
  }
  return e.monthly_amount_ht * Math.pow(1 + e.annual_growth_pct / 100, y);
}

/** Montant mensuel prévu pour l'année y (0 = année 1), indépendamment de la période d'activité de la charge : sert de valeur affichée/éditable par année. */
export function expenseMonthlyForYear(e: BpExpense, y: number): number {
  return expenseAt({ ...e, start_month: 1, end_month: null }, 12 * y + 1);
}

/** Volumes clés d'une hypothèse : départ, croisière, mois où la croisière est atteinte, volume moyen par année. */
export function rampPreview(a: BpAssumption, horizon: number) {
  const years = Math.ceil(horizon / 12);
  const avg = Array.from({ length: years }, (_, y) => {
    const ms = Array.from({ length: 12 }, (_, i) => y * 12 + i + 1).filter((m) => m <= horizon);
    return ms.reduce((t, m) => t + volumeAt(a, m), 0) / Math.max(1, ms.length);
  });
  return { startMonth: a.start_month, start: volumeAt(a, a.start_month), target: a.volume_target, cruiseMonth: a.start_month + a.ramp_months, avgByYear: avg };
}

/** Volume d'une hypothèse au mois m (1-indexé) : saisie manuelle prioritaire, sinon montée en charge linéaire. */
export function volumeAt(a: BpAssumption, m: number): number {
  const o = a.monthly_override?.[m - 1];
  if (o != null && isFinite(Number(o))) return Number(o);
  if (m < a.start_month) return 0;
  const k = m - a.start_month;
  const t = Math.min(1, k / Math.max(1, a.ramp_months));
  return a.volume_start + (a.volume_target - a.volume_start) * t;
}

/** Échéancier d'un prêt : différé partiel (intérêts seuls) puis annuités constantes. */
export function loanSchedule(l: BpLoan, horizon: number) {
  const rows: { m: number; interest: number; principal: number; balance: number }[] = [];
  if (l.kind === "APPORT" || l.kind === "SUBVENTION" || !(l.duration_months > 0) || !(l.amount > 0)) return rows;
  const r = l.annual_rate_pct / 100 / 12;
  const n = Math.max(1, l.duration_months - l.deferral_months);
  const pay = r === 0 ? l.amount / n : (l.amount * r) / (1 - Math.pow(1 + r, -n));
  let bal = l.amount;
  for (let i = 1; i <= l.duration_months; i++) {
    const m = l.start_month + i; // 1re échéance le mois suivant le décaissement
    const interest = bal * r;
    const principal = i <= l.deferral_months ? 0 : Math.min(bal, pay - interest);
    bal -= principal;
    if (m <= horizon) rows.push({ m, interest, principal, balance: bal });
  }
  return rows;
}

export function monthIndex(startDate: string, date: string | null): number {
  if (!date) return 1;
  const s = new Date(startDate + "T00:00:00Z"), d = new Date(date + "T00:00:00Z");
  return Math.max(1, (d.getUTCFullYear() - s.getUTCFullYear()) * 12 + (d.getUTCMonth() - s.getUTCMonth()) + 1);
}

/** Impôt sur les sociétés : taux réduit 15 % jusqu'à 42 500 €, 25 % au-delà (règle PME à confirmer par l'expert-comptable). */
export function corporateTax(profit: number) {
  if (profit <= 0) return 0;
  return Math.min(profit, 42500) * 0.15 + Math.max(0, profit - 42500) * 0.25;
}

export type BpMonth = {
  m: number; label: string; season: number;
  revenue: Record<Lever, number>; revenueTotal: number; vatCollected: number; cogs: number; units: number;
  external: number; personnel: number; personnelDirigeants: number; leasing: number; depreciation: number; interest: number;
  ebe: number; capex: number; receipts: number; disbursements: number; vatPaid: number; loanIn: number; loanPrincipal: number;
  tax: number; cashEnd: number;
};

export function runBp(input: BpInput) {
  const H = input.horizon_months;
  const s = input.settings;
  const start = new Date(input.start_date + "T00:00:00Z");
  const months: BpMonth[] = [];
  const receiptsQ = new Array(H + 24).fill(0);
  const purchasesQ = new Array(H + 24).fill(0);
  const vatQ = new Array(H + 24).fill(0);
  const taxQ = new Array(H + 24).fill(0);
  let vatBalance = 0; // + à payer / − crédit
  let carry = 0; // déficit reportable
  const taxByYear: number[] = [];
  let cash = s.opening_cash;
  const loanRows = input.loans.map((l) => ({ l, rows: loanSchedule(l, H) }));
  const NY = Math.ceil(H / 12);
  const expLines = input.expenses.map((e) => ({ label: e.label, category: e.category, payroll: PAYROLL.has(e.category), rationale: e.rationale ?? null, social_charges_pct: e.social_charges_pct, byYear: Array.from({ length: NY }, () => ({ base: 0, charges: 0, total: 0, months: 0 })) }));
  const salesLines = input.assumptions.map((a) => ({ label: a.label, lever: a.lever, rationale: a.rationale ?? null, unit_price_ht: a.unit_price_ht, cogs_ratio: a.cogs_ratio, monthly_factor: a.monthly_factor, preview: rampPreview(a, H), byYear: Array.from({ length: NY }, () => ({ sales: 0, revenue: 0, cogs: 0, volumeSum: 0, months: 0 })) }));

  // Équipements → capex, leasing, amortissements par mois
  const capexM = new Array(H + 2).fill(0), leasingM = new Array(H + 2).fill(0), deprM = new Array(H + 2).fill(0);
  const capexList: { name: string; m: number; amount: number }[] = [];
  const assetLines: { name: string; financing: string; capex: number; month: number; duration: number; monthly: number; byYear: { depreciation: number; netEnd: number; leasing: number }[] }[] = [];
  for (const e of input.equipments) {
    const mi = monthIndex(input.start_date, e.commissioning_date);
    const line = { name: e.name, financing: e.financing, capex: e.financing === "LEASING" ? 0 : e.capex_ht, month: mi, duration: e.amortization_months ?? (e.financing === "LEASING" ? H : 60), monthly: e.monthly_payment_ht, byYear: Array.from({ length: Math.ceil(H / 12) }, () => ({ depreciation: 0, netEnd: 0, leasing: 0 })) };
    if (e.financing === "LEASING") {
      const dur = e.amortization_months ?? H;
      for (let m = mi; m < mi + dur && m <= H; m++) { leasingM[m] += e.monthly_payment_ht; line.byYear[Math.floor((m - 1) / 12)].leasing += e.monthly_payment_ht; }
      assetLines.push(line);
    } else if (e.capex_ht > 0) {
      if (mi <= H) { capexM[mi] += e.capex_ht; capexList.push({ name: e.name, m: mi, amount: e.capex_ht }); }
      const dur = e.amortization_months ?? 60;
      for (let m = mi; m < mi + dur && m <= H; m++) { deprM[m] += e.capex_ht / dur; line.byYear[Math.floor((m - 1) / 12)].depreciation += e.capex_ht / dur; }
      let cum = 0;
      line.byYear.forEach((b) => { cum += b.depreciation; b.netEnd = mi <= H ? e.capex_ht - cum : 0; });
      assetLines.push(line);
    }
  }

  // Capacité physique (cookies / mois)
  const cap = dailyCookieCapacity(input.equipments, s.production_minutes_per_day, s.cookie_weight_g);

  for (let m = 1; m <= H; m++) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + m - 1, 1));
    const season = s.seasonality[d.getUTCMonth()] ?? 1;
    const revenue = { COMPTOIR: 0, VENTE_EN_LIGNE: 0, ABONNEMENT: 0, DISTRIBUTEUR: 0, REVENDEUR: 0, ATELIER_B2C: 0, ATELIER_B2G: 0 } as Record<Lever, number>;
    let cogs = 0, vatCollected = 0, units = 0;
    for (const [ai, a] of input.assumptions.entries()) {
      const sales = volumeAt(a, m) * a.monthly_factor * season;
      const rev = sales * a.unit_price_ht;
      const SL = salesLines[ai].byYear[Math.floor((m - 1) / 12)];
      SL.sales += sales; SL.revenue += rev; const lineCogs = rev * a.cogs_ratio + sales * (a.extra_cost_per_sale_ht ?? 0);
      SL.cogs += lineCogs; SL.volumeSum += volumeAt(a, m); SL.months++;
      revenue[a.lever] += rev;
      cogs += lineCogs;
      if (a.lever !== "ATELIER_B2C" && a.lever !== "ATELIER_B2G") units += sales * a.units_per_sale;
      const vat = (rev * a.vat_rate) / 100;
      vatCollected += vat;
      receiptsQ[m - 1 + Math.round(a.payment_delay_days / 30)] += rev + vat;
    }
    const revenueTotal = Object.values(revenue).reduce((x, y) => x + y, 0);
    let external = 0, personnel = 0, vatDeductible = 0, expensesTtc = 0;
    const personnelDirigeants = input.expenses.filter((e) => e.category === "REMUNERATION_GERANT").reduce((t, e) => { const a2 = expenseAt(e, m); return t + a2 * (1 + e.social_charges_pct / 100); }, 0);
    const yi = Math.floor((m - 1) / 12);
    input.expenses.forEach((e, i) => {
      const amt = expenseAt(e, m);
      if (!amt) return;
      const L = expLines[i].byYear[yi];
      if (PAYROLL.has(e.category)) { const ch = (amt * e.social_charges_pct) / 100; personnel += amt + ch; expensesTtc += amt + ch; L.base += amt; L.charges += ch; L.total += amt + ch; L.months++; }
      else { external += amt; const v = (amt * e.vat_rate) / 100; vatDeductible += v; expensesTtc += amt + v; L.base += amt; L.total += amt; L.months++; }
    });
    const leasing = leasingM[m];
    vatDeductible += leasing * 0.2;
    const purchasesHt = cogs + (m === 1 ? s.initial_stock_ht : 0);
    const purchaseVat = (purchasesHt * s.purchase_vat) / 100;
    vatDeductible += purchaseVat;
    purchasesQ[m - 1 + Math.round(s.supplier_payment_days / 30)] += purchasesHt + purchaseVat;
    const capex = capexM[m];
    vatDeductible += capex * 0.2;

    // TVA : solde mensuel ou trimestriel, payé le mois suivant ; crédit reporté.
    vatBalance += vatCollected - vatDeductible;
    if (s.vat_period === "MENSUEL" || m % 3 === 0) {
      if (vatBalance > 0) { vatQ[m] += vatBalance; vatBalance = 0; }
    }

    let interest = 0, loanPrincipal = 0, loanIn = 0;
    for (const { l, rows } of loanRows) {
      if (l.start_month === m) loanIn += l.amount;
      for (const r of rows) if (r.m === m) { interest += r.interest; loanPrincipal += r.principal; }
    }

    const ebe = revenueTotal - cogs - external - leasing - personnel;
    const receipts = receiptsQ[m - 1];
    const tax = taxQ[m - 1];
    const disbursements = purchasesQ[m - 1] + expensesTtc + leasing * 1.2 + capex * 1.2 + vatQ[m - 1] + interest + loanPrincipal + tax;
    cash += receipts + loanIn - disbursements;

    months.push({
      m, label: d.toLocaleDateString("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" }), season,
      revenue, revenueTotal, vatCollected, cogs, units, external, personnel, personnelDirigeants, leasing, depreciation: deprM[m], interest,
      ebe, capex, receipts, disbursements, vatPaid: vatQ[m - 1], loanIn, loanPrincipal, tax, cashEnd: cash,
    });

    // IS de l'exercice (12 mois glissants depuis le démarrage), payé au 4e mois suivant.
    if (s.corporate_tax && m % 12 === 0) {
      const yr = months.slice(m - 12, m);
      const res = yr.reduce((x, y) => x + y.ebe - y.depreciation - y.interest, 0) + carry;
      carry = res < 0 ? res : 0;
      const t = corporateTax(res);
      taxByYear.push(t);
      taxQ[m + 3] += t;
    }
  }

  const years = buildYears(months, input, taxByYear, capexList, loanRows);
  const low = months.reduce((a, b) => (b.cashEnd < a.cashEnd ? b : a), months[0]);
  const breakEven = computeBreakEven(years, input);
  const capacityMonthly = cap.daily != null ? cap.daily * s.working_days : null;
  const saturation = months.map((x) => ({ m: x.m, label: x.label, units: x.units, capacity: capacityMonthly == null ? null : capacityMonthly * (x.season > 0 ? 1 : 0), load: capacityMonthly ? x.units / capacityMonthly : null }));
  const loanLines = loanRows.map(({ l, rows }) => ({
    label: l.label, kind: l.kind, amount: l.amount, rate: l.annual_rate_pct, duration: l.duration_months, deferral: l.deferral_months, start: l.start_month,
    monthlyPayment: (() => { const r2 = rows.find((x) => x.principal > 0); return r2 ? r2.principal + r2.interest : 0; })(),
    byYear: years.map((y) => {
      const lo = (y.year - 1) * 12 + 1, hi = y.year * 12;
      const rs = rows.filter((x) => x.m >= lo && x.m <= hi);
      const before = rows.filter((x) => x.m <= hi);
      const received = l.start_month <= hi;
      const balance = !received ? 0 : before.length ? before[before.length - 1].balance : (l.kind === "EMPRUNT_BANCAIRE" || l.kind === "PRET_HONNEUR") ? l.amount : 0;
      return { interest: rs.reduce((t, x) => t + x.interest, 0), principal: rs.reduce((t, x) => t + x.principal, 0), balanceEnd: balance };
    }),
  }));
  // Ratios bancaires par année
  let equity = 0;
  const ratios = years.map((y, i) => {
    equity += y.financing.apports + y.net;
    const debt = loanLines.reduce((t, l) => t + (l.byYear[i]?.balanceEnd ?? 0), 0);
    const debtService = loanLines.reduce((t, l) => t + (l.byYear[i]?.principal ?? 0) + (l.byYear[i]?.interest ?? 0), 0);
    return {
      year: y.year, margeRate: y.margeRate, ebeRate: y.ca ? y.ebe / y.ca : null, netRate: y.ca ? y.net / y.ca : null,
      debtService, coverage: debtService > 0 ? y.caf / (y.financing.repayments || debtService) : null,
      debtEnd: debt, equityEnd: equity, gearing: equity > 0 ? debt / equity : null, repaymentYears: y.caf > 0 ? debt / y.caf : null,
      personnelRate: y.ca ? y.personnel / y.ca : null,
    };
  });
  const lines = {
    sales: salesLines.map((l) => ({ ...l, byYear: l.byYear.map((b) => ({ ...b, avgVolume: b.months ? b.volumeSum / b.months : 0 })) })),
    expenses: expLines, loans: loanLines, assets: assetLines,
  };
  return {
    months, years, breakEven, lines, ratios,
    treasury: { lowest: low ? { m: low.m, label: low.label, cash: low.cashEnd } : null, negativeMonths: months.filter((x) => x.cashEnd < 0).map((x) => x.label) },
    capacity: { ...cap, monthly: capacityMonthly, saturatedMonths: saturation.filter((x) => x.load != null && x.load > 1).map((x) => x.label), peakLoad: Math.max(0, ...saturation.map((x) => x.load ?? 0)), series: saturation },
  };
}
export const runBusinessPlan = runBp;

function buildYears(months: BpMonth[], input: BpInput, taxes: number[], capexList: { m: number; amount: number }[], loanRows: { l: BpLoan; rows: { m: number; principal: number }[] }[]) {
  const n = Math.ceil(months.length / 12);
  const out = [];
  let cumul = input.settings.opening_cash;
  for (let y = 0; y < n; y++) {
    const ms = months.slice(y * 12, y * 12 + 12);
    const sum = (f: (x: BpMonth) => number) => ms.reduce((a, b) => a + f(b), 0);
    const byLever = Object.fromEntries((Object.keys(LEVER_LABEL) as Lever[]).map((l) => [l, sum((x) => x.revenue[l])])) as Record<Lever, number>;
    const ca = sum((x) => x.revenueTotal);
    const cogs = sum((x) => x.cogs);
    const margeBrute = ca - cogs;
    const external = sum((x) => x.external + x.leasing);
    const va = margeBrute - external;
    const personnel = sum((x) => x.personnel);
    const personnelDirigeants = sum((x) => x.personnelDirigeants);
    const ebe = va - personnel;
    const depreciation = sum((x) => x.depreciation);
    const rex = ebe - depreciation;
    const financial = -sum((x) => x.interest);
    const rcai = rex + financial;
    const tax = taxes[y] ?? 0;
    const net = rcai - tax;
    const caf = net + depreciation;
    const lo = y * 12 + 1, hi = y * 12 + 12;
    const capex = capexList.filter((c) => c.m >= lo && c.m <= hi).reduce((a, b) => a + b.amount, 0);
    const repayments = loanRows.reduce((a, { rows }) => a + rows.filter((r) => r.m >= lo && r.m <= hi).reduce((s2, r) => s2 + r.principal, 0), 0);
    const inflows = (k: BpLoan["kind"]) => input.loans.filter((l) => l.kind === k && l.start_month >= lo && l.start_month <= hi).reduce((a, b) => a + b.amount, 0);
    const bfr = y === 0 ? input.settings.initial_stock_ht : 0;
    const emplois = capex + bfr + repayments + Math.max(0, -caf);
    const ressources = inflows("APPORT") + inflows("PRET_HONNEUR") + inflows("EMPRUNT_BANCAIRE") + inflows("SUBVENTION") + Math.max(0, caf);
    cumul += ressources - emplois;
    out.push({
      year: y + 1, months: ms.length, byLever, personnelDirigeants, ca, cogs, margeBrute, margeRate: ca ? margeBrute / ca : null, external, va, personnel, ebe, depreciation, rex, financial, rcai, tax, net, caf,
      financing: { capex, bfr, repayments, cafNeg: Math.max(0, -caf), emplois, apports: inflows("APPORT"), pretsHonneur: inflows("PRET_HONNEUR"), emprunts: inflows("EMPRUNT_BANCAIRE"), subventions: inflows("SUBVENTION"), cafPos: Math.max(0, caf), ressources, solde: ressources - emplois, cumul },
      cashEnd: ms[ms.length - 1]?.cashEnd ?? 0,
    });
  }
  return out;
}

/** Point mort : charges fixes ÷ taux de marge sur coûts variables ; traduit par levier (si ce levier seul couvrait tout). */
function computeBreakEven(years: ReturnType<typeof buildYears>, input: BpInput) {
  const y = years[years.length - 1];
  if (!y) return null;
  const factor = 12 / Math.max(1, y.months);
  const fixed = (y.external + y.personnel + y.depreciation - y.financial) * factor;
  const ca = y.ca * factor;
  const rate = ca > 0 ? (ca - y.cogs * factor) / ca : null;
  const caBreakEven = rate && rate > 0 ? fixed / rate : null;
  const byLever = (Object.keys(LEVER_LABEL) as Lever[]).map((lever) => {
    const as = input.assumptions.filter((a) => a.lever === lever);
    if (!as.length) return { lever, label: LEVER_LABEL[lever], unit: LEVER_UNIT[lever], volume: null as number | null, perWeek: null as number | null };
    const price = as.reduce((s, a) => s + a.unit_price_ht, 0) / as.length;
    const mf = as.reduce((s, a) => s + a.monthly_factor, 0) / as.length;
    const cr = as.reduce((s, a) => s + a.cogs_ratio, 0) / as.length;
    const unitMargin = price * (1 - cr) * mf; // marge mensuelle par unité de volume
    const volume = unitMargin > 0 ? fixed / 12 / unitMargin : null;
    const perWeek = volume != null && (lever === "ATELIER_B2C" || lever === "ATELIER_B2G") ? (volume * 12) / 52 : null;
    return { lever, label: LEVER_LABEL[lever], unit: LEVER_UNIT[lever], volume, perWeek };
  });
  return { fixedAnnual: fixed, marginRate: rate, caBreakEven, caCurrent: ca, reached: caBreakEven != null && ca >= caBreakEven, byLever };
}

/** Export Markdown (dossier bancaire). */
export function bpToMarkdown(name: string, input: BpInput, r: ReturnType<typeof runBusinessPlan>): string {
  const e = (v: number) => round2(v).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + " €";
  const L: string[] = [];
  L.push(`# Business Plan — ${name}`, "", `Démarrage : ${input.start_date} · Horizon : ${input.horizon_months} mois · Montants HT sauf trésorerie (TTC).`, "");
  L.push("## Plan de financement", "", "| | " + r.years.map((y) => `Année ${y.year}`).join(" | ") + " |", "|---|" + r.years.map(() => "---:").join("|") + "|");
  const fr = (label: string, f: (y: (typeof r.years)[number]) => number) => L.push(`| ${label} | ` + r.years.map((y) => e(f(y))).join(" | ") + " |");
  fr("Investissements", (y) => y.financing.capex); fr("BFR (stock initial)", (y) => y.financing.bfr); fr("Remboursements d'emprunts", (y) => y.financing.repayments); fr("**Total emplois**", (y) => y.financing.emplois);
  fr("Apports", (y) => y.financing.apports); fr("Prêts d'honneur", (y) => y.financing.pretsHonneur); fr("Emprunts bancaires", (y) => y.financing.emprunts); fr("Subventions", (y) => y.financing.subventions); fr("CAF", (y) => y.financing.cafPos); fr("**Total ressources**", (y) => y.financing.ressources); fr("Solde cumulé", (y) => y.financing.cumul);
  L.push("", "## Compte de résultat prévisionnel", "", "| | " + r.years.map((y) => `Année ${y.year}`).join(" | ") + " |", "|---|" + r.years.map(() => "---:").join("|") + "|");
  for (const l of Object.keys(LEVER_LABEL) as Lever[]) fr(`CA ${LEVER_LABEL[l]}`, (y) => y.byLever[l]);
  for (const p of r.lines.expenses.filter((x) => x.payroll)) L.push(`| ${p.label} (net + charges) | ` + p.byYear.map((b) => e(b.total)).join(" | ") + " |");
  fr("**Chiffre d'affaires**", (y) => y.ca); fr("Achats consommés", (y) => y.cogs); fr("**Marge brute**", (y) => y.margeBrute); fr("Charges externes (dont leasing)", (y) => y.external); fr("**Valeur ajoutée**", (y) => y.va); fr("Charges de personnel", (y) => y.personnel); fr("**EBE**", (y) => y.ebe); fr("Dotations aux amortissements", (y) => y.depreciation); fr("Résultat d'exploitation", (y) => y.rex); fr("Résultat financier", (y) => y.financial); fr("Impôt sur les sociétés", (y) => y.tax); fr("**Résultat net**", (y) => y.net); fr("CAF", (y) => y.caf);
  L.push("", "## Trésorerie mensuelle (TTC)", "", "| Mois | Encaissements | Décaissements | TVA versée | Solde fin de mois |", "|---|---:|---:|---:|---:|");
  for (const m of r.months) L.push(`| ${m.label} | ${e(m.receipts + m.loanIn)} | ${e(m.disbursements)} | ${e(m.vatPaid)} | ${m.cashEnd < 0 ? "**" + e(m.cashEnd) + "** ⚠" : e(m.cashEnd)} |`);
  if (r.treasury.lowest) L.push("", `Point bas : ${e(r.treasury.lowest.cash)} (${r.treasury.lowest.label}).`);
  if (r.breakEven) {
    L.push("", "## Point mort", "", `Charges fixes annuelles : ${e(r.breakEven.fixedAnnual)} · Taux de marge sur coûts variables : ${r.breakEven.marginRate == null ? "—" : (r.breakEven.marginRate * 100).toFixed(1) + " %"} · CA point mort : ${r.breakEven.caBreakEven == null ? "non atteignable" : e(r.breakEven.caBreakEven)}`, "", "| Levier (seul) | Volume nécessaire |", "|---|---:|");
    for (const b of r.breakEven.byLever) if (b.volume != null) L.push(`| ${b.label} | ${b.volume.toFixed(1)} ${b.unit}${b.perWeek != null ? ` (${b.perWeek.toFixed(1)} / semaine)` : ""} |`);
  }
  L.push("", "## Capacité physique", "", r.capacity.monthly == null ? "Capacité non renseignée (Module 2 : fours/pétrins)." : `Capacité ${Math.round(r.capacity.monthly)} cookies/mois (goulot : ${r.capacity.bottleneck}). Charge max : ${(r.capacity.peakLoad * 100).toFixed(0)} %.${r.capacity.saturatedMonths.length ? " **Saturation : " + r.capacity.saturatedMonths.join(", ") + "**" : ""}`);
  L.push("", "_Document généré automatiquement depuis l'ERP M.I.A.M. Hypothèses à valider ; IS calculé au taux PME (15 % / 25 %) à confirmer par l'expert-comptable._");
  return L.join("\n");
}

/** Export CSV (séparateur « ; », virgule décimale) : tableaux annuels pour Excel. */
export function bpToCsv(name: string, input: BpInput, r: ReturnType<typeof runBusinessPlan>): string {
  const n = (v: number | null | undefined) => (v == null || !isFinite(v) ? "" : round2(v).toFixed(2).replace(".", ","));
  const q = (t: string) => `"${t.replace(/"/g, '""')}"`;
  const head = ["", ...r.years.map((y) => `Année ${y.year}`)];
  const out: string[][] = [[`Business Plan — ${name}`], [`Démarrage ${input.start_date} · ${input.horizon_months} mois · € HT (trésorerie TTC)`], []];
  const block = (title: string, rows: [string, (number | null)[]][]) => { out.push([title], head, ...rows.map(([l, v]) => [l, ...v.map(n)]), []); };
  block("VENTES PAR LIGNE (CA HT)", r.lines.sales.map((l) => [`${LEVER_LABEL[l.lever]} — ${l.label}`, l.byYear.map((b) => b.revenue)]));
  block("VOLUME MOYEN PAR LIGNE", r.lines.sales.map((l) => [l.label, l.byYear.map((b) => b.avgVolume)]));
  block("RÉMUNÉRATIONS (coût annuel chargé)", r.lines.expenses.filter((l) => l.payroll).flatMap((l) => [[`${l.label} — net`, l.byYear.map((b) => b.base)], [`${l.label} — charges`, l.byYear.map((b) => b.charges)]] as [string, number[]][]));
  block("CHARGES EXTERNES", r.lines.expenses.filter((l) => !l.payroll).map((l) => [l.label, l.byYear.map((b) => b.total)]));
  block("COMPTE DE RÉSULTAT", [
    ["Chiffre d'affaires", r.years.map((y) => y.ca)], ["Achats consommés", r.years.map((y) => -y.cogs)], ["Marge brute", r.years.map((y) => y.margeBrute)],
    ["Charges externes (dont leasing)", r.years.map((y) => -y.external)], ["Valeur ajoutée", r.years.map((y) => y.va)], ["Charges de personnel", r.years.map((y) => -y.personnel)],
    ["EBE", r.years.map((y) => y.ebe)], ["Amortissements", r.years.map((y) => -y.depreciation)], ["Résultat d'exploitation", r.years.map((y) => y.rex)],
    ["Résultat financier", r.years.map((y) => y.financial)], ["Impôt sur les sociétés", r.years.map((y) => -y.tax)], ["Résultat net", r.years.map((y) => y.net)], ["CAF", r.years.map((y) => y.caf)],
  ]);
  block("PLAN DE FINANCEMENT", [
    ["Investissements", r.years.map((y) => y.financing.capex)], ["BFR", r.years.map((y) => y.financing.bfr)], ["Remboursements", r.years.map((y) => y.financing.repayments)], ["Total besoins", r.years.map((y) => y.financing.emplois)],
    ["Apports", r.years.map((y) => y.financing.apports)], ["Prêts d'honneur", r.years.map((y) => y.financing.pretsHonneur)], ["Emprunts", r.years.map((y) => y.financing.emprunts)], ["Subventions", r.years.map((y) => y.financing.subventions)], ["CAF", r.years.map((y) => y.financing.cafPos)], ["Total ressources", r.years.map((y) => y.financing.ressources)], ["Solde cumulé", r.years.map((y) => y.financing.cumul)],
  ]);
  block("EMPRUNTS — restant dû fin d'année", r.lines.loans.filter((l) => l.kind === "EMPRUNT_BANCAIRE" || l.kind === "PRET_HONNEUR").map((l) => [l.label, l.byYear.map((b) => b.balanceEnd)]));
  block("RATIOS", [["EBE / CA", r.ratios.map((x) => x.ebeRate)], ["CAF / remboursements", r.ratios.map((x) => x.coverage)], ["Dettes / CAF (années)", r.ratios.map((x) => x.repaymentYears)]]);
  out.push(["TRÉSORERIE MENSUELLE (TTC)"], ["Mois", "CA HT", "Encaissements", "Apports/prêts", "Décaissements", "TVA versée", "Solde fin de mois"]);
  for (const m of r.months) out.push([`M${m.m} ${m.label}`, n(m.revenueTotal), n(m.receipts), n(m.loanIn), n(m.disbursements), n(m.vatPaid), n(m.cashEnd)]);
  return "﻿" + out.map((row) => row.map((c, i) => (i === 0 ? q(c) : c)).join(";")).join("\r\n");
}
