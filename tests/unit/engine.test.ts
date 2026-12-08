import { describe, expect, it } from "vitest";
import {
  buildBom, unitCogs, recipeAllergens, explode, finishedUnitsIn, directChildren, BomError,
  feu, materialRatio, inflationAlert, channelFeux, resellerPriceHt, htFromTtc,
  vatRateFor, documentTotals, lineTotals, unitHtFromTtc,
  kneadingCycles, bakingPlan, workshopCapacity, fillRate, restockNeed, dailyCookieCapacity,
  planProduction, backflush, netPurchaseNeed, mrrHt, churnRate, realGrossMargin, profitByChannel,
  type EngineIngredient, type EngineRecipe, type EngineItem,
} from "@/lib/engine";

const ING: EngineIngredient[] = [
  { id: "farine", name: "Farine", purchase_unit: "KG", unit_cost_ht: 1.2, loss_pct: 2, allergens: ["GLUTEN"] },
  { id: "beurre", name: "Beurre", purchase_unit: "KG", unit_cost_ht: 9, loss_pct: 0, allergens: ["LAIT"] },
  { id: "choco", name: "Chocolat", purchase_unit: "KG", unit_cost_ht: 14, loss_pct: 0, allergens: ["LAIT", "SOJA"] },
  { id: "oeuf", name: "Œuf", purchase_unit: "PIECE", unit_cost_ht: 0.3, loss_pct: 0, allergens: ["OEUFS"] },
  { id: "sachet", name: "Sachet", purchase_unit: "PIECE", unit_cost_ht: 0.12, loss_pct: 0, allergens: [], kind: "EMBALLAGE" },
  { id: "boite", name: "Boîte", purchase_unit: "PIECE", unit_cost_ht: 0.8, loss_pct: 0, allergens: [], kind: "EMBALLAGE" },
];
const REC: EngineRecipe[] = [
  { id: "paton", name: "Pâton choco", kind: "PATON", yield_units: 10, unit_weight_g: 100 },
  { id: "cookie", name: "Cookie choco", kind: "PRODUIT_FINI", yield_units: 1 },
  { id: "coffret", name: "Coffret 6", kind: "COFFRET", yield_units: 1 },
  { id: "kit", name: "Kit atelier", kind: "KIT_ATELIER", yield_units: 1 },
];
const ITEMS: EngineItem[] = [
  { recipe_id: "paton", ingredient_id: "farine", child_recipe_id: null, quantity: 500 },
  { recipe_id: "paton", ingredient_id: "beurre", child_recipe_id: null, quantity: 250 },
  { recipe_id: "paton", ingredient_id: "oeuf", child_recipe_id: null, quantity: 2 },
  { recipe_id: "paton", ingredient_id: "choco", child_recipe_id: null, quantity: 250 },
  { recipe_id: "cookie", ingredient_id: null, child_recipe_id: "paton", quantity: 1 },
  { recipe_id: "cookie", ingredient_id: "sachet", child_recipe_id: null, quantity: 1 },
  { recipe_id: "coffret", ingredient_id: null, child_recipe_id: "cookie", quantity: 6 },
  { recipe_id: "coffret", ingredient_id: "boite", child_recipe_id: null, quantity: 1 },
  { recipe_id: "kit", ingredient_id: null, child_recipe_id: "paton", quantity: 2 },
];
const bom = buildBom(ING, REC, ITEMS);
// lot pâton : 0,5×1,02×1,2 + 0,25×9 + 2×0,3 + 0,25×14 = 0,612 + 2,25 + 0,6 + 3,5 = 6,962 → 0,6962 / pâton
const PATON = 0.6962;

