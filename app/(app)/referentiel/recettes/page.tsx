import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { eur, pct, label } from "@/lib/format";
import { PageHeader, Flash, Card, Allergens, FeuBadge, F, Options, Empty, inputCls, btnCls, th, td, tdNum, type SP } from "@/components/ui/kit";
import { createRecipe } from "../actions";
import { RefTabs } from "../tabs";

const KINDS: [string, string][] = [["PATON", "Niveau 2 · Semi-fini / pâton"], ["PRODUIT_FINI", "Niveau 3 · Produit fini"], ["COFFRET", "Niveau 3 · Coffret / pack"], ["ABONNEMENT", "Niveau 3 · Formule abonnement"], ["KIT_ATELIER", "Niveau 4 · Kit atelier (par participant)"]];

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const cat = await loadCatalog(supabase);
  return (
    <>
      <PageHeader title="Référentiel" subtitle="Niveaux 2 à 4 : COGS récursif, allergènes propagés, feu tricolore par canal." />
      <RefTabs current="/referentiel/recettes" />
      <Flash sp={sp} />
      <Card title="Nouvelle recette" className="mb-4">
        <form action={createRecipe} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <F label="Nom" className="lg:col-span-2"><input name="name" required className={inputCls} /></F>
          <F label="Niveau / type" className="lg:col-span-2"><select name="kind" className={inputCls}><Options items={KINDS} /></select></F>
          <F label="TVA"><select name="vat_rate" defaultValue="5.5" className={inputCls}><Options items={[["5.5", "5,5 %"], ["10", "10 %"], ["20", "20 %"]]} /></select></F>
          <F label="Rendement (unités / lot)"><input name="yield_units" defaultValue="1" inputMode="decimal" className={inputCls} /></F>
          <div className="lg:col-span-6"><button className={btnCls}>Créer et composer</button></div>
        </form>
      </Card>
      {KINDS.map(([k, l]) => {
        const rs = cat.recipes.filter((r) => r.kind === k);
        return (
          <Card key={k} title={l} className="mb-4">
            {rs.length === 0 ? <Empty>Aucune.</Empty> : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr><th className={th}>Nom</th><th className={th + " text-right"}>COGS / unité</th><th className={th}>Feux par canal</th><th className={th}>Allergènes</th></tr></thead>
                  <tbody>
                    {rs.map((r) => (
                      <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
                        <td className={td}><Link href={`/referentiel/recettes/${r.id}`} className="font-medium text-brun underline-offset-2 hover:underline">{r.name}</Link>{r.error && <div className="text-xs text-red-700">{r.error}</div>}</td>
                        <td className={tdNum}>{r.cogs == null ? <span className="text-xs text-brun-clair">nomenclature vide</span> : eur(r.cogs, 4)}</td>
                        <td className={td}><div className="flex flex-wrap gap-1">{r.feux.length ? r.feux.map((f) => <span key={f.channel} className="text-xs">{label(f.channel)} <FeuBadge feu={f.feu} title={pct(f.ratio)} /></span>) : <span className="text-xs text-brun-clair">{k === "PATON" || k === "KIT_ATELIER" ? "non vendu seul" : "prix non fixé"}</span>}</div></td>
                        <td className={td}><Allergens list={r.allergens} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        );
      })}
    </>
  );
}
