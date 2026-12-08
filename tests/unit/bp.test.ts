import { describe, expect, it } from "vitest";
import { runBusinessPlan, expenseAt, expenseMonthlyForYear, volumeAt, loanSchedule, corporateTax, monthIndex, normalizeSettings, bpToMarkdown, type BpInput, type BpAssumption } from "@/lib/engine";

const base: BpAssumption = { lever: "COMPTOIR", label: "Comptoir", start_month: 1, volume_start: 50, volume_target: 150, ramp_months: 10, monthly_factor: 20, unit_price_ht: 3, cogs_ratio: 0.25, units_per_sale: 1, vat_rate: 5.5, payment_delay_days: 0 };

function input(over: Partial<BpInput> = {}): BpInput {
  return {
    start_date: "2027-09-01", horizon_months: 36,
    settings: normalizeSettings({ seasonality: Array(12).fill(1), opening_cash: 10000, supplier_payment_days: 0 }),
    assumptions: [base],
    expenses: [{ category: "LOYER", label: "Loyer", monthly_amount_ht: 1500, vat_rate: 20, social_charges_pct: 0, start_month: 1, end_month: null, annual_growth_pct: 0 },
      { category: "REMUNERATION_GERANT", label: "Gérants", monthly_amount_ht: 2000, vat_rate: 0, social_charges_pct: 45, start_month: 1, end_month: null, annual_growth_pct: 0 }],
    loans: [{ kind: "APPORT", label: "Apport", amount: 20000, annual_rate_pct: 0, duration_months: 0, deferral_months: 0, start_month: 1 },
      { kind: "EMPRUNT_BANCAIRE", label: "Banque", amount: 60000, annual_rate_pct: 4, duration_months: 60, deferral_months: 6, start_month: 1 }],
    equipments: [{ name: "Four", type: "FOUR", status: "PROJET", capex_ht: 24000, financing: "EMPRUNT", monthly_payment_ht: 0, amortization_months: 60, commissioning_date: "2027-09-01", trays_per_oven: 5, cookies_per_tray: 12, cycle_minutes: 15 }],
    ...over,
  };
}

describe("Business Plan", () => {
  it("montée en charge linéaire et saisie manuelle prioritaire", () => {
    expect(volumeAt(base, 1)).toBe(50);
    expect(volumeAt(base, 6)).toBe(100);
    expect(volumeAt(base, 11)).toBe(150);
    expect(volumeAt(base, 30)).toBe(150);
    expect(volumeAt({ ...base, start_month: 4 }, 3)).toBe(0);
    expect(volumeAt({ ...base, monthly_override: [999] }, 1)).toBe(999);
  });
  it("échéancier : différé en intérêts seuls puis capital intégralement remboursé", () => {
    const s = loanSchedule({ kind: "EMPRUNT_BANCAIRE", label: "", amount: 60000, annual_rate_pct: 4, duration_months: 60, deferral_months: 6, start_month: 1 }, 120);
    expect(s).toHaveLength(60);
    expect(s[0].principal).toBe(0);
    expect(s[0].interest).toBeCloseTo(200, 6);
    expect(s.reduce((a, b) => a + b.principal, 0)).toBeCloseTo(60000, 4);
    expect(s[59].balance).toBeCloseTo(0, 4);
  });
  it("IS PME 15 % / 25 %", () => {
    expect(corporateTax(-5)).toBe(0);
    expect(corporateTax(40000)).toBe(6000);
    expect(corporateTax(52500)).toBe(6375 + 2500);
    expect(monthIndex("2027-09-01", "2028-01-15")).toBe(5);
  });
  it("CA, COGS, EBE, amortissements et trésorerie cohérents", () => {
    const r = runBusinessPlan(input());
    const m1 = r.months[0];
    expect(m1.revenueTotal).toBeCloseTo(50 * 20 * 3, 6);
    expect(m1.cogs).toBeCloseTo(750, 6);
    expect(m1.personnel).toBeCloseTo(2900, 6);
    expect(m1.depreciation).toBeCloseTo(400, 6);
    expect(m1.ebe).toBeCloseTo(3000 - 750 - 1500 - 2900, 6);
    const y1 = r.years[0];
    expect(y1.ca).toBeCloseTo(r.months.slice(0, 12).reduce((a, b) => a + b.revenueTotal, 0), 6);
    expect(y1.financing.capex).toBe(24000);
    expect(y1.financing.apports).toBe(20000);
    // Trésorerie : solde final = ouverture + Σ (encaissements + fonds − décaissements)
    const flows = r.months.reduce((a, b) => a + b.receipts + b.loanIn - b.disbursements, 0);
    expect(r.months[35].cashEnd).toBeCloseTo(10000 + flows, 4);
    expect(r.treasury.lowest).not.toBeNull();
  });
  it("TVA trimestrielle versée le mois suivant le trimestre", () => {
    const r = runBusinessPlan(input({ settings: normalizeSettings({ seasonality: Array(12).fill(1), vat_period: "TRIMESTRIEL" }), equipments: [], expenses: [] }));
    expect(r.months[0].vatPaid).toBe(0);
    expect(r.months[3].vatPaid).toBeGreaterThan(0);
  });
  it("saisonnalité (août fermé) et saturation physique", () => {
    const r = runBusinessPlan(input({ settings: normalizeSettings({ production_minutes_per_day: 30 }), assumptions: [{ ...base, volume_start: 200, volume_target: 200 }] }));
    const aug = r.months.find((m) => m.label.startsWith("août"));
    expect(aug?.revenueTotal).toBe(0);
    expect(r.capacity.monthly).toBe(120 * 22);
    expect(r.capacity.saturatedMonths.length).toBeGreaterThan(0);
  });
  it("point mort par levier et export Markdown", () => {
    const i = input();
    const r = runBusinessPlan(i);
    expect(r.breakEven?.caBreakEven).toBeGreaterThan(0);
    const c = r.breakEven?.byLever.find((b) => b.lever === "COMPTOIR");
    // marge/unité de volume = 3 × 0,75 × 20 = 45 €/mois
    expect(c?.volume).toBeCloseTo(r.breakEven!.fixedAnnual / 12 / 45, 6);
    const md = bpToMarkdown("Réaliste", i, r);
    expect(md).toContain("## Plan de financement");
    expect(md).toContain("## Point mort");
  });
  it("leasing : loyer en charge, pas d'investissement", () => {
    const r = runBusinessPlan(input({ equipments: [{ name: "Distributeur", type: "DISTRIBUTEUR", status: "PROJET", capex_ht: 8000, financing: "LEASING", monthly_payment_ht: 250, amortization_months: 48, commissioning_date: "2027-11-01" }] }));
    expect(r.months[1].leasing).toBe(0);
    expect(r.months[2].leasing).toBe(250);
    expect(r.years[0].financing.capex).toBe(0);
  });
});

