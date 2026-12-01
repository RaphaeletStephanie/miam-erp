"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/session";
import { act, check, reqStr, reqNum, num, str, bool, UserError } from "@/lib/forms";
import { loadCatalog } from "@/lib/data/catalog";
import { inflationAlert } from "@/lib/engine";
import type { Database } from "@/types/database";
type Mv = Database["public"]["Tables"]["stock_movements"]["Insert"];
type Zone = Database["public"]["Enums"]["stock_zone"];

/** Réception flash : stock + HACCP (lot, DLC, T°) + mise à jour du prix (alerte inflation). */
export async function receive(f: FormData) {
  await act("/stocks", async () => {
    const { supabase, active } = await getCtx();
    const ingredient_id = reqStr(f, "ingredient_id", "Article");
    const qty = reqNum(f, "qty", "Quantité");
    const lot = str(f, "lot_number"), dlc = str(f, "expiry_date"), temp = num(f, "temperature_c");
    const compliant = !bool(f, "non_compliant");
    const price = num(f, "unit_cost_ht");
    const { data: ing } = await supabase.from("ingredients").select("*").eq("id", ingredient_id).single();
    if (!ing) throw new UserError("Article introuvable");
    check(await supabase.from("stock_movements").insert({ ingredient_id, zone: (str(f, "zone") ?? "RESERVE_SECHE") as Zone, quantity: qty, reason: "RECEPTION", lot_number: lot, expiry_date: dlc, unit_cost_ht: price ?? ing.unit_cost_ht, created_by: active.id }), "Réception");
    check(await supabase.from("haccp_logs").insert({ kind: "RECEPTION", ingredient_id, lot_number: lot, expiry_date: dlc, temperature_c: temp, is_compliant: compliant, created_by: active.id, notes: str(f, "notes") }), "HACCP");
    let msg = `Réception enregistrée : ${ing.name}`;
    if (price != null && price !== ing.unit_cost_ht) {
      check(await supabase.from("ingredients").update({ unit_cost_ht: price, updated_by: active.id }).eq("id", ingredient_id), "Prix");
      const inf = inflationAlert(ing.unit_cost_ht, price);
      msg += inf.alert ? ` — ⚠ ALERTE INFLATION +${((inf.change ?? 0) * 100).toFixed(1)} % : coûts et feux recalculés` : " — prix mis à jour";
    }
    revalidatePath("/", "layout");
    return msg + (compliant ? "" : " — NON CONFORME tracé");
  });
}

/** Transfert de produits finis entre zones (ex. réassort distributeur / casier). */
export async function transfer(f: FormData) {
  await act(str(f, "back") ?? "/stocks", async () => {
    const { supabase, active } = await getCtx();
    const recipe_id = reqStr(f, "recipe_id", "Produit");
    const qty = reqNum(f, "qty", "Quantité");
    if (qty <= 0) throw new UserError("Quantité > 0");
    const from = reqStr(f, "from") as Zone, to = reqStr(f, "to") as Zone;
    const to_sp = str(f, "to_sales_point_id"), from_sp = str(f, "from_sales_point_id");
    if ((to === "DISTRIBUTEUR_AUTO" || to === "CASIER_AUTONOME") && !to_sp) throw new UserError("Choisissez la machine / le casier de destination");
    const ref = `TR-${Date.now().toString(36)}`;
    const rows: Mv[] = [
      { recipe_id, zone: from, sales_point_id: from_sp, quantity: -qty, reason: "TRANSFERT", batch_ref: ref, created_by: active.id },
      { recipe_id, zone: to, sales_point_id: to_sp, quantity: qty, reason: "TRANSFERT", batch_ref: ref, created_by: active.id },
    ];
    check(await supabase.from("stock_movements").insert(rows), "Transfert");
    revalidatePath("/", "layout");
    return `Transfert de ${qty} effectué`;
  });
}

