import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { mrrHt, churnRate } from "@/lib/engine";
import { eur, pct, label, shiftDays } from "@/lib/format";
import { PageHeader, Card, Kpi, Tabs, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";

const PERIODS: Record<string, { label: string; days: number }> = { jour: { label: "Jour", days: 1 }, semaine: { label: "Semaine", days: 7 }, mois: { label: "Mois", days: 30 } };

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const pk = spGet(sp, "p") ?? "jour";
  const period = PERIODS[pk] ?? PERIODS.jour;
  const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - (period.days - 1));
  const { supabase } = await getCtx();
  const [cat, oR, subsR, wasteR, eqR, sessR, ptR] = await Promise.all([
    loadCatalog(supabase),
    supabase.from("orders").select("channel,doc_type,status,total_ht,total_cogs,sales_point_id,subscription_id,order_items(recipe_id,total_ht,quantity,unit_cogs_ht)").gte("issued_at", from.toISOString()).neq("status", "ANNULE"),
    supabase.from("subscriptions").select("status,frequency,start_date,end_date,formula_id"),
    supabase.from("stock_movements").select("quantity,unit_cost_ht,zone,sales_point_id").in("reason", ["INVENDU_JETE", "INVENDU_OFFERT", "PERTE_CUISSON"]).gte("created_at", from.toISOString()),
    supabase.from("equipments").select("name,type,financing,monthly_payment_ht,capex_ht,amortization_months,sales_point_id").in("type", ["DISTRIBUTEUR", "CASIER"]),
    supabase.from("workshop_sessions").select("capacity,status,workshops(audience_type,price_ht,pricing,kit_recipe_id,kit_extra_cost_ht),workshop_bookings(seats)").gte("starts_at", from.toISOString()).lte("starts_at", new Date().toISOString()).neq("status", "ANNULEE"),
    supabase.from("sales_points").select("id,name,reseller_category"),
  ]);
  const orders = oR.data ?? [];
  const sum = (os: typeof orders) => ({ ht: os.reduce((a, b) => a + b.total_ht, 0), cogs: os.reduce((a, b) => a + b.total_cogs, 0) });
  const waste = wasteR.data ?? [];
  const wasteVal = (pred: (w: (typeof waste)[number]) => boolean) => waste.filter(pred).reduce((a, b) => a + Math.abs(b.quantity) * (b.unit_cost_ht ?? 0), 0);
  const prorata = period.days / 30;

  const shop = sum(orders.filter((o) => o.channel === "BOUTIQUE"));
  const shopWaste = wasteVal((w) => !w.sales_point_id);
  const abo = sum(orders.filter((o) => o.channel === "ABONNEMENT"));
  const vend = sum(orders.filter((o) => o.channel === "DISTRIBUTEUR"));
  const machines = (eqR.data ?? []).map((m) => {
    const os = sum(orders.filter((o) => o.channel === "DISTRIBUTEUR" && o.sales_point_id === m.sales_point_id));
    const cost = (m.financing === "LEASING" ? m.monthly_payment_ht : m.amortization_months ? m.capex_ht / m.amortization_months : 0) * prorata;
    return { m, ...os, cost, waste: wasteVal((w) => w.sales_point_id === m.sales_point_id), net: os.ht - os.cogs - cost - wasteVal((w) => w.sales_point_id === m.sales_point_id) };
  });
  const resOrders = orders.filter((o) => o.channel === "REVENDEUR" && o.doc_type === "BL" && (o.status === "LIVRE" || o.status === "FACTURE"));
  const ptCat = new Map((ptR.data ?? []).map((p) => [p.id, p.reseller_category]));
  const resByCat = new Map<string, { ht: number; cogs: number }>();
  for (const o of resOrders) { const c = ptCat.get(o.sales_point_id ?? "") ?? "AUTRE"; const v = resByCat.get(c) ?? { ht: 0, cogs: 0 }; v.ht += o.total_ht; v.cogs += o.total_cogs; resByCat.set(c, v); }
  const res = sum(resOrders);
  const ws = (aud: "B2C" | "B2G") => {
    const ss = (sessR.data ?? []).filter((s) => (s.workshops as { audience_type: string } | null)?.audience_type === aud);
    let ca = 0, cost = 0, seats = 0, cap = 0;
    for (const s of ss) {
      const w = s.workshops as { price_ht: number; pricing: string; kit_recipe_id: string | null; kit_extra_cost_ht: number };
      const n = s.workshop_bookings.reduce((a, b) => a + b.seats, 0);
      seats += n; cap += s.capacity;
      ca += w.pricing === "PAR_PERSONNE" ? w.price_ht * n : n ? w.price_ht : 0;
      cost += ((w.kit_recipe_id ? cat.byId.get(w.kit_recipe_id)?.cogs ?? 0 : 0) + w.kit_extra_cost_ht) * n;
    }
    return { n: ss.length, ca, cost, fill: cap ? seats / cap : null };
  };
  const b2c = ws("B2C"), b2g = ws("B2G");
  const subs = (subsR.data ?? []).map((s) => { const f = cat.byId.get(s.formula_id); return { ...s, price_ttc: f?.price_ttc ?? 0, vat_rate: f?.vat_rate ?? 5.5 }; });
  const centers = [
    { k: "Boutique & Click & Collect", ht: shop.ht, cogs: shop.cogs, extra: shopWaste, extraLabel: "casse" },
    { k: "Abonnements goûters", ht: abo.ht, cogs: abo.cogs, extra: 0, extraLabel: "" },
    { k: "Distributeurs & casiers", ht: vend.ht, cogs: vend.cogs, extra: machines.reduce((a, b) => a + b.cost + b.waste, 0), extraLabel: "loyers/amort. + retours" },
    { k: "Revendeurs B2B", ht: res.ht, cogs: res.cogs, extra: 0, extraLabel: "" },
    { k: "Ateliers B2C", ht: b2c.ca, cogs: b2c.cost, extra: 0, extraLabel: "" },
    { k: "Ateliers scolaires B2G", ht: b2g.ca, cogs: b2g.cost, extra: 0, extraLabel: "" },
  ];
  const tot = centers.reduce((a, c) => ({ ht: a.ht + c.ht, net: a.net + c.ht - c.cogs - c.extra }), { ht: 0, net: 0 });
  return (
    <>
      <PageHeader title="Tableau de bord flash" subtitle="CA et marge nette isolés par centre de profit (marge sur coûts matière, casse et coûts machines).">
        <div className="flex overflow-hidden rounded-md border border-bord">{Object.entries(PERIODS).map(([k, p]) => <Link key={k} href={`/pilotage?p=${k}`} className={`px-3 py-1.5 text-sm ${k === pk ? "bg-brun text-white" : "bg-white"}`}>{p.label}</Link>)}</div>
      </PageHeader>
      <Tabs current="/pilotage" items={[{ href: "/pilotage", label: "Tableau de bord flash" }, { href: "/pilotage/achats", label: "Réapprovisionnement" }]} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label={`CA HT (${period.label.toLowerCase()})`} value={eur(tot.ht)} />
        <Kpi label="Marge nette canaux" value={eur(tot.net)} hint={pct(tot.ht ? tot.net / tot.ht : null)} tone={tot.net < 0 ? "red" : undefined} />
        <Kpi label="MRR abonnements HT" value={eur(mrrHt(subs))} hint={`churn 30 j : ${pct(churnRate(subs, shiftDays(-30), shiftDays(0)))}`} />
        <Kpi label="Casse / pertes" value={eur(wasteVal(() => true))} />
      </div>
      <Card title="Centres de profit" className="mb-4">
        <div className="overflow-x-auto"><table className="w-full">
          <thead><tr><th className={th}>Centre</th><th className={th + " text-right"}>CA HT</th><th className={th + " text-right"}>Coût matière</th><th className={th + " text-right"}>Autres coûts directs</th><th className={th + " text-right"}>Marge nette</th><th className={th + " text-right"}>Taux</th></tr></thead>
          <tbody>{centers.map((c) => { const net = c.ht - c.cogs - c.extra; return <tr key={c.k}><td className={td}>{c.k}</td><td className={tdNum}>{eur(c.ht)}</td><td className={tdNum}>{eur(c.cogs)}</td><td className={tdNum}>{c.extra ? `${eur(c.extra)} (${c.extraLabel})` : "—"}</td><td className={tdNum + (net < 0 ? " text-red-700" : "")}>{eur(net)}</td><td className={tdNum}>{pct(c.ht ? net / c.ht : null)}</td></tr>; })}</tbody>
        </table></div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Abonnements : par formule">
          <table className="w-full"><thead><tr><th className={th}>Formule</th><th className={th + " text-right"}>Actifs</th><th className={th + " text-right"}>MRR HT</th><th className={th + " text-right"}>Marge / box</th></tr></thead>
            <tbody>{cat.recipes.filter((r) => r.kind === "ABONNEMENT").map((f) => { const fs = subs.filter((s) => s.formula_id === f.id); const ab = f.feux.find((x) => x.channel === "ABONNEMENT"); return <tr key={f.id}><td className={td}>{f.name}</td><td className={tdNum}>{fs.filter((s) => s.status === "ACTIF").length}</td><td className={tdNum}>{eur(mrrHt(fs))}</td><td className={tdNum}>{ab && f.cogs != null ? eur(ab.priceHt - f.cogs) : "—"}</td></tr>; })}</tbody></table>
        </Card>
        <Card title="Distributeurs : CA vs coût machine">
          {machines.length === 0 ? <p className="text-sm text-brun-clair">Aucune machine.</p> : <table className="w-full"><thead><tr><th className={th}>Machine</th><th className={th + " text-right"}>CA HT</th><th className={th + " text-right"}>Coût (prorata)</th><th className={th + " text-right"}>Net</th></tr></thead>
            <tbody>{machines.map((m) => <tr key={m.m.name}><td className={td}>{m.m.name}</td><td className={tdNum}>{eur(m.ht)}</td><td className={tdNum}>{eur(m.cost)}</td><td className={tdNum + (m.net < 0 ? " text-red-700" : " text-green-700")}>{eur(m.net)}</td></tr>)}</tbody></table>}
        </Card>
        <Card title="Revendeurs : par typologie">
          {resByCat.size === 0 ? <p className="text-sm text-brun-clair">Aucune livraison sur la période.</p> : <table className="w-full"><tbody>{[...resByCat.entries()].map(([c, v]) => <tr key={c}><td className={td}>{label(c)}</td><td className={tdNum}>{eur(v.ht)}</td><td className={tdNum}>{pct(v.ht ? (v.ht - v.cogs) / v.ht : null)}</td></tr>)}</tbody></table>}
        </Card>
        <Card title="Ateliers B2C vs B2G">
          <table className="w-full"><thead><tr><th className={th}></th><th className={th + " text-right"}>Séances</th><th className={th + " text-right"}>Remplissage</th><th className={th + " text-right"}>CA HT</th><th className={th + " text-right"}>Marge nette</th></tr></thead>
            <tbody>{[["B2C", b2c], ["B2G", b2g]].map(([k, v]) => { const x = v as typeof b2c; return <tr key={k as string}><td className={td}>{k as string}</td><td className={tdNum}>{x.n}</td><td className={tdNum}>{pct(x.fill, 0)}</td><td className={tdNum}>{eur(x.ca)}</td><td className={tdNum}>{eur(x.ca - x.cost)}</td></tr>; })}</tbody></table>
        </Card>
      </div>
    </>
  );
}
