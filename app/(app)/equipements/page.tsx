import { getCtx } from "@/lib/session";
import type { Tables } from "@/types/database";
import { dailyCookieCapacity, normalizeSettings } from "@/lib/engine";
import { eur, label, date, nb } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, F, Options, Badge, Empty, inputCls, btnCls, btnGhost, btnDanger, th, td, tdNum, type SP } from "@/components/ui/kit";
import { saveEquipment, maintenanceDone, deleteEquipment } from "./actions";

type Eq = Tables<"equipments">;
const TYPES: [string, string][] = [["FOUR", "Four"], ["PETRIN", "Pétrin"], ["FROID", "Froid (chambre, armoire)"], ["POSTE_ATELIER", "Postes atelier"], ["DISTRIBUTEUR", "Distributeur automatique"], ["CASIER", "Casiers autonomes"], ["AUTRE", "Autre"]];

function EqForm({ e, points }: { e?: Eq; points: Tables<"sales_points">[] }) {
  return (
    <form action={saveEquipment} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      {e && <input type="hidden" name="id" value={e.id} />}
      <F label="Nom" className="lg:col-span-2"><input name="name" required defaultValue={e?.name} className={inputCls} /></F>
      <F label="Type"><select name="type" defaultValue={e?.type ?? "FOUR"} className={inputCls}><Options items={TYPES} /></select></F>
      <F label="Statut"><select name="status" defaultValue={e?.status ?? "PROJET"} className={inputCls}><Options items={[["PROJET", "Projet"], ["ACTIF", "Actif"], ["MAINTENANCE", "Maintenance"]]} /></select></F>
      <F label="Mise en service"><input type="date" name="commissioning_date" defaultValue={e?.commissioning_date ?? ""} className={inputCls} /></F>
      <F label="Emplacement (distrib./casier)"><select name="sales_point_id" defaultValue={e?.sales_point_id ?? ""} className={inputCls}><Options empty="— nouveau —" items={points.filter((p) => p.type === "DISTRIBUTEUR" || p.type === "CASIER").map((p) => [p.id, p.name])} /></select></F>
      <F label="Adresse (si nouvel emplacement)" className="lg:col-span-2"><input name="location" className={inputCls} /></F>
      <F label="Valeur achat HT"><input name="capex_ht" inputMode="decimal" defaultValue={e?.capex_ht ?? 0} className={inputCls} /></F>
      <F label="Financement"><select name="financing" defaultValue={e?.financing ?? "AUTOFINANCEMENT"} className={inputCls}><Options items={[["AUTOFINANCEMENT", "Autofinancement"], ["EMPRUNT", "Emprunt"], ["LEASING", "Leasing"]]} /></select></F>
      <F label="Loyer / mensualité HT"><input name="monthly_payment_ht" inputMode="decimal" defaultValue={e?.monthly_payment_ht ?? 0} className={inputCls} /></F>
      <F label="Amortissement / durée (mois)"><input name="amortization_months" inputMode="numeric" defaultValue={e?.amortization_months ?? ""} className={inputCls} /></F>
      <F label="Capacité pétrin (kg)"><input name="capacity_kg" inputMode="decimal" defaultValue={e?.capacity_kg ?? ""} className={inputCls} /></F>
      <F label="Plaques / four"><input name="trays_per_oven" inputMode="numeric" defaultValue={e?.trays_per_oven ?? ""} className={inputCls} /></F>
      <F label="Cookies / plaque"><input name="cookies_per_tray" inputMode="numeric" defaultValue={e?.cookies_per_tray ?? ""} className={inputCls} /></F>
      <F label="Durée cycle (min)"><input name="cycle_minutes" inputMode="numeric" defaultValue={e?.cycle_minutes ?? ""} className={inputCls} /></F>
      <F label="Bacs froid"><input name="cold_bins" inputMode="numeric" defaultValue={e?.cold_bins ?? ""} className={inputCls} /></F>
      <F label="Postes"><input name="workstations" inputMode="numeric" defaultValue={e?.workstations ?? ""} className={inputCls} /></F>
      <F label="Spires / casiers"><input name="slots_capacity" inputMode="numeric" defaultValue={e?.slots_capacity ?? ""} className={inputCls} /></F>
      <F label="Maintenance PMS (jours)"><input name="maintenance_every_days" inputMode="numeric" defaultValue={e?.maintenance_every_days ?? ""} className={inputCls} /></F>
      <F label="Dernière maintenance"><input type="date" name="last_maintenance_at" defaultValue={e?.last_maintenance_at ?? ""} className={inputCls} /></F>
      <F label="Notes" className="lg:col-span-3"><input name="notes" defaultValue={e?.notes ?? ""} className={inputCls} /></F>
      <div className="lg:col-span-6"><button className={btnCls}>{e ? "Enregistrer" : "Ajouter"}</button></div>
    </form>
  );
}

