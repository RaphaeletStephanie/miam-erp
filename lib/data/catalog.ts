import "server-only";
import { buildBom, excludeFictitious, unitCogs, unitPackagingCost, parseGamme, type Gamme, recipeAllergens, channelFeux, worstFeu, inflationAlert, convertToEngineQuantity, convertChildQuantity, levelViolations, BomError, type Bom, type Feu, type MatiereLevel, type ChannelKey, type LineUnit } from "@/lib/engine";
import type { Tables } from "@/types/database";
import type { getCtx } from "@/lib/session";

type Sb = Awaited<ReturnType<typeof getCtx>>["supabase"];
export type Ingredient = Tables<"ingredients">;
export type Recipe = Tables<"recipes">;
export type RecipeItem = Tables<"recipe_items">;

export type RecipeView = Recipe & {
  /** Coût de revient unitaire complet (matières + emballages). */
  cogs: number | null;
  /** Coût matière unitaire hors emballages : base de la part matière et des feux. */
  materialCost: number | null; packagingCost: number | null;
  /** Coût matière aux prix d'achat précédents (évolution), null si aucun prix n'a changé. */
  materialCostPrev: number | null;
  gammeKey: Gamme | null;
  error: string | null; allergens: string[]; levelWarnings: string[];
  feux: { channel: ChannelKey; priceHt: number; ratio: number | null; feu: Feu; level: MatiereLevel }[]; worst: Feu;
};

/** Référentiel complet + calculs temps réel (source unique de vérité).
 *  Données fictives exclues par défaut ; `withFictitious` uniquement pour l'affichage du référentiel. */
export async function loadCatalog(supabase: Sb, opts: { withFictitious?: boolean } = {}) {
  const [ing, rec, items] = await Promise.all([
    supabase.from("ingredients").select("*").order("name"),
    supabase.from("recipes").select("*").order("name"),
    supabase.from("recipe_items").select("*").order("position"),
  ]);
  const all = { ingredients: ing.data ?? [], recipes: rec.data ?? [], items: items.data ?? [] };
  const { ingredients, recipes, items: recipeItems } = opts.withFictitious ? all : excludeFictitious(all.ingredients, all.recipes, all.items);
  const ingByIdRaw = new Map(ingredients.map((i) => [i.id, i]));
  const recByIdRaw = new Map(recipes.map((r) => [r.id, r]));
  // recipe_items.quantity est saisie dans l'unité de la ligne (recipe_items.unit) : on la convertit
  // ici vers l'unité moteur de l'ingrédient (g / mL / pièce) avant tout calcul de coût (unit absent
  // = déjà dans l'unité moteur, lignes saisies avant l'ajout de cette colonne).
  const bom = buildBom(
    ingredients.map((i) => ({ id: i.id, name: i.name, purchase_unit: i.purchase_unit, unit_cost_ht: i.unit_cost_ht, loss_pct: i.loss_pct, allergens: i.allergens, kind: i.kind })),
    recipes.map((r) => ({ id: r.id, name: r.name, kind: r.kind, yield_units: r.yield_units, unit_weight_g: r.unit_weight_g, yield_weight_g: r.yield_weight_g, process_loss_pct: r.process_loss_pct })),
    recipeItems.map((x) => {
      if (!x.ingredient_id) {
        // Sous-recette : quantité en unité(s) (unit absent / piece) ou en g / kg (poids unitaire de la sous-recette).
        const child = x.child_recipe_id ? recByIdRaw.get(x.child_recipe_id) : undefined;
        const conv = child ? convertChildQuantity(Number(x.quantity), x.unit, child) : { value: Number(x.quantity) };
        return { recipe_id: x.recipe_id, ingredient_id: null, child_recipe_id: x.child_recipe_id, quantity: conv.value ?? 0 };
      }
      const ing = ingByIdRaw.get(x.ingredient_id);
      const conv = ing ? convertToEngineQuantity(Number(x.quantity), x.unit as LineUnit | null, ing) : { value: null };
      return { recipe_id: x.recipe_id, ingredient_id: x.ingredient_id, child_recipe_id: null, quantity: conv.value ?? 0 };
    }),
  );
  // Même nomenclature aux prix d'achat précédents (évolution du coût matière).
  const priceChanged = ingredients.some((i) => i.previous_unit_cost_ht != null && Number(i.previous_unit_cost_ht) !== Number(i.unit_cost_ht));
  const bomPrev = priceChanged ? { ...bom, ingredients: new Map([...bom.ingredients].map(([k, i]) => { const raw = ingByIdRaw.get(k); return [k, { ...i, unit_cost_ht: raw?.previous_unit_cost_ht != null ? Number(raw.previous_unit_cost_ht) : i.unit_cost_ht }]; })) } : null;
  const memo = new Map<string, number>(), memoPack = new Map<string, number>(), memoPrev = new Map<string, number>(), memoPackPrev = new Map<string, number>();
  const views: RecipeView[] = recipes.map((r) => {
    let cogs: number | null = null, pack: number | null = null, prev: number | null = null, error: string | null = null, allergens: string[] = [];
    try {
      cogs = unitCogs(bom, r.id, memo);
      pack = unitPackagingCost(bom, r.id, memoPack);
      if (bomPrev) prev = unitCogs(bomPrev, r.id, memoPrev) - unitPackagingCost(bomPrev, r.id, memoPackPrev);
      allergens = recipeAllergens(bom, r.id);
    } catch (e) {
      error = e instanceof BomError ? e.message : String(e);
    }
    const hasItems = (bom.items.get(r.id) ?? []).length > 0;
    const material = cogs != null && pack != null ? cogs - pack : null;
    const feux = material != null && hasItems ? channelFeux(r, material) : [];
    const materialCostPrev = hasItems && prev != null && material != null && Math.abs(prev - material) > 1e-9 ? prev : null;
    return { ...r, cogs: hasItems ? cogs : null, materialCost: hasItems ? material : null, packagingCost: hasItems ? pack : null, materialCostPrev, gammeKey: parseGamme(r.gamme), error, allergens, levelWarnings: levelViolations(bom, r.id), feux, worst: worstFeu(feux.map((f) => f.feu)) };
  });
  const byId = new Map(views.map((v) => [v.id, v]));
  const ingById = new Map(ingredients.map((i) => [i.id, i]));
  const inflation = ingredients.map((i) => ({ i, ...inflationAlert(i.previous_unit_cost_ht, i.unit_cost_ht) })).filter((x) => x.alert);
  return { ingredients, recipes: views, items: recipeItems, bom, byId, ingById, inflation };
}
export type Catalog = Awaited<ReturnType<typeof loadCatalog>>;
export type { Bom };

/** Niveaux de stock agrégés. */
export async function loadStock(supabase: Sb) {
  const { data } = await supabase.from("stock_levels").select("*");
  const rows = (data ?? []).map((r) => ({ ...r, quantity: Number(r.quantity) }));
  const sum = (pred: (r: (typeof rows)[number]) => boolean) => {
    const m = new Map<string, number>();
    for (const r of rows) if (pred(r)) { const k = (r.recipe_id ?? r.ingredient_id) as string; m.set(k, (m.get(k) ?? 0) + r.quantity); }
    return m;
  };
  return { rows, sum };
}
