import { describe, expect, it } from "vitest";
import {
  convertToEngineQuantity, compatibleUnits, naturalUnit, normalizeLegacyUnit, wouldCreateLoop,
  lineCostReliability, recipeCostUnreliable, isIngredientPriceUnreliable, recipeUsesUnreliableIngredient,
  buildBom, recipeAllergens, similarity, bestMatch,
  type EngineIngredient, type EngineRecipe, type EngineItem,
} from "@/lib/engine";

describe("conversions d'unités (recipe_items.unit)", () => {
  it("unité naturelle = celle déjà utilisée avant la colonne `unit`", () => {
    expect(naturalUnit("KG")).toBe("g");
    expect(naturalUnit("L")).toBe("mL");
    expect(naturalUnit("PIECE")).toBe("piece");
  });

  it("même famille (poids/poids, volume/volume) : toujours convertible", () => {
    expect(convertToEngineQuantity(1, "kg", { purchase_unit: "KG" })).toEqual({ value: 1000, exact: false });
    expect(convertToEngineQuantity(250, "g", { purchase_unit: "KG" })).toEqual({ value: 250, exact: true });
    expect(convertToEngineQuantity(1, "L", { purchase_unit: "L" })).toEqual({ value: 1000, exact: false });
    expect(convertToEngineQuantity(3, "piece", { purchase_unit: "PIECE" })).toEqual({ value: 3, exact: true });
  });

  it("unité absente = déjà dans l'unité naturelle (rétro-compatibilité)", () => {
    expect(convertToEngineQuantity(500, null, { purchase_unit: "KG" })).toEqual({ value: 500, exact: true });
    expect(convertToEngineQuantity(2, undefined, { purchase_unit: "PIECE" })).toEqual({ value: 2, exact: true });
  });

  it("poids ↔ volume via la densité", () => {
    const beurre = { purchase_unit: "KG" as const, density: 0.95 };
    expect(convertToEngineQuantity(100, "mL", beurre)).toEqual({ value: 95, exact: false });
    const huile = { purchase_unit: "L" as const, density: 0.92 };
    const r = convertToEngineQuantity(92, "g", huile);
    expect(r.value).toBeCloseTo(100, 6);
  });

  it("poids/volume ↔ pièce via le poids unitaire", () => {
    const oeuf = { purchase_unit: "PIECE" as const, unit_weight_g: 60 };
    expect(convertToEngineQuantity(120, "g", oeuf)).toEqual({ value: 2, exact: false });
    const farine = { purchase_unit: "KG" as const, unit_weight_g: 50 };
    expect(convertToEngineQuantity(2, "piece", farine)).toEqual({ value: 100, exact: false });
  });

  it("conversion impossible : avertit sans planter (value: null + motif)", () => {
    const sansDensite = { purchase_unit: "L" as const };
    const r = convertToEngineQuantity(10, "g", sansDensite);
    expect(r.value).toBeNull();
    expect((r as { reason: string }).reason).toMatch(/densité/i);
  });

  it("compatibleUnits : seulement l'unité naturelle si aucune conversion possible, davantage sinon", () => {
    expect(compatibleUnits({ purchase_unit: "KG" })).toEqual(["g", "kg"]);
    expect(compatibleUnits({ purchase_unit: "KG", density: 1 })).toEqual(["g", "kg", "mL", "L"]);
    expect(compatibleUnits({ purchase_unit: "PIECE", unit_weight_g: 50 })).toContain("g");
  });

  it("normalizeLegacyUnit : vocabulaire historique des fiches recette (écran de reprise)", () => {
    expect(normalizeLegacyUnit(500, "g")).toEqual({ quantity: 500, unit: "g" });
    expect(normalizeLegacyUnit(2, "mg")).toEqual({ quantity: 0.002, unit: "g" });
    expect(normalizeLegacyUnit(5, "cL")).toEqual({ quantity: 50, unit: "mL" });
    expect(normalizeLegacyUnit(3, "pièces")).toEqual({ quantity: 3, unit: "piece" });
    expect(normalizeLegacyUnit(10, null)).toEqual({ quantity: 10, unit: "g" });
    expect(normalizeLegacyUnit(10, "inconnu")).toEqual({ quantity: 10, unit: "g" });
  });
});

describe("détection des boucles (sous-recettes)", () => {
  it("une recette ne peut pas se contenir elle-même", () => {
    expect(wouldCreateLoop([], "a", "a")).toBe(true);
  });
  it("détecte une boucle indirecte (a contient b, b contiendrait a)", () => {
    const items = [{ recipe_id: "a", child_recipe_id: "b" }];
    expect(wouldCreateLoop(items, "b", "a")).toBe(true);
  });
  it("n'empêche pas une composition normale (sans cycle)", () => {
    const items = [{ recipe_id: "cookie", child_recipe_id: "paton" }];
    expect(wouldCreateLoop(items, "coffret", "cookie")).toBe(false);
  });
});

