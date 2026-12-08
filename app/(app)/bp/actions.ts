"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/session";
import { act, check, str, reqStr, num, reqNum, int, UserError } from "@/lib/forms";
import type { Database } from "@/types/database";
type E = Database["public"]["Enums"];

const back = (id: string, f?: FormData) => {
  const sec = f ? str(f, "section") : null;
  return `/bp/hypotheses?s=${id}${sec ? `&section=${sec}` : ""}`;
};
const done = () => revalidatePath("/bp", "layout");

export async function saveScenario(f: FormData) {
  const id = reqStr(f, "id");
  await act(back(id, f), async () => {
    const { supabase } = await getCtx();
    const season = Array.from({ length: 12 }, (_, i) => num(f, `season_${i}`) ?? 1);
    const settings = {
      working_days: num(f, "working_days") ?? 22, seasonality: season, vat_period: str(f, "vat_period") ?? "MENSUEL",
      opening_cash: num(f, "opening_cash") ?? 0, purchase_vat: num(f, "purchase_vat") ?? 5.5, production_minutes_per_day: num(f, "production_minutes_per_day") ?? 360,
      cookie_weight_g: num(f, "cookie_weight_g") ?? 100, supplier_payment_days: num(f, "supplier_payment_days") ?? 30, initial_stock_ht: num(f, "initial_stock_ht") ?? 0,
      corporate_tax: f.get("corporate_tax") === "on",
    };
    const horizon = int(f, "horizon_months") ?? 36;
    if (horizon < 12 || horizon > 60) throw new UserError("Horizon : 12 à 60 mois");
    check(await supabase.from("bp_scenarios").update({ name: reqStr(f, "name"), notes: str(f, "notes"), kind: reqStr(f, "kind") as E["scenario_kind"], start_date: reqStr(f, "start_date"), horizon_months: horizon, settings }).eq("id", id), "Scénario");
    done();
    return "Hypothèses générales enregistrées";
  });
}

export async function duplicateScenario(f: FormData) {
  const id = reqStr(f, "id");
  let newId = "";
  try {
    const { supabase } = await getCtx();
    const { data: s } = await supabase.from("bp_scenarios").select("*").eq("id", id).single();
    if (!s) throw new UserError("Scénario introuvable");
    const copy = check(await supabase.from("bp_scenarios").insert({ name: str(f, "name") ?? `${s.name} (copie)`, kind: (str(f, "kind") ?? s.kind) as E["scenario_kind"], start_date: s.start_date, horizon_months: s.horizon_months, settings: s.settings, is_active: false }).select("id").single(), "Copie")!;
    const strip = <T extends { id: string; created_at: string; updated_at: string }>(rows: T[]) =>
      rows.map((row) => { const r: Partial<T> = { ...row }; delete r.id; delete r.created_at; delete r.updated_at; return { ...r, scenario_id: copy.id }; });
    const [a, x, l] = await Promise.all([supabase.from("bp_assumptions").select("*").eq("scenario_id", id), supabase.from("bp_expenses").select("*").eq("scenario_id", id), supabase.from("bp_loans").select("*").eq("scenario_id", id)]);
    if (a.data?.length) check(await supabase.from("bp_assumptions").insert(strip(a.data) as never), "Hypothèses");
    if (x.data?.length) check(await supabase.from("bp_expenses").insert(strip(x.data) as never), "Charges");
    if (l.data?.length) check(await supabase.from("bp_loans").insert(strip(l.data) as never), "Financements");
    newId = copy.id;
    done();
  } catch (e) {
    await act(back(id), async () => { throw e; });
  }
  await act(back(newId), async () => "Scénario dupliqué : ajustez ses hypothèses");
}

export async function activateScenario(f: FormData) {
  const id = reqStr(f, "id");
  await act(back(id), async () => {
    const { supabase } = await getCtx();
    check(await supabase.from("bp_scenarios").update({ is_active: false }).neq("id", id), "Bascule");
    check(await supabase.from("bp_scenarios").update({ is_active: true }).eq("id", id), "Bascule");
    done();
    return "Scénario de référence changé";
  });
}

