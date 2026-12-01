import Link from "next/link";
import { getCtx } from "@/lib/session";
import { buildPlan } from "@/lib/data/production";
import { nb, label, date } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, Empty, F, inputCls, btnCls, btnGhost, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { doughDone, bakeDone } from "./actions";

const SOURCES = ["BOUTIQUE", "ABONNEMENTS", "DISTRIBUTEURS", "REVENDEURS", "ATELIERS"] as const;
const SRC_LABEL: Record<string, string> = { BOUTIQUE: "Boutique", ABONNEMENTS: "Abonnements", DISTRIBUTEURS: "Distributeurs", REVENDEURS: "Revendeurs", ATELIERS: "Kits ateliers" };

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const day = spGet(sp, "jour") ?? tomorrow;
  const { supabase } = await getCtx();
  const { plan, cat, machineNeeds, stock } = await buildPlan(supabase, day);
  const back = `/production?jour=${day}`;
  const patons = cat.recipes.filter((r) => r.kind === "PATON" && r.is_active);
  const products = cat.recipes.filter((r) => r.kind === "PRODUIT_FINI" && r.is_active);
  const cold = stock.sum((r) => r.zone === "FROID_CRU" && r.recipe_id != null);
  return (
    <>
      <PageHeader title="Production" subtitle="J-2 / J-1 : pâtons et pétrins · Jour J : fournées et cuisson 1-clic (backflushing).">
        <form className="flex items-end gap-2"><F label="Jour de vente J"><input type="date" name="jour" defaultValue={day} className={inputCls} /></F><button className={btnGhost}>Calculer</button></form>
        <Link href="/production/planning" className={btnGhost}>Planning croisé</Link>
      </PageHeader>
      <Flash sp={sp} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Cookies à cuire (J)" value={nb(plan.cookiesToBake, 0)} hint={`pour le ${date(day)}`} />
        <Kpi label="Pâte à pétrir" value={`${nb(plan.totalDoughKg, 1)} kg`} hint="pâtons à faire × poids unitaire" />
        <Kpi label="Cycles pétrin" value={plan.kneadingCycles == null ? "capacité ?" : plan.kneadingCycles} tone={plan.kneadingCycles == null && plan.totalDoughKg > 0 ? "amber" : undefined} hint="⌈ kg ÷ capacité pétrin ⌉" />
        <Kpi label="Fournées" value={plan.baking == null ? "four ?" : `${plan.baking.batches} (${plan.baking.trays} plaques)`} hint={plan.baking ? `${plan.baking.minutes} min de four` : "Renseignez le four (Module 2)"} tone={plan.baking == null && plan.cookiesToBake > 0 ? "amber" : undefined} />
      </div>

      <Card title="1. Besoins agrégés par canal (produits finis)" className="mb-4">
        {plan.finished.length === 0 ? <Empty>Aucun besoin : renseignez les prévisions boutique (fiche recette), abonnements à échéance, commandes B2B datées, ateliers avec kit.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>Produit</th>{SOURCES.map((s) => <th key={s} className={th + " text-right"}>{SRC_LABEL[s]}</th>)}<th className={th + " text-right"}>Total</th><th className={th + " text-right"}>Stock fini</th><th className={th + " text-right"}>À cuire</th></tr></thead>
            <tbody>{plan.finished.map((f) => <tr key={f.recipeId}><td className={td}>{f.name}</td>{SOURCES.map((s) => <td key={s} className={tdNum}>{f.bySource[s] ? nb(f.bySource[s], 1) : ""}</td>)}<td className={tdNum + " font-semibold"}>{f.total}</td><td className={tdNum}>{nb(f.inStock, 0)}</td><td className={tdNum + " font-semibold text-brun"}>{f.toBake}</td></tr>)}</tbody>
          </table></div>
        )}
        {machineNeeds.length > 0 && <p className="mt-2 text-xs text-brun-clair">Réassort machines : {machineNeeds.map((m) => `${m.machine.name} ${m.need} spire(s) vide(s)`).join(" · ")} (réparti sur les produits à prix distributeur).</p>}
      </Card>

      <Card title="2. Pâtons (J-1 / J-2) — stock froid déduit" className="mb-4">
        {plan.dough.length === 0 ? <Empty>Aucun pâton nécessaire.</Empty> : (
          <table className="w-full max-w-3xl">
            <thead><tr><th className={th}>Pâton</th><th className={th + " text-right"}>Besoin</th><th className={th + " text-right"}>Stock froid</th><th className={th + " text-right"}>À faire</th><th className={th + " text-right"}>Pâte (kg)</th></tr></thead>
            <tbody>{plan.dough.map((d) => <tr key={d.recipeId}><td className={td}>{d.name}</td><td className={tdNum}>{d.needed}</td><td className={tdNum}>{nb(d.coldStock, 0)}</td><td className={tdNum + " font-semibold text-brun"}>{d.toMake}</td><td className={tdNum}>{d.doughKg ? nb(d.doughKg, 2) : <span className="text-xs text-amber-700">poids ?</span>}</td></tr>)}</tbody>
          </table>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Pétrissage terminé">
          <form action={doughDone} className="grid gap-2 sm:grid-cols-3">
            <input type="hidden" name="back" value={back} />
            <F label="Pâton" className="sm:col-span-3"><select name="recipe_id" required className={inputCls}>{patons.map((p) => <option key={p.id} value={p.id}>{p.name} (froid : {nb(cold.get(p.id) ?? 0, 0)})</option>)}</select></F>
            <F label="Pâtons produits"><input name="qty" required inputMode="numeric" defaultValue={plan.dough[0]?.toMake || ""} className={inputCls} /></F>
            <F label="DLC pâtons"><input type="date" name="expiry_date" className={inputCls} /></F>
            <div className="flex items-end"><button className={btnCls + " w-full"} disabled={!patons.length}>✓ Valider</button></div>
          </form>
          <p className="mt-2 text-xs text-brun-clair">Décrémente les ingrédients (réserve sèche, pertes incluses) et crée un lot tracé.</p>
        </Card>
        <Card title="Cuisson terminée (1 clic)">
          <form action={bakeDone} className="grid gap-2 sm:grid-cols-3">
            <input type="hidden" name="back" value={back} />
            <F label="Produit" className="sm:col-span-3"><select name="recipe_id" required className={inputCls}>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></F>
            <F label="Enfournés"><input name="baked" required inputMode="numeric" defaultValue={plan.finished[0]?.toBake || ""} className={inputCls} /></F>
            <F label="Ratés (perte)"><input name="failed" inputMode="numeric" defaultValue="0" className={inputCls} /></F>
            <div />
            <F label={label("PREPARATION_ABONNEMENTS")}><input name="PREPARATION_ABONNEMENTS" inputMode="numeric" className={inputCls} /></F>
            <F label={label("REASSORT_DISTRIBUTEURS")}><input name="REASSORT_DISTRIBUTEURS" inputMode="numeric" className={inputCls} /></F>
            <F label={label("EXPEDITION_B2B")}><input name="EXPEDITION_B2B" inputMode="numeric" className={inputCls} /></F>
            <div className="sm:col-span-3"><button className={btnCls + " w-full py-3 text-base"} disabled={!products.length}>🔥 Cuisson terminée</button></div>
          </form>
          <p className="mt-2 text-xs text-brun-clair">Le reste va en VITRINE. Décrémente pâtons crus et emballages, logue la perte cuisson et l&apos;auteur.</p>
        </Card>
      </div>
    </>
  );
}
