import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadBp } from "@/lib/data/bp";
import { runBusinessPlan, LEVER_LABEL, PAYROLL, expenseMonthlyForYear, type Lever } from "@/lib/engine";
import { eur, pct, label, nb } from "@/lib/format";
import { PageHeader, Flash, Card, Options, Empty, Tip, Badge, inputCls, btnCls, btnGhost, btnDanger, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { saveScenario, duplicateScenario, activateScenario, deleteScenario, saveAssumption, saveExpense, saveExpenseYears, saveLoan, deleteRow } from "../actions";
import { BpNav, FT, HELP, monthLabel, unitOf } from "../ui";
import type { Tables } from "@/types/database";

const MONTHS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];
const LEVERS = Object.entries(LEVER_LABEL) as [Lever, string][];
const SECTIONS = [
  { k: "ventes", l: "1. Ventes", h: "Ce que vous pensez vendre, canal par canal, mois après mois." },
  { k: "charges", l: "2. Charges & rémunérations", h: "Frais fixes et rémunérations, année par année." },
  { k: "financement", l: "3. Investissements & financements", h: "Matériel à acheter et argent mobilisé pour le payer." },
  { k: "general", l: "4. Paramètres du scénario", h: "Calendrier, saisonnalité, TVA, présentation." },
];
const EXPENSE_CATS = ["LOYER", "ENERGIE", "ASSURANCE", "HONORAIRES", "MARKETING", "TELECOM", "ENTRETIEN", "REMUNERATION_GERANT", "SALAIRE", "AUTRE"];


type Ctx = { sid: string; section: string };
function Hidden({ sid, section }: Ctx) {
  return <><input type="hidden" name="scenario_id" value={sid} /><input type="hidden" name="section" value={section} /></>;
}

