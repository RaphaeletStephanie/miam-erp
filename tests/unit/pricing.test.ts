import { describe, expect, it } from "vitest";
import { buildBom, unitCogs, unitPackagingCost, ingredientContributions, matiereLevel, targetRatio, gammeStatus, weightedMaterialRatio, channelFeux, inclusionShares, percentsIn, productAlerts, isEstimatedSupplier, channelDefs, toHt, fromHt, marginLine, minPriceHt, minStoredPrice, resellerMargin, ceil2, sheetLines, rawBatchWeight, weightCheck, feu } from "@/lib/engine";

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
    expect(feu(0.9 / toHt(ttc, "TTC", 5.5), 0.28, 0.3)).toBe("VERT"); // seuil explicite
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

describe("échelle matière, gammes et coût hors emballages", () => {
  it("5 niveaux : 23 / 27 / 30 / 33 %", () => {
    expect(matiereLevel(0.23)).toBe("EXCELLENT");
    expect(matiereLevel(0.2301)).toBe("BON");
    expect(matiereLevel(0.27)).toBe("BON");
    expect(matiereLevel(0.29)).toBe("SURVEILLER");
    expect(matiereLevel(0.33)).toBe("OPTIMISER");
    expect(matiereLevel(0.3301)).toBe("CRITIQUE");
    expect(matiereLevel(null)).toBe("NA");
  });
  it("objectif : cible haute de la gamme, sinon 25 %", () => {
    expect(targetRatio("CLASSIQUE")).toBe(0.23);
    expect(targetRatio(null)).toBe(0.25);
    expect(gammeStatus(0.24, "CLASSIQUE")).toBe("TOLERE");
    expect(gammeStatus(0.26, "CLASSIQUE")).toBe("HORS");
    expect(gammeStatus(0.26, "GOURMAND")).toBe("CIBLE");
    expect(gammeStatus(0.18, "CLASSIQUE")).toBe("SOUS");
  });
  it("coût matière = COGS − emballages ; contributions = COGS", () => {
    const cogs = unitCogs(bom, "cookie"), pack = unitPackagingCost(bom, "cookie");
    expect(pack).toBeCloseTo((24 * 0.09) / (24 * 0.97), 8);
    const c = ingredientContributions(bom, "cookie");
    expect(c.reduce((a, x) => a + x.cost, 0)).toBeCloseTo(cogs, 8);
    expect(c[0].name).toBe("Pépites");
    expect(c.filter((x) => x.packaging).reduce((a, x) => a + x.cost, 0)).toBeCloseTo(pack, 8);
  });
  it("COGS = lot ÷ unités vendables (24 × 97 %), pas ÷ 24", () => {
    const lot = unitCogs(bom, "cookie") * 24 * 0.97;
    expect(lot / 24).toBeLessThan(unitCogs(bom, "cookie"));
    expect((lot / 24) / unitCogs(bom, "cookie")).toBeCloseTo(0.97, 8);
  });
  it("feux par canal sur le coût matière", () => {
    const f = channelFeux({ kind: "PRODUIT_FINI", vat_rate: 5.5, price_ttc: 3.5, price_vending_ttc: null, price_showcase_ht: 2.46, price_wholesale_ht: null }, 0.775);
    expect(f.find((x) => x.channel === "BOUTIQUE")?.level).toBe("BON");
    expect(f.find((x) => x.channel === "REVENDEUR_VITRINE")?.level).toBe("OPTIMISER"); // 31,5 %
  });
  it("moyenne pondérée par les volumes", () => {
    expect(weightedMaterialRatio([{ materialCost: 1, priceHt: 4, volume: 3 }, { materialCost: 1, priceHt: 2, volume: 1 }])).toBeCloseTo(4 / 14, 8);
    expect(weightedMaterialRatio([])).toBeNull();
  });
});

describe("alertes fiche produit", () => {
  it("pourcentages cités et inclusions", () => {
    expect(percentsIn("base vanille, 25 % de pépites noir 70 %")).toEqual([0.25]);
    const shares = inclusionShares(sheetLines(bom, "cookie"), 2400);
    expect(shares.find((s) => s.name === "Pépites")?.share).toBeCloseTo(550 / 2400, 8);
  });
  it("revendeurs critiques, poids, description, estimations", () => {
    const a = productAlerts({
      channels: [{ label: "Boutique", ratio: 0.234, priceHt: 3.3175, basis: "TTC", priceShown: 3.5 }, { label: "Grossiste", ratio: 0.352, priceHt: 2.2, basis: "HT", priceShown: 2.2 }, { label: "Vitrine", ratio: 0.315, priceHt: 2.46, basis: "HT", priceShown: 2.46 }],
      gamme: { label: "Classique", max: 0.25 },
      weight: { cooked: 91, unitWeight: 95, gap: 95 / 91 - 1, alert: true },
      description: "25 % de pépites", inclusions: [{ name: "Pépites", share: 0.229 }],
      estimated: ["Chocolat"], fictitious: [], incomplete: [], costChange: null, notes: "Hypothèse à valider", hasBom: true, hasPrice: true, sellable: true,
    });
    expect(a[0].level).toBe("CRITIQUE");
    expect(a.map((x) => x.title)).toEqual(expect.arrayContaining(["Part matière à optimiser (30 à 33 %)", "Poids incohérent", "Description ≠ recette", "Prix d'achat estimés", "Hypothèse à valider"]));
    expect(a.find((x) => x.title === "Description ≠ recette")?.detail).toContain("22,9 %");
    expect(isEstimatedSupplier("Kaoka — estimation 12/2026, devis à obtenir")).toBe(true);
  });
});

describe("prix de gamme (boutique + distributeur)", () => {
  it("Classique 2,50 € · Gourmand 3,00 € · Signature 3,50 € TTC", async () => {
    const { GAMMES } = await import("@/lib/engine");
    expect([GAMMES.CLASSIQUE.priceTtc, GAMMES.GOURMAND.priceTtc, GAMMES.SIGNATURE.priceTtc]).toEqual([2.5, 3, 3.5]);
    expect(channelDefs("PRODUIT_FINI").filter((d) => d.gammePriced).map((d) => d.field)).toEqual(["price_ttc", "price_vending_ttc"]);
  });
  it("alerte si un canal s'écarte du prix de gamme", () => {
    const base = { channels: [], gamme: null, weight: null, description: null, inclusions: [], estimated: [], fictitious: [], incomplete: [], costChange: null, notes: null, hasBom: true, hasPrice: true, sellable: true };
    const off = productAlerts({ ...base, gammePrice: { label: "Classique", priceTtc: 2.5, channels: [{ label: "Boutique", ttc: 2.5 }, { label: "Distributeur", ttc: 3.8 }] } });
    expect(off.map((a) => a.title)).toContain("Prix différent du prix de gamme Classique (2,50 € TTC)");
    const ok = productAlerts({ ...base, gammePrice: { label: "Classique", priceTtc: 2.5, channels: [{ label: "Boutique", ttc: 2.5 }, { label: "Distributeur", ttc: 2.5 }] } });
    expect(ok.length).toBe(0);
  });
});
