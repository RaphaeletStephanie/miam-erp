"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/session";
import { act, check, str, reqStr, num, reqNum, int, bool, list, UserError } from "@/lib/forms";
import type { Database } from "@/types/database";
import { loadCatalog } from "@/lib/data/catalog";
import { buildBom, unitCogs, ddmToDays, parseCakeType, parseCakeFormat, type DdmUnit } from "@/lib/engine";

type E = Database["public"]["Enums"];

function ingredientFields(f: FormData) {
  return {
    name: reqStr(f, "name", "Nom"),
    kind: (str(f, "kind") ?? "INGREDIENT") as E["ingredient_kind"],
    purchase_unit: (str(f, "purchase_unit") ?? "KG") as E["purchase_unit"],
    unit_cost_ht: reqNum(f, "unit_cost_ht", "Prix HT"),
    loss_pct: num(f, "loss_pct") ?? 0,
    allergens: list(f, "allergens"),
    is_organic: bool(f, "is_organic"),
    is_local: bool(f, "is_local"),
    supplier: str(f, "supplier"),
    min_stock: num(f, "min_stock") ?? 0,
  };
}

export async function saveIngredient(f: FormData) {
  const id = str(f, "id");
  await act("/referentiel", async () => {
    const { supabase, active } = await getCtx();
    const v = { ...ingredientFields(f), updated_by: active.id };
    if (id) check(await supabase.from("ingredients").update(v).eq("id", id), "Mise à jour");
    else check(await supabase.from("ingredients").insert(v), "Création");
    revalidatePath("/", "layout");
    return `« ${v.name} » enregistré — coûts, feux et allergènes recalculés`;
  });
}

export async function deleteIngredient(f: FormData) {
  await act("/referentiel", async () => {
    const { supabase } = await getCtx();
    check(await supabase.from("ingredients").delete().eq("id", reqStr(f, "id")), "Suppression (ingrédient utilisé dans une recette ?)");
    revalidatePath("/", "layout");
    return "Supprimé";
  });
}

function recipeFields(f: FormData) {
  const vat = reqNum(f, "vat_rate", "TVA");
  if (![5.5, 10, 20].includes(vat)) throw new UserError("TVA : 5,5 / 10 / 20 %");
  const green = (num(f, "feu_green_max") ?? 28) / 100, orange = (num(f, "feu_orange_max") ?? 30) / 100;
  return {
    name: reqStr(f, "name", "Nom"),
    kind: reqStr(f, "kind") as E["recipe_kind"],
    vat_rate: vat,
    yield_units: num(f, "yield_units") ?? 1,
    unit_weight_g: num(f, "unit_weight_g"),
    bake_loss_pct: num(f, "bake_loss_pct") ?? 0,
    price_ttc: num(f, "price_ttc"),
    price_vending_ttc: num(f, "price_vending_ttc"),
    price_showcase_ht: num(f, "price_showcase_ht"),
    price_wholesale_ht: num(f, "price_wholesale_ht"),
    feu_green_max: green,
    feu_orange_max: orange,
    daily_shop_forecast: int(f, "daily_shop_forecast") ?? 0,
    shelf_life_days: int(f, "shelf_life_days"),
    is_active: f.has("is_active") ? bool(f, "is_active") : true,
    notes: str(f, "notes"),
  };
}

/** Fiche recette (formulaire labo) : description, temps, ingrédients libres, étapes, DDM, ustensiles. */
function sheetFields(f: FormData) {
  const qty = f.getAll("ing_qty"), unit = f.getAll("ing_unit"), name = f.getAll("ing_name"), usage = f.getAll("ing_usage");
  const sheet_ingredients = name.map((n, i) => ({
    qty: (() => { const q = String(qty[i] ?? "").trim().replace(",", "."); if (!q) return null; const x = Number(q); if (!isFinite(x) || x < 0) throw new UserError(`Quantité invalide : ${n}`); return x; })(),
    unit: String(unit[i] ?? "g"), name: String(n).trim(), usage: String(usage[i] ?? ""),
  })).filter((x) => x.name !== "");
  const steps = list(f, "step").map((s) => s.trim()).filter(Boolean);
  const yield_units = reqNum(f, "yield_units", "Quantité programmée");
  if (yield_units <= 0) throw new UserError("Quantité programmée > 0");
  const ddm_value = int(f, "ddm_value");
  const ddm_unit = ddm_value ? ((str(f, "ddm_unit") ?? "JOURS") as DdmUnit) : null;
  const nonNeg = (k: string, l: string) => { const x = int(f, k); if (x != null && x < 0) throw new UserError(`${l} ≥ 0`); return x; };
  return {
    name: reqStr(f, "name", "Nom de la recette"),
    description: str(f, "description"),
    cake_type: parseCakeType(str(f, "cake_type")),
    cake_format: parseCakeFormat(str(f, "cake_format")),
    yield_units,
    yield_label: str(f, "yield_label") ?? "cookies",
    prep_min: nonNeg("prep_min", "Temps de préparation"),
    bake_min: nonNeg("bake_min", "Temps de cuisson"),
    bake_temp_c: nonNeg("bake_temp_c", "Température"),
    rest_min: nonNeg("rest_min", "Temps de repos"),
    sheet_ingredients,
    steps,
    tips: str(f, "tips"),
    ddm_value: ddm_value || null,
    ddm_unit,
    shelf_life_days: ddmToDays(ddm_value, ddm_unit),
    utensils: list(f, "utensils"),
  };
}

