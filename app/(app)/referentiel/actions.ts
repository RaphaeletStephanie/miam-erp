"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCtx } from "@/lib/session";
import { act, check, str, reqStr, num, reqNum, int, bool, list, UserError } from "@/lib/forms";
import type { Database } from "@/types/database";
import { loadCatalog } from "@/lib/data/catalog";
import { buildBom, unitCogs, parseGamme, GAMMES, ddmToDays, parseCakeType, parseCakeFormat, parsePrepCategory, canContain, convertChildQuantity, convertToEngineQuantity, FAMILY_LABEL, KIND_LABELS, NON_CLASSE, type DdmUnit } from "@/lib/engine";

type E = Database["public"]["Enums"];
const parseFamily = (v: string | null) => (v && v in FAMILY_LABEL ? v : null);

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
    family: parseFamily(str(f, "family")),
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
    const k = str(f, "kind") as E["recipe_kind"] | null;
    const kind: E["recipe_kind"] = k && RECIPE_KINDS.includes(k) ? k : "PRODUIT_FINI";
    const r = check(await supabase.from("recipes").insert({ ...sheetFields(f), kind, vat_rate: 5.5, updated_by: active.id }).select("id").single(), "Création");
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
    const v: Partial<ReturnType<typeof sheetFields>> = sheetFields(f);
    // Ingrédients dérivés de la nomenclature : la liste manuelle n'est ni affichée ni écrasée.
    if (f.has("ingredients_from_bom")) delete v.sheet_ingredients;
    check(await supabase.from("recipes").update({ ...v, updated_by: active.id }).eq("id", id), "Mise à jour");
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

/** Unité d'une ligne de sous-recette : unité(s) (null), g ou kg. */
const childUnit = (u: string | null) => (u === "g" || u === "kg" ? u : null);

export async function addItem(f: FormData) {
  const recipe_id = reqStr(f, "recipe_id");
  await act(`/referentiel/recettes/${recipe_id}`, async () => {
    const { supabase } = await getCtx();
    const ref = reqStr(f, "component", "Composant");
    const [type, id] = ref.split(":");
    const quantity = reqNum(f, "quantity", "Quantité");
    if (quantity <= 0) throw new UserError("Quantité > 0");
    let unit: string | null = null;
    if (type === "R") {
      const cat = await loadCatalog(supabase, { withFictitious: true });
      const parent = cat.byId.get(recipe_id), child = cat.byId.get(id);
      if (!parent || !child) throw new UserError("Recette introuvable");
      if (!canContain(parent.kind, child.kind)) throw new UserError(`Règle des niveaux : ${KIND_LABELS[parent.kind]} ne peut pas contenir ${KIND_LABELS[child.kind]}`);
      unit = childUnit(str(f, "unit"));
      const conv = convertChildQuantity(quantity, unit, child);
      if (conv.value == null) throw new UserError(`« ${child.name} » : ${conv.reason}`);
      const sim = buildBom([...cat.bom.ingredients.values()], [...cat.bom.recipes.values()], [...cat.items.map((x) => ({ ...x })), { recipe_id, ingredient_id: null, child_recipe_id: id, quantity: conv.value }]);
      unitCogs(sim, recipe_id); // lève une erreur si boucle
    }
    const { count } = await supabase.from("recipe_items").select("*", { count: "exact", head: true }).eq("recipe_id", recipe_id);
    check(await supabase.from("recipe_items").insert({ recipe_id, quantity, unit, position: count ?? 0, ingredient_id: type === "I" ? id : null, child_recipe_id: type === "R" ? id : null }), "Ajout");
    revalidatePath("/", "layout");
    return "Composant ajouté";
  });
}