function AssumptionForm({ a, ctx, sellable, workingDays }: { a?: Tables<"bp_assumptions">; ctx: Ctx; sellable: { id: string; name: string }[]; workingDays: number }) {
  return (
    <form action={saveAssumption} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <Hidden {...ctx} />{a && <input type="hidden" name="id" value={a.id} />}
      <FT label="Canal" help={HELP.lever}><select name="lever" defaultValue={a?.lever ?? "COMPTOIR"} className={inputCls}><Options items={LEVERS} /></select></FT>
      <FT label="Libellé (unité entre parenthèses)" help="Nom de la ligne. Mettez l'unité du volume entre parenthèses à la fin, ex. « Cookies au comptoir (cookies / jour) » : elle est reprise partout." className="lg:col-span-3"><input name="label" required defaultValue={a?.label} className={inputCls} /></FT>
      <FT label="Produit du Référentiel" help={HELP.recipe} className="lg:col-span-2"><select name="recipe_id" defaultValue={a?.recipe_id ?? ""} className={inputCls}><Options empty="— moyenne du canal —" items={sellable.map((r) => [r.id, r.name])} /></select></FT>
      <fieldset className="grid gap-3 rounded-xl border border-bord/70 bg-creme/40 p-3 sm:col-span-2 sm:grid-cols-4 lg:col-span-6">
        <legend className="px-1 text-xs font-semibold text-brun">Volumes et montée en charge</legend>
        <FT label="Mois de démarrage" help={HELP.start_month}><input name="start_month" inputMode="numeric" defaultValue={a?.start_month ?? 1} className={inputCls} /></FT>
        <FT label="Volume au démarrage" help={HELP.volume_start}><input name="volume_start" inputMode="decimal" required defaultValue={a?.volume_start ?? 0} className={inputCls} /></FT>
        <FT label="Volume de croisière" help={HELP.volume_target}><input name="volume_target" inputMode="decimal" required defaultValue={a?.volume_target ?? 0} className={inputCls} /></FT>
        <FT label="Montée en charge (mois)" help={HELP.ramp_months}><input name="ramp_months" inputMode="numeric" defaultValue={a?.ramp_months ?? 24} className={inputCls} /></FT>
      </fieldset>
      <FT label="Multiplicateur mensuel" help={HELP.monthly_factor}><input name="monthly_factor" inputMode="decimal" defaultValue={a?.monthly_factor ?? workingDays} className={inputCls} /></FT>
      <FT label="Prix HT d'une vente (vide = Référentiel)" help={HELP.unit_price_ht}><input name="unit_price_ht" inputMode="decimal" defaultValue={a?.unit_price_ht ?? ""} className={inputCls} /></FT>
      <FT label="Coût matière % (vide = Référentiel)" help={HELP.cogs}><input name="cogs_pct" inputMode="decimal" defaultValue={a?.cogs_ratio == null ? "" : nb(a.cogs_ratio * 100)} className={inputCls} /></FT>
      <FT label="Coût variable / vente HT (expédition…)" help={HELP.extra_cost}><input name="extra_cost_per_sale_ht" inputMode="decimal" defaultValue={a?.extra_cost_per_sale_ht ?? 0} className={inputCls} /></FT>
      <FT label="Cookies par vente" help={HELP.units_per_sale}><input name="units_per_sale" inputMode="decimal" defaultValue={a?.units_per_sale ?? 1} className={inputCls} /></FT>
      <FT label="TVA %" help={HELP.vat_rate}><select name="vat_rate" defaultValue={String(a?.vat_rate ?? 5.5)} className={inputCls}><Options items={[["5.5", "5,5"], ["10", "10"], ["20", "20"]]} /></select></FT>
      <FT label="Délai d'encaissement (jours)" help={HELP.payment_delay}><input name="payment_delay_days" inputMode="numeric" defaultValue={a?.payment_delay_days ?? 0} className={inputCls} /></FT>
      <FT label="Justification pour la banque" help={HELP.rationale} className="sm:col-span-2 lg:col-span-6"><textarea name="rationale" rows={2} defaultValue={a?.rationale ?? ""} placeholder="Ex. : passage estimé, comparaison avec une biscuiterie de village, précommandes, test de marché…" className={inputCls} /></FT>
      <details className="sm:col-span-2 lg:col-span-6"><summary className="cursor-pointer text-xs text-brun-clair">Option avancée : volumes saisis mois par mois</summary>
        <FT label="Volumes M1;M2;M3… (remplacent la montée en charge)" help={HELP.override} className="mt-2"><input name="monthly_override" defaultValue={Array.isArray(a?.monthly_override) ? (a!.monthly_override as number[]).join(";") : ""} className={inputCls + " font-mono text-xs"} /></FT>
      </details>
      <div className="sm:col-span-2 lg:col-span-6"><button className={btnCls}>{a ? "Enregistrer" : "Ajouter la ligne de ventes"}</button></div>
    </form>
  );
}