describe("Business Plan — détail dossier bancaire", () => {
  it("montants par année prioritaires (rémunération)", () => {
    const e = { category: "REMUNERATION_GERANT", label: "Stéphanie", monthly_amount_ht: 0, vat_rate: 0, social_charges_pct: 80, start_month: 1, end_month: null, annual_growth_pct: 0, yearly_amounts: [0, 800, 1200] };
    expect(expenseAt(e, 1)).toBe(0);
    expect(expenseAt(e, 13)).toBe(800);
    expect(expenseAt(e, 30)).toBe(1200);
    expect(expenseAt({ ...e, yearly_amounts: [0, 500] }, 40)).toBe(500); // au-delà : dernière année saisie
    expect(expenseAt({ ...e, yearly_amounts: null, monthly_amount_ht: 100, annual_growth_pct: 10 }, 13)).toBeCloseTo(110, 6);
    const r = runBusinessPlan(input({ expenses: [e] }));
    const line = r.lines.expenses[0];
    expect(line.byYear[1].base).toBe(9600);
    expect(line.byYear[1].charges).toBeCloseTo(7680, 6);
    expect(r.years[2].personnelDirigeants).toBeCloseTo(1200 * 12 * 1.8, 6);
    expect(r.years[2].personnel).toBeCloseTo(1200 * 12 * 1.8, 6);
  });
  it("ventes par ligne et par année = CA du compte de résultat", () => {
    const r = runBusinessPlan(input());
    r.years.forEach((y, i) => expect(r.lines.sales.reduce((t, l) => t + l.byYear[i].revenue, 0)).toBeCloseTo(y.ca, 6));
    expect(r.lines.sales[0].preview.cruiseMonth).toBe(11);
    expect(r.lines.sales[0].byYear[2].avgVolume).toBe(150);
  });
  it("prêts : capital restant dû et ratios", () => {
    const r = runBusinessPlan(input());
    const bank = r.lines.loans.find((l) => l.kind === "EMPRUNT_BANCAIRE")!;
    expect(bank.byYear[0].balanceEnd).toBeLessThan(60000);
    expect(bank.byYear[2].principal).toBeGreaterThan(0);
    expect(r.ratios[0].debtEnd).toBeCloseTo(bank.byYear[0].balanceEnd, 6);
    expect(r.lines.assets[0].byYear[0].depreciation).toBeCloseTo(24000 / 60 * 12, 6);
  });
});

describe("expenseMonthlyForYear", () => {
  const base = { category: "LOYER", label: "Loyer", monthly_amount_ht: 500, vat_rate: 0, social_charges_pct: 0, start_month: 7, end_month: 20, annual_growth_pct: 10 };
  it("ignore la période et applique la hausse annuelle", () => {
    expect(expenseMonthlyForYear(base, 0)).toBe(500);
    expect(expenseMonthlyForYear(base, 2)).toBeCloseTo(605);
  });
  it("priorise les montants saisis par année, en reprenant la dernière valeur connue", () => {
    expect(expenseMonthlyForYear({ ...base, yearly_amounts: [0, 800] }, 0)).toBe(0);
    expect(expenseMonthlyForYear({ ...base, yearly_amounts: [0, 800] }, 2)).toBe(800);
  });
});
