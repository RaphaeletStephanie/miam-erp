import { describe, it, expect } from "vitest";
import { excludeFictitious } from "@/lib/engine";

describe("excludeFictitious", () => {
  const ing = [{ id: "i1", is_fictitious: false }, { id: "i2", is_fictitious: true }];
  const rec = [{ id: "r1", is_fictitious: false }, { id: "r2", is_fictitious: true }];
  const items = [
    { recipe_id: "r1", ingredient_id: "i1", child_recipe_id: null },
    { recipe_id: "r1", ingredient_id: "i2", child_recipe_id: null },
    { recipe_id: "r1", ingredient_id: null, child_recipe_id: "r2" },
    { recipe_id: "r2", ingredient_id: "i1", child_recipe_id: null },
  ];
  it("retire ingrédients, recettes et lignes fictifs", () => {
    const r = excludeFictitious(ing, rec, items);
    expect(r.ingredients.map((x) => x.id)).toEqual(["i1"]);
    expect(r.recipes.map((x) => x.id)).toEqual(["r1"]);
    expect(r.items).toEqual([items[0]]);
  });
});
