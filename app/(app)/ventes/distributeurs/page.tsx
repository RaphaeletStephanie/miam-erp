import { getCtx } from "@/lib/session";
import { loadCatalog, loadStock } from "@/lib/data/catalog";
import { fillRate, restockNeed } from "@/lib/engine";
import { eur, pct, label, dateTime } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, F, Options, Empty, Badge, inputCls, btnCls, th, td, tdNum, type SP } from "@/components/ui/kit";
import { vendingReading } from "../actions";
import { transfer } from "../../stocks/actions";
import { SalesTabs } from "../tabs";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const d30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const [cat, stock, eR, oR] = await Promise.all([
    loadCatalog(supabase), loadStock(supabase),
    supabase.from("equipments").select("*, sales_points(name,address)").in("type", ["DISTRIBUTEUR", "CASIER"]).order("name"),
    supabase.from("orders").select("number,sales_point_id,total_ht,total_cogs,issued_at,channel").eq("channel", "DISTRIBUTEUR").neq("status", "ANNULE").gte("issued_at", d30).order("issued_at", { ascending: false }),
  ]);
  const machines = eR.data ?? [];
  const orders = oR.data ?? [];
  const vending = cat.recipes.filter((r) => r.is_active && r.price_vending_ttc != null);
  const reassort = stock.sum((r) => r.zone === "REASSORT_DISTRIBUTEURS" && r.recipe_id != null);
  const rows = machines.map((m) => {
    const st = stock.rows.filter((r) => r.sales_point_id === m.sales_point_id && r.recipe_id);
    const qty = st.reduce((a, b) => a + b.quantity, 0);
    const os = orders.filter((o) => o.sales_point_id === m.sales_point_id);
    const ca = os.reduce((a, b) => a + b.total_ht, 0), cogs = os.reduce((a, b) => a + b.total_cogs, 0);
    const monthlyCost = m.financing === "LEASING" ? m.monthly_payment_ht : m.amortization_months ? m.capex_ht / m.amortization_months : 0;
    return { m, st, qty, fill: fillRate(qty, m.slots_capacity), need: restockNeed(qty, m.slots_capacity), ca, cogs, net: ca - cogs - monthlyCost, monthlyCost };
  });
  const zoneFor = (t: string) => (t === "CASIER" ? "CASIER_AUTONOME" : "DISTRIBUTEUR_AUTO");
  return (
    <>
      <PageHeader title="Distributeurs & casiers" subtitle="Ventes 24/7 : relevés, taux de remplissage, réassort, rentabilité par machine (30 jours)." />
      <SalesTabs current="/ventes/distributeurs" />
      <Flash sp={sp} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Machines" value={machines.length} hint={`${machines.filter((m) => m.status === "ACTIF").length} actives`} />
        <Kpi label="CA HT 30 j" value={eur(rows.reduce((a, b) => a + b.ca, 0))} />
        <Kpi label="Spires à réassortir" value={rows.reduce((a, b) => a + b.need, 0)} />
        <Kpi label="Stock prêt (réassort)" value={[...reassort.values()].reduce((a, b) => a + b, 0)} />
      </div>
      {machines.length === 0 ? <Empty>Ajoutez distributeurs / casiers dans Équipements (type Distributeur automatique ou Casiers autonomes).</Empty> : (
        <Card title="Parc & liste de réassort" className="mb-4">
          <div className="overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>Machine</th><th className={th}>Contenu</th><th className={th + " text-right"}>Remplissage</th><th className={th + " text-right"}>À réassortir</th><th className={th + " text-right"}>CA HT 30 j</th><th className={th + " text-right"}>Coût / mois</th><th className={th + " text-right"}>Marge nette</th><th className={th}>Réassort</th></tr></thead>
            <tbody>{rows.map(({ m, st, fill, need, ca, net, monthlyCost }) => (
              <tr key={m.id}>
                <td className={td}><div className="font-medium">{m.name}</div><div className="text-xs text-brun-clair">{label(m.type)} · {(m.sales_points as { address: string | null } | null)?.address ?? ""} · <Badge tone={m.status === "ACTIF" ? "green" : "gray"}>{label(m.status)}</Badge></div></td>
                <td className={td + " text-xs"}>{st.length ? st.map((s) => `${cat.byId.get(s.recipe_id!)?.name} ${s.quantity}`).join(" · ") : "vide"}</td>
                <td className={tdNum}>{fill == null ? "spires ?" : <Badge tone={fill < 0.3 ? "red" : fill < 0.6 ? "amber" : "green"}>{pct(fill, 0)}</Badge>}</td>
                <td className={tdNum + " font-semibold"}>{need}</td>
                <td className={tdNum}>{eur(ca)}</td>
                <td className={tdNum}>{eur(monthlyCost)}</td>
                <td className={tdNum + (net < 0 ? " text-red-700" : " text-green-700")}>{eur(net)}</td>
                <td className={td}>
                  <form action={transfer} className="flex gap-1">
                    <input type="hidden" name="back" value="/ventes/distributeurs" /><input type="hidden" name="from" value="REASSORT_DISTRIBUTEURS" /><input type="hidden" name="to" value={zoneFor(m.type)} /><input type="hidden" name="to_sales_point_id" value={m.sales_point_id ?? ""} />
                    <select name="recipe_id" className={inputCls + " w-32 text-xs"}>{vending.map((v) => <option key={v.id} value={v.id}>{v.name} ({reassort.get(v.id) ?? 0})</option>)}</select>
                    <input name="qty" defaultValue={need || ""} className={inputCls + " w-14 text-xs"} />
                    <button className="text-xs text-brun underline">Charger</button>
                  </form>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        </Card>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Relevé de ventes (saisie ou import CSV / télémétrie)">
          <form action={vendingReading} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <F label="Machine"><select name="sales_point_id" required className={inputCls}><Options empty="—" items={machines.filter((m) => m.sales_point_id).map((m) => [m.sales_point_id!, m.name])} /></select></F>
              <F label="Date"><input type="date" name="date" className={inputCls} /></F>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{vending.map((v) => <F key={v.id} label={`${v.name} (${eur(v.price_vending_ttc)})`}><input name={`q_${v.id}`} inputMode="numeric" className={inputCls} /></F>)}</div>
            <F label="Ou coller un CSV : produit;quantité (une ligne par produit)"><textarea name="csv" rows={3} className={inputCls + " font-mono text-xs"} placeholder={"Cookie chocolat;12\nCookie noisette;7"} /></F>
            <button className={btnCls}>Enregistrer le relevé</button>
          </form>
        </Card>
        <Card title="Derniers relevés">
          {orders.length === 0 ? <Empty>Aucun relevé sur 30 jours.</Empty> : <table className="w-full"><tbody>{orders.slice(0, 15).map((o) => <tr key={o.number}><td className={td}>{o.number}</td><td className={td}>{dateTime(o.issued_at)}</td><td className={td}>{machines.find((m) => m.sales_point_id === o.sales_point_id)?.name}</td><td className={tdNum}>{eur(o.total_ht)} HT</td></tr>)}</tbody></table>}
        </Card>
      </div>
    </>
  );
}
