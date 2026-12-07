import Link from "next/link";
import { getCtx } from "@/lib/session";
import { buildPlan } from "@/lib/data/production";
import { nb, label, date, shiftDays } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, Empty, F, inputCls, btnCls, btnGhost, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { doughDone, bakeDone, freezeThaw } from "./actions";
import { isIntermediate } from "@/lib/engine";

const SOURCES = ["BOUTIQUE", "ABONNEMENTS", "DISTRIBUTEURS", "REVENDEURS", "ATELIERS"] as const;
const SRC_LABEL: Record<string, string> = { BOUTIQUE: "Boutique", ABONNEMENTS: "Abonnements", DISTRIBUTEURS: "Distributeurs", REVENDEURS: "Revendeurs", ATELIERS: "Kits ateliers" };

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tomorrow = shiftDays(1).toISOString().slice(0, 10);
  const day = spGet(sp, "jour") ?? tomorrow;
  const { supabase } = await getCtx();
  const { plan, cat, machineNeeds, stock } = await buildPlan(supabase, day);
  const back = `/production?jour=${day}`;
  const preps = cat.recipes.filter((r) => isIntermediate(r.kind) && r.is_active).sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  const products = cat.recipes.filter((r) => r.kind === "PRODUIT_FINI" && r.is_active);
  const cold = stock.sum((r) => r.zone === "FROID_CRU" && r.recipe_id != null);
  const frozen = stock.sum((r) => r.zone === "SURGELE" && r.recipe_id != null);
  const prepOpt = (p: (typeof preps)[number]) => <option key={p.id} value={p.id}>{p.kind === "PATON" ? "N1" : "N2"} · {p.name} (frais : {nb(cold.get(p.id) ?? 0, 0)} · surgelé : {nb(frozen.get(p.id) ?? 0, 0)})</option>;
  return (
    <>
      <PageHeader title="Production" subtitle="N3 à cuire → N2 préparations → N1 pâtons (stocks frais puis surgelé déduits) · Jour J : cuisson 1-clic.">
        <form className="flex items-end gap-2"><F label="Jour de vente J"><input type="date" name="jour" defaultValue={day} className={inputCls} /></F><button className={btnGhost}>Calculer</button></form>
        <Link href="/production/planning" className={btnGhost}>Planning croisé</Link>
      </PageHeader>
      <Flash sp={sp} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Cookies à cuire (J)" value={nb(plan.cookiesToBake, 0)} hint={`pour le ${date(day)}`} />
        <Kpi label="Pâte à pétrir (N1)" value={`${nb(plan.totalDoughKg, 1)} kg`} hint={`+ ${nb(plan.totalPrepKg, 1)} kg de préparations N2`} />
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

      <Card title="2. Préparations N2 et pâtons N1 — stock frais puis surgelé déduits" className="mb-4">
        {plan.intermediates.length === 0 ? <Empty>Aucune préparation nécessaire.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>Niveau</th><th className={th}>Préparation</th><th className={th + " text-right"}>Besoin</th><th className={th + " text-right"}>Stock frais</th><th className={th + " text-right"}>Surgelé</th><th className={th + " text-right"}>À décongeler</th><th className={th + " text-right"}>À fabriquer</th><th className={th + " text-right"}>Masse (kg)</th></tr></thead>
            <tbody>{plan.intermediates.map((d) => <tr key={d.recipeId}><td className={td}>{d.kind === "PATON" ? "N1" : "N2"}</td><td className={td}>{d.name}</td><td className={tdNum}>{d.needed}</td><td className={tdNum}>{nb(d.freshStock, 0)}</td><td className={tdNum}>{nb(d.frozenStock, 0)}</td><td className={tdNum}>{d.toThaw || ""}</td><td className={tdNum + " font-semibold text-brun"}>{d.toMake}</td><td className={tdNum}>{d.weightKnown ? nb(d.massKg, 2) : <span className="text-xs text-amber-700">poids ?</span>}</td></tr>)}</tbody>
          </table></div>
        )}
        <p className="mt-2 text-xs text-brun-clair">Calcul en cascade : une préparation N2 à fabriquer génère ses propres besoins (N1, autres N2). Ordre de fabrication conseillé : de bas en haut du tableau.</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid gap-4">
        <Card title="Fabrication N1 / N2 terminée">
          <form action={doughDone} className="grid gap-2 sm:grid-cols-3">
            <input type="hidden" name="back" value={back} />
            <F label="Pâton ou préparation" className="sm:col-span-3"><select name="recipe_id" required className={inputCls}>{preps.map(prepOpt)}</select></F>
            <F label="Unités réussies"><input name="qty" required inputMode="numeric" defaultValue={plan.intermediates.at(-1)?.toMake || ""} className={inputCls} /></F>
            <F label="Perdues (fabrication)"><input name="lost" inputMode="numeric" defaultValue="0" className={inputCls} /></F>
            <F label="Stockage"><select name="zone" className={inputCls}><option value="FROID_CRU">Froid (frais)</option><option value="SURGELE">Surgelé</option></select></F>
            <F label="DLC / DDM"><input type="date" name="expiry_date" className={inputCls} /></F>
            <div className="flex items-end sm:col-span-2"><button className={btnCls + " w-full"} disabled={!preps.length}>✓ Valider</button></div>
          </form>
          <p className="mt-2 text-xs text-brun-clair">Décrémente les matières (réserve sèche, pertes incluses) et les sous-préparations N1 / N2 en froid ; lot tracé.</p>
        </Card>
        <Card title="Congélation / décongélation">
          <form action={freezeThaw} className="grid gap-2 sm:grid-cols-3">
            <input type="hidden" name="back" value={back} />
            <F label="Pâton ou préparation" className="sm:col-span-3"><select name="recipe_id" required className={inputCls}>{preps.map(prepOpt)}</select></F>
            <F label="Sens"><select name="direction" className={inputCls}><option value="CONGELER">Congeler (frais → surgelé)</option><option value="DECONGELER">Décongeler (surgelé → frais)</option></select></F>
            <F label="Quantité"><input name="qty" required inputMode="numeric" className={inputCls} /></F>
            <F label="Nouvelle DLC / DDM"><input type="date" name="expiry_date" className={inputCls} /></F>
            <div className="sm:col-span-3"><button className={btnGhost + " w-full"} disabled={!preps.length}>Enregistrer le transfert</button></div>
          </form>
        </Card>
        </div>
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