export async function deleteScenario(f: FormData) {
  await act("/bp", async () => {
    const { supabase } = await getCtx();
    const { count } = await supabase.from("bp_scenarios").select("*", { count: "exact", head: true });
    if ((count ?? 0) <= 1) throw new UserError("Conservez au moins un scénario");
    check(await supabase.from("bp_scenarios").delete().eq("id", reqStr(f, "id")), "Suppression");
    done();
    return "Scénario supprimé";
  });
}

export async function saveAssumption(f: FormData) {
  const sid = reqStr(f, "scenario_id");
  await act(back(sid, f), async () => {
    const { supabase } = await getCtx();
    const id = str(f, "id");
    const override = str(f, "monthly_override");
    let mo: number[] | null = null;
    if (override) { mo = override.split(/[;\s]+/).filter(Boolean).map((v) => Number(v.replace(",", "."))); if (mo.some((v) => !isFinite(v))) throw new UserError("Volumes mensuels : nombres séparés par ;"); }
    const v = {
      scenario_id: sid, lever: reqStr(f, "lever") as E["bp_lever"], label: reqStr(f, "label", "Libellé"), recipe_id: str(f, "recipe_id"),
      start_month: int(f, "start_month") ?? 1, volume_start: reqNum(f, "volume_start", "Volume départ"), volume_target: reqNum(f, "volume_target", "Volume cible"),
      ramp_months: int(f, "ramp_months") ?? 12, monthly_factor: num(f, "monthly_factor") ?? 1, unit_price_ht: num(f, "unit_price_ht"), cogs_ratio: num(f, "cogs_pct") == null ? null : num(f, "cogs_pct")! / 100,
      units_per_sale: num(f, "units_per_sale") ?? 1, extra_cost_per_sale_ht: num(f, "extra_cost_per_sale_ht") ?? 0, vat_rate: num(f, "vat_rate") ?? 5.5, payment_delay_days: int(f, "payment_delay_days") ?? 0, monthly_override: mo, rationale: str(f, "rationale"),
    };
    if (id) check(await supabase.from("bp_assumptions").update(v).eq("id", id), "Hypothèse");
    else check(await supabase.from("bp_assumptions").insert(v), "Hypothèse");
    done();
    return `Levier « ${v.label} » enregistré`;
  });
}

/** Montants mensuels par année : champs year_0…year_4 (vides ignorés) ; null si aucun. */
function yearly(f: FormData) {
  const v = Array.from({ length: 5 }, (_, i) => num(f, `year_${i}`));
  let last = -1;
  v.forEach((x, i) => { if (x != null) last = i; });
  return last < 0 ? null : v.slice(0, last + 1);
}

export async function saveExpense(f: FormData) {
  const sid = reqStr(f, "scenario_id");
  await act(back(sid, f), async () => {
    const { supabase } = await getCtx();
    const id = str(f, "id");
    const v = { scenario_id: sid, category: reqStr(f, "category") as E["expense_category"], label: reqStr(f, "label", "Libellé"), monthly_amount_ht: reqNum(f, "monthly_amount_ht", "Montant"), vat_rate: num(f, "vat_rate") ?? 20, social_charges_pct: num(f, "social_charges_pct") ?? 0, start_month: int(f, "start_month") ?? 1, end_month: int(f, "end_month"), annual_growth_pct: num(f, "annual_growth_pct") ?? 0, rationale: str(f, "rationale"), yearly_amounts: yearly(f) };
    // Repère de la charge avant modification (libellé + nature), pour la retrouver dans les autres scénarios.
    let key = { label: v.label, category: v.category };
    if (id) {
      const { data: prev } = await supabase.from("bp_expenses").select("label, category").eq("id", id).single();
      if (prev) key = { label: prev.label, category: prev.category };
      check(await supabase.from("bp_expenses").update(v).eq("id", id), "Charge");
    } else check(await supabase.from("bp_expenses").insert(v), "Charge");
    if (f.get("all_scenarios") !== "on") { done(); return `Charge « ${v.label} » enregistrée`; }
    const { data: scs } = await supabase.from("bp_scenarios").select("id");
    let upd = 0, add = 0;
    for (const sc of (scs ?? []).filter((x) => x.id !== sid)) {
      const { data: rows } = await supabase.from("bp_expenses").select("id").eq("scenario_id", sc.id).eq("label", key.label).eq("category", key.category);
      const w = { ...v, scenario_id: sc.id };
      if (rows && rows.length) { check(await supabase.from("bp_expenses").update(w).in("id", rows.map((r) => r.id)), "Charge"); upd++; }
      else { check(await supabase.from("bp_expenses").insert(w), "Charge"); add++; }
    }
    done();
    return `Charge « ${v.label} » enregistrée dans tous les scénarios (${upd} mis à jour${add ? `, ${add} ajouté${add > 1 ? "s" : ""}` : ""})`;
  });
}

