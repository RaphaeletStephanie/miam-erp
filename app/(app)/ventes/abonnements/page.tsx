import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { finishedOf } from "@/lib/data/sales";
import { mrrHt, churnRate, recipeAllergens, ALLERGEN_LABEL } from "@/lib/engine";
import { eur, pct, label, date } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, F, Options, Empty, Badge, Allergens, AllergenPicker, inputCls, btnCls, btnGhost, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { saveSubscription, setSubscriptionStatus, prepareSubscriptions } from "../actions";
import { SalesTabs } from "../tabs";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const day = spGet(sp, "jour") ?? new Date().toISOString().slice(0, 10);
  const { supabase } = await getCtx();
  const [cat, sR, lR] = await Promise.all([
    loadCatalog(supabase),
    supabase.from("subscriptions").select("*").order("customer_name"),
    supabase.from("sales_points").select("id,name").eq("type", "CASIER").eq("is_active", true),
  ]);
  const subs = sR.data ?? [], lockers = lR.data ?? [];
  const formulas = cat.recipes.filter((r) => r.kind === "ABONNEMENT");
  const fName = new Map(formulas.map((f) => [f.id, f]));
  const lockerName = new Map(lockers.map((l) => [l.id, l.name]));
  const lite = subs.map((s) => ({ status: s.status, frequency: s.frequency, start_date: s.start_date, end_date: s.end_date, price_ttc: fName.get(s.formula_id)?.price_ttc ?? 0, vat_rate: fName.get(s.formula_id)?.vat_rate ?? 5.5 }));
  const now = new Date(), d30 = new Date(Date.now() - 30 * 86400000);
  const due = subs.filter((s) => s.status === "ACTIF" && s.next_delivery_date && s.next_delivery_date <= day);
  const prep = new Map<string, number>();
  for (const s of due) for (const x of finishedOf(cat.bom, s.formula_id, 1)) prep.set(x.recipeId, (prep.get(x.recipeId) ?? 0) + x.qty);
  return (
    <>
      <PageHeader title="Abonnements goûters" subtitle="6 formules · Click & Collect, casiers autonomes, livraison." />
      <SalesTabs current="/ventes/abonnements" />
      <Flash sp={sp} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Abonnés actifs" value={subs.filter((s) => s.status === "ACTIF").length} />
        <Kpi label="MRR HT" value={eur(mrrHt(lite))} hint="prix formule × remises / mois" />
        <Kpi label="Churn 30 j" value={pct(churnRate(lite, d30, now))} />
        <Kpi label="Box à préparer" value={due.length} hint={`échéance ≤ ${date(day)}`} />
      </div>

      <Card title="Par formule" className="mb-4">
        <div className="overflow-x-auto"><table className="w-full">
          <thead><tr><th className={th}>Formule</th><th className={th + " text-right"}>Prix TTC</th><th className={th + " text-right"}>Actifs</th><th className={th + " text-right"}>MRR HT</th><th className={th + " text-right"}>Marge / box</th><th className={th}>Feu</th></tr></thead>
          <tbody>{formulas.map((f) => {
            const fl = lite.filter((_, i) => subs[i].formula_id === f.id);
            const ab = f.feux.find((x) => x.channel === "ABONNEMENT");
            return <tr key={f.id}><td className={td}>{f.name}</td><td className={tdNum}>{eur(f.price_ttc)}</td><td className={tdNum}>{fl.filter((x) => x.status === "ACTIF").length}</td><td className={tdNum}>{eur(mrrHt(fl))}</td><td className={tdNum}>{ab && f.cogs != null ? eur(ab.priceHt - f.cogs) : "—"}</td><td className={td}>{ab ? <Badge tone={ab.feu === "VERT" ? "green" : ab.feu === "ORANGE" ? "amber" : "red"}>{pct(ab.ratio)}</Badge> : <span className="text-xs text-amber-700">composition à définir</span>}</td></tr>;
          })}</tbody>
        </table></div>
      </Card>

      <Card title="Bons de préparation" className="mb-4" actions={<form className="flex gap-1"><input type="date" name="jour" defaultValue={day} className={inputCls} /><button className={btnGhost}>Voir</button></form>}>
        {due.length === 0 ? <Empty>Aucune box à échéance.</Empty> : (
          <form action={prepareSubscriptions}>
            <input type="hidden" name="day" value={day} />
            <p className="mb-2 text-sm">À sortir de <strong>Préparation abonnements</strong> : {[...prep.entries()].map(([id, q]) => `${cat.byId.get(id)?.name} × ${q}`).join(" · ") || "composition des formules à définir"}</p>
            <table className="w-full"><thead><tr><th className={th}></th><th className={th}>Abonné</th><th className={th}>Formule</th><th className={th}>Remise</th><th className={th}>Casier / code</th><th className={th}>Allergies</th><th className={th}>Échéance</th></tr></thead>
              <tbody>{due.map((s) => {
                const f = fName.get(s.formula_id);
                const conflict = f ? recipeAllergens(cat.bom, f.id).filter((a) => s.allergens.includes(a)) : [];
                return <tr key={s.id} className={conflict.length ? "bg-red-50" : ""}><td className={td}><input type="checkbox" name="sub" value={s.id} defaultChecked={!conflict.length} /></td><td className={td}>{s.customer_name}</td><td className={td}>{f?.name}</td><td className={td}>{label(s.delivery_mode)}{s.delivery_address ? <div className="text-xs">{s.delivery_address}</div> : null}</td><td className={td}>{s.locker_sales_point_id ? `${lockerName.get(s.locker_sales_point_id)} · ${s.locker_code ?? "code généré"}` : "—"}</td><td className={td}>{conflict.length ? <span className="text-xs font-bold text-red-700">⚠ {conflict.map((a) => ALLERGEN_LABEL[a]).join(", ")} dans la formule</span> : <Allergens list={s.allergens} />}</td><td className={td}>{date(s.next_delivery_date)}</td></tr>;
              })}</tbody>
            </table>
            <button className={btnCls + " mt-3"}>Préparer, encaisser et planifier la suivante</button>
          </form>
        )}
      </Card>

      <Card title="Nouvel abonné" className="mb-4">
        <form action={saveSubscription} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <F label="Nom" className="lg:col-span-2"><input name="customer_name" required className={inputCls} /></F>
          <F label="E-mail"><input name="email" type="email" className={inputCls} /></F>
          <F label="Téléphone"><input name="phone" className={inputCls} /></F>
          <F label="Formule"><select name="formula_id" required className={inputCls}><Options items={formulas.map((f) => [f.id, `${f.name} (${eur(f.price_ttc)})`])} /></select></F>
          <F label="Fréquence"><select name="frequency" className={inputCls}><Options items={[["HEBDO", "Hebdomadaire"], ["MENSUEL", "Mensuel"]]} /></select></F>
          <F label="Mode de remise"><select name="delivery_mode" className={inputCls}><Options items={[["CLICK_COLLECT", "Click & Collect"], ["CASIER_AUTONOME", "Casier autonome"], ["LIVRAISON", "Livraison"]]} /></select></F>
          <F label="Casier"><select name="locker_sales_point_id" className={inputCls}><Options empty="—" items={lockers.map((l) => [l.id, l.name])} /></select></F>
          <F label="Adresse livraison" className="lg:col-span-2"><input name="delivery_address" className={inputCls} /></F>
          <F label="Début"><input type="date" name="start_date" defaultValue={day} className={inputCls} /></F>
          <F label="1re remise"><input type="date" name="next_delivery_date" className={inputCls} /></F>
          <div className="lg:col-span-6"><div className="mb-1 text-xs font-medium text-brun-clair">Allergies déclarées</div><AllergenPicker /></div>
          <div className="lg:col-span-6"><button className={btnCls}>Ajouter</button></div>
        </form>
      </Card>

      <Card title={`Abonnés (${subs.length})`}>
        {subs.length === 0 ? <Empty>Aucun abonné.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>Abonné</th><th className={th}>Formule</th><th className={th}>Fréquence</th><th className={th}>Remise</th><th className={th}>Prochaine</th><th className={th}>Statut</th><th className={th}></th></tr></thead>
            <tbody>{subs.map((s) => (
              <tr key={s.id}>
                <td className={td}>{s.customer_name}<div className="text-xs text-brun-clair">{[s.email, s.phone].filter(Boolean).join(" · ")}</div></td>
                <td className={td}>{fName.get(s.formula_id)?.name}</td>
                <td className={td}>{label(s.frequency)}</td>
                <td className={td}>{label(s.delivery_mode)}{s.locker_sales_point_id ? ` · ${lockerName.get(s.locker_sales_point_id)}` : ""}</td>
                <td className={td}>{date(s.next_delivery_date)}</td>
                <td className={td}><Badge tone={s.status === "ACTIF" ? "green" : s.status === "PAUSE" ? "amber" : "gray"}>{label(s.status)}</Badge></td>
                <td className={td}><div className="flex gap-1">{(["ACTIF", "PAUSE", "RESILIE"] as const).filter((x) => x !== s.status).map((x) => <form key={x} action={setSubscriptionStatus}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="status" value={x} /><button className="text-xs text-brun underline">{x === "ACTIF" ? "Réactiver" : x === "PAUSE" ? "Pause" : "Résilier"}</button></form>)}</div></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
