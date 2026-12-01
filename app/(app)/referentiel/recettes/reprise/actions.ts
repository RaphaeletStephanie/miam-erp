"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/session";
import { act, check, str, reqStr, num, int, bool, UserError } from "@/lib/forms";
import type { SheetLine } from "@/lib/data/reprise";

/** Relie, ligne par ligne, les lignes cochées d'une fiche recette (sheet_ingredients) au
 *  référentiel (ingredients) : écrit uniquement les recipe_items validés, le texte d'origine
 *  n'est jamais modifié. */
export async function validateRepriseLines(f: FormData) {
  const recipeId = reqStr(f, "recipe_id");
  await act("/referentiel/recettes/reprise", async () => {
    const { supabase } = await getCtx();
    const { data: recipe } = await supabase.from("recipes").select("sheet_ingredients").eq("id", recipeId).single();
    const sheet = Array.isArray(recipe?.sheet_ingredients) ? (recipe!.sheet_ingredients as SheetLine[]) : [];

    const toInsert: { recipe_id: string; ingredient_id: string; child_recipe_id: null; quantity: number; unit: string; position: number }[] = [];
    for (let i = 0; i < sheet.length; i++) {
      if (!bool(f, `validate_${i}`)) continue;
      const ingredientId = str(f, `ingredient_${i}`);
      if (!ingredientId) continue;
      const qty = num(f, `qty_${i}`);
      if (!(qty! > 0)) continue;
      toInsert.push({ recipe_id: recipeId, ingredient_id: ingredientId, child_recipe_id: null, quantity: qty!, unit: str(f, `unit_${i}`) ?? "g", position: i });
    }
    if (toInsert.length) check(await supabase.from("recipe_items").insert(toInsert), "Enregistrement");
    revalidatePath("/", "layout");
    return toInsert.length ? `${toInsert.length} ligne(s) reliée(s) au référentiel.` : "Aucune ligne cochée.";
  });
}

/** Crée dans le référentiel l'ingrédient d'une ligne non reconnue (nom, type, unité d'achat) —
 *  sans prix, marqué `needs_completion`. Ne relie pas la ligne : revenez cocher « Valider ». */
export async function createIngredientFromSheetLine(f: FormData) {
  const recipeId = reqStr(f, "recipe_id");
  await act("/referentiel/recettes/reprise", async () => {
    const { supabase, active } = await getCtx();
    const pos = int(f, "create_pos");
    if (pos == null) throw new UserError("Ligne invalide");
    const { data: recipe } = await supabase.from("recipes").select("sheet_ingredients").eq("id", recipeId).single();
    const sheet = Array.isArray(recipe?.sheet_ingredients) ? (recipe!.sheet_ingredients as SheetLine[]) : [];
    const line = sheet[pos];
    if (!line?.name) throw new UserError("Ligne introuvable");
    const unitField = str(f, `unit_${pos}`) ?? "g";
    const purchase_unit = unitField === "piece" ? "PIECE" : unitField === "mL" || unitField === "L" ? "L" : "KG";
    check(await supabase.from("ingredients").insert({ name: line.name, kind: "INGREDIENT", purchase_unit, unit_cost_ht: 0, needs_completion: true, updated_by: active.id }), "Création");
    revalidatePath("/", "layout");
    return `Ingrédient « ${line.name} » créé — à compléter (prix) dans le référentiel.`;
  });
}
