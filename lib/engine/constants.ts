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

/** Feu 3 couleurs (compatibilité) dérivé de l'échelle matière : vert ≤ 27 %, orange ≤ 30 %, rouge au-delà. */
export const FEU_DEFAULT = { green: 0.27, orange: 0.3 } as const;

/** Échelle de part matière (coût matière hors emballages ÷ prix de vente HT) — décision Raphaël du 08/12/2026. */
export const MATIERE_SCALE = [
  { key: "EXCELLENT", max: 0.23, label: "Excellent", hint: "≤ 23 %" },
  { key: "BON", max: 0.27, label: "Bon", hint: "23 à 27 %" },
  { key: "SURVEILLER", max: 0.3, label: "À surveiller", hint: "27 à 30 %" },
  { key: "OPTIMISER", max: 0.33, label: "À optimiser", hint: "30 à 33 %" },
  { key: "CRITIQUE", max: Infinity, label: "Critique", hint: "> 33 %" },
] as const;
export type MatiereLevel = (typeof MATIERE_SCALE)[number]["key"] | "NA";

/** Objectif : part matière moyenne pondérée sur l'ensemble des ventes. */
export const MATIERE_OBJECTIF_MOYEN = 0.25;

/**
 * Gammes de cookies : objectifs de part matière (gestion, non réglementaires) et prix TTC fixé
 * pour la boutique (physique et en ligne) et les distributeurs automatiques — décision Raphaël du 08/12/2026.
 */
export const GAMMES = {
  CLASSIQUE: { label: "Classique", min: 0.2, target: 0.23, max: 0.25, priceTtc: 2.5, examples: "chocolat au lait, chocolat noir, double chocolat" },
  GOURMAND: { label: "Gourmand", min: 0.23, target: 0.27, max: 0.3, priceTtc: 3.0, examples: "Kinder, caramel beurre salé, Oreo, spéculoos" },
  SIGNATURE: { label: "Signature", min: 0.25, target: 0.3, max: 0.33, priceTtc: 3.5, examples: "pistache, praliné, cœur coulant, fourrage généreux" },
} as const;
/** Canaux dont le prix TTC est fixé par la gamme. */
export const GAMME_PRICED_FIELDS = ["price_ttc", "price_vending_ttc"] as const;
export type Gamme = keyof typeof GAMMES;
export const parseGamme = (v: string | null | undefined): Gamme | null => (v && v in GAMMES ? (v as Gamme) : null);
export const INFLATION_ALERT = 0.05;
export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export const round4 = (v: number) => Math.round((v + Number.EPSILON) * 10000) / 10000;

/** Familles d'ingrédients interchangeables (remplacement en 1 clic, version économique). */
export const INGREDIENT_FAMILIES = [
  ["BEURRE", "Beurre"], ["SUCRE", "Sucre blanc / blond"], ["CASSONADE", "Cassonade / sucre roux"], ["SUCRE_GLACE", "Sucre glace"], ["SUCRE_COMPLET", "Sucre complet / muscovado"],
  ["FARINE_BLE", "Farine de blé"], ["FARINE_AUTRE", "Autres farines et fécules"], ["OEUF", "Œufs"],
  ["CHOCOLAT_NOIR", "Chocolat noir"], ["CHOCOLAT_LAIT", "Chocolat au lait"], ["CHOCOLAT_BLANC", "Chocolat blanc"], ["CACAO", "Cacao en poudre"],
  ["VANILLE", "Vanille (extrait, arôme)"], ["SEL", "Sel"], ["POUDRE_LEVANTE", "Poudre à lever"], ["BICARBONATE", "Bicarbonate"],
  ["CREME", "Crème"], ["MIEL", "Miel et sirops"], ["FRUITS_SECS", "Fruits secs et oléagineux"], ["EPICES", "Épices"], ["EAU", "Eau"],
] as const;
export type IngredientFamily = (typeof INGREDIENT_FAMILIES)[number][0];
export const FAMILY_LABEL: Record<string, string> = Object.fromEntries(INGREDIENT_FAMILIES);
/** Familles non agricoles, exclues du calcul de la part bio. */
export const NON_AGRICULTURAL_FAMILIES: string[] = ["SEL", "EAU", "POUDRE_LEVANTE", "BICARBONATE"];
/** Part minimale d'ingrédients agricoles bio pour vendre un produit comme bio (règlement UE 2018/848). */
export const BIO_MIN_SHARE = 0.95;