function ExpenseForm({ x, ctx, years }: { x?: Tables<"bp_expenses">; ctx: Ctx; years: number }) {
  const ya = Array.isArray(x?.yearly_amounts) ? (x!.yearly_amounts as (number | null)[]) : [];
  const payrollDefault = x ? PAYROLL.has(x.category) : false;
  return (
    <form action={saveExpense} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <Hidden {...ctx} />{x && <input type="hidden" name="id" value={x.id} />}
      <FT label="Nature" help={HELP.category}><select name="category" defaultValue={x?.category ?? "AUTRE"} className={inputCls}><Options items={EXPENSE_CATS.map((c) => [c, label(c)])} /></select></FT>
      <FT label="Libellé" className="lg:col-span-3"><input name="label" required defaultValue={x?.label} className={inputCls} /></FT>
      <FT label={payrollDefault ? "Net mensuel (règle générale)" : "Montant HT / mois"} help={HELP.monthly_amount}><input name="monthly_amount_ht" inputMode="decimal" required defaultValue={x?.monthly_amount_ht ?? 0} className={inputCls} /></FT>
      <FT label="Hausse annuelle %" help={HELP.growth}><input name="annual_growth_pct" inputMode="decimal" defaultValue={x?.annual_growth_pct ?? 0} className={inputCls} /></FT>
      <fieldset className="grid gap-3 rounded-xl border border-bord/70 bg-creme/40 p-3 sm:col-span-2 sm:grid-cols-5 lg:col-span-6">
        <legend className="inline-flex items-center gap-1 px-1 text-xs font-semibold text-brun">Montant mensuel par année (facultatif)<Tip>{HELP.yearly_amounts}</Tip></legend>
        {Array.from({ length: years }, (_, i) => <FT key={i} label={`Année ${i + 1}`}><input name={`year_${i}`} inputMode="decimal" defaultValue={ya[i] ?? ""} placeholder="—" className={inputCls} /></FT>)}
      </fieldset>
      <FT label="Charges sociales % du net" help={HELP.social_charges}><input name="social_charges_pct" inputMode="decimal" defaultValue={x?.social_charges_pct ?? 0} className={inputCls} /></FT>
      <FT label="TVA %" help={HELP.expense_vat}><select name="vat_rate" defaultValue={String(x?.vat_rate ?? 20)} className={inputCls}><Options items={[["0", "0"], ["5.5", "5,5"], ["10", "10"], ["20", "20"]]} /></select></FT>
      <FT label="Du mois" help={HELP.expense_period}><input name="start_month" inputMode="numeric" defaultValue={x?.start_month ?? 1} className={inputCls} /></FT>
      <FT label="Au mois (vide = fin)" help={HELP.expense_period}><input name="end_month" inputMode="numeric" defaultValue={x?.end_month ?? ""} className={inputCls} /></FT>
      <FT label="Justification / source" help={HELP.rationale} className="sm:col-span-2"><input name="rationale" defaultValue={x?.rationale ?? ""} placeholder="Devis, bail, tarif…" className={inputCls} /></FT>
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2 lg:col-span-6">
        <button className={btnCls}>{x ? "Enregistrer" : "Ajouter"}</button>
        <label className="inline-flex items-center gap-2 text-sm text-brun"><input type="checkbox" name="all_scenarios" className="h-4 w-4 accent-caramel" />
          {x ? "Appliquer aussi aux autres scénarios" : "Ajouter aussi aux autres scénarios"}<Tip>{x ? "La même charge (même libellé et même nature avant modification) est mise à jour dans tous les scénarios. Si elle n'existe pas dans un scénario, elle y est ajoutée." : "La charge est créée à l'identique dans tous les scénarios."}</Tip></label>
      </div>
    </form>
  );
}

/** Formulaire de saisie rapide d'une ligne (les champs « année » sont dans les cellules, reliés par l'attribut form). */
function YearsSave({ ctx, id }: { ctx: Ctx; id: string }) {
  return (
    <form id={`yrs-${id}`} action={saveExpenseYears} className="flex flex-col items-start gap-1"><Hidden {...ctx} /><input type="hidden" name="id" value={id} />
      <button className={btnCls + " px-2.5 py-1 text-xs"}>Enregistrer</button>
      <label className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-brun-clair"><input type="checkbox" name="all_scenarios" className="h-3.5 w-3.5 accent-caramel" />3 scénarios</label>
    </form>
  );
}
function YearInput({ id, k, x }: { id: string; k: number; x: Tables<"bp_expenses"> }) {
  const ya = Array.isArray(x.yearly_amounts) ? (x.yearly_amounts as (number | null)[]) : [];
  const e = { ...x, monthly_amount_ht: Number(x.monthly_amount_ht), annual_growth_pct: Number(x.annual_growth_pct), social_charges_pct: Number(x.social_charges_pct), vat_rate: Number(x.vat_rate), yearly_amounts: ya };
  const v = Math.round(expenseMonthlyForYear(e, k) * 100) / 100;
  return <input form={`yrs-${id}`} name={`year_${k}`} inputMode="decimal" defaultValue={v} aria-label={`Montant mensuel année ${k + 1}`} className={inputCls + " w-24 text-right tabular-nums"} />;
}

function ExpenseDel({ ctx, id }: { ctx: Ctx; id: string }) {
  return (
    <form action={deleteRow} className="flex flex-col items-end gap-1"><Hidden {...ctx} /><input type="hidden" name="t" value="x" /><input type="hidden" name="id" value={id} />
      <button name="scope" value="one" className={btnDanger}>Supprimer</button>
      <button name="scope" value="all" className={btnDanger + " whitespace-nowrap"} title="Supprime la charge de même libellé et même nature dans tous les scénarios">Suppr. partout</button>
    </form>
  );
}

