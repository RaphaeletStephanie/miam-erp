import { notFound } from "next/navigation";
import { getCtx } from "@/lib/session";
import { documentTotals } from "@/lib/engine";
import { eur, label, date, nb } from "@/lib/format";
import { th, td, tdNum } from "@/components/ui/kit";
import { PrintButton } from "./print";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await getCtx();
  const { data: o } = await supabase.from("orders").select("*, order_items(*), sales_points(*)").eq("id", id).single();
  if (!o) notFound();
  const p = o.sales_points as { name: string; address: string | null; contact_name: string | null; email: string | null } | null;
  const t = documentTotals(o.order_items.map((i) => ({ quantity: i.quantity, unit_price_ht: i.unit_price_ht, vat_rate: i.vat_rate })));
  return (
    <div className="mx-auto max-w-3xl rounded-xl border border-bord bg-white p-8 print:border-0">
      <div className="mb-6 flex justify-between">
        <div><div className="text-xl font-bold text-brun">L&apos;Atelier des Saveurs</div><div className="text-sm">SARL M.I.A.M. · Marsauceux</div></div>
        <div className="text-right"><div className="text-lg font-semibold">{label(o.doc_type)} {o.number}</div><div className="text-sm">Date : {date(o.issued_at)}</div>{o.due_date && <div className="text-sm">{o.doc_type === "FACTURE" ? "Échéance" : "Livraison"} : {date(o.due_date)}</div>}</div>
      </div>
      <div className="mb-6 text-sm"><div className="font-semibold">{p?.name ?? o.customer_name}</div><div>{p?.address}</div><div>{[p?.contact_name, p?.email].filter(Boolean).join(" · ")}</div></div>
      <table className="w-full">
        <thead><tr><th className={th}>Désignation</th><th className={th + " text-right"}>Qté</th><th className={th + " text-right"}>PU HT</th><th className={th + " text-right"}>TVA</th><th className={th + " text-right"}>Total HT</th></tr></thead>
        <tbody>{o.order_items.map((i) => <tr key={i.id}><td className={td}>{i.label}</td><td className={tdNum}>{nb(i.quantity)}</td><td className={tdNum}>{eur(i.unit_price_ht, 2)}</td><td className={tdNum}>{nb(i.vat_rate, 1)} %</td><td className={tdNum}>{eur(i.total_ht)}</td></tr>)}</tbody>
      </table>
      <div className="mt-4 ml-auto w-64 text-sm">
        <div className="flex justify-between"><span>Total HT</span><span>{eur(t.ht)}</span></div>
        {t.byRate.map((b) => <div key={b.rate} className="flex justify-between"><span>TVA {nb(b.rate, 1)} %</span><span>{eur(b.vat)}</span></div>)}
        <div className="flex justify-between border-t border-bord pt-1 font-semibold"><span>Total TTC</span><span>{eur(t.ttc)}</span></div>
      </div>
      {o.notes && <p className="mt-6 text-xs text-brun-clair">{o.notes}</p>}
      <p className="mt-6 text-xs text-brun-clair">Mentions légales (SIRET, TVA intracommunautaire, pénalités de retard, indemnité forfaitaire 40 €) à compléter avant émission réelle.</p>
      <div className="no-print mt-6"><PrintButton /></div>
    </div>
  );
}
