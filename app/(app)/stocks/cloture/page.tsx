import { getCtx } from "@/lib/session";
import { loadCatalog, loadStock } from "@/lib/data/catalog";
import { realGrossMargin } from "@/lib/engine";
import { eur, pct, nb, dateTime, label } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, F, Empty, inputCls, btnCls, th, td, tdNum, type SP } from "@/components/ui/kit";
import { closeDay } from "../actions";
import { StockTabs } from "../tabs";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase, profiles } = await getCtx();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const [cat, stock, tR, wR, cR, ptR] = await Promise.all([
    loadCatalog(supabase), loadStock(supabase),
    supabase.from("orders").select("total_ht,total_ttc,total_cogs,payment_method").eq("doc_type", "TICKET").neq("status", "ANNULE").gte("issued_at", start.toISOString()),
    supabase.from("stock_movements").select("quantity,unit_cost_ht,reason").in("reason", ["INVENDU_JETE", "INVENDU_OFFERT"]).gte("created_at", start.toISOString()),
    supabase.from("haccp_logs").select("*").eq("kind", "CLOTURE_CAISSE").order("created_at", { ascending: false }).limit(10),
    supabase.from("sales_points").select("id,name"),
  ]);
  const t = tR.data ?? [];
  const ca = t.reduce((a, b) => a + b.total_ht, 0), cogs = t.reduce((a, b) => a + b.total_cogs, 0);
  const waste = (wR.data ?? []).reduce((a, b) => a + Math.abs(b.quantity) * (b.unit_cost_ht ?? 0), 0);
  const rg = realGrossMargin(ca, cogs, waste);
  const cash = t.filter((x) => x.payment_method === "ESPECES").reduce((a, b) => a + b.total_ttc, 0);
  const card = t.filter((x) => x.payment_method === "CB").reduce((a, b) => a + b.total_ttc, 0);
  const unsold = stock.rows.filter((r) => r.recipe_id && r.quantity > 0 && (r.zone === "VITRINE" || r.zone === "DISTRIBUTEUR_AUTO" || r.zone === "CASIER_AUTONOME"));
  const ptName = new Map((ptR.data ?? []).map((p) => [p.id, p.name]));
  const who = new Map(profiles.map((p) => [p.id, p.display_name]));
  return (
    <>
      <PageHeader title="Clôture du soir" subtitle="Invendus vitrine et retours distributeurs → marge brute réelle après casse." />
      <StockTabs current="/stocks/cloture" />
      <Flash sp={sp} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="CA HT caisse (jour)" value={eur(ca)} hint={`${t.length} ticket(s)`} />
        <Kpi label="COGS vendu" value={eur(cogs)} />
        <Kpi label="Casse (jeté + offert)" value={eur(waste)} tone={waste > 0 ? "amber" : undefined} />
        <Kpi label="Marge brute réelle" value={eur(rg.margin)} hint={pct(rg.rate)} />
        <Kpi label="Espèces attendues" value={eur(cash)} hint={`CB : ${eur(card)}`} />
      </div>
      <form action={closeDay}>
        <Card title="Invendus & retours" className="mb-4">
          {unsold.length === 0 ? <Empty>Rien en vitrine ni en machine.</Empty> : (
            <div className="overflow-x-auto"><table className="w-full">
              <thead><tr><th className={th}>Produit</th><th className={th}>Emplacement</th><th className={th + " text-right"}>Stock</th><th className={th + " text-right"}>Recyclé</th><th className={th + " text-right"}>Offert / échantillon</th><th className={th + " text-right"}>Jeté</th></tr></thead>
              <tbody>{unsold.map((r) => {
                const key = `${r.recipe_id}__${r.zone}@${r.sales_point_id ?? ""}`;
                return (
                  <tr key={key}>
                    <td className={td}>{cat.byId.get(r.recipe_id!)?.name}</td>
                    <td className={td}>{label(r.zone)}{r.sales_point_id ? ` · ${ptName.get(r.sales_point_id)}` : ""}</td>
                    <td className={tdNum}>{nb(r.quantity, 0)}</td>
                    {["RECYCLE", "OFFERT", "JETE"].map((k) => <td key={k} className={tdNum}><input name={`${k}__${key}`} inputMode="numeric" className={inputCls + " w-20 text-right"} /></td>)}
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </Card>
        <Card title="Caisse" className="mb-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <F label="Espèces comptées (TTC)"><input name="cash_counted" inputMode="decimal" className={inputCls} /></F>
            <F label="Commentaire" className="sm:col-span-2"><input name="notes" className={inputCls} /></F>
          </div>
          <button className={btnCls + " mt-3"}>Clôturer et signer</button>
        </Card>
      </form>
      <Card title="Dernières clôtures">
        {(cR.data ?? []).length === 0 ? <Empty>Aucune.</Empty> : (
          <table className="w-full"><thead><tr><th className={th}>Date</th><th className={th + " text-right"}>CA HT</th><th className={th + " text-right"}>Casse</th><th className={th + " text-right"}>Marge réelle</th><th className={th + " text-right"}>Écart espèces</th><th className={th}>Par</th></tr></thead>
            <tbody>{(cR.data ?? []).map((c) => { const d = c.data as Record<string, number | null>; const gap = d.cash_counted == null ? null : (d.cash_counted ?? 0) - (d.cash_expected ?? 0); return <tr key={c.id}><td className={td}>{dateTime(c.created_at)}</td><td className={tdNum}>{eur(d.ca_ht)}</td><td className={tdNum}>{eur(d.waste_cogs)}</td><td className={tdNum}>{eur(d.real_margin)}</td><td className={tdNum + (gap && Math.abs(gap) >= 0.01 ? " text-red-700" : "")}>{gap == null ? "—" : eur(gap)}</td><td className={td}>{c.created_by ? who.get(c.created_by) : ""}</td></tr>; })}</tbody>
          </table>
        )}
      </Card>
    </>
  );
}