/** Inventaire : ajustement au stock compté. */
export async function inventory(f: FormData) {
  await act("/stocks", async () => {
    const { supabase, active } = await getCtx();
    const ref = reqStr(f, "item", "Article");
    const [type, id] = ref.split(":");
    const zone = reqStr(f, "zone") as Zone;
    const counted = reqNum(f, "counted", "Quantité comptée");
    const sp = str(f, "sales_point_id");
    let q = supabase.from("stock_levels").select("quantity").eq("zone", zone).eq(type === "I" ? "ingredient_id" : "recipe_id", id);
    q = sp ? q.eq("sales_point_id", sp) : q.is("sales_point_id", null);
    const { data } = await q;
    const current = (data ?? []).reduce((a, b) => a + Number(b.quantity), 0);
    const delta = counted - current;
    if (Math.abs(delta) < 1e-9) return "Stock déjà juste";
    check(await supabase.from("stock_movements").insert({ ingredient_id: type === "I" ? id : null, recipe_id: type === "R" ? id : null, zone, sales_point_id: sp, quantity: delta, reason: "INVENTAIRE", created_by: active.id }), "Inventaire");
    revalidatePath("/", "layout");
    return `Ajustement ${delta > 0 ? "+" : ""}${delta.toFixed(2)}`;
  });
}

export async function haccpLog(f: FormData) {
  await act("/stocks/haccp", async () => {
    const { supabase, active } = await getCtx();
    const kind = reqStr(f, "kind") as "TEMPERATURE" | "NETTOYAGE";
    const temp = num(f, "temperature_c"), max = num(f, "max_c");
    const compliant = kind === "TEMPERATURE" && temp != null && max != null ? temp <= max : !bool(f, "non_compliant");
    check(await supabase.from("haccp_logs").insert({ kind, equipment_id: str(f, "equipment_id"), temperature_c: temp, is_compliant: compliant, notes: str(f, "notes"), data: { zone: str(f, "zone"), max_c: max }, created_by: active.id }), "HACCP");
    revalidatePath("/stocks/haccp");
    return compliant ? "Relevé enregistré et signé" : "⚠ NON CONFORME enregistré : action corrective à noter";
  });
}

/** Clôture du soir : invendus vitrine / retours distributeurs + caisse. */
export async function closeDay(f: FormData) {
  await act("/stocks/cloture", async () => {
    const { supabase, active } = await getCtx();
    const cat = await loadCatalog(supabase);
    const rows: Mv[] = [];
    let waste = 0;
    for (const [k, v] of f.entries()) {
      const m = /^(RECYCLE|OFFERT|JETE)__(.+?)__(.+)$/.exec(k);
      if (!m || typeof v !== "string" || !v.trim()) continue;
      const q = Number(v.replace(",", "."));
      if (!(q > 0)) continue;
      const [, kind, recipeId, zoneSp] = m;
      const [zone, sp] = zoneSp.split("@");
      const cogs = cat.byId.get(recipeId)?.cogs ?? 0;
      if (kind !== "RECYCLE") waste += q * cogs;
      rows.push({ recipe_id: recipeId, zone: zone as Zone, sales_point_id: sp || null, quantity: -q, reason: (`INVENDU_${kind}`) as Mv["reason"], unit_cost_ht: cogs, created_by: active.id });
    }
    if (rows.length) check(await supabase.from("stock_movements").insert(rows), "Invendus");
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const { data: tickets } = await supabase.from("orders").select("total_ht,total_ttc,total_cogs,payment_method").eq("doc_type", "TICKET").neq("status", "ANNULE").gte("issued_at", start.toISOString());
    const t = tickets ?? [];
    const ca = t.reduce((a, b) => a + b.total_ht, 0), cogs = t.reduce((a, b) => a + b.total_cogs, 0);
    const cashExpected = t.filter((x) => x.payment_method === "ESPECES").reduce((a, b) => a + b.total_ttc, 0);
    const cashCounted = num(f, "cash_counted");
    check(await supabase.from("haccp_logs").insert({ kind: "CLOTURE_CAISSE", created_by: active.id, is_compliant: cashCounted == null || Math.abs(cashCounted - cashExpected) < 0.01, data: { ca_ht: ca, cogs, waste_cogs: waste, real_margin: ca - cogs - waste, cash_expected: cashExpected, cash_counted: cashCounted, card_ttc: t.filter((x) => x.payment_method === "CB").reduce((a, b) => a + b.total_ttc, 0), tickets: t.length }, notes: str(f, "notes") }), "Clôture");
    revalidatePath("/", "layout");
    return `Clôture enregistrée — marge brute réelle après casse : ${(ca - cogs - waste).toFixed(2)} € HT`;
  });
}