function LoanForm({ l, ctx }: { l?: Tables<"bp_loans">; ctx: Ctx }) {
  return (
    <form action={saveLoan} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Hidden {...ctx} />{l && <input type="hidden" name="id" value={l.id} />}
      <FT label="Type" help={HELP.loan_kind}><select name="kind" defaultValue={l?.kind ?? "EMPRUNT_BANCAIRE"} className={inputCls}><Options items={["APPORT", "PRET_HONNEUR", "EMPRUNT_BANCAIRE", "SUBVENTION"].map((c) => [c, label(c)])} /></select></FT>
      <FT label="Libellé" className="lg:col-span-2"><input name="label" required defaultValue={l?.label} className={inputCls} /></FT>
      <FT label="Montant (€)"><input name="amount" inputMode="decimal" required defaultValue={l?.amount} className={inputCls} /></FT>
      <FT label="Mois de versement" help={HELP.loan_month}><input name="start_month" inputMode="numeric" defaultValue={l?.start_month ?? 1} className={inputCls} /></FT>
      <FT label="Taux annuel %" help={HELP.loan_rate}><input name="annual_rate_pct" inputMode="decimal" defaultValue={l?.annual_rate_pct ?? 0} className={inputCls} /></FT>
      <FT label="Durée (mois)" help={HELP.loan_duration}><input name="duration_months" inputMode="numeric" defaultValue={l?.duration_months ?? 0} className={inputCls} /></FT>
      <FT label="Différé (mois)" help={HELP.loan_deferral}><input name="deferral_months" inputMode="numeric" defaultValue={l?.deferral_months ?? 0} className={inputCls} /></FT>
      <div className="sm:col-span-2 lg:col-span-4"><button className={btnCls}>{l ? "Enregistrer" : "Ajouter"}</button></div>
    </form>
  );
}

