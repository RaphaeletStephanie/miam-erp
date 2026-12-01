"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/session";
import { act, check, reqStr, reqNum, num, str, UserError } from "@/lib/forms";
import { loadCatalog } from "@/lib/data/catalog";
import { explode, backflush } from "@/lib/engine";
import type { Database } from "@/types/database";
type Mv = Database["public"]["Tables"]["stock_movements"]["Insert"];

const batchRef = (p: string) => `${p}-${new Date().toISOString().slice(2, 16).replace(/[-T:]/g, "")}`;

/** Pétrissage terminé : + pâtons en FROID_CRU, − ingrédients en réserve sèche (lot tracé). */
export async function doughDone(f: FormData) {
  const back = str(f, "back") ?? "/production";
  await act(back, async () => {
    const { supabase, active } = await getCtx();
    const recipeId = reqStr(f, "recipe_id");
    const qty = reqNum(f, "qty", "Nombre de pâtons");
    if (qty <= 0) throw new UserError("Quantité > 0");
    const cat = await loadCatalog(supabase);
    const ex = explode(cat.bom, recipeId, qty, ["PATON"]);
    const ref = batchRef("PAT");
    const rows: Mv[] = [{ recipe_id: recipeId, zone: "FROID_CRU", quantity: qty, reason: "PRODUCTION_ENTREE", batch_ref: ref, created_by: active.id, expiry_date: str(f, "expiry_date") }];
    for (const [id, q] of ex.ingredients) rows.push({ ingredient_id: id, zone: "RESERVE_SECHE", quantity: -q, reason: "CONSOMMATION", batch_ref: ref, created_by: active.id, unit_cost_ht: cat.ingById.get(id)?.unit_cost_ht });
    for (const [id, q] of ex.recipes) rows.push({ recipe_id: id, zone: "FROID_CRU", quantity: -q, reason: "CONSOMMATION", batch_ref: ref, created_by: active.id });
    check(await supabase.from("stock_movements").insert(rows), "Enregistrement");
    revalidatePath("/", "layout");
    return `${qty} pâton(s) « ${cat.byId.get(recipeId)?.name} » en froid — lot ${ref}`;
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
      if (failed > 0) rows.push({ recipe_id: d.recipeId, zone: "FROID_CRU", quantity: -d.qty * (1 - ratioGood), reason: "PERTE_CUISSON", batch_ref: ref, created_by: active.id, notes: `${failed} cookie(s) raté(s)` });
    }
    for (const i of b.consumeIngredients) rows.push({ ingredient_id: i.ingredientId, zone: "RESERVE_SECHE", quantity: -i.qty, reason: "CONSOMMATION", batch_ref: ref, created_by: active.id });
    for (const p of b.produce) rows.push({ recipe_id: productId, zone: p.zone as Mv["zone"], quantity: p.qty, reason: "PRODUCTION_ENTREE", batch_ref: ref, created_by: active.id });
    check(await supabase.from("stock_movements").insert(rows.filter((r) => r.quantity !== 0)), "Backflushing");
    revalidatePath("/", "layout");
    return `Cuisson enregistrée (${baked - failed} réussis, ${failed} perte) — fournée ${ref}`;
  });
}
