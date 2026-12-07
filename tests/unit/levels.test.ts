import { describe, expect, it } from "vitest";
import {
  buildBom, unitCogs, explode, recipeAllergens, costBreakdown, costPerKg, planProduction, backflush, finishedUnitsIn,
  levelOf, allowedChildKinds, canContain, levelViolations, convertChildQuantity, compatibleChildUnits, unitWeightOf, effectiveYield,
  parsePrepCategory, prepCategoryLabel, lossSummary,
  type EngineIngredient, type EngineRecipe, type EngineItem,
} from "@/lib/engine";

// Exemple : cookie cœur caramel = N1 pâton nature + N2 cœur caramel (contient N2 praliné) + N2 topping.
const ING: EngineIngredient[] = [
  { id: "farine", name: "Farine", purchase_unit: "KG", unit_cost_ht: 2, loss_pct: 0, allergens: ["GLUTEN"] },
  { id: "beurre", name: "Beurre", purchase_unit: "KG", unit_cost_ht: 10, loss_pct: 0, allergens: ["LAIT"] },
  { id: "sucre", name: "Sucre", purchase_unit: "KG", unit_cost_ht: 1, loss_pct: 0, allergens: [] },
  { id: "noisette", name: "Noisette", purchase_unit: "KG", unit_cost_ht: 20, loss_pct: 0, allergens: ["FRUITS_A_COQUE"] },
  { id: "sachet", name: "Sachet", purchase_unit: "PIECE", unit_cost_ht: 0.1, loss_pct: 0, allergens: [], kind: "EMBALLAGE" },
];
const REC: EngineRecipe[] = [
  // N1 : lot 1 kg → 10 pâtons de 100 g
  { id: "paton", name: "Pâton nature", kind: "PATON", yield_units: 10, unit_weight_g: 100 },
  // N2 : praliné, lot 500 g, rendement 1 (lot), perte fabrication 0
  { id: "praline", name: "Praliné", kind: "COMPOSANT", yield_units: 1, yield_weight_g: 500 },
  // N2 : cœur caramel, lot 1 000 g → 50 cœurs de 20 g, perte fabrication 20 %
  { id: "coeur", name: "Cœur caramel", kind: "COMPOSANT", yield_units: 50, yield_weight_g: 1000, process_loss_pct: 20 },
  { id: "cookie", name: "Cookie cœur caramel", kind: "PRODUIT_FINI", yield_units: 1 },
  { id: "coffret", name: "Coffret", kind: "COFFRET", yield_units: 1 },
];
const ITEMS: EngineItem[] = [
  { recipe_id: "paton", ingredient_id: "farine", child_recipe_id: null, quantity: 500 },
  { recipe_id: "paton", ingredient_id: "beurre", child_recipe_id: null, quantity: 500 },
  { recipe_id: "praline", ingredient_id: "noisette", child_recipe_id: null, quantity: 250 },
  { recipe_id: "praline", ingredient_id: "sucre", child_recipe_id: null, quantity: 250 },
  { recipe_id: "coeur", ingredient_id: "sucre", child_recipe_id: null, quantity: 500 },
  // 500 g de praliné = 1 lot
  { recipe_id: "coeur", ingredient_id: null, child_recipe_id: "praline", quantity: 1 },
  { recipe_id: "cookie", ingredient_id: null, child_recipe_id: "paton", quantity: 1 },
  { recipe_id: "cookie", ingredient_id: null, child_recipe_id: "coeur", quantity: 1 },
  { recipe_id: "cookie", ingredient_id: "sachet", child_recipe_id: null, quantity: 1 },
  { recipe_id: "coffret", ingredient_id: null, child_recipe_id: "cookie", quantity: 4 },
];
const bom = buildBom(ING, REC, ITEMS);
// paton : (1 + 5) / 10 = 0,60 · praliné : 5 + 0,25 = 5,25 / lot · cœur : (0,5 + 5,25) / (50 × 0,8) = 0,14375
const PATON = 0.6, COEUR = 5.75 / 40;

