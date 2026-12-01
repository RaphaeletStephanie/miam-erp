import Link from "next/link";
import { getCtx } from "@/lib/session";
import { SHORTCUTS } from "@/lib/nav";
import { loadCatalog } from "@/lib/data/catalog";
import { eur, label } from "@/lib/format";
import { PageHeader, Card, Kpi, FeuBadge } from "@/components/ui/kit";

export default async function Home() {
  const { supabase, active } = await getCtx();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const [cat, ordersR, subsR, sessR] = await Promise.all([
    loadCatalog(supabase),
    supabase.from("orders").select("total_ht,total_cogs,channel,doc_type,status").gte("issued_at", start.toISOString()).neq("status", "ANNULE").in("doc_type", ["TICKET", "RELEVE", "BL", "FACTURE"]),
    supabase.from("subscriptions").select("id", { count: "exact", head: true }).eq("status", "ACTIF"),
    supabase.from("workshop_sessions").select("id", { count: "exact", head: true }).gte("starts_at", start.toISOString()).neq("status", "ANNULEE"),
  ]);
  const orders = (ordersR.data ?? []).filter((o) => o.doc_type !== "FACTURE" || o.channel !== "REVENDEUR");
  const ca = orders.reduce((s, o) => s + o.total_ht, 0), cogs = orders.reduce((s, o) => s + o.total_cogs, 0);
  const red = cat.recipes.filter((r) => r.worst === "ROUGE");
  const labo = active.specialty_profile === "LABO_PRODUCTION";
  return (
    <>
      <PageHeader title={`Bonjour ${active.display_name}`} subtitle={`Accueil ${label(active.specialty_profile)} — accès complet aux 7 modules.`} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {labo ? (
          <>
            <Kpi label="Alertes inflation" value={cat.inflation.length} tone={cat.inflation.length ? "red" : "green"} />
            <Kpi label="Recettes en rouge" value={red.length} tone={red.length ? "red" : "green"} />
            <Kpi label="Ateliers à venir" value={sessR.count ?? 0} />
            <Kpi label="Recettes" value={cat.recipes.length} />
          </>
        ) : (
          <>
            <Kpi label="CA HT du jour" value={eur(ca)} />
            <Kpi label="Marge brute du jour" value={eur(ca - cogs)} />
            <Kpi label="Abonnés actifs" value={subsR.count ?? 0} />
            <Kpi label="Recettes en rouge" value={red.length} tone={red.length ? "red" : "green"} />
          </>
        )}
      </div>
      <Card title="Raccourcis" className="mb-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {SHORTCUTS[active.specialty_profile].map((s) => <Link key={s.href} href={s.href} className="rounded-lg border border-bord bg-creme px-3 py-4 text-center font-medium text-brun hover:bg-brun hover:text-white">{s.label}</Link>)}
        </div>
      </Card>
      {(red.length > 0 || cat.inflation.length > 0) && (
        <Card title="À traiter">
          <ul className="space-y-1 text-sm">
            {cat.inflation.map((x) => <li key={x.i.id}>⚠ Hausse fournisseur {x.i.name} : +{((x.change ?? 0) * 100).toFixed(1)} %</li>)}
            {red.map((r) => <li key={r.id}><FeuBadge feu="ROUGE" /> <Link className="underline" href={`/referentiel/recettes/${r.id}`}>{r.name}</Link></li>)}
          </ul>
        </Card>
      )}
    </>
  );
}