describe("union des allergènes (sous-recettes comprises)", () => {
  const ING: EngineIngredient[] = [
    { id: "farine", name: "Farine", purchase_unit: "KG", unit_cost_ht: 1, loss_pct: 0, allergens: ["GLUTEN"] },
    { id: "noisette", name: "Noisette", purchase_unit: "KG", unit_cost_ht: 10, loss_pct: 0, allergens: ["FRUITS_A_COQUE"] },
  ];
  const REC: EngineRecipe[] = [
    { id: "paton", name: "Pâton", kind: "PATON", yield_units: 1 },
    { id: "cookie", name: "Cookie", kind: "PRODUIT_FINI", yield_units: 1 },
  ];
  const ITEMS: EngineItem[] = [
    { recipe_id: "paton", ingredient_id: "farine", child_recipe_id: null, quantity: 100 },
    { recipe_id: "cookie", ingredient_id: null, child_recipe_id: "paton", quantity: 1 },
    { recipe_id: "cookie", ingredient_id: "noisette", child_recipe_id: null, quantity: 20 },
  ];
  it("union des allergènes directs et de la sous-recette", () => {
    const bom = buildBom(ING, REC, ITEMS);
    expect(recipeAllergens(bom, "cookie")).toEqual(["FRUITS_A_COQUE", "GLUTEN"]);
  });
});

describe("statut « coût non fiable »", () => {
  it("ingrédient fictif, à compléter, sans prix ou conversion impossible → non fiable", () => {
    expect(lineCostReliability({ unit_cost_ht: 1.2 }, true).unreliable).toBe(false);
    expect(lineCostReliability({ is_fictitious: true, unit_cost_ht: 1.2 }, true).unreliable).toBe(true);
    expect(lineCostReliability({ needs_completion: true, unit_cost_ht: 0 }, true).unreliable).toBe(true);
    expect(lineCostReliability({ unit_cost_ht: 0 }, true).unreliable).toBe(true);
    expect(lineCostReliability({ unit_cost_ht: 1.2 }, false).unreliable).toBe(true);
  });
  it("recipeCostUnreliable : vrai si au moins une ligne est non fiable", () => {
    expect(recipeCostUnreliable([{ unreliable: false, reasons: [] }, { unreliable: true, reasons: ["x"] }])).toBe(true);
    expect(recipeCostUnreliable([{ unreliable: false, reasons: [] }])).toBe(false);
  });
  it("propage le statut non fiable d'une sous-recette vers le parent", () => {
    const ING: EngineIngredient[] = [
      { id: "fictif", name: "Beurre fictif", purchase_unit: "KG", unit_cost_ht: 5, loss_pct: 0, allergens: [] },
      { id: "sain", name: "Sucre", purchase_unit: "KG", unit_cost_ht: 1, loss_pct: 0, allergens: [] },
    ];
    const REC: EngineRecipe[] = [{ id: "paton", name: "Pâton", kind: "PATON", yield_units: 1 }, { id: "cookie", name: "Cookie", kind: "PRODUIT_FINI", yield_units: 1 }];
    const ITEMS: EngineItem[] = [
      { recipe_id: "paton", ingredient_id: "fictif", child_recipe_id: null, quantity: 100 },
      { recipe_id: "cookie", ingredient_id: null, child_recipe_id: "paton", quantity: 1 },
    ];
    const bom = buildBom(ING, REC, ITEMS);
    const isUnreliable = (i: EngineIngredient) => isIngredientPriceUnreliable({ unit_cost_ht: i.unit_cost_ht, is_fictitious: i.id === "fictif" });
    expect(recipeUsesUnreliableIngredient(bom, "cookie", isUnreliable)).toBe(true);
    const ITEMS2: EngineItem[] = [{ recipe_id: "paton", ingredient_id: "sain", child_recipe_id: null, quantity: 100 }, { recipe_id: "cookie", ingredient_id: null, child_recipe_id: "paton", quantity: 1 }];
    const bom2 = buildBom(ING, REC, ITEMS2);
    expect(recipeUsesUnreliableIngredient(bom2, "cookie", isUnreliable)).toBe(false);
  });
});

describe("correspondance approchée (écran de reprise)", () => {
  it("similarité maximale pour un texte identique", () => {
    expect(similarity("Farine T65", "Farine T65")).toBe(1);
    expect(similarity("", "")).toBe(1);
  });
  it("tolère les accents, la casse et de petites variations", () => {
    expect(similarity("Beurre doux", "beurre DOUX")).toBe(1);
    expect(similarity("Oeufs", "Œufs")).toBeGreaterThan(0.5);
  });
  it("bestMatch choisit le candidat le plus proche, avec un score", () => {
    const m = bestMatch("farine t65", [{ id: "1", name: "Sucre" }, { id: "2", name: "Farine T65 bio" }]);
    expect(m?.id).toBe("2");
    expect(m?.score).toBeGreaterThan(0.7);
    expect(bestMatch("", [{ id: "1", name: "Sucre" }])).toBeNull();
    expect(bestMatch("x", [])).toBeNull();
  });
});
