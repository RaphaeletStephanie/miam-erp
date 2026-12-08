import Link from "next/link";
import { notFound } from "next/navigation";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { workshopProfit, type WorkshopProfit } from "@/lib/engine";
import { eur, nb, pct } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, F, Badge, MatiereBadge, inputCls, btnCls, btnGhost, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { SalesTabs } from "../../tabs";
import { WorkshopForm } from "../workshop-form";

const numParam = (sp: SP, k: string) => {
  const v = spGet(sp, k);
  if (v == null || v.trim() === "") return null;
  const x = Number(v.replace(",", "."));
  return isFinite(x) && x >= 0 ? x : null;
};

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { supabase } = await getCtx();
  const [cat, wR, eR] = await Promise.all([
    loadCatalog(supabase),
    supabase.from("workshops").select("*").eq("id", id).maybeSingle(),
    supabase.from("equipments").select("id,name,type,workstations").in("type", ["FOUR", "POSTE_ATELIER", "FROID", "PETRIN", "AUTRE"]),
  ]);
  const w = wR.data;
  if (!w) notFound();
  const kitRecipe = w.kit_recipe_id ? cat.byId.get(w.kit_recipe_id) ?? null : null;
  const kits = cat.recipes.filter((r) => r.kind === "KIT_ATELIER");
  const ref = workshopProfit(w, kitRecipe);

  const simPrice = numParam(sp, "prix"), simCount = numParam(sp, "effectif");
  const simulated = simPrice != null || simCount != null;
  const sim = simulated ? workshopProfit({ ...w, price_ht: simPrice ?? w.price_ht }, kitRecipe, simCount ?? w.max_participants) : null;

  const perPers = w.pricing === "PAR_PERSONNE";
  const rows: { label: string; base: string; get: (r: WorkshopProfit) => number; sign?: 1 | -1; strong?: boolean }[] = [
    { label: "Chiffre d'affaires HT", base: perPers ? `${eur(w.price_ht)} × participants` : "forfait, quel que soit l'effectif", get: (r) => r.revenue, strong: true },
    { label: "Kits participant", base: kitRecipe ? `${kitRecipe.name} · ${eur(ref.kitPerParticipant)} / pers.` : "aucun kit", get: (r) => r.kit, sign: -1 },
    { label: "Consommables (toques…)", base: `${eur(w.kit_extra_cost_ht)} / pers.`, get: (r) => r.extra, sign: -1 },
    { label: "Énergie four", base: `${w.oven_minutes} min × ${eur(w.oven_cost_per_hour_ht)} / h`, get: (r) => r.energy, sign: -1 },
    { label: "Frais fixes de séance", base: "linge, entretien, impressions…", get: (r) => r.session, sign: -1 },
    { label: "Marge sur coûts directs", base: "", get: (r) => r.directMargin, strong: true },
    { label: "Temps animateurs", base: `(${w.duration_minutes} + ${w.prep_minutes} min) × ${w.staff_count} × ${eur(w.labor_rate_ht)} / h`, get: (r) => r.labor, sign: -1 },
    { label: "Quote-part charges fixes", base: "loyer, assurance… par séance", get: (r) => r.overhead, sign: -1 },
    { label: "Résultat de la séance", base: "", get: (r) => r.net, strong: true },
  ];
  const counts = [...new Set([w.max_participants, Math.round(w.max_participants * 0.75), Math.round(w.max_participants * 0.5), 12].filter((x) => x > 0 && x <= w.max_participants))].sort((a, b) => b - a);
  const tone = (v: number) => (v < 0 ? "red" : "green") as "red" | "green";

  return (
    <>
      <PageHeader title={w.name} subtitle={`Rentabilité calculée à l'effectif maximum (${w.max_participants}). ${perPers ? "Tarif par personne." : "Forfait : un groupe plus petit ne change pas le prix, il économise kits et consommables."}`}>
        <Link href="/ventes/ateliers" className={btnGhost}>← Ateliers</Link>
      </PageHeader>
      <SalesTabs current="/ventes/ateliers" />
      <Flash sp={sp} />

      {ref.missing.length > 0 && (
        <div role="alert" className="mb-4 rounded-lg border-l-4 border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <b>Résultat surestimé, données manquantes :</b> {ref.missing.join(" · ")}. À renseigner dans « Paramètres de coût » en bas de page.
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Kpi label="CA HT / séance" value={eur(ref.revenue)} hint={`${eur(ref.revenuePerParticipant)} / enfant`} />
        <Kpi label="Coût complet" value={eur(ref.fullCost)} hint={`${eur(ref.costPerParticipant)} / enfant`} />
        <Kpi label="Résultat / séance" value={eur(ref.net)} hint={pct(ref.netRate, 0) + " du CA"} tone={tone(ref.net)} />
        <Kpi label="Gain par heure travaillée" value={eur(ref.earnedPerHour)} hint={`${nb(ref.hours, 2)} h au total, avant rémunération`} />
        <Kpi label={perPers ? "Prix plancher / pers." : "Prix plancher (forfait)"} value={eur(ref.breakEvenPriceHt)} hint="résultat = 0" tone={w.price_ht < ref.breakEvenPriceHt ? "red" : undefined} />
        <div className="rounded-2xl border border-bord/80 bg-white p-3.5">
          <div className="text-xs font-medium text-brun-clair">Part matière (kits)</div>
          <div className="mt-2"><MatiereBadge ratio={ref.materialRatio} withPct /></div>
          <div className="mt-1 text-xs text-brun-clair">échelle produits, indicative</div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Détail d'une séance" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className={th}>Poste</th><th className={th}>Base de calcul</th><th className={th + " text-right"}>Référence ({ref.participants})</th>{sim && <th className={th + " text-right"}>Simulation ({sim.participants})</th>}<th className={th + " text-right"}>% CA</th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const v = r.get(ref), sv = sim ? r.get(sim) : null;
                  return (
                    <tr key={r.label} className={r.strong ? "bg-creme/40 font-semibold" : ""}>
                      <td className={td}>{r.label}</td>
                      <td className={td + " text-xs text-brun-clair"}>{r.base}</td>
                      <td className={tdNum}>{r.sign === -1 && v ? "−" : ""}{eur(v)}</td>
                      {sim && <td className={tdNum}>{r.sign === -1 && sv ? "−" : ""}{eur(sv)}</td>}
                      <td className={tdNum + " text-xs"}>{ref.revenue > 0 ? pct(v / ref.revenue, 0) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!perPers && <p className="mt-2 text-xs text-brun-clair">Chaque enfant absent fait économiser {eur(ref.savingPerAbsent)} (kit + consommables) ; le prix reste {eur(w.price_ht)} HT.</p>}
        </Card>

        <div className="space-y-4">
          <Card title="Et si…">
            <form method="get" className="grid grid-cols-2 gap-2">
              <F label={perPers ? "Prix HT / pers." : "Prix HT forfait"}><input name="prix" defaultValue={simPrice ?? w.price_ht} inputMode="decimal" className={inputCls} /></F>
              <F label="Effectif présent"><input name="effectif" defaultValue={simCount ?? w.max_participants} inputMode="numeric" className={inputCls} /></F>
              <button className={btnCls}>Simuler</button>
              {simulated && <Link href={`/ventes/ateliers/${w.id}`} className={btnGhost}>Effacer</Link>}
            </form>
            {sim && <p className="mt-2 text-sm">Résultat simulé : <b className={sim.net < 0 ? "text-red-700" : "text-green-700"}>{eur(sim.net)}</b> ({sim.net >= ref.net ? "+" : ""}{eur(sim.net - ref.net)} vs référence). Rien n&apos;est enregistré.</p>}
          </Card>
          <Card title="Selon l'effectif présent">
            <table className="w-full">
              <thead><tr><th className={th + " text-right"}>Enfants</th><th className={th + " text-right"}>CA</th><th className={th + " text-right"}>Coût</th><th className={th + " text-right"}>Résultat</th></tr></thead>
              <tbody>{counts.map((c) => { const r = workshopProfit(w, kitRecipe, c); return (
                <tr key={c}><td className={tdNum}>{c}{c === w.max_participants ? <Badge tone="brun">réf.</Badge> : null}</td><td className={tdNum}>{eur(r.revenue)}</td><td className={tdNum}>{eur(r.fullCost)}</td><td className={tdNum + (r.net < 0 ? " text-red-700" : "")}>{eur(r.net)}</td></tr>
              ); })}</tbody>
            </table>
          </Card>
        </div>
      </div>

      <Card title="Paramètres de coût" className="mt-4">
        <WorkshopForm w={w} kits={kits} eqs={eR.data ?? []} back={`/ventes/ateliers/${w.id}`} />
      </Card>
    </>
  );
}