function maintenanceDue(e: Eq) {
  if (!e.maintenance_every_days) return null;
  if (!e.last_maintenance_at) return 0;
  const next = new Date(e.last_maintenance_at).getTime() + e.maintenance_every_days * 86400000;
  return Math.ceil((next - Date.now()) / 86400000);
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const [eqR, ptR, scR] = await Promise.all([
    supabase.from("equipments").select("*").order("type").order("name"),
    supabase.from("sales_points").select("*").order("name"),
    supabase.from("bp_scenarios").select("settings").eq("is_active", true).maybeSingle(),
  ]);
  const eqs = eqR.data ?? [], points = ptR.data ?? [];
  const settings = normalizeSettings(scR.data?.settings as never);
  const cap = dailyCookieCapacity(eqs, settings.production_minutes_per_day, settings.cookie_weight_g);
  const owned = eqs.filter((e) => e.financing !== "LEASING");
  const capex = owned.reduce((s, e) => s + e.capex_ht, 0);
  const leasing = eqs.filter((e) => e.financing === "LEASING").reduce((s, e) => s + e.monthly_payment_ht, 0);
  const amort = owned.reduce((s, e) => s + (e.amortization_months ? e.capex_ht / e.amortization_months : 0), 0);
  const ptName = new Map(points.map((p) => [p.id, p.name]));
  return (
    <>
      <PageHeader title="Équipements" subtitle="Le socle : labo, distributeurs automatiques, casiers — alimente la production et le Business Plan." />
      <Flash sp={sp} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Capex (hors leasing)" value={eur(capex, 0)} />
        <Kpi label="Leasing / mois HT" value={eur(leasing, 0)} />
        <Kpi label="Amortissements / mois" value={eur(amort, 0)} />
        <Kpi label="Capacité cookies / jour" value={cap.daily == null ? "à renseigner" : nb(cap.daily, 0)} hint={cap.bottleneck ? `Goulot : ${label(cap.bottleneck)} · ${settings.production_minutes_per_day} min/jour (BP)` : "Fours : plaques × cookies × cycle ; pétrins : kg"} tone={cap.daily == null ? "amber" : undefined} />
      </div>
      <Card title="Nouvel équipement" className="mb-4"><EqForm points={points} /></Card>
      <Card title={`Parc (${eqs.length})`}>
        {eqs.length === 0 ? <Empty>Aucun équipement.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className={th}>Équipement</th><th className={th}>Statut</th><th className={th}>Capacité</th><th className={th + " text-right"}>Capex / loyer</th><th className={th}>Financement</th><th className={th}>Maintenance PMS</th></tr></thead>
              <tbody>
                {eqs.map((e) => {
                  const due = maintenanceDue(e);
                  const capTxt = [e.capacity_kg && `${nb(e.capacity_kg)} kg`, e.trays_per_oven && `${e.trays_per_oven} plaques × ${e.cookies_per_tray ?? "?"} cookies`, e.cycle_minutes && `${e.cycle_minutes} min/cycle`, e.cold_bins && `${e.cold_bins} bacs`, e.workstations && `${e.workstations} postes`, e.slots_capacity && `${e.slots_capacity} spires/casiers`].filter(Boolean).join(" · ");
                  return (
                    <tr key={e.id}>
                      <td className={td}>
                        <details>
                          <summary className="cursor-pointer font-medium">{e.name}</summary>
                          <div className="mt-2 w-[min(90vw,1000px)] rounded-md border border-bord bg-creme p-3">
                            <EqForm e={e} points={points} />
                            <form action={deleteEquipment} className="mt-2"><input type="hidden" name="id" value={e.id} /><button className={btnDanger}>Supprimer</button></form>
                          </div>
                        </details>
                        <div className="text-xs text-brun-clair">{label(e.type)}{e.sales_point_id ? ` · ${ptName.get(e.sales_point_id)}` : ""}</div>
                      </td>
                      <td className={td}><Badge tone={e.status === "ACTIF" ? "green" : e.status === "MAINTENANCE" ? "red" : "gray"}>{label(e.status)}</Badge><div className="text-xs text-brun-clair">{date(e.commissioning_date)}</div></td>
                      <td className={td + " text-xs"}>{capTxt || <span className="text-amber-700">à renseigner</span>}</td>
                      <td className={tdNum}>{e.financing === "LEASING" ? `${eur(e.monthly_payment_ht)} /mois` : eur(e.capex_ht, 0)}{e.amortization_months ? <div className="text-xs text-brun-clair">{e.amortization_months} mois</div> : null}</td>
                      <td className={td}>{label(e.financing)}</td>
                      <td className={td}>
                        {due == null ? "—" : <Badge tone={due <= 0 ? "red" : due <= 7 ? "amber" : "green"}>{due <= 0 ? "À faire" : `J-${due}`}</Badge>}
                        {e.maintenance_every_days ? <form action={maintenanceDone} className="mt-1"><input type="hidden" name="id" value={e.id} /><button className={btnGhost + " py-0.5 text-xs"}>✓ Fait (signer)</button></form> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