describe("BOM & COGS", () => {
  it("COGS pâton = Σ qté × (1+perte) × prix ÷ rendement", () => expect(unitCogs(bom, "paton")).toBeCloseTo(PATON, 8));
  it("COGS produit fini = pâton + emballage", () => expect(unitCogs(bom, "cookie")).toBeCloseTo(PATON + 0.12, 8));
  it("COGS coffret = 6 cookies + boîte", () => expect(unitCogs(bom, "coffret")).toBeCloseTo(6 * (PATON + 0.12) + 0.8, 8));
  it("détecte une boucle", () => {
    const b = buildBom(ING, [{ id: "a", name: "A", kind: "PATON", yield_units: 1 }, { id: "b", name: "B", kind: "PATON", yield_units: 1 }], [
      { recipe_id: "a", ingredient_id: null, child_recipe_id: "b", quantity: 1 },
      { recipe_id: "b", ingredient_id: null, child_recipe_id: "a", quantity: 1 },
    ]);
    expect(() => unitCogs(b, "a")).toThrow(BomError);
  });
  it("allergènes propagés jusqu'au coffret et au kit", () => {
    expect(recipeAllergens(bom, "coffret")).toEqual(["GLUTEN", "LAIT", "OEUFS", "SOJA"]);
    expect(recipeAllergens(bom, "kit")).toEqual(["GLUTEN", "LAIT", "OEUFS", "SOJA"]);
  });
  it("explosion jusqu'aux pâtons et ingrédients bruts", () => {
    const ex = explode(bom, "coffret", 2, ["PATON"]);
    expect(ex.recipes.get("paton")).toBe(12);
    expect(ex.ingredients.get("boite")).toBe(2);
    const full = explode(bom, "cookie", 10);
    expect(full.ingredients.get("farine")).toBeCloseTo(510, 6);
  });
  it("cookies contenus et décomposition coffret", () => {
    expect(finishedUnitsIn(bom, "coffret")).toBe(6);
    expect(directChildren(bom, "coffret")).toEqual([{ recipeId: "cookie", qty: 6 }]);
  });
});

describe("Feu tricolore & inflation", () => {
  it("seuils 27 % / 30 % (synthèse de l'échelle matière)", () => {
    expect(feu(0.27)).toBe("VERT");
    expect(feu(0.2701)).toBe("ORANGE");
    expect(feu(0.3)).toBe("ORANGE");
    expect(feu(0.3001)).toBe("ROUGE");
    expect(feu(null)).toBe("NA");
    expect(materialRatio(1, 0)).toBeNull();
  });
  it("feu par canal (boutique TTC, revendeur HT)", () => {
    const r = { kind: "PRODUIT_FINI", vat_rate: 5.5, price_ttc: 3.5, price_vending_ttc: null, price_showcase_ht: null, price_wholesale_ht: 2.2 };
    const f = channelFeux(r, 0.8162);
    expect(f.find((x) => x.channel === "BOUTIQUE")?.feu).toBe("VERT"); // 0,8162 / 3,3175 = 24,6 %
    expect(f.find((x) => x.channel === "REVENDEUR_GROSSISTE")?.feu).toBe("ROUGE"); // 37 %
    expect(resellerPriceHt(r, "GROSSISTE", 10)).toBeCloseTo(1.98, 8);
    expect(htFromTtc(5.99, 5.5)).toBeCloseTo(5.6777, 4);
  });
  it("alerte inflation > 5 %", () => {
    expect(inflationAlert(10, 10.5).alert).toBe(false);
    expect(inflationAlert(10, 10.51).alert).toBe(true);
    expect(inflationAlert(null, 3).alert).toBe(false);
  });
});

describe("TVA multi-taux", () => {
  it("taux par contexte", () => {
    expect(vatRateFor({ channel: "BOUTIQUE", consumption: "EMPORTER" })).toBe(5.5);
    expect(vatRateFor({ channel: "BOUTIQUE", consumption: "SUR_PLACE" })).toBe(10);
    expect(vatRateFor({ channel: "ABONNEMENT" })).toBe(5.5);
    expect(vatRateFor({ channel: "DISTRIBUTEUR" })).toBe(5.5);
    expect(vatRateFor({ channel: "REVENDEUR" })).toBe(5.5);
    expect(vatRateFor({ channel: "ATELIER_B2G" })).toBe(20);
    expect(vatRateFor({ channel: "LIVRAISON" })).toBe(20);
  });
  it("totaux identiques au SQL (arrondi par ligne) et ventilation", () => {
    expect(lineTotals({ quantity: 3, unit_price_ht: 2.5, vat_rate: 5.5 })).toEqual({ ht: 7.5, vat: 0.41, ttc: 7.91 });
    const t = documentTotals([{ quantity: 2, unit_price_ht: unitHtFromTtc(3.5, 5.5), unit_price_ttc: 3.5, vat_rate: 5.5 }, { quantity: 1, unit_price_ht: 0, unit_price_ttc: 3.3, vat_rate: 10 }]);
    expect(t.byRate.map((b) => b.rate)).toEqual([5.5, 10]);
    expect(t.ttc).toBe(10.3); // le TTC affiché en caisse est respecté au centime
    expect(t.byRate[0]).toEqual({ rate: 5.5, ht: 6.64, vat: 0.36 });
  });
});