export async function createRecipeSheet(f: FormData) {
  let newId = "";
  try {
    const { supabase, active } = await getCtx();
    const r = check(await supabase.from("recipes").insert({ ...sheetFields(f), kind: "PRODUIT_FINI", vat_rate: 5.5, updated_by: active.id }).select("id").single(), "Création");
    newId = r!.id;
  } catch (e) {
    await act("/referentiel/recettes", async () => { throw e; });
  }
  revalidatePath("/", "layout");
  await act(`/referentiel/recettes/${newId}`, async () => "Recette créée");
}

export async function updateRecipeSheet(f: FormData) {
  const id = reqStr(f, "id");
  await act(`/referentiel/recettes/${id}`, async () => {
    const { supabase, active } = await getCtx();
    check(await supabase.from("recipes").update({ ...sheetFields(f), updated_by: active.id }).eq("id", id), "Mise à jour");
    revalidatePath("/", "layout");
    return "Fiche recette enregistrée";
  });
}

export async function createRecipe(f: FormData) {
  let newId = "";
  try {
    const { supabase, active } = await getCtx();
    const r = check(await supabase.from("recipes").insert({ ...recipeFields(f), updated_by: active.id }).select("id").single(), "Création");
    newId = r!.id;
  } catch (e) {
    await act("/referentiel/recettes", async () => { throw e; });
  }
  await act(`/referentiel/recettes/${newId}`, async () => "Recette créée : ajoutez sa nomenclature");
}

export async function updateRecipe(f: FormData) {
  const id = reqStr(f, "id");
  await act(`/referentiel/recettes/${id}`, async () => {
    const { supabase, active } = await getCtx();
    const v = recipeFields(f);
    const comp = str(f, "composition");
    let composition: Record<string, unknown> | undefined;
    if (comp != null) { try { composition = JSON.parse(comp); } catch { throw new UserError("Composition : JSON invalide"); } }
    check(await supabase.from("recipes").update({ ...v, ...(composition ? { composition: composition as never } : {}), updated_by: active.id }).eq("id", id), "Mise à jour");
    revalidatePath("/", "layout");
    return "Recette mise à jour";
  });
}

export async function deleteRecipe(f: FormData) {
  await act("/referentiel/recettes", async () => {
    const { supabase } = await getCtx();
    check(await supabase.from("recipes").delete().eq("id", reqStr(f, "id")), "Suppression (recette utilisée ailleurs ?)");
    revalidatePath("/", "layout");
    return "Recette supprimée";
  });
}

export async function addItem(f: FormData) {
  const recipe_id = reqStr(f, "recipe_id");
  await act(`/referentiel/recettes/${recipe_id}`, async () => {
    const { supabase } = await getCtx();
    const ref = reqStr(f, "component", "Composant");
    const [type, id] = ref.split(":");
    const quantity = reqNum(f, "quantity", "Quantité");
    if (quantity <= 0) throw new UserError("Quantité > 0");
    if (type === "R") {
      const cat = await loadCatalog(supabase, { withFictitious: true });
      const sim = buildBom([...cat.bom.ingredients.values()], [...cat.bom.recipes.values()], [...cat.items.map((x) => ({ ...x })), { recipe_id, ingredient_id: null, child_recipe_id: id, quantity }]);
      unitCogs(sim, recipe_id); // lève une erreur si boucle
    }
    const { count } = await supabase.from("recipe_items").select("*", { count: "exact", head: true }).eq("recipe_id", recipe_id);
    check(await supabase.from("recipe_items").insert({ recipe_id, quantity, position: count ?? 0, ingredient_id: type === "I" ? id : null, child_recipe_id: type === "R" ? id : null }), "Ajout");
    revalidatePath("/", "layout");
    return "Composant ajouté";
  });
}

export async function updateItem(f: FormData) {
  const recipe_id = reqStr(f, "recipe_id");
  await act(`/referentiel/recettes/${recipe_id}`, async () => {
    const { supabase } = await getCtx();
    check(await supabase.from("recipe_items").update({ quantity: reqNum(f, "quantity") }).eq("id", reqStr(f, "id")), "Mise à jour");
    revalidatePath("/", "layout");
    return "Quantité mise à jour";
  });
}

export async function removeItem(f: FormData) {
  const recipe_id = reqStr(f, "recipe_id");
  await act(`/referentiel/recettes/${recipe_id}`, async () => {
    const { supabase } = await getCtx();
    check(await supabase.from("recipe_items").delete().eq("id", reqStr(f, "id")), "Suppression");
    revalidatePath("/", "layout");
    return "Composant retiré";
  });
}
