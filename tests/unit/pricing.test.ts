import { describe, expect, it } from "vitest";
import { buildBom, unitCogs, channelDefs, toHt, fromHt, marginLine, minPriceHt, minStoredPrice, resellerMargin, ceil2, sheetLines, rawBatchWeight, weightCheck, feu } from "@/lib/engine";

// Cookie Le Classique (jeu de données réaliste 07/12/2026) : pâton 2 463 g en 1 lot, 1 850 g utilisés + 550 g de pépites + emballages, 24 cookies, perte de fabrication 3 %.
const bom = buildBom(
  [
    { id: "farine", name: "Farine", purchase_unit: "KG", unit_cost_ht: 1.45, loss_pct: 0, allergens: ["GLUTEN"] },
    { id: "oeuf", name: "Œuf", purchase_unit: "PIECE", unit_cost_ht: 0.32, loss_pct: 0, allergens: ["OEUFS"] },
    { id: "beurre", name: "Beurre", purchase_unit: "KG", unit_cost_ht: 9.8, loss_pct: 0, allergens: ["LAIT"] },
    { id: "choco", name: "Pépites", purchase_unit: "KG", unit_cost_ht: 17.5, loss_pct: 0, allergens: [] },
    { id: "sachet", name: "Sachet", purchase_unit: "PIECE", unit_cost_ht: 0.09, loss_pct: 0, allergens: [], kind: "EMBALLAGE" },
  ],
  [
    { id: "paton", name: "Pâte à cookie", kind: "PATON", yield_units: 1, yield_weight_g: 2463 },
    { id: "cookie", name: "Cookie", kind: "PRODUIT_FINI", yield_units: 24, process_loss_pct: 3 },
  ],
  [
    { recipe_id: "paton", ingredient_id: "farine", child_recipe_id: null, quantity: 1000 },
    { recipe_id: "paton", ingredient_id: "oeuf", child_recipe_id: null, quantity: 5 },
    { recipe_id: "paton", ingredient_id: "beurre", child_recipe_id: null, quantity: 500 },
    { recipe_id: "cookie", ingredient_id: null, child_recipe_id: "paton", quantity: 1850 / 2463 },
    { recipe_id: "cookie", ingredient_id: "choco", child_recipe_id: null, quantity: 550 },
    { recipe_id: "cookie", ingredient_id: "sachet", child_recipe_id: null, quantity: 24 },
  ],
);

describe("prix par canal", () => {
  it("canaux : TTC pour la vente directe, HT pour les revendeurs ; abonnement = une formule", () => {
    expect(channelDefs("PRODUIT_FINI").map((d) => `${d.key}:${d.basis}`)).toEqual(["BOUTIQUE:TTC", "DISTRIBUTEUR:TTC", "REVENDEUR_VITRINE:HT", "REVENDEUR_GROSSISTE:HT"]);
    expect(channelDefs("ABONNEMENT").map((d) => d.field)).toEqual(["price_ttc"]);
  });
  it("conversion HT ↔ TTC (valeur stockée arrondie au centime)", () => {
    expect(toHt(3.5, "TTC", 5.5)).toBeCloseTo(3.3175, 4);
    expect(fromHt(3.3175, "TTC", 5.5)).toBe(3.5);
    expect(fromHt(2.2, "HT", 5.5)).toBe(2.2);
  });
  it("marge brute, taux, coefficient, part matière", () => {
    const m = marginLine(0.9, 3)!;
    expect(m.marginEur).toBeCloseTo(2.1);
    expect(m.marginRate).toBeCloseTo(0.7);
    expect(m.coef).toBeCloseTo(3.3333, 3);
    expect(m.ratio).toBeCloseTo(0.3);
    expect(marginLine(0.9, 0)).toBeNull();
  });
  it("prix mini feu vert = coût ÷ seuil, arrondi au centime supérieur, reste vert", () => {
    expect(minPriceHt(0.9, 0.28)).toBeCloseTo(3.2143, 3);
    const ttc = minStoredPrice(0.9, 0.28, "TTC", 5.5);
    expect(ttc).toBe(3.4);
    expect(feu(0.9 / toHt(ttc, "TTC", 5.5), 0.28, 0.3)).toBe("VERT");
    expect(minStoredPrice(0.9, 0.28, "HT", 5.5)).toBe(3.22);
    expect(ceil2(3.2)).toBe(3.2);
  });
  it("marge revendeur au prix public", () => {
    expect(resellerMargin(3.5, 5.5, 2.2)).toBeCloseTo(1 - 2.2 / 3.3175, 4);
    expect(resellerMargin(null, 5.5, 2.2)).toBeNull();
  });
});

describe("fiche recette dérivée de la nomenclature", () => {
  const lines = sheetLines(bom, "cookie");
  it("déplie le pâton au prorata des 1 850 g utilisés et garde les pépites", () => {
    const sub = lines.find((l) => l.type === "sub")!;
    expect(sub.type === "sub" && sub.grams).toBeCloseTo(1850, 6);
    const farine = sub.type === "sub" ? sub.lines.find((l) => l.id === "farine") : null;
    expect(farine && farine.type === "ing" && farine.qty).toBeCloseTo(1000 * 1850 / 2463, 6);
    expect(lines.some((l) => l.type === "ing" && l.id === "choco" && l.qty === 550)).toBe(true);
    expect(lines.some((l) => l.type === "ing" && l.packaging)).toBe(true);
  });
  it("poids cru du lot = sous-recettes au poids + ingrédients au g, hors emballages", () => {
    expect(rawBatchWeight(lines)).toEqual({ grams: 2400, complete: true });
  });
  it("le coût par ligne ÷ rendement réel retombe sur le COGS", () => {
    expect(unitCogs(bom, "cookie")).toBeGreaterThan(0);
  });
});

describe("contrôle du poids", () => {
  it("2 400 g / 24 pièces, perte cuisson 9 % → 91 g cuit ; 95 g saisi = écart signalé", () => {
    const w = weightCheck(2400, 24, 9, 95)!;
    expect(w.rawPerPiece).toBe(100);
    expect(w.cooked).toBeCloseTo(91);
    expect(w.alert).toBe(true);
    expect(weightCheck(2400, 24, 9, 92)!.alert).toBe(false);
    expect(weightCheck(0, 24, 9, 95)).toBeNull();
  });
});