describe("Capacité", () => {
  it("pétrin, fournées, jauge, spires", () => {
    expect(kneadingCycles(25, 12)).toBe(3);
    expect(kneadingCycles(24, 12)).toBe(2);
    expect(kneadingCycles(5, null)).toBeNull();
    expect(bakingPlan(130, 12, 5, 14)).toEqual({ batches: 3, trays: 11, minutes: 42 });
    expect(workshopCapacity(12, 8)).toBe(8);
    expect(workshopCapacity(12, null)).toBe(12);
    expect(fillRate(15, 60)).toBe(0.25);
    expect(restockNeed(15, 60)).toBe(45);
  });
  it("capacité journalière = min(four, pétrin)", () => {
    const c = dailyCookieCapacity([
      { type: "FOUR", status: "ACTIF", trays_per_oven: 5, cookies_per_tray: 12, cycle_minutes: 15 },
      { type: "PETRIN", status: "PROJET", capacity_kg: 10, cycle_minutes: 30 },
      { type: "FOUR", status: "MAINTENANCE", trays_per_oven: 10, cookies_per_tray: 12, cycle_minutes: 15 },
    ], 360, 100);
    expect(c.oven).toBe(1440);
    expect(c.kneader).toBe(1200);
    expect(c.daily).toBe(1200);
    expect(c.bottleneck).toBe("PETRIN");
  });
});

describe("Production J-2 → Jour J", () => {
  it("agrège les canaux, déduit les stocks, calcule pétrins et fournées", () => {
    const plan = planProduction(bom, [
      { source: "BOUTIQUE", recipeId: "cookie", qty: 40 },
      { source: "REVENDEURS", recipeId: "coffret", qty: 5 },
      { source: "ATELIERS", recipeId: "kit", qty: 8 },
    ], new Map([["cookie", 10]]), new Map([["paton", 20]]), { kneaderKg: 4, cookiesPerTray: 12, traysPerOven: 4, cycleMinutes: 14 });
    const c = plan.finished[0];
    expect(c.total).toBe(70);
    expect(c.toBake).toBe(60);
    const d = plan.dough[0];
    expect(d.needed).toBe(76); // 60 à cuire + 16 pâtons pour les kits
    expect(d.toMake).toBe(56);
    expect(plan.totalDoughKg).toBeCloseTo(5.6, 6);
    expect(plan.kneadingCycles).toBe(2);
    expect(plan.baking).toEqual({ batches: 2, trays: 5, minutes: 28 });
  });
  it("backflushing : pâtons consommés, produits répartis, perte", () => {
    const b = backflush(bom, "cookie", 24, 2, { PREPARATION_ABONNEMENTS: 6 });
    expect(b.consumeDough).toEqual([{ recipeId: "paton", qty: 24 }]);
    expect(b.consumeIngredients).toEqual([{ ingredientId: "sachet", qty: 24 }]);
    expect(b.produce).toEqual([{ zone: "PREPARATION_ABONNEMENTS", qty: 6 }, { zone: "VITRINE", qty: 16 }]);
    expect(() => backflush(bom, "cookie", 10, 1, { VITRINE: 10 })).toThrow();
  });
  it("besoin net d'achat", () => {
    expect(netPurchaseNeed(1000, 2500, 500, 3000)).toBe(1000);
    expect(netPurchaseNeed(0, 0, 0, 10)).toBe(0);
  });
});

describe("KPI", () => {
  it("MRR, churn, marge après casse, par canal", () => {
    const subs = [
      { status: "ACTIF", frequency: "MENSUEL" as const, start_date: "2027-01-01", end_date: null, price_ttc: 10.55, vat_rate: 5.5 },
      { status: "RESILIE", frequency: "HEBDO" as const, start_date: "2027-01-01", end_date: "2027-02-10", price_ttc: 5.99, vat_rate: 5.5 },
    ];
    expect(mrrHt(subs)).toBeCloseTo(10, 6);
    expect(churnRate(subs, new Date("2027-02-01"), new Date("2027-02-28"))).toBe(0.5);
    expect(realGrossMargin(1000, 250, 30)).toEqual({ margin: 720, rate: 0.72 });
    expect(profitByChannel([{ channel: "A", ht: 100, cogs: 30 }, { channel: "A", ht: 50, cogs: 10 }], { A: 20 })[0]).toMatchObject({ gross: 110, net: 90 });
  });
});
