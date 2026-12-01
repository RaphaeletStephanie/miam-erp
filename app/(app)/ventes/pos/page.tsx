import { getCtx } from "@/lib/session";
import { loadCatalog, loadStock } from "@/lib/data/catalog";
import { eur, dateTime, label } from "@/lib/format";
import { PageHeader, Flash, Card, Empty, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { posCheckout } from "../actions";
import { SalesTabs } from "../tabs";
import { Terminal } from "./terminal";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase, profiles } = await getCtx();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const [cat, stock, tR] = await Promise.all([
    loadCatalog(supabase), loadStock(supabase),
    supabase.from("orders").select("id,number,issued_at,total_ttc,total_ht,payment_method,consumption,created_by,status").eq("doc_type", "TICKET").eq("channel", "BOUTIQUE").gte("issued_at", start.toISOString()).order("issued_at", { ascending: false }),
  ]);
  const vit = stock.sum((r) => r.zone === "VITRINE" && r.recipe_id != null);
  const products = cat.recipes.filter((r) => r.is_active && r.price_ttc != null && (r.kind === "PRODUIT_FINI" || r.kind === "COFFRET")).map((r) => ({ id: r.id, name: r.name, price_ttc: r.price_ttc!, kind: r.kind, stock: Math.round(vit.get(r.id) ?? 0), feu: r.worst }));
  const tickets = tR.data ?? [];
  const who = new Map(profiles.map((p) => [p.id, p.display_name]));
  return (
    <>
      <PageHeader title="Caisse" subtitle="Encaissement comptoir — déstockage vitrine temps réel, coffrets décomposés automatiquement." />
      <SalesTabs current="/ventes/pos" />
      <Flash sp={sp} />
      <Terminal key={spGet(sp, "ok") ?? "pos"} products={products} action={posCheckout} />
      <Card title={`Tickets du jour (${tickets.length}) · ${eur(tickets.reduce((a, b) => a + b.total_ttc, 0))} TTC`} className="mt-4">
        {tickets.length === 0 ? <Empty>Aucun ticket aujourd&apos;hui.</Empty> : (
          <table className="w-full"><thead><tr><th className={th}>N°</th><th className={th}>Heure</th><th className={th}>Mode</th><th className={th}>Paiement</th><th className={th + " text-right"}>HT</th><th className={th + " text-right"}>TTC</th><th className={th}>Par</th></tr></thead>
            <tbody>{tickets.map((t) => <tr key={t.id}><td className={td}>{t.number}</td><td className={td}>{dateTime(t.issued_at)}</td><td className={td}>{label(t.consumption)}</td><td className={td}>{label(t.payment_method)}</td><td className={tdNum}>{eur(t.total_ht)}</td><td className={tdNum}>{eur(t.total_ttc)}</td><td className={td}>{t.created_by ? who.get(t.created_by) : ""}</td></tr>)}</tbody>
          </table>
        )}
      </Card>
    </>
  );
}
