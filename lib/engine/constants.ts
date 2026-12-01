/** 14 allergènes majeurs (règlement INCO UE 1169/2011, annexe II). */
export const ALLERGENS = [
  ["GLUTEN", "Gluten"], ["CRUSTACES", "Crustacés"], ["OEUFS", "Œufs"], ["POISSONS", "Poissons"],
  ["ARACHIDES", "Arachides"], ["SOJA", "Soja"], ["LAIT", "Lait"], ["FRUITS_A_COQUE", "Fruits à coque"],
  ["CELERI", "Céleri"], ["MOUTARDE", "Moutarde"], ["SESAME", "Sésame"], ["SULFITES", "Sulfites"],
  ["LUPIN", "Lupin"], ["MOLLUSQUES", "Mollusques"],
] as const;
export type Allergen = (typeof ALLERGENS)[number][0];
export const ALLERGEN_LABEL: Record<string, string> = Object.fromEntries(ALLERGENS);

export const VAT_RATES = [5.5, 10, 20] as const;
export type VatRate = (typeof VAT_RATES)[number];

export const FEU_DEFAULT = { green: 0.28, orange: 0.3 } as const;
export const INFLATION_ALERT = 0.05;
export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export const round4 = (v: number) => Math.round((v + Number.EPSILON) * 10000) / 10000;
