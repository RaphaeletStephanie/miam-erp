"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/session";
import { act, check, str, reqStr, num, int } from "@/lib/forms";
import type { Database } from "@/types/database";
type E = Database["public"]["Enums"];

export async function saveEquipment(f: FormData) {
  const id = str(f, "id");
  await act("/equipements", async () => {
    const { supabase } = await getCtx();
    const type = reqStr(f, "type") as E["equipment_type"];
    const name = reqStr(f, "name", "Nom");
    let sales_point_id = str(f, "sales_point_id");
    if (!sales_point_id && (type === "DISTRIBUTEUR" || type === "CASIER")) {
      const sp = check(await supabase.from("sales_points").insert({ name: str(f, "location") ?? name, type, address: str(f, "location") }).select("id").single(), "Création de l'emplacement");
      sales_point_id = sp!.id;
    }
    const v = {
      name, type, sales_point_id,
      status: (str(f, "status") ?? "PROJET") as E["equipment_status"],
      capex_ht: num(f, "capex_ht") ?? 0,
      financing: (str(f, "financing") ?? "AUTOFINANCEMENT") as E["financing_mode"],
      monthly_payment_ht: num(f, "monthly_payment_ht") ?? 0,
      amortization_months: int(f, "amortization_months"),
      commissioning_date: str(f, "commissioning_date"),
      capacity_kg: num(f, "capacity_kg"), trays_per_oven: int(f, "trays_per_oven"), cookies_per_tray: int(f, "cookies_per_tray"),
      cycle_minutes: int(f, "cycle_minutes"), cold_bins: int(f, "cold_bins"), workstations: int(f, "workstations"), slots_capacity: int(f, "slots_capacity"),
      maintenance_every_days: int(f, "maintenance_every_days"), last_maintenance_at: str(f, "last_maintenance_at"), notes: str(f, "notes"),
    };
    if (id) check(await supabase.from("equipments").update(v).eq("id", id), "Mise à jour");
    else check(await supabase.from("equipments").insert(v), "Création");
    revalidatePath("/", "layout");
    return `« ${name} » enregistré`;
  });
}

export async function maintenanceDone(f: FormData) {
  await act("/equipements", async () => {
    const { supabase, active } = await getCtx();
    const id = reqStr(f, "id");
    check(await supabase.from("equipments").update({ last_maintenance_at: new Date().toISOString().slice(0, 10) }).eq("id", id), "Maintenance");
    check(await supabase.from("haccp_logs").insert({ kind: "NETTOYAGE", equipment_id: id, created_by: active.id, notes: "Maintenance / nettoyage PMS effectué" }), "Trace HACCP");
    revalidatePath("/", "layout");
    return "Maintenance / nettoyage enregistré et signé";
  });
}

export async function deleteEquipment(f: FormData) {
  await act("/equipements", async () => {
    const { supabase } = await getCtx();
    check(await supabase.from("equipments").delete().eq("id", reqStr(f, "id")), "Suppression");
    revalidatePath("/", "layout");
    return "Équipement supprimé";
  });
}
