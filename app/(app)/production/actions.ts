"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/session";
import { act, check, reqStr, reqNum, num, str, UserError } from "@/lib/forms";
import { loadCatalog } from "@/lib/data/catalog";
import { explode, backflush, isIntermediate } from "@/lib/engine";
import type { Database } from "@/types/database";
type Mv = Database["public"]["Tables"]["stock_movements"]["Insert"];

const batchRef = (p: string) => `${p}-${new Date().toISOString().slice(2, 16).replace(/[-T:]/g, "")}`;

/**
 * Fabrication N1 (pâtons) ou N2 (préparations) terminée : + unités réussies en froid (frais) ou surgelé,
 * perte de fabrication tracée, − matières (réserve sèche, pertes incluses) et − sous-préparations N1 / N2 (froid).
 */
export async function doughDone(f: FormData) {
  const back = str(f, "back") ?? "/production";
  await act(back, async () => {
    const { supabase, active } = await getCtx();
    const recipeId = reqStr(f, "recipe_id");
    const qty = reqNum(f, "qty", "Quantité réussie");
    const lost = num(f, "lost") ?? 0;
    if (qty <= 0 || lost < 0) throw new UserError("Quantité réussie > 0, perte ≥ 0");
    const zone = (str(f, "zone") === "SURGELE" ? "SURGELE" : "FROID_CRU") as Mv["zone"];
    const cat = await loadCatalog(supabase);
    const r = cat.byId.get(recipeId);
    if (!r || !isIntermediate(r.kind)) throw new UserError("Choisissez une recette N1 ou N2");
    const made = qty + lost;
    const ex = explode(cat.bom, recipeId, made, ["PATON", "COMPOSANT"]);
    const ref = batchRef(r.kind === "PATON" ? "PAT" : "PREP");
    const rows: Mv[] = [{ recipe_id: recipeId, zone, quantity: made, reason: "PRODUCTION_ENTREE", batch_ref: ref, created_by: active.id, expiry_date: str(f, "expiry_date") }];
    if (lost > 0) rows.push({ recipe_id: recipeId, zone, quantity: -lost, reason: "PERTE_FABRICATION", batch_ref: ref, created_by: active.id, notes: `${lost} unité(s) perdue(s) en fabrication` });
    for (const [id, q] of ex.ingredients) rows.push({ ingredient_id: id, zone: "RESERVE_SECHE", quantity: -q, reason: "CONSOMMATION", batch_ref: ref, created_by: active.id, unit_cost_ht: cat.ingById.get(id)?.unit_cost_ht });
    for (const [id, q] of ex.recipes) rows.push({ recipe_id: id, zone: "FROID_CRU", quantity: -q, reason: "CONSOMMATION", batch_ref: ref, created_by: active.id });
    check(await supabase.from("stock_movements").insert(rows), "Enregistrement");
    revalidatePath("/", "layout");
    return `${qty} × « ${r.name} » en ${zone === "SURGELE" ? "surgelé" : "froid"}${lost ? ` (${lost} perdu(s))` : ""} — lot ${ref}`;
  });
}

/** Congélation (froid → surgelé) ou décongélation (surgelé → froid) d'une préparation N1 / N2. */
export async function freezeThaw(f: FormData) {
  const back = str(f, "back") ?? "/production";
  await act(back, async () => {
    const { supabase, active } = await getCtx();
    const recipe_id = reqStr(f, "recipe_id", "Préparation");
    const qty = reqNum(f, "qty", "Quantité");
    if (qty <= 0) throw new UserError("Quantité > 0");
    const freeze = str(f, "direction") !== "DECONGELER";
    const reason = (freeze ? "CONGELATION" : "DECONGELATION") as Mv["reason"];
    const [from, to] = (freeze ? ["FROID_CRU", "SURGELE"] : ["SURGELE", "FROID_CRU"]) as Mv["zone"][];
    const ref = `${freeze ? "CONG" : "DEC"}-${new Date().toISOString().slice(2, 16).replace(/[-T:]/g, "")}`;
    check(await supabase.from("stock_movements").insert([
      { recipe_id, zone: from, quantity: -qty, reason, batch_ref: ref, created_by: active.id },
      { recipe_id, zone: to, quantity: qty, reason, batch_ref: ref, created_by: active.id, expiry_date: str(f, "expiry_date") },
    ]), freeze ? "Congélation" : "Décongélation");
    revalidatePath("/", "layout");
    return `${qty} unité(s) ${freeze ? "congelée(s)" : "décongelée(s)"} — ${ref}`;
  });
}

/** Cuisson terminée (backflushing 1-clic). */
export async function bakeDone(f: FormData) {
  const back = str(f, "back") ?? "/production";
  await act(back, async () => {
    const { supabase, active } = await getCtx();
    const productId = reqStr(f, "recipe_id");
    const baked = reqNum(f, "baked", "Cookies enfournés");
    const failed = num(f, "failed") ?? 0;
    const dest: Record<string, number> = {};
    for (const z of ["PREPARATION_ABONNEMENTS", "REASSORT_DISTRIBUTEURS", "EXPEDITION_B2B"]) { const v = num(f, z); if (v) dest[z] = v; }
    const cat = await loadCatalog(supabase);
    const b = backflush(cat.bom, productId, baked, failed, dest);
    const ref = batchRef("CUI");
    const rows: Mv[] = [];
    const ratioGood = baked > 0 ? (baked - failed) / baked : 1;
    for (const d of b.consumeDough) {
      rows.push({ recipe_id: d.recipeId, zone: "FROID_CRU", quantity: -d.qty * ratioGood, reason: "CONSOMMATION", batch_ref: ref, created_by: active.id });
      if (failed > 0) rows.push({ recipe_id: d.recipeId, zone: "FROID_CRU", quantity: -d.qty * (1 - ratioGood), reason: "PERTE_CUISSON", batch_ref: ref, created_by: active.id, notes: `${failed} produit(s) raté(s)` });
    }
    for (const i of b.consumeIngredients) rows.push({ ingredient_id: i.ingredientId, zone: "RESERVE_SECHE", quantity: -i.qty, reason: "CONSOMMATION", batch_ref: ref, created_by: active.id });
    for (const p of b.produce) rows.push({ recipe_id: productId, zone: p.zone as Mv["zone"], quantity: p.qty, reason: "PRODUCTION_ENTREE", batch_ref: ref, created_by: active.id });
    check(await supabase.from("stock_movements").insert(rows.filter((r) => r.quantity !== 0)), "Backflushing");
    revalidatePath("/", "layout");
    return `Cuisson enregistrée (${baked - failed} réussis, ${failed} perte) — fournée ${ref}`;
  });
}
