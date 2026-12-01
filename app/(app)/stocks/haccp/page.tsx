import { getCtx } from "@/lib/session";
import { label, dateTime, date, nb } from "@/lib/format";
import { PageHeader, Flash, Card, F, Options, Empty, Badge, inputCls, btnCls, th, td, type SP } from "@/components/ui/kit";
import { haccpLog } from "../actions";
import { StockTabs } from "../tabs";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase, profiles } = await getCtx();
  const [eqR, logR, ingR] = await Promise.all([
    supabase.from("equipments").select("id,name,type"),
    supabase.from("haccp_logs").select("*").neq("kind", "CLOTURE_CAISSE").order("created_at", { ascending: false }).limit(60),
    supabase.from("ingredients").select("id,name"),
  ]);
  const eqs = eqR.data ?? [];
  const who = new Map(profiles.map((p) => [p.id, p.display_name]));
  const eqName = new Map(eqs.map((e) => [e.id, e.name]));
  const ingName = new Map((ingR.data ?? []).map((i) => [i.id, i.name]));
  const cold = eqs.filter((e) => e.type === "FROID");
  return (
    <>
      <PageHeader title="HACCP allégé" subtitle="Saisie flash, horodatée et signée par le profil actif." />
      <StockTabs current="/stocks/haccp" />
      <Flash sp={sp} />
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Relevé de température froid">
          <form action={haccpLog} className="grid grid-cols-3 gap-2">
            <input type="hidden" name="kind" value="TEMPERATURE" />
            <F label="Équipement" className="col-span-3"><select name="equipment_id" required className={inputCls}><Options empty="—" items={cold.map((e) => [e.id, e.name])} /></select></F>
            <F label="T° relevée (°C)"><input name="temperature_c" required inputMode="decimal" className={inputCls} /></F>
            <F label="Seuil max (°C)"><input name="max_c" defaultValue="4" inputMode="decimal" className={inputCls} /></F>
            <div className="flex items-end"><button className={btnCls + " w-full"}>Signer</button></div>
            <F label="Action corrective (si écart)" className="col-span-3"><input name="notes" className={inputCls} /></F>
          </form>
        </Card>
        <Card title="Plan de nettoyage">
          <form action={haccpLog} className="grid grid-cols-2 gap-2">
            <input type="hidden" name="kind" value="NETTOYAGE" />
            <F label="Zone"><select name="zone" className={inputCls}><Options items={[["LABO", "Laboratoire"], ["BOUTIQUE", "Boutique / vitrine"], ["SALLE_ATELIER", "Salle atelier"], ["FROID", "Froid"], ["DISTRIBUTEUR", "Distributeur / casier"]]} /></select></F>
            <F label="Équipement"><select name="equipment_id" className={inputCls}><Options empty="—" items={eqs.map((e) => [e.id, e.name])} /></select></F>
            <F label="Commentaire" className="col-span-2"><input name="notes" className={inputCls} /></F>
            <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" name="non_compliant" /> Non conforme</label>
            <button className={btnCls}>✓ Nettoyé (signer)</button>
          </form>
        </Card>
      </div>
      <Card title="Registre">
        {(logR.data ?? []).length === 0 ? <Empty>Aucun relevé.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>Date</th><th className={th}>Type</th><th className={th}>Objet</th><th className={th}>Mesure / lot</th><th className={th}>Conformité</th><th className={th}>Signé par</th><th className={th}>Note</th></tr></thead>
            <tbody>{(logR.data ?? []).map((l) => (
              <tr key={l.id}>
                <td className={td + " whitespace-nowrap"}>{dateTime(l.created_at)}</td>
                <td className={td}>{label(l.kind)}</td>
                <td className={td}>{l.equipment_id ? eqName.get(l.equipment_id) : l.ingredient_id ? ingName.get(l.ingredient_id) : String((l.data as Record<string, unknown>)?.zone ?? "—")}</td>
                <td className={td + " text-xs"}>{l.temperature_c != null ? `${nb(l.temperature_c, 1)} °C ` : ""}{l.lot_number ? `lot ${l.lot_number} ` : ""}{l.expiry_date ? `DLC ${date(l.expiry_date)}` : ""}</td>
                <td className={td}><Badge tone={l.is_compliant ? "green" : "red"}>{l.is_compliant ? "Conforme" : "NON conforme"}</Badge></td>
                <td className={td}>{l.created_by ? who.get(l.created_by) : "—"}</td>
                <td className={td + " text-xs"}>{l.notes}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
