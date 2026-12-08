import { Options, F, inputCls, btnCls } from "@/components/ui/kit";
import { eur } from "@/lib/format";
import { saveWorkshop } from "../actions";
import type { Tables } from "@/types/database";

export function WorkshopForm({ w, kits, eqs, back }: { back?: string; w?: Tables<"workshops">; kits: { id: string; name: string; cogs: number | null }[]; eqs: { id: string; name: string; type: string; workstations: number | null }[] }) {
  return (
    <form action={saveWorkshop} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
      {w && <input type="hidden" name="id" value={w.id} />}
      {back && <input type="hidden" name="back" value={back} />}
      <F label="Nom" className="lg:col-span-2"><input name="name" required defaultValue={w?.name} className={inputCls} /></F>
      <F label="Segment"><select name="audience_type" defaultValue={w?.audience_type ?? "B2C"} className={inputCls}><Options items={[["B2C", "Classique B2C"], ["B2G", "Scolaire / collectivité B2G"]]} /></select></F>
      <F label="Tarification"><select name="pricing" defaultValue={w?.pricing ?? "PAR_PERSONNE"} className={inputCls}><Options items={[["PAR_PERSONNE", "Par personne"], ["FORFAIT", "Forfait groupe / classe"]]} /></select></F>
      <F label="Prix HT"><input name="price_ht" required defaultValue={w?.price_ht} inputMode="decimal" className={inputCls} /></F>
      <F label="Capacité max fiche"><input name="max_participants" required defaultValue={w?.max_participants ?? 10} inputMode="numeric" className={inputCls} /></F>
      <F label="Durée (min)"><input name="duration_minutes" defaultValue={w?.duration_minutes ?? 120} inputMode="numeric" className={inputCls} /></F>
      <F label="Four occupé (min)"><input name="oven_minutes" defaultValue={w?.oven_minutes ?? 0} inputMode="numeric" className={inputCls} /></F>
      <F label="Kit matière / participant (niveau 4)" className="lg:col-span-2"><select name="kit_recipe_id" defaultValue={w?.kit_recipe_id ?? ""} className={inputCls}><Options empty="—" items={kits.map((k) => [k.id, `${k.name} (${eur(k.cogs)})`])} /></select></F>
      <F label="Consommables / participant HT (toque…)"><input name="kit_extra_cost_ht" defaultValue={w?.kit_extra_cost_ht ?? 0} inputMode="decimal" className={inputCls} /></F>
      <F label="Préparation + rangement (min)"><input name="prep_minutes" defaultValue={w?.prep_minutes ?? 0} inputMode="numeric" className={inputCls} /></F>
      <F label="Animateurs"><input name="staff_count" defaultValue={w?.staff_count ?? 1} inputMode="numeric" className={inputCls} /></F>
      <F label="Coût horaire animateur HT (0 = non valorisé)"><input name="labor_rate_ht" defaultValue={w?.labor_rate_ht ?? 0} inputMode="decimal" className={inputCls} /></F>
      <F label="Énergie four HT / heure"><input name="oven_cost_per_hour_ht" defaultValue={w?.oven_cost_per_hour_ht ?? 0} inputMode="decimal" className={inputCls} /></F>
      <F label="Frais fixes / séance HT"><input name="session_cost_ht" defaultValue={w?.session_cost_ht ?? 0} inputMode="decimal" className={inputCls} /></F>
      <F label="Quote-part charges fixes / séance HT"><input name="overhead_per_session_ht" defaultValue={w?.overhead_per_session_ht ?? 0} inputMode="decimal" className={inputCls} /></F>
      <fieldset className="lg:col-span-6"><div className="text-xs font-medium text-brun-clair">Équipements bloqués pendant la séance</div><div className="mt-1 flex flex-wrap gap-3">{eqs.map((e) => <label key={e.id} className="flex items-center gap-1 text-xs"><input type="checkbox" name="required_equipment_ids" value={e.id} defaultChecked={w?.required_equipment_ids.includes(e.id)} />{e.name}{e.type === "POSTE_ATELIER" ? ` (${e.workstations ?? "?"} postes)` : ""}</label>)}</div></fieldset>
      <div className="lg:col-span-6"><button className={btnCls}>{w ? "Enregistrer" : "Créer la fiche"}</button></div>
    </form>
  );
}