describe("Niveaux de production", () => {
  it("niveaux et règles de nomenclature", () => {
    expect(levelOf("PATON")).toBe("N1");
    expect(levelOf("COMPOSANT")).toBe("N2");
    expect(levelOf("PRODUIT_FINI")).toBe("N3");
    expect(levelOf("KIT_ATELIER")).toBe("OFFRE");
    expect(allowedChildKinds("PATON")).toEqual([]);
    expect(canContain("COMPOSANT", "PATON")).toBe(true);
    expect(canContain("COMPOSANT", "COMPOSANT")).toBe(true);
    expect(canContain("PRODUIT_FINI", "PRODUIT_FINI")).toBe(false);
    expect(canContain("PATON", "COMPOSANT")).toBe(false);
    expect(canContain("COFFRET", "PRODUIT_FINI")).toBe(true);
    expect(canContain("COFFRET", "ABONNEMENT")).toBe(false);
  });
  it("signale les sous-recettes hors règle", () => {
    const b = buildBom(ING, [...REC, { id: "p2", name: "Pâton fourré", kind: "PATON", yield_units: 1 }], [...ITEMS, { recipe_id: "p2", ingredient_id: null, child_recipe_id: "coeur", quantity: 1 }]);
    expect(levelViolations(b, "p2")).toEqual(["Cœur caramel (N2 · Préparation / composant)"]);
    expect(levelViolations(b, "cookie")).toEqual([]);
  });
  it("poids unitaire, rendement réel et conversion g / kg des sous-recettes", () => {
    expect(unitWeightOf(REC[2])).toBe(20);
    expect(unitWeightOf(REC[0])).toBe(100);
    expect(unitWeightOf({ yield_units: 1 })).toBeNull();
    expect(effectiveYield(REC[2])).toBe(40);
    expect(convertChildQuantity(15, "g", REC[2])).toEqual({ value: 0.75 });
    expect(convertChildQuantity(0.5, "kg", REC[1])).toEqual({ value: 1 });
    expect(convertChildQuantity(2, null, REC[1])).toEqual({ value: 2 });
    expect(convertChildQuantity(10, "g", { yield_units: 1 }).value).toBeNull();
    expect(compatibleChildUnits(REC[2])).toEqual(["piece", "g", "kg"]);
    expect(compatibleChildUnits({ yield_units: 1 })).toEqual(["piece"]);
  });
  it("coût de revient à chaque niveau (perte de fabrication incluse)", () => {
    expect(unitCogs(bom, "paton")).toBeCloseTo(PATON, 9);
    expect(unitCogs(bom, "praline")).toBeCloseTo(5.25, 9);
    expect(unitCogs(bom, "coeur")).toBeCloseTo(COEUR, 9);
    expect(unitCogs(bom, "cookie")).toBeCloseTo(PATON + COEUR + 0.1, 9);
    const b = costBreakdown(bom, "cookie");
    expect(b.MP).toBeCloseTo(0.1, 9);
    expect(b.N1).toBeCloseTo(PATON, 9);
    expect(b.N2).toBeCloseTo(COEUR, 9);
    expect(costBreakdown(bom, "coffret").N3).toBeCloseTo(4 * (PATON + COEUR + 0.1), 9);
    expect(costPerKg(bom, "paton")).toBeCloseTo(6, 9);
    expect(costPerKg(bom, "coeur")).toBeCloseTo((COEUR / 20) * 1000, 9);
    expect(costPerKg(bom, "cookie")).toBeNull();
  });
  it("allergènes propagés sur 3 niveaux", () => {
    expect(recipeAllergens(bom, "cookie")).toEqual(["FRUITS_A_COQUE", "GLUTEN", "LAIT"]);
  });
  it("consommation : la perte de fabrication augmente les matières consommées", () => {
    const ex = explode(bom, "coeur", 40);
    expect(ex.ingredients.get("sucre")).toBeCloseTo(500 + 250, 9);
    expect(finishedUnitsIn(bom, "coffret")).toBe(4);
    expect(finishedUnitsIn(bom, "coeur")).toBe(0);
  });
  it("plan de production en cascade N3 → N2 → N2 → N1, stocks frais puis surgelé", () => {
    const plan = planProduction(bom, [{ source: "BOUTIQUE", recipeId: "cookie", qty: 100 }], new Map(), new Map([["paton", 30], ["coeur", 10]]), { kneaderKg: 5, cookiesPerTray: null, traysPerOven: null, cycleMinutes: null }, new Map([["paton", 20], ["praline", 0]]));
    const byId = new Map(plan.intermediates.map((x) => [x.recipeId, x]));
    // ordre : cœur (contient praliné) avant praliné ; pâton indépendant
    expect(plan.intermediates.findIndex((x) => x.recipeId === "coeur")).toBeLessThan(plan.intermediates.findIndex((x) => x.recipeId === "praline"));
    expect(byId.get("paton")).toMatchObject({ needed: 100, freshStock: 30, frozenStock: 20, toThaw: 20, toMake: 50 });
    expect(byId.get("paton")!.massKg).toBeCloseTo(5, 9);
    expect(byId.get("coeur")).toMatchObject({ needed: 100, freshStock: 10, toThaw: 0, toMake: 90 });
    // 90 cœurs = 90 / 40 lots → 2,25 lots de praliné → 3 lots à faire
    expect(byId.get("praline")).toMatchObject({ needed: 3, toMake: 3 });
    expect(plan.dough.map((d) => d.recipeId)).toEqual(["paton"]);
    expect(plan.totalDoughKg).toBeCloseTo(5, 9);
    expect(plan.totalPrepKg).toBeCloseTo(90 * 0.02 + 3 * 0.5, 9);
    expect(plan.kneadingCycles).toBe(1);
  });
  it("cuisson : consomme les N1 et N2, pas leurs matières", () => {
    const b = backflush(bom, "cookie", 10, 0, {});
    expect(b.consumeDough).toEqual([{ recipeId: "paton", qty: 10 }, { recipeId: "coeur", qty: 10 }]);
    expect(b.consumeIngredients).toEqual([{ ingredientId: "sachet", qty: 10 }]);
  });
  it("sous-catégories", () => {
    expect(parsePrepCategory("COMPOSANT", "TOPPING")).toBe("TOPPING");
    expect(parsePrepCategory("PATON", "TOPPING")).toBeNull();
    expect(parsePrepCategory("PRODUIT_FINI", "TOPPING")).toBeNull();
    expect(prepCategoryLabel("PATON", "PATE_COOKIE")).toBe("Pâte à cookie");
  });
  it("pertes et écarts par article", () => {
    const rows = lossSummary([
      { ingredient_id: "sucre", recipe_id: null, quantity: -900, reason: "CONSOMMATION" },
      { ingredient_id: "sucre", recipe_id: null, quantity: -50, reason: "INVENTAIRE" },
      { ingredient_id: null, recipe_id: "paton", quantity: 12, reason: "PRODUCTION_ENTREE" },
      { ingredient_id: null, recipe_id: "paton", quantity: -2, reason: "PERTE_FABRICATION" },
      { ingredient_id: null, recipe_id: "paton", quantity: -8, reason: "CONSOMMATION" },
    ]);
    expect(rows.find((r) => r.key === "I:sucre")).toMatchObject({ consumed: 900, inventoryGap: -50, losses: 0, lossRate: 0 });
    expect(rows.find((r) => r.key === "R:paton")).toMatchObject({ produced: 12, consumed: 8, losses: 2, lossRate: 0.2 });
  });
});