function DelBtn({ ctx, t, id }: { ctx: Ctx; t: "a" | "x" | "l"; id: string }) {
  return <form action={deleteRow}><Hidden {...ctx} /><input type="hidden" name="t" value={t} /><input type="hidden" name="id" value={id} /><button className={btnDanger} aria-label="Supprimer">Supprimer</button></form>;
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const bp = await loadBp(supabase, spGet(sp, "s"));
  if (!bp) return <Empty>Aucun scénario.</Empty>;
  const { scenario: s, scenarios, input, assumptions, raw, warnings, sellable } = bp;
  const section = SECTIONS.some((x) => x.k === spGet(sp, "section")) ? spGet(sp, "section")! : "ventes";
  const ctx = { sid: s.id, section };
  const r = runBusinessPlan(input);
  const st = input.settings;
  const NY = r.years.length;
  const yh = r.years.map((y) => <th key={y.year} className={th + " text-right"}>An {y.year}</th>);

  return (
    <>
      <PageHeader title="Hypothèses du Business Plan" subtitle={`${s.name} · ouverture ${monthLabel(s.start_date, 1).split(" · ")[1]} · ${s.horizon_months / 12} ans. Tout est en € HT sauf mention.`} />
      <BpNav current="/bp/hypotheses" sid={s.id} scenarios={scenarios} extra={`&section=${section}`} />
      <Flash sp={sp} />
      <nav className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="Sections des hypothèses">
        {SECTIONS.map((x) => (
          <Link key={x.k} href={`/bp/hypotheses?s=${s.id}&section=${x.k}`} aria-current={x.k === section ? "page" : undefined}
            className={`rounded-xl border p-3 transition-colors ${x.k === section ? "border-caramel bg-white shadow-sm" : "border-bord bg-white/60 hover:bg-white"}`}>
            <div className="font-display text-sm font-semibold text-brun">{x.l}</div><div className="text-xs text-brun-clair">{x.h}</div>
          </Link>
        ))}
      </nav>
      {warnings.length > 0 && <div className="mb-4 rounded-lg border-l-4 border-amber-400 bg-amber-50 p-2 text-sm text-amber-900">{warnings.map((w) => <div key={w}>⚠ {w}</div>)}</div>}

      {section === "ventes" && (
        <>
          <div className="mb-4 rounded-xl border border-bord bg-white p-3 text-sm text-brun-clair">
            <strong className="text-brun">Comment c&apos;est calculé :</strong> ventes du mois = volume du mois × multiplicateur × coefficient de saisonnalité ; CA = ventes × prix HT.
            Le volume part du <em>volume au démarrage</em> et monte régulièrement jusqu&apos;au <em>volume de croisière</em> pendant la <em>montée en charge</em>. Ouvrez une ligne pour la modifier.
          </div>
          {LEVERS.map(([lev, levLabel]) => {
            const rows = assumptions.map((a, i) => ({ a, i })).filter((x) => x.a.lever === lev);
            if (!rows.length) return null;
            const tot = r.years.map((y) => y.byLever[lev]);
            return (
              <Card key={lev} title={levLabel} className="mb-4" actions={<span className="text-sm tabular-nums text-brun-clair">{r.years.map((y, i) => `An ${y.year} : ${eur(tot[i], 0)}`).join(" · ")}</span>}>
                <div className="overflow-x-auto"><table className="w-full">
                  <thead><tr><th className={th}>Ligne</th><th className={th}>Montée en charge</th><th className={th + " text-right"}>Prix HT · matière</th>{yh}<th className={th}></th></tr></thead>
                  <tbody>{rows.map(({ a, i }) => {
                    const rr = raw.assumptions.find((x) => x.id === a.id)!;
                    const L = r.lines.sales[i];
                    const u = unitOf(a.label, a.lever);
                    return (
                      <tr key={a.id}>
                        <td className={td + " min-w-[16rem]"}>
                          <details>
                            <summary className="cursor-pointer font-medium text-brun">{a.label}</summary>
                            <div className="mt-2 w-[min(88vw,1050px)] rounded-xl border border-bord bg-white p-3 shadow-sm"><AssumptionForm a={rr} ctx={ctx} sellable={sellable} workingDays={st.working_days} /></div>
                          </details>
                          <div className="text-xs text-brun-clair">{a.source}{a.rationale ? ` · ${a.rationale}` : ""}</div>
                          {!a.rationale && <Badge tone="amber">justification à écrire</Badge>}
                        </td>
                        <td className={td + " text-xs"}>
                          <div><strong className="text-sm">{nb(a.volume_start)} → {nb(a.volume_target)}</strong> {u}</div>
                          <div className="text-brun-clair">dès {monthLabel(s.start_date, a.start_month)} · croisière {monthLabel(s.start_date, L.preview.cruiseMonth)}</div>
                          <div className="text-brun-clair">moyenne : {L.byYear.map((b, k) => `an ${k + 1} ${nb(b.avgVolume, 1)}`).join(" · ")}</div>
                        </td>
                        <td className={tdNum + " text-xs"}><div className="text-sm">{eur(a.unit_price_ht)}</div>{pct(a.cogs_ratio)} matière<div className="text-brun-clair">× {nb(a.monthly_factor)} / mois</div></td>
                        {L.byYear.map((b, k) => <td key={k} className={tdNum}>{eur(b.revenue, 0)}<div className="text-xs text-brun-clair">{nb(b.sales, 0)} ventes</div></td>)}
                        <td className={td}><DelBtn ctx={ctx} t="a" id={a.id} /></td>
                      </tr>
                    );
                  })}</tbody>
                </table></div>
              </Card>
            );
          })}
          <Card title="Ajouter une ligne de ventes"><AssumptionForm ctx={ctx} sellable={sellable} workingDays={st.working_days} /></Card>
        </>
      )}

      {section === "charges" && (() => {
        const lines = r.lines.expenses.map((l, i) => ({ l, x: raw.expenses[i] }));
        const pay = lines.filter((z) => z.l.payroll), ext = lines.filter((z) => !z.l.payroll);
        const editRow = (x: Tables<"bp_expenses">) => (
          <details className="mt-1.5"><summary className={btnGhost + " cursor-pointer list-none py-1 text-xs [&::-webkit-details-marker]:hidden"}>✏️ Modifier</summary><div className="mt-2 w-[min(88vw,1050px)] rounded-xl border border-bord bg-white p-3 shadow-sm"><ExpenseForm x={x} ctx={ctx} years={NY} /></div></details>
        );
        return (
          <>
            <Card title="Rémunérations et salaires" className="mb-4" actions={<Tip wide>Montants nets mensuels versés, puis coût total pour l&apos;entreprise (net + charges sociales). Tapez le net mensuel de chaque année directement dans le tableau puis « Enregistrer » (cochez « 3 scénarios » pour l&apos;appliquer partout). « Modifier » donne accès aux autres réglages (charges sociales, période…).</Tip>}>
              {pay.length === 0 ? <Empty>Aucune rémunération saisie.</Empty> : (
                <div className="overflow-x-auto"><table className="w-full">
                  <thead><tr><th className={th}>Personne</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>Année {y.year}<div className="font-normal">net € / mois</div></th>)}<th className={th}></th></tr></thead>
                  <tbody>
                    {pay.map(({ l, x }) => (
                      <tr key={x.id}>
                        <td className={td}><div className="font-medium">{l.label}</div><div className="text-xs text-brun-clair">{label(l.category)} · charges {nb(l.social_charges_pct)} % du net{l.rationale ? ` · ${l.rationale}` : ""}</div>{editRow(x)}</td>
                        {l.byYear.map((b, k) => <td key={k} className={tdNum}><YearInput id={x.id} k={k} x={x} /><div className="mt-1 text-xs text-brun-clair">coût {eur(b.total, 0)} / an</div></td>)}
                        <td className={td}><div className="flex items-start gap-2"><YearsSave ctx={ctx} id={x.id} /><ExpenseDel ctx={ctx} id={x.id} /></div></td>
                      </tr>
                    ))}
                    <tr className="bg-creme/40 font-semibold"><td className={td}>Total charges de personnel</td>{r.years.map((y) => <td key={y.year} className={tdNum}>{eur(y.personnel, 0)}</td>)}<td className={td} /></tr>
                  </tbody>
                </table></div>
              )}
              {r.years.some((y) => y.personnel === 0) && <p className="mt-2 rounded-lg border-l-4 border-amber-400 bg-amber-50 p-2 text-xs text-amber-900">⚠ Aucune rémunération sur au moins une année : le résultat est flatteur. Une banque demandera comment vivent les associés (ARE, autre revenu) et à partir de quand l&apos;activité rémunère la gérante.</p>}
            </Card>
            <Card title="Charges fixes (HT)" className="mb-4">
              <div className="overflow-x-auto"><table className="w-full">
                <thead><tr><th className={th}>Charge</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>Année {y.year}<div className="font-normal">€ HT / mois</div></th>)}<th className={th}></th></tr></thead>
                <tbody>
                  {ext.map(({ l, x }) => (
                    <tr key={x.id}>
                      <td className={td}><div className="font-medium">{l.label}</div><div className="text-xs text-brun-clair">{label(l.category)}{x.annual_growth_pct ? ` · +${nb(x.annual_growth_pct)} %/an` : ""}{x.start_month > 1 || x.end_month ? ` · M${x.start_month}${x.end_month ? `→M${x.end_month}` : "+"}` : ""}{l.rationale ? ` · ${l.rationale}` : ""}</div>{editRow(x)}</td>
                      {l.byYear.map((b, k) => <td key={k} className={tdNum}><YearInput id={x.id} k={k} x={x} /><div className="mt-1 text-xs text-brun-clair">{eur(b.total, 0)} / an</div></td>)}
                      <td className={td}><div className="flex items-start gap-2"><YearsSave ctx={ctx} id={x.id} /><ExpenseDel ctx={ctx} id={x.id} /></div></td>
                    </tr>
                  ))}
                  <tr className="bg-creme/40 font-semibold"><td className={td}>Total charges externes (hors leasing) / an</td>{r.years.map((y, i) => <td key={y.year} className={tdNum}>{eur(ext.reduce((t, z) => t + z.l.byYear[i].total, 0), 0)}</td>)}<td className={td} /></tr>
                </tbody>
              </table></div>
            </Card>
            <Card title="Ajouter une charge ou une rémunération"><ExpenseForm ctx={ctx} years={NY} /></Card>
          </>
        );
      })()}

      {section === "financement" && (
        <>
          <Card title="Investissements (lecture seule, Module 2)" className="mb-4" actions={<Link href="/equipements" className={btnGhost}>Modifier dans Équipements</Link>}>
            {r.lines.assets.length === 0 ? <Empty>Aucun équipement.</Empty> : (
              <div className="overflow-x-auto"><table className="w-full">
                <thead><tr><th className={th}>Équipement</th><th className={th}>Mise en service</th><th className={th + " text-right"}>Coût HT</th><th className={th + " text-right"}>Durée</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>Amort. an {y.year}</th>)}</tr></thead>
                <tbody>
                  {r.lines.assets.map((e) => <tr key={e.name + e.month}><td className={td}>{e.name}<div className="text-xs text-brun-clair">{label(e.financing)}</div></td><td className={td + " text-xs"}>{monthLabel(s.start_date, e.month)}</td><td className={tdNum}>{e.financing === "LEASING" ? `${eur(e.monthly, 0)} / mois` : eur(e.capex, 0)}</td><td className={tdNum}>{e.duration} mois</td>{e.byYear.map((b, k) => <td key={k} className={tdNum}>{e.financing === "LEASING" ? <span className="text-xs">loyer {eur(b.leasing, 0)}</span> : eur(b.depreciation, 0)}</td>)}</tr>)}
                  <tr className="bg-creme/40 font-semibold"><td className={td} colSpan={2}>Total investissements</td><td className={tdNum}>{eur(r.lines.assets.reduce((t, e) => t + e.capex, 0), 0)}</td><td className={td} />{r.years.map((y) => <td key={y.year} className={tdNum}>{eur(y.depreciation, 0)}</td>)}</tr>
                </tbody>
              </table></div>
            )}
          </Card>
          <Card title="Financements" className="mb-4">
            <div className="overflow-x-auto"><table className="w-full">
              <thead><tr><th className={th}>Ressource</th><th className={th + " text-right"}>Montant</th><th className={th}>Conditions</th><th className={th + " text-right"}>Mensualité</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>Restant dû fin an {y.year}</th>)}<th className={th}></th></tr></thead>
              <tbody>{raw.loans.map((x, i) => {
                const l = r.lines.loans[i];
                return (
                  <tr key={x.id}>
                    <td className={td}><div className="font-medium">{x.label}</div><div className="text-xs text-brun-clair">{label(x.kind)}</div><details className="mt-1.5"><summary className={btnGhost + " cursor-pointer list-none py-1 text-xs [&::-webkit-details-marker]:hidden"}>✏️ Modifier</summary><div className="mt-2 w-[min(88vw,900px)] rounded-xl border border-bord bg-white p-3 shadow-sm"><LoanForm l={x} ctx={ctx} /></div></details></td>
                    <td className={tdNum}>{eur(x.amount, 0)}</td>
                    <td className={td + " text-xs"}>versé {monthLabel(s.start_date, x.start_month)}{x.duration_months ? ` · ${x.duration_months} mois · ${nb(x.annual_rate_pct)} %${x.deferral_months ? ` · différé ${x.deferral_months} mois` : ""}` : ""}</td>
                    <td className={tdNum}>{l.monthlyPayment ? eur(l.monthlyPayment, 0) : "—"}</td>
                    {l.byYear.map((b, k) => <td key={k} className={tdNum}>{x.kind === "EMPRUNT_BANCAIRE" || x.kind === "PRET_HONNEUR" ? eur(b.balanceEnd, 0) : "—"}</td>)}
                    <td className={td}><DelBtn ctx={ctx} t="l" id={x.id} /></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          </Card>
          <Card title="Ajouter un financement"><LoanForm ctx={ctx} /></Card>
        </>
      )}

      {section === "general" && (
        <>
          <Card title="Paramètres du scénario" className="mb-4">
            <form action={saveScenario} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <input type="hidden" name="id" value={s.id} /><input type="hidden" name="section" value="general" />
              <FT label="Nom"><input name="name" defaultValue={s.name} className={inputCls} /></FT>
              <FT label="Type"><select name="kind" defaultValue={s.kind} className={inputCls}><Options items={["PESSIMISTE", "REALISTE", "OPTIMISTE", "PLAN_A", "PLAN_B"].map((k) => [k, label(k)])} /></select></FT>
              <FT label="Date d'ouverture (M1)" help={HELP.start_date}><input type="date" name="start_date" defaultValue={s.start_date} className={inputCls} /></FT>
              <FT label="Durée" help={HELP.horizon}><select name="horizon_months" defaultValue={String(s.horizon_months)} className={inputCls}><Options items={[["36", "3 ans"], ["48", "4 ans"], ["60", "5 ans"]]} /></select></FT>
              <FT label="Jours ouvrés / mois" help={HELP.working_days}><input name="working_days" defaultValue={st.working_days} className={inputCls} /></FT>
              <FT label="Déclaration de TVA" help={HELP.vat_period}><select name="vat_period" defaultValue={st.vat_period} className={inputCls}><Options items={[["MENSUEL", "Mensuelle"], ["TRIMESTRIEL", "Trimestrielle"]]} /></select></FT>
              <FT label="Trésorerie de départ (€)" help={HELP.opening_cash}><input name="opening_cash" defaultValue={st.opening_cash} className={inputCls} /></FT>
              <FT label="Stock de départ HT" help={HELP.initial_stock_ht}><input name="initial_stock_ht" defaultValue={st.initial_stock_ht} className={inputCls} /></FT>
              <FT label="Délai fournisseurs (jours)" help={HELP.supplier_payment_days}><input name="supplier_payment_days" defaultValue={st.supplier_payment_days} className={inputCls} /></FT>
              <FT label="TVA sur achats matières %" help={HELP.purchase_vat}><input name="purchase_vat" defaultValue={st.purchase_vat} className={inputCls} /></FT>
              <FT label="Minutes de production / jour" help={HELP.production_minutes}><input name="production_minutes_per_day" defaultValue={st.production_minutes_per_day} className={inputCls} /></FT>
              <FT label="Poids d'un pâton (g)" help={HELP.cookie_weight}><input name="cookie_weight_g" defaultValue={st.cookie_weight_g} className={inputCls} /></FT>
              <div className="sm:col-span-3 lg:col-span-6">
                <div className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-brun-clair">Saisonnalité (coefficient par mois)<Tip>{HELP.seasonality}</Tip></div>
                <div className="grid grid-cols-6 gap-1 lg:grid-cols-12">{MONTHS.map((m, i) => <label key={m} className="text-center text-xs">{m}<input name={`season_${i}`} defaultValue={st.seasonality[i]} className={inputCls + " text-center" + (st.seasonality[i] === 0 ? " bg-creme" : "")} /></label>)}</div>
              </div>
              <label className="flex items-center gap-1.5 text-sm sm:col-span-3"><input type="checkbox" name="corporate_tax" defaultChecked={st.corporate_tax} /> Calculer l&apos;impôt sur les sociétés <Tip>{HELP.corporate_tax}</Tip></label>
              <FT label="Présentation du projet (reprise dans le dossier bancaire)" help={HELP.notes} className="sm:col-span-3 lg:col-span-6"><textarea name="notes" rows={5} defaultValue={s.notes ?? ""} className={inputCls} /></FT>
              <div className="sm:col-span-3 lg:col-span-6"><button className={btnCls}>Enregistrer</button></div>
            </form>
          </Card>
          <Card title="Gérer les scénarios">
            <div className="flex flex-wrap items-end gap-3">
              <form action={duplicateScenario} className="flex flex-wrap items-end gap-2"><input type="hidden" name="id" value={s.id} />
                <FT label="Type de la copie"><select name="kind" className={inputCls + " w-36"}><Options items={["PESSIMISTE", "REALISTE", "OPTIMISTE", "PLAN_A", "PLAN_B"].map((k) => [k, label(k)])} /></select></FT>
                <FT label="Nom de la copie"><input name="name" className={inputCls + " w-48"} /></FT>
                <button className={btnGhost}>Dupliquer ce scénario</button>
              </form>
              {!s.is_active && <form action={activateScenario}><input type="hidden" name="id" value={s.id} /><button className={btnGhost}>★ En faire la référence</button></form>}
              <form action={deleteScenario}><input type="hidden" name="id" value={s.id} /><button className={btnDanger}>Supprimer ce scénario</button></form>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
