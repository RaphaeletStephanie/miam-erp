import "server-only";
import type { getCtx } from "@/lib/session";

type Sb = Awaited<ReturnType<typeof getCtx>>["supabase"];
export type SheetLine = { qty: number | null; unit: string; name: string; usage: string };

/**
 * File de reprise : recettes dont la fiche (sheet_ingredients, texte libre) contient des lignes
 * sans ligne de nomenclature correspondante (recipe_items). La correspondance se fait par position
 * (index dans sheet_ingredients = `position` du recipe_item une fois la ligne reliée), ce qui permet
 * une reprise partielle (certaines lignes reliées, d'autres non) sans jamais toucher au texte d'origine.
 */
export async function loadRepriseQueue(supabase: Sb) {
  const [recR, itemsR] = await Promise.all([
    supabase.from("recipes").select("id,name,kind,sheet_ingredients"),
    supabase.from("recipe_items").select("recipe_id,position"),
  ]);
  const positionsByRecipe = new Map<string, Set<number>>();
  for (const it of itemsR.data ?? []) {
    const s = positionsByRecipe.get(it.recipe_id) ?? new Set<number>();
    s.add(it.position);
    positionsByRecipe.set(it.recipe_id, s);
  }
  return (recR.data ?? [])
    .map((r) => {
      const sheet = Array.isArray(r.sheet_ingredients) ? (r.sheet_ingredients as SheetLine[]) : [];
      const already = positionsByRecipe.get(r.id) ?? new Set<number>();
      const remaining = sheet.map((line, i) => ({ line, i })).filter(({ i }) => !already.has(i));
      return { recipe: r, remaining };
    })
    .filter((x) => x.remaining.length > 0);
}
export type RepriseQueue = Awaited<ReturnType<typeof loadRepriseQueue>>;