export async function updateItem(f: FormData) {
  const recipe_id = reqStr(f, "recipe_id");
  await act(`/referentiel/recettes/${recipe_id}`, async () => {
    const { supabase } = await getCtx();
    const quantity = reqNum(f, "quantity", "Quantité");
    if (quantity <= 0) throw new UserError("Quantité > 0");
    const v: { quantity: number; unit?: string | null } = { quantity };
    if (f.has("child_unit")) v.unit = childUnit(str(f, "child_unit"));
    check(await supabase.from("recipe_items").update(v).eq("id", reqStr(f, "id")), "Mise à jour");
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

const RECIPE_KINDS: E["recipe_kind"][] = ["PATON", "COMPOSANT", "PRODUIT_FINI", "COFFRET", "ABONNEMENT", "KIT_ATELIER"];

/** Retour vers la liste en conservant filtres / tri (paramètre `back`, chemin interne uniquement). */
function backPath(f: FormData, fallback: string) {
  const b = str(f, "back");
  if (!b || !b.startsWith("/referentiel/recettes")) return fallback;
  const u = new URL(b, "http://x");
  for (const k of ["ok", "err", "blocked"]) u.searchParams.delete(k);
  return u.pathname + (u.search || "");
}

/**
 * Actions groupées sur une sélection de recettes : supprimer (les recettes utilisées ailleurs sont
 * signalées et proposées à l'archivage), archiver, réactiver, marquer / retirer FICTIF, changer de
 * niveau, changer type / format, dupliquer.
 */
export async function bulkRecipes(f: FormData) {
  const ids = [...new Set(list(f, "ids"))];
  const op = reqStr(f, "op", "Action");
  const base = backPath(f, "/referentiel/recettes");
  let blockedIds: string[] = [];
  const done = async (): Promise<string> => {
    if (!ids.length) throw new UserError("Aucune recette sélectionnée");
    const { supabase, active } = await getCtx();
    const n = ids.length;
    switch (op) {
      case "archive":
      case "activate":
        check(await supabase.from("recipes").update({ is_active: op === "activate", updated_by: active.id }).in("id", ids), "Mise à jour");
        return `${n} recette(s) ${op === "activate" ? "réactivée(s)" : "archivée(s)"}`;
      case "fictif_on":
      case "fictif_off":
        check(await supabase.from("recipes").update({ is_fictitious: op === "fictif_on", updated_by: active.id }).in("id", ids), "Mise à jour");
        return `${n} recette(s) ${op === "fictif_on" ? "marquée(s) FICTIF" : "retirée(s) du statut FICTIF"} — calculs mis à jour`;
      case "set_kind": {
        const kind = reqStr(f, "kind", "Niveau") as E["recipe_kind"];
        if (!RECIPE_KINDS.includes(kind)) throw new UserError("Niveau inconnu");
        const { data } = await supabase.from("recipes").select("id, prep_category").in("id", ids);
        for (const r of data ?? []) {
          check(await supabase.from("recipes").update({ kind, prep_category: parsePrepCategory(kind, r.prep_category), updated_by: active.id }).eq("id", r.id), "Changement de niveau");
        }
        return `${n} recette(s) passée(s) en ${KIND_LABELS[kind]} — vérifiez les nomenclatures signalées ⚠`;
      }
      case "set_cake": {
        const t = str(f, "cake_type"), fm = str(f, "cake_format");
        const v: { cake_type?: string | null; cake_format?: string | null; updated_by: string } = { updated_by: active.id };
        if (t) v.cake_type = t === NON_CLASSE ? null : parseCakeType(t);
        if (fm) v.cake_format = fm === NON_CLASSE ? null : parseCakeFormat(fm);
        if (!t && !fm) throw new UserError("Choisissez un type et/ou un format");
        check(await supabase.from("recipes").update(v).in("id", ids), "Mise à jour");
        return `Type / format appliqué à ${n} recette(s)`;
      }
      case "set_gamme": {
        const g = str(f, "gamme");
        const gamme = g === NON_CLASSE ? null : parseGamme(g);
        if (g !== NON_CLASSE && !gamme) throw new UserError("Choisissez une gamme");
        const withPrice = f.get("gamme_price") === "1" && gamme != null;
        const { data: recs } = await supabase.from("recipes").select("id, kind").in("id", ids);
        let priced = 0;
        for (const r of recs ?? []) {
          const v: Database["public"]["Tables"]["recipes"]["Update"] = { gamme, updated_by: active.id };
          if (withPrice && gamme && r.kind === "PRODUIT_FINI") { v.price_ttc = GAMMES[gamme].priceTtc; v.price_vending_ttc = GAMMES[gamme].priceTtc; priced++; }
          check(await supabase.from("recipes").update(v).eq("id", r.id), "Mise à jour");
        }
        return `Gamme ${gamme ? GAMMES[gamme].label : "retirée"} sur ${n} recette(s)${withPrice && gamme ? ` · prix ${GAMMES[gamme].priceTtc.toFixed(2).replace(".", ",")} € TTC (boutique + distributeur) sur ${priced} produit(s) fini(s)` : ""}`;
      }
      case "duplicate": {
        const { data: recs } = await supabase.from("recipes").select("*").in("id", ids);
        const { data: its } = await supabase.from("recipe_items").select("*").in("recipe_id", ids);
        const { data: eqs } = await supabase.from("recipe_equipments").select("*").in("recipe_id", ids);
        for (const r of recs ?? []) {
          const { id: _id, created_at: _c, updated_at: _u, ...rest } = r;
          void _id; void _c; void _u;
          const copy = check(await supabase.from("recipes").insert({ ...rest, name: `${r.name} (copie)`, updated_by: active.id }).select("id").single(), "Duplication");
          const lines = (its ?? []).filter((x) => x.recipe_id === r.id).map(({ id: _i, recipe_id: _r, ...x }) => { void _i; void _r; return { ...x, recipe_id: copy!.id }; });
          if (lines.length) check(await supabase.from("recipe_items").insert(lines), "Duplication de la nomenclature");
          const eq = (eqs ?? []).filter((x) => x.recipe_id === r.id).map((x) => ({ recipe_id: copy!.id, equipment_id: x.equipment_id, note: x.note }));
          if (eq.length) check(await supabase.from("recipe_equipments").insert(eq), "Duplication des équipements");
        }
        return `${recs?.length ?? 0} recette(s) dupliquée(s) (suffixe « (copie) »)`;
      }
      case "delete": {
        const { data: recs } = await supabase.from("recipes").select("id, name").in("id", ids);
        const nameOf = new Map((recs ?? []).map((r) => [r.id, r.name]));
        const { data: parents } = await supabase.from("recipe_items").select("recipe_id, child_recipe_id").in("child_recipe_id", ids);
        const { data: allRecs } = await supabase.from("recipes").select("id, name").in("id", [...new Set((parents ?? []).map((p) => p.recipe_id))]);
        const parentName = new Map((allRecs ?? []).map((r) => [r.id, r.name]));
        const selected = new Set(ids);
        const deleted = new Set<string>();
        const blocked = new Map<string, string>();
        // Parents d'abord : une sous-recette n'est supprimable qu'une fois tous ses parents (sélectionnés) supprimés.
        let progress = true;
        while (progress) {
          progress = false;
          for (const id of ids) {
            if (deleted.has(id) || blocked.has(id)) continue;
            const ps = (parents ?? []).filter((p) => p.child_recipe_id === id).map((p) => p.recipe_id);
            const outside = ps.filter((p) => !selected.has(p));
            const outsideBlockedParent = ps.filter((p) => selected.has(p) && blocked.has(p));
            if (outside.length || outsideBlockedParent.length) {
              blocked.set(id, `utilisée dans ${[...new Set([...outside, ...outsideBlockedParent])].map((p) => parentName.get(p) ?? nameOf.get(p) ?? "?").join(", ")}`);
              progress = true;
              continue;
            }
            if (ps.some((p) => !deleted.has(p))) continue;
            const res = await supabase.from("recipes").delete().eq("id", id);
            if (res.error) blocked.set(id, "liée à des mouvements de stock, ventes, abonnements ou ateliers");
            else deleted.add(id);
            progress = true;
          }
        }
        for (const id of ids) if (!deleted.has(id) && !blocked.has(id)) blocked.set(id, "dépendances non résolues");
        blockedIds = [...blocked.keys()];
        const detail = [...blocked.entries()].map(([id, why]) => `« ${nameOf.get(id) ?? "?"} » (${why})`).join(" · ");
        return `${deleted.size} supprimée(s)${blocked.size ? `, ${blocked.size} bloquée(s) : ${detail}` : ""}`;
      }
      default:
        throw new UserError("Action inconnue");
    }
  };
  let msg = "";
  let err = "";
  try { msg = await done(); } catch (e) { err = e instanceof Error ? e.message : String(e); }
  revalidatePath("/", "layout");
  const q = new URLSearchParams();
  if (err) q.set("err", err); else q.set("ok", msg);
  if (blockedIds.length) q.set("blocked", blockedIds.join(","));
  redirect(`${base}${base.includes("?") ? "&" : "?"}${q.toString()}`);
}

/** Paramètres de production d'une recette : niveau, sous-catégorie, poids du lot, perte de fabrication, DDM surgelé. */
export async function updateRecipeProduction(f: FormData) {
  const id = reqStr(f, "id");
  await act(`/referentiel/recettes/${id}`, async () => {
    const { supabase, active } = await getCtx();
    const kind = reqStr(f, "kind", "Niveau") as E["recipe_kind"];
    if (!RECIPE_KINDS.includes(kind)) throw new UserError("Niveau inconnu");
    const loss = num(f, "process_loss_pct") ?? 0;
    if (loss < 0 || loss >= 100) throw new UserError("Perte de fabrication : 0 à 99 %");
    const w = num(f, "yield_weight_g"), uw = num(f, "unit_weight_g");
    if ((w != null && w <= 0) || (uw != null && uw <= 0)) throw new UserError("Poids > 0");
    const bake = f.has("bake_loss_pct") ? (num(f, "bake_loss_pct") ?? 0) : undefined;
    if (bake != null && (bake < 0 || bake >= 100)) throw new UserError("Perte cuisson : 0 à 99 %");
    const frozen = int(f, "shelf_life_frozen_days");
    if (frozen != null && frozen < 0) throw new UserError("DDM surgelé ≥ 0");
    check(await supabase.from("recipes").update({
      kind, prep_category: parsePrepCategory(kind, str(f, "prep_category")), yield_weight_g: w, unit_weight_g: uw,
      process_loss_pct: loss, shelf_life_frozen_days: frozen, ...(bake != null ? { bake_loss_pct: bake } : {}), updated_by: active.id,
    }).eq("id", id), "Mise à jour");
    revalidatePath("/", "layout");
    return "Paramètres de production enregistrés — coûts recalculés";
  });
}

/** Prix par canal et paramètres commerciaux (fiche recette) : n'écrit que ces champs. */
export async function updateRecipeCommercial(f: FormData) {
  const id = reqStr(f, "id");
  await act(`/referentiel/recettes/${id}`, async () => {
    const { supabase, active } = await getCtx();
    const vat = reqNum(f, "vat_rate", "TVA");
    if (![5.5, 10, 20].includes(vat)) throw new UserError("TVA : 5,5 / 10 / 20 %");
    const price = (k: string, l: string) => { const x = num(f, k); if (x != null && x < 0) throw new UserError(`${l} ≥ 0`); return x; };
    const v: Database["public"]["Tables"]["recipes"]["Update"] = {
      vat_rate: vat, daily_shop_forecast: int(f, "daily_shop_forecast") ?? 0, is_active: bool(f, "is_active"), notes: str(f, "notes"), updated_by: active.id,
    };
    if (f.has("gamme")) v.gamme = parseGamme(str(f, "gamme"));
    for (const [k, l] of [["price_ttc", "Prix boutique"], ["price_vending_ttc", "Prix distributeur"], ["price_showcase_ht", "Prix vitrine"], ["price_wholesale_ht", "Prix grossiste"]] as const) {
      if (f.has(k)) v[k] = price(k, l);
    }
    const comp = str(f, "composition");
    if (comp != null) { try { v.composition = JSON.parse(comp); } catch { throw new UserError("Composition : JSON invalide"); } }
    check(await supabase.from("recipes").update(v).eq("id", id), "Mise à jour");
    revalidatePath("/", "layout");
    return "Prix et paramètres enregistrés — marges et part matière recalculées";
  });
}

const OFFER_KINDS: E["recipe_kind"][] = ["COFFRET", "ABONNEMENT"];

/** Fiche produit : ajoute le produit à une offre existante (quantité cumulée si déjà présent). */
export async function addProductToOffer(f: FormData) {
  const product = reqStr(f, "product_id");
  await act(`/referentiel/recettes/${product}`, async () => {
    const { supabase } = await getCtx();
    const offer = reqStr(f, "offer_id", "Offre");
    const qty = reqNum(f, "quantity", "Quantité");
    if (qty <= 0) throw new UserError("Quantité > 0");
    const cat = await loadCatalog(supabase, { withFictitious: true });
    const o = cat.byId.get(offer), p = cat.byId.get(product);
    if (!o || !p) throw new UserError("Recette introuvable");
    if (!canContain(o.kind, p.kind)) throw new UserError(`Règle des niveaux : ${KIND_LABELS[o.kind]} ne peut pas contenir ${KIND_LABELS[p.kind]}`);
    const existing = cat.items.find((x) => x.recipe_id === offer && x.child_recipe_id === product && !x.unit);
    if (existing) {
      check(await supabase.from("recipe_items").update({ quantity: Number(existing.quantity) + qty }).eq("id", existing.id), "Mise à jour");
    } else {
      const sim = buildBom([...cat.bom.ingredients.values()], [...cat.bom.recipes.values()], [...cat.items.map((x) => ({ ...x })), { recipe_id: offer, ingredient_id: null, child_recipe_id: product, quantity: qty }]);
      unitCogs(sim, offer); // lève une erreur si boucle
      const position = cat.items.filter((x) => x.recipe_id === offer).length;
      check(await supabase.from("recipe_items").insert({ recipe_id: offer, child_recipe_id: product, ingredient_id: null, quantity: qty, unit: null, position }), "Ajout");
    }
    revalidatePath("/", "layout");
    return `Ajouté à « ${o.name} »${existing ? " (quantité cumulée)" : ""}`;
  });
}

/** Fiche produit : modifie la quantité du produit dans une offre, ou l'en retire (quantité 0 / bouton retirer). */
export async function updateProductInOffer(f: FormData) {
  const product = reqStr(f, "product_id");
  await act(`/referentiel/recettes/${product}`, async () => {
    const { supabase } = await getCtx();
    const id = reqStr(f, "item_id");
    const qty = f.get("remove") ? 0 : reqNum(f, "quantity", "Quantité");
    if (qty < 0) throw new UserError("Quantité ≥ 0");
    if (qty === 0) check(await supabase.from("recipe_items").delete().eq("id", id).eq("child_recipe_id", product), "Retrait");
    else check(await supabase.from("recipe_items").update({ quantity: qty }).eq("id", id).eq("child_recipe_id", product), "Mise à jour");
    revalidatePath("/", "layout");
    return qty === 0 ? "Produit retiré de l'offre" : "Quantité mise à jour";
  });
}

/** Crée une offre (coffret / abonnement), vide ou contenant le produit courant, puis ouvre sa fiche. */
export async function createOfferFromProduct(f: FormData) {
  const product = str(f, "product_id");
  const back = product ? `/referentiel/recettes/${product}` : "/referentiel/recettes";
  let newId = "", msg = "";
  try {
    const { supabase, active } = await getCtx();
    const kind = reqStr(f, "kind", "Type d'offre") as E["recipe_kind"];
    if (!OFFER_KINDS.includes(kind)) throw new UserError("Type d'offre : coffret ou abonnement");
    const name = reqStr(f, "name", "Nom de l'offre");
    const priceTtc = num(f, "price_ttc");
    if (priceTtc != null && priceTtc < 0) throw new UserError("Prix ≥ 0");
    const vat = num(f, "vat_rate") ?? 5.5;
    if (![5.5, 10, 20].includes(vat)) throw new UserError("TVA : 5,5 / 10 / 20 %");
    const withProduct = f.get("with_product") === "1" && product;
    const qty = withProduct ? reqNum(f, "quantity", "Quantité") : 0;
    if (withProduct && qty <= 0) throw new UserError("Quantité > 0");
    if (withProduct) {
      const { data: p } = await supabase.from("recipes").select("kind").eq("id", product).single();
      if (!p || !canContain(kind, p.kind)) throw new UserError("Ce produit ne peut pas entrer dans ce type d'offre");
    }
    const r = check(await supabase.from("recipes").insert({ name, kind, vat_rate: vat, yield_units: 1, price_ttc: priceTtc, updated_by: active.id }).select("id").single(), "Création de l'offre");
    newId = r!.id;
    if (withProduct) check(await supabase.from("recipe_items").insert({ recipe_id: newId, child_recipe_id: product, ingredient_id: null, quantity: qty, unit: null, position: 0 }), "Ajout du produit");
    msg = `Offre « ${name} » créée${withProduct ? " avec le produit" : ""} : complétez sa nomenclature et ses prix`;
  } catch (e) {
    await act(back, async () => { throw e; });
  }
  revalidatePath("/", "layout");
  await act(`/referentiel/recettes/${newId}`, async () => msg);
}

/**
 * Variante d'une sous-recette pour un produit : copie la sous-recette (nomenclature et équipements),
 * remplace la ligne du produit par la copie, puis ouvre la copie. Les autres recettes gardent l'originale.
 */
export async function forkSubRecipe(f: FormData) {
  const product = reqStr(f, "product_id");
  let newId = "", msg = "";
  try {
    const { supabase, active } = await getCtx();
    const itemId = reqStr(f, "item_id");
    const { data: item } = await supabase.from("recipe_items").select("*").eq("id", itemId).eq("recipe_id", product).single();
    if (!item?.child_recipe_id) throw new UserError("Ligne de sous-recette introuvable");
    const { data: src } = await supabase.from("recipes").select("*").eq("id", item.child_recipe_id).single();
    const { data: prod } = await supabase.from("recipes").select("name").eq("id", product).single();
    if (!src || !prod) throw new UserError("Recette introuvable");
    const { id: _id, created_at: _c, updated_at: _u, ...rest } = src;
    void _id; void _c; void _u;
    const copy = check(await supabase.from("recipes").insert({ ...rest, name: `${src.name} — ${prod.name}`, updated_by: active.id }).select("id").single(), "Duplication");
    newId = copy!.id;
    const { data: its } = await supabase.from("recipe_items").select("*").eq("recipe_id", src.id);
    const lines = (its ?? []).map(({ id: _i, recipe_id: _r, ...x }) => { void _i; void _r; return { ...x, recipe_id: newId }; });
    if (lines.length) check(await supabase.from("recipe_items").insert(lines), "Duplication de la nomenclature");
    const { data: eqs } = await supabase.from("recipe_equipments").select("equipment_id, note").eq("recipe_id", src.id);
    if (eqs?.length) check(await supabase.from("recipe_equipments").insert(eqs.map((e) => ({ ...e, recipe_id: newId }))), "Duplication des équipements");
    check(await supabase.from("recipe_items").update({ child_recipe_id: newId }).eq("id", itemId), "Remplacement dans le produit");
    msg = `Variante créée pour « ${prod.name} » : modifiez-la ici, l'originale « ${src.name} » reste inchangée pour les autres recettes`;
  } catch (e) {
    await act(`/referentiel/recettes/${product}`, async () => { throw e; });
  }
  revalidatePath("/", "layout");
  await act(`/referentiel/recettes/${newId}`, async () => msg);
}

/** Retour vers une fiche recette (chemin interne uniquement). */
const recipeBack = (f: FormData) => { const b = str(f, "back"); return b && b.startsWith("/referentiel/recettes/") ? b.split("?")[0] : "/referentiel/recettes"; };

/** Remplace l'ingrédient d'une ou plusieurs lignes (quantité et unité conservées, conversion vérifiée). */
async function doSwaps(supabase: Awaited<ReturnType<typeof getCtx>>["supabase"], pairs: { itemId: string; toId: string }[]) {
  const { data: items } = await supabase.from("recipe_items").select("id, unit, quantity, ingredient_id").in("id", pairs.map((p) => p.itemId));
  const { data: ings } = await supabase.from("ingredients").select("id, name, purchase_unit, unit_weight_g, density, family").in("id", [...new Set([...pairs.map((p) => p.toId), ...(items ?? []).map((i) => i.ingredient_id ?? "")])]);
  const ingById = new Map((ings ?? []).map((i) => [i.id, i]));
  const names: string[] = [];
  for (const p of pairs) {
    const it = (items ?? []).find((i) => i.id === p.itemId);
    const to = ingById.get(p.toId), from = it?.ingredient_id ? ingById.get(it.ingredient_id) : undefined;
    if (!it || !to || !from) throw new UserError("Ligne ou ingrédient introuvable");
    if (from.purchase_unit !== to.purchase_unit) throw new UserError(`« ${to.name} » : unité d'achat différente de « ${from.name} »`);
    const conv = convertToEngineQuantity(Number(it.quantity), it.unit as never, to);
    if (conv.value == null) throw new UserError(`« ${to.name} » : quantité non convertible (${conv.reason})`);
    check(await supabase.from("recipe_items").update({ ingredient_id: to.id }).eq("id", it.id), "Remplacement");
    names.push(`${from.name} → ${to.name}`);
  }
  return names;
}

export async function swapIngredient(f: FormData) {
  await act(recipeBack(f), async () => {
    const { supabase } = await getCtx();
    const names = await doSwaps(supabase, [{ itemId: reqStr(f, "item_id"), toId: reqStr(f, "to_id", "Ingrédient") }]);
    revalidatePath("/", "layout");
    return `Remplacé : ${names.join(" · ")} — coûts, part matière, part bio et allergènes recalculés`;
  });
}

/** Version économique : applique les remplacements cochés (valeurs « itemId:ingredientId »). */
export async function applySwaps(f: FormData) {
  await act(recipeBack(f), async () => {
    const { supabase } = await getCtx();
    const pairs = list(f, "swap").flatMap((v) => { const [ids, toId] = v.split(":"); return (ids ?? "").split(",").map((itemId) => ({ itemId, toId })); }).filter((p) => p.itemId && p.toId);
    if (!pairs.length) throw new UserError("Aucun remplacement coché");
    const names = await doSwaps(supabase, pairs);
    revalidatePath("/", "layout");
    return `${names.length} remplacement(s) appliqué(s) : ${names.join(" · ")}`;
  });
}

/** Ajout rapide d'un ingrédient dans une famille (depuis le menu « Remplacer »), avec remplacement immédiat optionnel. */
export async function createIngredientAlt(f: FormData) {
  await act(recipeBack(f), async () => {
    const { supabase, active } = await getCtx();
    const fromId = reqStr(f, "from_id");
    const { data: from } = await supabase.from("ingredients").select("*").eq("id", fromId).single();
    if (!from) throw new UserError("Ingrédient d'origine introuvable");
    const cost = reqNum(f, "unit_cost_ht", "Prix HT");
    if (cost < 0) throw new UserError("Prix ≥ 0");
    const name = reqStr(f, "name", "Nom");
    const created = check(await supabase.from("ingredients").insert({
      name, kind: from.kind, purchase_unit: from.purchase_unit, unit_cost_ht: cost, loss_pct: from.loss_pct, allergens: from.allergens,
      is_organic: bool(f, "is_organic"), is_local: false, supplier: str(f, "supplier"), min_stock: 0, family: from.family,
      unit_weight_g: from.unit_weight_g, density: from.density, updated_by: active.id,
    }).select("id").single(), "Création");
    let msg = `« ${name} » ajouté (famille ${from.family ? FAMILY_LABEL[from.family] ?? from.family : "—"}, allergènes repris de « ${from.name} » : à vérifier)`;
    const itemId = str(f, "item_id");
    if (itemId && f.get("and_swap") === "1") { await doSwaps(supabase, [{ itemId, toId: created!.id }]); msg += " et mis à la place"; }
    revalidatePath("/", "layout");
    return msg;
  });
}
