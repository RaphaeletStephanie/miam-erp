/** Données fictives (reprises de miam-test) : exclues de tous les calculs, visibles seulement dans le référentiel. */
type Flag = { is_fictitious?: boolean | null };
type Item = { recipe_id: string; ingredient_id: string | null; child_recipe_id: string | null };

export function excludeFictitious<I extends Flag & { id: string }, R extends Flag & { id: string }, X extends Item>(
  ingredients: I[], recipes: R[], items: X[],
): { ingredients: I[]; recipes: R[]; items: X[] } {
  const ing = ingredients.filter((i) => !i.is_fictitious);
  const rec = recipes.filter((r) => !r.is_fictitious);
  const ingIds = new Set(ing.map((i) => i.id)), recIds = new Set(rec.map((r) => r.id));
  return {
    ingredients: ing,
    recipes: rec,
    items: items.filter((x) => recIds.has(x.recipe_id)
      && (x.ingredient_id == null || ingIds.has(x.ingredient_id))
      && (x.child_recipe_id == null || recIds.has(x.child_recipe_id))),
  };
}
