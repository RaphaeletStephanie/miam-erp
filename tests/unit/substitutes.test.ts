import { describe, expect, it } from "vitest";
import { buildBom, unitCogs, substitutesFor, withSwaps, costWithSwaps, organicShare, economyPlan, canBeSoldOrganic, type IngredientMeta } from "@/lib/engine";

const meta: IngredientMeta[] = [
  { id: "beurreBio", name: "Beurre bio", family: "BEURRE", purchase_unit: "KG", unit_cost_ht: 9.8, is_organic: true, is_fictitious: false, kind: "INGREDIENT" },
  { id: "beurre", name: "Beurre conv.", family: "BEURRE", purchase_unit: "KG", unit_cost_ht: 6.91, is_organic: false, is_fictitious: false, kind: "INGREDIENT" },
  { id: "beurreCher", name: "Beurre AOP", family: "BEURRE", purchase_unit: "KG", unit_cost_ht: 12, is_organic: false, is_fictitious: false, kind: "INGREDIENT" },
  { id: "beurreFictif", name: "Beurre fictif", family: "BEURRE", purchase_unit: "KG", unit_cost_ht: 1, is_organic: false, is_fictitious: true, kind: "INGREDIENT" },
  { id: "farineBio", name: "Farine bio", family: "FARINE_BLE", purchase_unit: "KG", unit_cost_ht: 1.45, is_organic: true, is_fictitious: false, kind: "INGREDIENT" },
  { id: "farine", name: "Farine conv.", family: "FARINE_BLE", purchase_unit: "KG", unit_cost_ht: 0.74, is_organic: false, is_fictitious: false, kind: "INGREDIENT" },
  { id: "oeufBio", name: "Œuf bio", family: "OEUF", purchase_unit: "PIECE", unit_cost_ht: 0.32, is_organic: true, is_fictitious: false, kind: "INGREDIENT", unit_weight_g: 55 },
  { id: "sel", name: "Sel", family: "SEL", purchase_unit: "KG", unit_cost_ht: 1.8, is_organic: false, is_fictitious: false, kind: "INGREDIENT" },
  { id: "sachet", name: "Sachet", family: null, purchase_unit: "PIECE", unit_cost_ht: 0.09, is_organic: false, is_fictitious: false, kind: "EMBALLAGE" },
];
const bom = buildBom(
  meta.map((m) => ({ id: m.id, name: m.name, purchase_unit: m.purchase_unit, unit_cost_ht: m.unit_cost_ht, loss_pct: 0, allergens: [], kind: m.kind as "INGREDIENT" | "EMBALLAGE" })),
  [{ id: "pate", name: "Pâte", kind: "PATON", yield_units: 1, yield_weight_g: 1555 }, { id: "cookie", name: "Cookie", kind: "PRODUIT_FINI", yield_units: 10 }],
  [
    { recipe_id: "pate", ingredient_id: "beurreBio", child_recipe_id: null, quantity: 500 },
    { recipe_id: "pate", ingredient_id: "farineBio", child_recipe_id: null, quantity: 1000 },
    { recipe_id: "pate", ingredient_id: "oeufBio", child_recipe_id: null, quantity: 1 },
    { recipe_id: "cookie", ingredient_id: null, child_recipe_id: "pate", quantity: 1 },
    { recipe_id: "cookie", ingredient_id: "sel", child_recipe_id: null, quantity: 10 },
    { recipe_id: "cookie", ingredient_id: "sachet", child_recipe_id: null, quantity: 10 },
  ],
);

describe("substitution par famille", () => {
  it("même famille, même unité, hors FICTIF, du moins cher au plus cher", () => {
    expect(substitutesFor(meta[0], meta).map((m) => m.id)).toEqual(["beurre", "beurreCher"]);
    expect(substitutesFor(meta[7], meta)).toEqual([]);
  });
  it("remplacer le beurre dans la pâte : −(9,80 − 6,91) × 0,5 kg ÷ 10 cookies", () => {
    const before = unitCogs(bom, "cookie");
    const after = costWithSwaps(bom, "cookie", [{ recipeId: "pate", fromId: "beurreBio", toId: "beurre" }]).cogs;
    expect(before - after).toBeCloseTo((2.89 * 0.5) / 10, 8);
    expect(withSwaps(bom, []).items).toBe(bom.items);
  });
  it("version économique : économies additives, sans substitut plus cher", () => {
    const plan = economyPlan(bom, "cookie", ["cookie", "pate"], meta);
    expect(plan.lines.map((l) => l.toId).sort()).toEqual(["beurre", "farine"]);
    const sum = plan.lines.reduce((a, l) => a + l.savingPerUnit, 0);
    expect(plan.before.cogs - plan.after.cogs).toBeCloseTo(sum, 10);
    expect(plan.lines.every((l) => l.losesOrganic)).toBe(true);
  });
});

describe("part bio", () => {
  it("100 % bio hors sel et emballages ; œufs pesés via poids unitaire", () => {
    const o = organicShare(bom, "cookie", new Map(meta.map((m) => [m.id, m])));
    expect(o.share).toBe(1);
    expect(o.totalG).toBeCloseTo((500 + 1000 + 55) / 10, 8);
    expect(canBeSoldOrganic(o.share)).toBe(true);
  });
  it("beurre conventionnel → 67,8 % bio, non vendable comme bio", () => {
    const b = withSwaps(bom, [{ recipeId: "pate", fromId: "beurreBio", toId: "beurre" }]);
    const o = organicShare(b, "cookie", new Map(meta.map((m) => [m.id, m])));
    expect(o.share).toBeCloseTo(1055 / 1555, 8);
    expect(canBeSoldOrganic(o.share)).toBe(false);
  });
  it("pièce sans poids unitaire : signalée", () => {
    const m2 = new Map(meta.map((m) => [m.id, m.id === "oeufBio" ? { ...m, unit_weight_g: null } : m]));
    expect(organicShare(bom, "cookie", m2).unknown).toEqual(["Œuf bio"]);
  });
});
