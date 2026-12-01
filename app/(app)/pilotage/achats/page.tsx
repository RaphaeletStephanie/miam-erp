import { getCtx } from "@/lib/session";
import { purchaseNeeds } from "@/lib/data/purchasing";
import { eur, qtyUnit } from "@/lib/format";
import { PageHeader, Card, Kpi, Empty, Tabs, th, td, tdNum } from "@/components/ui/kit";

export default async function Page() {
  const { supabase } = await getCtx();
  const { lines } = await purchaseNeeds(supabase);
  const toBuy = lines.filter((l) => l.need > 0);
  const bySupplier = new Map<string, typeof toBuy>();
  for (const l of toBuy) { const k = l.i.supplier ?? "Fournisseur non renseigné"; bySupplier.set(k, [...(bySupplier.get(k) ?? []), l]); }
  return (
    <>
      <PageHeader title="Réapprovisionnement intelligent" subtitle="Besoin net = (stock mini + besoins confirmés 7 j + prévisionnel semaine) − stock physique." />
      <Tabs current="/pilotage/achats" items={[{ href: "/pilotage", label: "Tableau de bord flash" }, { href: "/pilotage/achats", label: "Réapprovisionnement" }]} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Kpi label="Articles à commander" value={toBuy.length} tone={toBuy.length ? "amber" : "green"} />
        <Kpi label="Valeur estimée HT" value={eur(toBuy.reduce((a, b) => a + b.value, 0))} />
        <Kpi label="Fournisseurs" value={bySupplier.size} />
      </div>
      {toBuy.length === 0 ? <Empty>Aucun achat nécessaire sur 7 jours.</Empty> : [...bySupplier.entries()].map(([sup, ls]) => (
        <Card key={sup} title={`${sup} · ${eur(ls.reduce((a, b) => a + b.value, 0))} HT`} className="mb-4">
          <div className="overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>Article</th><th className={th + " text-right"}>Stock mini</th><th className={th + " text-right"}>Confirmés</th><th className={th + " text-right"}>Prévisionnel</th><th className={th + " text-right"}>Stock physique</th><th className={th + " text-right"}>À commander</th><th className={th + " text-right"}>Valeur HT</th></tr></thead>
            <tbody>{ls.map((l) => <tr key={l.i.id}><td className={td}>{l.i.name}</td><td className={tdNum}>{qtyUnit(l.i.min_stock, l.i.purchase_unit)}</td><td className={tdNum}>{qtyUnit(l.confirmed, l.i.purchase_unit)}</td><td className={tdNum}>{qtyUnit(l.forecast, l.i.purchase_unit)}</td><td className={tdNum}>{qtyUnit(l.physical, l.i.purchase_unit)}</td><td className={tdNum + " font-semibold text-brun"}>{qtyUnit(l.need, l.i.purchase_unit)}</td><td className={tdNum}>{eur(l.value)}</td></tr>)}</tbody>
          </table></div>
        </Card>
      ))}
      <Card title="Tous les articles">
        <table className="w-full"><thead><tr><th className={th}>Article</th><th className={th + " text-right"}>Stock</th><th className={th + " text-right"}>Besoin 7 j</th><th className={th + " text-right"}>À commander</th></tr></thead>
          <tbody>{lines.map((l) => <tr key={l.i.id}><td className={td}>{l.i.name}</td><td className={tdNum}>{qtyUnit(l.physical, l.i.purchase_unit)}</td><td className={tdNum}>{qtyUnit(l.confirmed + l.forecast, l.i.purchase_unit)}</td><td className={tdNum}>{l.need > 0 ? qtyUnit(l.need, l.i.purchase_unit) : "—"}</td></tr>)}</tbody></table>
      </Card>
    </>
  );
}
