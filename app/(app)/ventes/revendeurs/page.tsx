import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { resellerPriceHt, materialRatio, feu } from "@/lib/engine";
import { eur, pct, label, date } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, F, Options, Empty, Badge, FeuBadge, inputCls, btnCls, btnGhost, btnDanger, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { saveReseller, createQuote, advanceDoc, groupInvoice, cancelDoc } from "../actions";
import { SalesTabs } from "../tabs";

const CATS: [string, string][] = ["SUPERMARCHE", "FROMAGERIE", "CAVE_A_VIN", "CLUB_SPORT", "CINEMA", "ASSOCIATION", "EPICERIE", "AUTRE"].map((c) => [c, label(c)]);
const NEXT: Record<string, string> = { DEVIS: "Accepter → BL", BL: "Marquer livré", FACTURE: "Marquer payée" };

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const filter = spGet(sp, "p");
  const { supabase } = await getCtx();
  const [cat, pR, oR] = await Promise.all([
    loadCatalog(supabase),
    supabase.from("sales_points").select("*").eq("type", "REVENDEUR").order("name"),
    supabase.from("orders").select("*").eq("channel", "REVENDEUR").order("issued_at", { ascending: false }).limit(200),
  ]);
  const partners = pR.data ?? [];
  const docs = (oR.data ?? []).filter((o) => !filter || o.sales_point_id === filter);
  const products = cat.recipes.filter((r) => r.is_active && (r.kind === "PRODUIT_FINI" || r.kind === "COFFRET") && (r.price_wholesale_ht != null || r.price_showcase_ht != null));
  const billed = (oR.data ?? []).filter((o) => o.doc_type === "FACTURE" && o.status !== "ANNULE");
  const byCat = CATS.map(([c, l]) => {
    const ids = new Set(partners.filter((p) => p.reseller_category === c).map((p) => p.id));
    const inv = billed.filter((o) => o.sales_point_id && ids.has(o.sales_point_id));
    return { c, l, n: ids.size, ca: inv.reduce((a, b) => a + b.total_ht, 0), cogs: inv.reduce((a, b) => a + b.total_cogs, 0) };
  }).filter((x) => x.n);
  const unpaid = billed.filter((o) => o.status === "FACTURE");
  return (
    <>
      <PageHeader title="Revendeurs B2B" subtitle="Supermarchés, fromageries, caves à vin, clubs, cinémas, associations, épiceries — Devis → BL → Facture groupée." />
      <SalesTabs current="/ventes/revendeurs" />
      <Flash sp={sp} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Partenaires actifs" value={partners.filter((p) => p.is_active).length} />
        <Kpi label="CA facturé HT" value={eur(billed.reduce((a, b) => a + b.total_ht, 0))} />
        <Kpi label="Encours à encaisser TTC" value={eur(unpaid.reduce((a, b) => a + b.total_ttc, 0))} tone={unpaid.some((o) => o.due_date && o.due_date < new Date().toISOString().slice(0, 10)) ? "red" : undefined} />
        <Kpi label="BL à facturer" value={(oR.data ?? []).filter((o) => o.doc_type === "BL" && o.status === "LIVRE" && !o.invoice_id).length} />
      </div>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Nouveau devis / BL direct">
          <form action={createQuote} className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <F label="Revendeur" className="col-span-2"><select name="sales_point_id" required className={inputCls}><Options empty="—" items={partners.filter((p) => p.is_active).map((p) => [p.id, `${p.name} (${label(p.reseller_category)} · ${label(p.pricing_mode)} −${p.discount_pct} %)`])} /></select></F>
              <F label="Type"><select name="doc_type" className={inputCls}><Options items={[["DEVIS", "Devis"], ["BL", "BL direct"]]} /></select></F>
              <F label="Livraison prévue"><input type="date" name="due_date" className={inputCls} /></F>
              <F label="Note" className="col-span-2"><input name="notes" className={inputCls} /></F>
            </div>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="grid grid-cols-[1fr_90px] gap-2">
                <select name="recipe_id" className={inputCls}><Options empty="— produit —" items={products.map((p) => [p.id, `${p.name} (vitrine ${eur(p.price_showcase_ht)} · gros ${eur(p.price_wholesale_ht)})`])} /></select>
                <input name="qty" inputMode="numeric" placeholder="Qté" className={inputCls} />
              </div>
            ))}
            <button className={btnCls}>Créer</button>
          </form>
        </Card>
        <Card title="Nouveau partenaire">
          <form action={saveReseller} className="grid grid-cols-2 gap-2">
            <F label="Nom" className="col-span-2"><input name="name" required className={inputCls} /></F>
            <F label="Typologie"><select name="reseller_category" className={inputCls}><Options items={CATS} /></select></F>
            <F label="Grille"><select name="pricing_mode" className={inputCls}><Options items={[["GROSSISTE", "Grossiste standard"], ["VITRINE", "Tarif d'appel / vitrine"]]} /></select></F>
            <F label="Remise %"><input name="discount_pct" defaultValue="0" inputMode="decimal" className={inputCls} /></F>
            <F label="Délai paiement (j)"><input name="payment_terms_days" defaultValue="30" inputMode="numeric" className={inputCls} /></F>
            <F label="Contact"><input name="contact_name" className={inputCls} /></F>
            <F label="E-mail"><input name="email" type="email" className={inputCls} /></F>
            <F label="Adresse" className="col-span-2"><input name="address" className={inputCls} /></F>
            <button className={btnCls + " col-span-2"}>Ajouter</button>
          </form>
        </Card>
      </div>

      {byCat.length > 0 && (
        <Card title="Par typologie (facturé)" className="mb-4">
          <table className="w-full max-w-3xl"><thead><tr><th className={th}>Typologie</th><th className={th + " text-right"}>Partenaires</th><th className={th + " text-right"}>CA HT</th><th className={th + " text-right"}>Marge brute</th></tr></thead>
            <tbody>{byCat.map((x) => <tr key={x.c}><td className={td}>{x.l}</td><td className={tdNum}>{x.n}</td><td className={tdNum}>{eur(x.ca)}</td><td className={tdNum}>{eur(x.ca - x.cogs)} ({pct(x.ca ? (x.ca - x.cogs) / x.ca : null)})</td></tr>)}</tbody></table>
        </Card>
      )}

      <Card title="Partenaires" className="mb-4">
        {partners.length === 0 ? <Empty>Aucun revendeur.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>Partenaire</th><th className={th}>Typologie</th><th className={th}>Conditions</th><th className={th}>Feux produits</th><th className={th}></th></tr></thead>
            <tbody>{partners.map((p) => {
              const toBill = (oR.data ?? []).filter((o) => o.sales_point_id === p.id && o.doc_type === "BL" && o.status === "LIVRE" && !o.invoice_id).length;
              return (
                <tr key={p.id}>
                  <td className={td}><Link href={`/ventes/revendeurs?p=${p.id}`} className="font-medium text-brun underline">{p.name}</Link><div className="text-xs text-brun-clair">{[p.contact_name, p.email, p.address].filter(Boolean).join(" · ")}</div></td>
                  <td className={td}>{label(p.reseller_category)}</td>
                  <td className={td + " text-xs"}>{label(p.pricing_mode)} · −{p.discount_pct} % · {p.payment_terms_days} j</td>
                  <td className={td}><div className="flex flex-wrap gap-1">{products.map((r) => { const price = resellerPriceHt(r, p.pricing_mode, p.discount_pct); const ratio = r.cogs == null ? null : materialRatio(r.cogs, price); return <span key={r.id} className="text-xs" title={`${r.name} ${eur(price)} · ${pct(ratio)}`}><FeuBadge feu={feu(ratio, r.feu_green_max, r.feu_orange_max)} /></span>; })}</div></td>
                  <td className={td}>{toBill > 0 && <form action={groupInvoice}><input type="hidden" name="sales_point_id" value={p.id} /><button className={btnGhost + " text-xs"}>Facturer {toBill} BL</button></form>}</td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </Card>

      <Card title={filter ? `Documents · ${partners.find((p) => p.id === filter)?.name}` : "Documents"} actions={filter ? <Link className="text-xs underline" href="/ventes/revendeurs">Tous</Link> : undefined}>
        {docs.length === 0 ? <Empty>Aucun document.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>N°</th><th className={th}>Type</th><th className={th}>Partenaire</th><th className={th}>Date</th><th className={th}>Échéance / livraison</th><th className={th + " text-right"}>HT</th><th className={th + " text-right"}>TTC</th><th className={th}>Statut</th><th className={th}></th></tr></thead>
            <tbody>{docs.map((o) => (
              <tr key={o.id} className={o.status === "ANNULE" ? "opacity-40" : ""}>
                <td className={td}><Link className="text-brun underline" href={`/ventes/revendeurs/doc/${o.id}`}>{o.number}</Link></td>
                <td className={td}>{label(o.doc_type)}</td>
                <td className={td}>{o.customer_name}</td>
                <td className={td}>{date(o.issued_at)}</td>
                <td className={td}>{date(o.due_date)}</td>
                <td className={tdNum}>{eur(o.total_ht)}</td>
                <td className={tdNum}>{eur(o.total_ttc)}</td>
                <td className={td}><Badge tone={o.status === "PAYE" ? "green" : o.status === "ANNULE" ? "gray" : o.status === "FACTURE" ? "amber" : "brun"}>{label(o.status)}</Badge></td>
                <td className={td}><div className="flex gap-1">
                  {((o.doc_type === "DEVIS" && o.status === "VALIDE") || (o.doc_type === "BL" && o.status === "VALIDE") || (o.doc_type === "FACTURE" && o.status === "FACTURE")) && <form action={advanceDoc}><input type="hidden" name="id" value={o.id} /><button className={btnGhost + " py-0.5 text-xs"}>{NEXT[o.doc_type]}</button></form>}
                  {(o.doc_type === "DEVIS" || (o.doc_type === "BL" && o.status === "VALIDE")) && o.status !== "ANNULE" && <form action={cancelDoc}><input type="hidden" name="id" value={o.id} /><button className={btnDanger}>Annuler</button></form>}
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
