import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { eur, pct, label, dateTime, shiftDays } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, F, Options, Empty, Badge, Allergens, AllergenPicker, inputCls, btnCls, btnGhost, btnDanger, th, td, tdNum, type SP } from "@/components/ui/kit";
import { workshopProfit } from "@/lib/engine";
import { WorkshopForm } from "./workshop-form";
import { createSession, addBooking, updateBooking, setSessionStatus, sessionDocument } from "../actions";
import { SalesTabs } from "../tabs";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const from = shiftDays(-7).toISOString();
  const [cat, wR, sR, eR, oR] = await Promise.all([
    loadCatalog(supabase),
    supabase.from("workshops").select("*").order("audience_type").order("name"),
    supabase.from("workshop_sessions").select("*, workshop_bookings(*)").gte("starts_at", from).order("starts_at"),
    supabase.from("equipments").select("id,name,type,workstations,status").in("type", ["FOUR", "POSTE_ATELIER", "FROID", "PETRIN", "AUTRE"]),
    supabase.from("orders").select("id,number,doc_type,session_id,total_ttc,status").not("session_id", "is", null),
  ]);
  const workshops = wR.data ?? [], sessions = sR.data ?? [], eqs = eR.data ?? [];
  const wById = new Map(workshops.map((w) => [w.id, w]));
  const eqName = new Map(eqs.map((e) => [e.id, e.name]));
  const kits = cat.recipes.filter((r) => r.kind === "KIT_ATELIER");
  const upcoming = sessions.filter((s) => s.status !== "ANNULEE");
  const fill = (aud: string) => {
    const ss = upcoming.filter((s) => wById.get(s.workshop_id)?.audience_type === aud);
    const cap = ss.reduce((a, s) => a + s.capacity, 0), seats = ss.reduce((a, s) => a + s.workshop_bookings.reduce((x, b) => x + b.seats, 0), 0);
    return cap ? seats / cap : null;
  };
  return (
    <>
      <PageHeader title="Ateliers pédagogiques" subtitle="B2C (grand public, anniversaires) et B2G (écoles, collectivités) — jauge plafonnée, allergènes bloquants, TVA 20 %." />
      <SalesTabs current="/ventes/ateliers" />
      <Flash sp={sp} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Séances à venir" value={upcoming.filter((s) => new Date(s.starts_at) > new Date()).length} />
        <Kpi label="Remplissage B2C" value={pct(fill("B2C"), 0)} />
        <Kpi label="Remplissage B2G" value={pct(fill("B2G"), 0)} />
        <Kpi label="Fiches ateliers" value={workshops.length} />
      </div>

      <Card title="Séances" className="mb-4">
        {sessions.length === 0 ? <Empty>Aucune séance.</Empty> : (
          <div className="space-y-3">
            {sessions.map((s) => {
              const w = wById.get(s.workshop_id);
              const kit = w?.kit_recipe_id ? cat.byId.get(w.kit_recipe_id) : null;
              const seats = s.workshop_bookings.reduce((a, b) => a + b.seats, 0);
              const docs = (oR.data ?? []).filter((o) => o.session_id === s.id);
              // Forfait : toujours calculé à l'effectif max de la fiche ; par personne : sur les inscrits.
              const pr = w ? workshopProfit(w, kit ?? null, w.pricing === "FORFAIT" ? w.max_participants : seats) : null;
              return (
                <details key={s.id} className={`rounded-lg border border-bord ${s.status === "ANNULEE" ? "opacity-50" : ""}`}>
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 p-3">
                    <Badge tone={w?.audience_type === "B2G" ? "brun" : "green"}>{w?.audience_type}</Badge>
                    <span className="font-medium">{w?.name}</span>
                    <span className="text-sm">{dateTime(s.starts_at)}</span>
                    {s.client_name && <span className="text-sm text-brun-clair">· {s.client_name} {s.group_label}</span>}
                    <Badge tone={seats >= s.capacity ? "red" : "gray"}>{seats}/{s.capacity} places</Badge>
                    <Badge>{label(s.status)}</Badge>
                    {pr && <span className="ml-auto text-xs text-brun-clair">CA {eur(pr.revenue)} HT · coût complet {eur(pr.fullCost)} · résultat <b className={pr.net < 0 ? "text-red-700" : ""}>{eur(pr.net)}</b>{w?.pricing === "FORFAIT" ? ` (base ${w.max_participants})` : ""}</span>}
                  </summary>
                  <div className="border-t border-bord p-3">
                    <p className="mb-2 text-xs">Kit : {kit ? <>{kit.name} · allergènes : <Allergens list={kit.allergens} /></> : "aucun"} · 🔒 {s.locked_equipment_ids.map((id) => eqName.get(id)).filter(Boolean).join(", ") || "—"}</p>
                    <table className="mb-3 w-full"><thead><tr><th className={th}>Participant</th><th className={th + " text-right"}>Places</th><th className={th}>Allergies</th><th className={th + " text-right"}>Montant TTC</th><th className={th}>Paiement</th><th className={th}></th></tr></thead>
                      <tbody>{s.workshop_bookings.map((b) => (
                        <tr key={b.id}><td className={td}>{b.participant_name}<div className="text-xs text-brun-clair">{b.contact} {b.public_order_ref ? `· BC ${b.public_order_ref}` : ""}</div></td><td className={tdNum}>{b.seats}</td><td className={td}><Allergens list={b.allergens} /></td><td className={tdNum}>{eur(b.amount_ttc)}{b.deposit_ttc ? <div className="text-xs">acompte {eur(b.deposit_ttc)}</div> : null}</td>
                          <td className={td}><form action={updateBooking} className="flex gap-1"><input type="hidden" name="id" value={b.id} /><select name="payment_status" defaultValue={b.payment_status} className={inputCls + " w-32 text-xs"}><Options items={["A_PAYER", "ACOMPTE", "PAYE", "A_FACTURER", "FACTURE"].map((x) => [x, label(x)])} /></select><input name="deposit_ttc" defaultValue={b.deposit_ttc} className={inputCls + " w-16 text-xs"} /><button className="text-xs underline">OK</button></form></td>
                          <td className={td}><form action={updateBooking}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="delete" value="1" /><button className={btnDanger}>×</button></form></td></tr>
                      ))}</tbody>
                    </table>
                    <form action={addBooking} className="grid gap-2 rounded-md bg-creme p-2 sm:grid-cols-6">
                      <input type="hidden" name="session_id" value={s.id} />
                      <F label="Participant / groupe" className="sm:col-span-2"><input name="participant_name" required className={inputCls} /></F>
                      <F label="Contact"><input name="contact" className={inputCls} /></F>
                      <F label="Places"><input name="seats" defaultValue="1" inputMode="numeric" className={inputCls} /></F>
                      <F label="Montant TTC (auto si vide)"><input name="amount_ttc" inputMode="decimal" className={inputCls} /></F>
                      <F label="N° BC / mandat (B2G)"><input name="public_order_ref" className={inputCls} /></F>
                      <div className="sm:col-span-6"><div className="text-xs font-medium text-red-800">Allergies déclarées (blocage automatique si présentes dans le kit)</div><AllergenPicker /></div>
                      <div className="sm:col-span-6"><button className={btnCls}>Inscrire</button></div>
                    </form>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(["CONFIRMEE", "REALISEE", "ANNULEE"] as const).filter((x) => x !== s.status).map((x) => <form key={x} action={setSessionStatus}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="status" value={x} /><button className={btnGhost + " text-xs"}>{x === "REALISEE" ? "Réalisée (déstocker kits)" : label(x)}</button></form>)}
                      {(["DEVIS", "FACTURE"] as const).map((d) => <form key={d} action={sessionDocument}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="doc_type" value={d} /><button className={btnGhost + " text-xs"}>Générer {d === "DEVIS" ? "devis" : "facture"}{w?.audience_type === "B2G" ? " (mandat)" : ""}</button></form>)}
                      {docs.map((d) => <Link key={d.id} href={`/ventes/revendeurs/doc/${d.id}`} className="self-center text-xs text-brun underline">{d.number} ({eur(d.total_ttc)})</Link>)}
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Planifier une séance">
          <form action={createSession} className="grid grid-cols-2 gap-2">
            <F label="Atelier" className="col-span-2"><select name="workshop_id" required className={inputCls}><Options empty="—" items={workshops.map((w) => [w.id, `${w.name} (${w.audience_type})`])} /></select></F>
            <F label="Date"><input type="date" name="date" required className={inputCls} /></F>
            <F label="Heure"><input type="time" name="time" required defaultValue="14:00" className={inputCls} /></F>
            <F label="École / client"><input name="client_name" className={inputCls} /></F>
            <F label="Classe / groupe / cycle"><input name="group_label" className={inputCls} /></F>
            <button className={btnCls + " col-span-2"}>Planifier (verrouille four et postes)</button>
          </form>
        </Card>
        <Card title="Fiches ateliers">
          {workshops.length === 0 ? <Empty>Aucune fiche.</Empty> : (
            <ul className="space-y-1 text-sm">{workshops.map((w) => <li key={w.id}><details><summary className="cursor-pointer"><Badge tone={w.audience_type === "B2G" ? "brun" : "green"}>{w.audience_type}</Badge> {w.name} · {eur(w.price_ht)} HT {w.pricing === "PAR_PERSONNE" ? "/ pers." : "/ groupe"} · max {w.max_participants}{(() => { const r = workshopProfit(w, w.kit_recipe_id ? cat.byId.get(w.kit_recipe_id) ?? null : null); return <> · résultat <b className={r.net < 0 ? "text-red-700" : ""}>{eur(r.net)}</b>{r.missing.length ? " ⚠" : ""}</>; })()} <Link href={`/ventes/ateliers/${w.id}`} className="text-brun underline">Rentabilité →</Link></summary><div className="mt-2 rounded-md bg-creme p-2"><WorkshopForm w={w} kits={kits} eqs={eqs} /></div></details></li>)}</ul>
          )}
        </Card>
      </div>
      <Card title="Nouvelle fiche atelier" className="mt-4"><WorkshopForm kits={kits} eqs={eqs} /></Card>
    </>
  );
}
