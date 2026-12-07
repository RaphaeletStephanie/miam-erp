import { getCtx } from "@/lib/session";
import { loadBp } from "@/lib/data/bp";
import { LEVER_LABEL, LEVER_UNIT, type Lever } from "@/lib/engine";
import { eur, pct, label, nb } from "@/lib/format";
import { PageHeader, Flash, Card, F, Options, Empty, inputCls, btnCls, btnGhost, btnDanger, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { saveScenario, duplicateScenario, activateScenario, deleteScenario, saveAssumption, saveExpense, saveLoan, deleteRow } from "./actions";
import { BpTabs } from "./tabs";
import type { Tables } from "@/types/database";

const MONTHS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];
const LEVERS = Object.entries(LEVER_LABEL) as [Lever, string][];
const FACTOR_HINT: Record<Lever, string> = { COMPTOIR: "jours ouvrés / mois", ABONNEMENT: "remises / mois (hebdo 4,33)", DISTRIBUTEUR: "1 (prix = CA HT / machine / mois)", REVENDEUR: "réassorts / mois", ATELIER_B2C: "1 (prix = CA HT / atelier)", ATELIER_B2G: "1 (prix = CA HT / séance)" };

function AssumptionForm({ a, sid, sellable, workingDays }: { a?: Tables<"bp_assumptions">; sid: string; sellable: { id: string; name: string }[]; workingDays: number }) {
  return (
    <form action={saveAssumption} className="grid gap-2 sm:grid-cols-3 lg:grid-cols-8">
      <input type="hidden" name="scenario_id" value={sid} />{a && <input type="hidden" name="id" value={a.id} />}
      <F label="Levier"><select name="lever" defaultValue={a?.lever ?? "COMPTOIR"} className={inputCls}><Options items={LEVERS} /></select></F>
      <F label="Libellé" className="lg:col-span-2"><input name="label" required defaultValue={a?.label} className={inputCls} /></F>
      <F label="Produit / formule (Module 1)" className="lg:col-span-2"><select name="recipe_id" defaultValue={a?.recipe_id ?? ""} className={inputCls}><Options empty="— moyenne du canal —" items={sellable.map((r) => [r.id, r.name])} /></select></F>
      <F label="Mois de départ"><input name="start_month" defaultValue={a?.start_month ?? 1} className={inputCls} /></F>
      <F label="Volume départ"><input name="volume_start" required defaultValue={a?.volume_start ?? 0} className={inputCls} /></F>
      <F label="Volume cible"><input name="volume_target" required defaultValue={a?.volume_target ?? 0} className={inputCls} /></F>
      <F label="Montée en charge (mois)"><input name="ramp_months" defaultValue={a?.ramp_months ?? 12} className={inputCls} /></F>
      <F label="Multiplicateur mensuel"><input name="monthly_factor" defaultValue={a?.monthly_factor ?? workingDays} className={inputCls} /></F>
      <F label="Prix HT unitaire (vide = Module 1)"><input name="unit_price_ht" defaultValue={a?.unit_price_ht ?? ""} className={inputCls} /></F>
      <F label="COGS % (vide = Module 1)"><input name="cogs_pct" defaultValue={a?.cogs_ratio == null ? "" : nb(a.cogs_ratio * 100)} className={inputCls} /></F>
      <F label="Cookies / vente"><input name="units_per_sale" defaultValue={a?.units_per_sale ?? 1} className={inputCls} /></F>
      <F label="TVA %"><select name="vat_rate" defaultValue={String(a?.vat_rate ?? 5.5)} className={inputCls}><Options items={[["5.5", "5,5"], ["10", "10"], ["20", "20"]]} /></select></F>
      <F label="Délai encaissement (j)"><input name="payment_delay_days" defaultValue={a?.payment_delay_days ?? 0} className={inputCls} /></F>
      <F label="Volumes M1→M60 saisis (option, séparés par ;)" className="lg:col-span-8"><input name="monthly_override" defaultValue={Array.isArray(a?.monthly_override) ? (a!.monthly_override as number[]).join(";") : ""} className={inputCls + " font-mono text-xs"} /></F>
      <div className="lg:col-span-8"><button className={btnCls}>{a ? "Enregistrer" : "Ajouter le levier"}</button></div>
    </form>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const bp = await loadBp(supabase, spGet(sp, "s"));
  if (!bp) return <Empty>Aucun scénario.</Empty>;
  const { scenario: s, scenarios, input, assumptions, raw, cat, warnings, channelAvg } = bp;
  const st = input.settings;
  const sellable = cat.recipes.filter((r) => r.kind !== "PATON" && r.kind !== "COMPOSANT" && r.kind !== "KIT_ATELIER");
  const hid = <input type="hidden" name="scenario_id" value={s.id} />;
  return (
    <>
      <PageHeader title="Business Plan dynamique" subtitle={`Horizon ${s.horizon_months} mois — couplé aux coûts réels (Module 1) et au parc (Module 2).`}>
        <form action={duplicateScenario} className="flex gap-1"><input type="hidden" name="id" value={s.id} /><select name="kind" className={inputCls + " w-32"}><Options items={["PESSIMISTE", "REALISTE", "OPTIMISTE", "PLAN_A", "PLAN_B"].map((k) => [k, label(k)])} /></select><input name="name" placeholder="Nom de la copie" className={inputCls + " w-40"} /><button className={btnGhost}>Dupliquer</button></form>
        {!s.is_active && <form action={activateScenario}><input type="hidden" name="id" value={s.id} /><button className={btnGhost}>★ Référence</button></form>}
      </PageHeader>
      <BpTabs current="/bp" sid={s.id} scenarios={scenarios} />
      <Flash sp={sp} />
      {warnings.length > 0 && <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900">{warnings.map((w) => <div key={w}>⚠ {w}</div>)}</div>}

      <Card title="Hypothèses générales" className="mb-4">
        <form action={saveScenario} className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <input type="hidden" name="id" value={s.id} />
          <F label="Nom"><input name="name" defaultValue={s.name} className={inputCls} /></F>
          <F label="Type"><select name="kind" defaultValue={s.kind} className={inputCls}><Options items={["PESSIMISTE", "REALISTE", "OPTIMISTE", "PLAN_A", "PLAN_B"].map((k) => [k, label(k)])} /></select></F>
          <F label="Démarrage (M1)"><input type="date" name="start_date" defaultValue={s.start_date} className={inputCls} /></F>
          <F label="Horizon (mois)"><select name="horizon_months" defaultValue={String(s.horizon_months)} className={inputCls}><Options items={[["36", "3 ans"], ["48", "4 ans"], ["60", "5 ans"]]} /></select></F>
          <F label="Jours ouvrés / mois"><input name="working_days" defaultValue={st.working_days} className={inputCls} /></F>
          <F label="TVA déclarée"><select name="vat_period" defaultValue={st.vat_period} className={inputCls}><Options items={[["MENSUEL", "Mensuelle"], ["TRIMESTRIEL", "Trimestrielle"]]} /></select></F>
          <F label="Trésorerie d'ouverture"><input name="opening_cash" defaultValue={st.opening_cash} className={inputCls} /></F>
          <F label="Stock initial HT (BFR)"><input name="initial_stock_ht" defaultValue={st.initial_stock_ht} className={inputCls} /></F>
          <F label="Délai fournisseurs (j)"><input name="supplier_payment_days" defaultValue={st.supplier_payment_days} className={inputCls} /></F>
          <F label="TVA achats matières %"><input name="purchase_vat" defaultValue={st.purchase_vat} className={inputCls} /></F>
          <F label="Minutes de production / jour"><input name="production_minutes_per_day" defaultValue={st.production_minutes_per_day} className={inputCls} /></F>
          <F label="Poids pâton (g)"><input name="cookie_weight_g" defaultValue={st.cookie_weight_g} className={inputCls} /></F>
          <div className="lg:col-span-6"><div className="mb-1 text-xs font-medium text-brun-clair">Saisonnalité (coefficient ; 0 = fermé)</div><div className="grid grid-cols-6 gap-1 lg:grid-cols-12">{MONTHS.map((m, i) => <label key={m} className="text-center text-xs">{m}<input name={`season_${i}`} defaultValue={st.seasonality[i]} className={inputCls + " text-center"} /></label>)}</div></div>
          <label className="flex items-center gap-1.5 text-sm lg:col-span-3"><input type="checkbox" name="corporate_tax" defaultChecked={st.corporate_tax} /> Calculer l&apos;IS (taux PME 15 % / 25 %)</label>
          <div className="lg:col-span-6"><button className={btnCls}>Enregistrer</button></div>
        </form>
      </Card>

      <Card title="Leviers de revenus (M1 → M60)" className="mb-4">
        <p className="mb-2 text-xs text-brun-clair">CA mensuel = volume × multiplicateur × prix HT × saisonnalité. Références Module 1 : {LEVERS.map(([k, l]) => `${l} ${channelAvg[k] ? `${eur(channelAvg[k]!.price)} · COGS ${pct(channelAvg[k]!.ratio)}` : "n/d"}`).join(" | ")}</p>
        {assumptions.length === 0 ? <Empty>Aucun levier.</Empty> : (
          <div className="mb-3 overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>Levier</th><th className={th + " text-right"}>Volume</th><th className={th + " text-right"}>× mois</th><th className={th + " text-right"}>Prix HT</th><th className={th + " text-right"}>COGS</th><th className={th}>Source</th><th className={th}></th></tr></thead>
            <tbody>{assumptions.map((a) => {
              const r = raw.assumptions.find((x) => x.id === a.id)!;
              return (
                <tr key={a.id}>
                  <td className={td}><details><summary className="cursor-pointer font-medium">{a.label}</summary><div className="mt-2 w-[min(90vw,1100px)] rounded-md bg-creme p-2"><AssumptionForm a={r} sid={s.id} sellable={sellable} workingDays={st.working_days} /></div></details><div className="text-xs text-brun-clair">{LEVER_LABEL[a.lever]}</div></td>
                  <td className={tdNum}>{nb(a.volume_start)} → {nb(a.volume_target)} <div className="text-xs text-brun-clair">{LEVER_UNIT[a.lever]} · M{a.start_month} +{a.ramp_months} mois</div></td>
                  <td className={tdNum}>{nb(a.monthly_factor)}<div className="text-xs text-brun-clair">{FACTOR_HINT[a.lever]}</div></td>
                  <td className={tdNum}>{eur(a.unit_price_ht)}</td>
                  <td className={tdNum}>{pct(a.cogs_ratio)}</td>
                  <td className={td + " text-xs"}>{a.source}</td>
                  <td className={td}><form action={deleteRow}>{hid}<input type="hidden" name="t" value="a" /><input type="hidden" name="id" value={a.id} /><button className={btnDanger}>×</button></form></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
        <details><summary className="cursor-pointer text-sm font-medium text-brun">+ Ajouter un levier</summary><div className="mt-2"><AssumptionForm sid={s.id} sellable={sellable} workingDays={st.working_days} /></div></details>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Charges fixes, co-gérants & salaires">
          {raw.expenses.length > 0 && <table className="mb-3 w-full"><thead><tr><th className={th}>Charge</th><th className={th + " text-right"}>HT / mois</th><th className={th + " text-right"}>Charges soc.</th><th className={th}>Période</th><th className={th}></th></tr></thead>
            <tbody>{raw.expenses.map((x) => <tr key={x.id}><td className={td}>{x.label}<div className="text-xs text-brun-clair">{label(x.category)} · TVA {nb(x.vat_rate)} %{x.annual_growth_pct ? ` · +${x.annual_growth_pct} %/an` : ""}</div></td><td className={tdNum}>{eur(x.monthly_amount_ht)}</td><td className={tdNum}>{x.social_charges_pct ? `${nb(x.social_charges_pct)} %` : "—"}</td><td className={td + " text-xs"}>M{x.start_month}{x.end_month ? `→M${x.end_month}` : "+"}</td><td className={td}><form action={deleteRow}>{hid}<input type="hidden" name="t" value="x" /><input type="hidden" name="id" value={x.id} /><button className={btnDanger}>×</button></form></td></tr>)}</tbody></table>}
          <form action={saveExpense} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {hid}
            <F label="Catégorie"><select name="category" className={inputCls}><Options items={["LOYER", "ENERGIE", "ASSURANCE", "HONORAIRES", "MARKETING", "TELECOM", "ENTRETIEN", "REMUNERATION_GERANT", "SALAIRE", "AUTRE"].map((c) => [c, label(c)])} /></select></F>
            <F label="Libellé"><input name="label" required className={inputCls} /></F>
            <F label="Montant HT / mois (net si rémunération)"><input name="monthly_amount_ht" required className={inputCls} /></F>
            <F label="TVA %"><select name="vat_rate" defaultValue="20" className={inputCls}><Options items={[["0", "0 (salaires)"], ["5.5", "5,5"], ["10", "10"], ["20", "20"]]} /></select></F>
            <F label="Charges sociales %"><input name="social_charges_pct" defaultValue="0" className={inputCls} /></F>
            <F label="Du mois"><input name="start_month" defaultValue="1" className={inputCls} /></F>
            <F label="Au mois (vide = fin)"><input name="end_month" className={inputCls} /></F>
            <F label="Hausse annuelle %"><input name="annual_growth_pct" defaultValue="0" className={inputCls} /></F>
            <button className={btnCls + " col-span-2 sm:col-span-4"}>Ajouter</button>
          </form>
        </Card>
        <Card title="Financements">
          {raw.loans.length > 0 && <table className="mb-3 w-full"><thead><tr><th className={th}>Ressource</th><th className={th + " text-right"}>Montant</th><th className={th}>Conditions</th><th className={th}></th></tr></thead>
            <tbody>{raw.loans.map((l) => <tr key={l.id}><td className={td}>{l.label}<div className="text-xs text-brun-clair">{label(l.kind)}</div></td><td className={tdNum}>{eur(l.amount, 0)}</td><td className={td + " text-xs"}>M{l.start_month}{l.duration_months ? ` · ${l.duration_months} mois · ${nb(l.annual_rate_pct)} %${l.deferral_months ? ` · différé ${l.deferral_months}` : ""}` : ""}</td><td className={td}><form action={deleteRow}>{hid}<input type="hidden" name="t" value="l" /><input type="hidden" name="id" value={l.id} /><button className={btnDanger}>×</button></form></td></tr>)}</tbody></table>}
          <form action={saveLoan} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {hid}
            <F label="Type"><select name="kind" className={inputCls}><Options items={["APPORT", "PRET_HONNEUR", "EMPRUNT_BANCAIRE", "SUBVENTION"].map((c) => [c, label(c)])} /></select></F>
            <F label="Libellé"><input name="label" required className={inputCls} /></F>
            <F label="Montant"><input name="amount" required className={inputCls} /></F>
            <F label="Mois de versement"><input name="start_month" defaultValue="1" className={inputCls} /></F>
            <F label="Taux annuel %"><input name="annual_rate_pct" defaultValue="0" className={inputCls} /></F>
            <F label="Durée (mois)"><input name="duration_months" defaultValue="0" className={inputCls} /></F>
            <F label="Différé (mois)"><input name="deferral_months" defaultValue="0" className={inputCls} /></F>
            <button className={btnCls + " self-end"}>Ajouter</button>
          </form>
        </Card>
      </div>
      <Card title="Investissements & leasing (Module 2, lecture seule)" className="mt-4">
        {input.equipments.length === 0 ? <Empty>Aucun équipement.</Empty> : <table className="w-full"><tbody>{input.equipments.map((e) => <tr key={e.name + e.commissioning_date}><td className={td}>{e.name}</td><td className={td}>{label(e.status)} · {label(e.financing)}</td><td className={tdNum}>{e.financing === "LEASING" ? `${eur(e.monthly_payment_ht)} / mois` : eur(e.capex_ht, 0)}</td><td className={td + " text-xs"}>{e.commissioning_date ?? "M1"} · {e.amortization_months ?? (e.financing === "LEASING" ? "durée ?" : "60 par défaut")} mois</td></tr>)}</tbody></table>}
      </Card>
      <form action={deleteScenario} className="mt-4"><input type="hidden" name="id" value={s.id} /><button className={btnDanger}>Supprimer ce scénario</button></form>
    </>
  );
}