/** Saisie rapide dans le tableau : montant mensuel de chaque année (yearly_amounts), éventuellement dans tous les scénarios. */
export async function saveExpenseYears(f: FormData) {
  const sid = reqStr(f, "scenario_id");
  await act(back(sid, f), async () => {
    const { supabase } = await getCtx();
    const id = reqStr(f, "id");
    const ya = yearly(f);
    const row = check(await supabase.from("bp_expenses").select("label, category").eq("id", id).eq("scenario_id", sid).single(), "Charge");
    if (!row) throw new UserError("Charge introuvable");
    check(await supabase.from("bp_expenses").update({ yearly_amounts: ya }).eq("id", id), "Charge");
    if (f.get("all_scenarios") !== "on") { done(); return `Montants de « ${row.label} » enregistrés`; }
    const res = check(await supabase.from("bp_expenses").update({ yearly_amounts: ya }).eq("label", row.label).eq("category", row.category).neq("scenario_id", sid).select("id"), "Charge");
    done();
    return `Montants de « ${row.label} » enregistrés dans ce scénario et ${res?.length ?? 0} autre${(res?.length ?? 0) > 1 ? "s" : ""}`;
  });
}

export async function saveLoan(f: FormData) {
  const sid = reqStr(f, "scenario_id");
  await act(back(sid, f), async () => {
    const { supabase } = await getCtx();
    const id = str(f, "id");
    const v = { scenario_id: sid, kind: reqStr(f, "kind") as E["funding_kind"], label: reqStr(f, "label", "Libellé"), amount: reqNum(f, "amount", "Montant"), annual_rate_pct: num(f, "annual_rate_pct") ?? 0, duration_months: int(f, "duration_months") ?? 0, deferral_months: int(f, "deferral_months") ?? 0, start_month: int(f, "start_month") ?? 1 };
    if (id) check(await supabase.from("bp_loans").update(v).eq("id", id), "Financement");
    else check(await supabase.from("bp_loans").insert(v), "Financement");
    done();
    return `Financement « ${v.label} » enregistré`;
  });
}

const TABLES = { a: "bp_assumptions", x: "bp_expenses", l: "bp_loans" } as const;
export async function deleteRow(f: FormData) {
  const sid = reqStr(f, "scenario_id");
  await act(back(sid, f), async () => {
    const { supabase } = await getCtx();
    const t = TABLES[reqStr(f, "t") as keyof typeof TABLES];
    if (!t) throw new UserError("Table inconnue");
    const id = reqStr(f, "id");
    if (t === "bp_expenses" && str(f, "scope") === "all") {
      const { data: row } = await supabase.from("bp_expenses").select("label, category").eq("id", id).eq("scenario_id", sid).single();
      if (!row) throw new UserError("Charge introuvable");
      const res = await supabase.from("bp_expenses").delete().eq("label", row.label).eq("category", row.category).select("id");
      check(res, "Suppression");
      const gone = res.data;
      done();
      return `Charge « ${row.label} » supprimée de tous les scénarios (${gone?.length ?? 0} ligne${(gone?.length ?? 0) > 1 ? "s" : ""})`;
    }
    check(await supabase.from(t).delete().eq("id", id).eq("scenario_id", sid), "Suppression");
    done();
    return "Ligne supprimée";
  });
}
