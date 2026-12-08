import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadBp } from "@/lib/data/bp";
import { runBusinessPlan, LEVER_LABEL, type Lever } from "@/lib/engine";
import { eur, pct, nb } from "@/lib/format";
import { PageHeader, Card, Kpi, Empty, btnGhost, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { BpTabs } from "../tabs";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const bp = await loadBp(supabase, spGet(sp, "s"));
  if (!bp) return <Empty>Aucun scénario.</Empty>;
  const { scenario: s, scenarios, input, warnings } = bp;
  const r = runBusinessPlan(input);
  const y1 = r.years[0], yl = r.years[r.years.length - 1];
  const row = (l: string, f: (y: (typeof r.years)[number]) => number, bold?: boolean, neg?: boolean) => (
    <tr key={l} className={bold ? "font-semibold" : ""}><td className={td}>{l}</td>{r.years.map((y) => { const v = f(y); return <td key={y.year} className={tdNum + (neg && v < 0 ? " text-red-700" : "")}>{eur(v, 0)}</td>; })}</tr>
  );
  const head = <thead><tr><th className={th}></th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>Année {y.year}{y.months < 12 ? ` (${y.months} m)` : ""}</th>)}</tr></thead>;
  return (
    <>
      <PageHeader title="États financiers prévisionnels" subtitle={`${s.name} · démarrage ${s.start_date} · ${s.horizon_months} mois`}>
        <Link className={btnGhost} href={`/bp/export?s=${s.id}&format=md`}>Export Markdown (dossier bancaire)</Link>
        <Link className={btnGhost} href={`/bp/export?s=${s.id}&format=json`}>Export JSON</Link>
      </PageHeader>
      <BpTabs current="/bp/resultats" sid={s.id} scenarios={scenarios} />
      {warnings.length > 0 && <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900">{warnings.length} hypothèse(s) incomplète(s) — voir l&apos;onglet Hypothèses.</div>}
      {r.treasury.negativeMonths.length > 0 && <div className="mb-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800">🔴 Trésorerie négative : {r.treasury.negativeMonths.join(", ")} — point bas {eur(r.treasury.lowest?.cash ?? 0, 0)} ({r.treasury.lowest?.label}).</div>}
      {r.capacity.saturatedMonths.length > 0 && <div className="mb-4 rounded-md border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800">🔴 Saturation physique ({r.capacity.bottleneck}) : charge max {pct(r.capacity.peakLoad, 0)} — {r.capacity.saturatedMonths.join(", ")}.</div>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="CA année 1" value={eur(y1?.ca, 0)} hint={`dernière année : ${eur(yl?.ca, 0)}`} />
        <Kpi label="EBE année 1" value={eur(y1?.ebe, 0)} tone={(y1?.ebe ?? 0) < 0 ? "red" : "green"} hint={`dernière : ${eur(yl?.ebe, 0)}`} />
        <Kpi label="Résultat net dernière année" value={eur(yl?.net, 0)} tone={(yl?.net ?? 0) < 0 ? "red" : "green"} />
        <Kpi label="Point bas trésorerie" value={eur(r.treasury.lowest?.cash, 0)} hint={r.treasury.lowest?.label} tone={(r.treasury.lowest?.cash ?? 0) < 0 ? "red" : undefined} />
        <Kpi label="Point mort (CA annuel)" value={r.breakEven?.caBreakEven == null ? "non atteignable" : eur(r.breakEven.caBreakEven, 0)} hint={r.breakEven ? (r.breakEven.reached ? "atteint en fin d'horizon" : "non atteint") : undefined} tone={r.breakEven?.reached ? "green" : "red"} />
      </div>

      <Card title="Plan de financement" className="mb-4"><div className="overflow-x-auto"><table className="w-full">{head}<tbody>
        {row("Investissements (Capex)", (y) => y.financing.capex, false, false)}{row("BFR (stock initial)", (y) => y.financing.bfr, false, false)}{row("Remboursements d'emprunts", (y) => y.financing.repayments, false, false)}{row("Insuffisance d'autofinancement", (y) => y.financing.cafNeg, false, false)}{row("Total emplois", (y) => y.financing.emplois, true, false)}
        {row("Apports", (y) => y.financing.apports, false, false)}{row("Prêts d'honneur", (y) => y.financing.pretsHonneur, false, false)}{row("Emprunts bancaires", (y) => y.financing.emprunts, false, false)}{row("Subventions", (y) => y.financing.subventions, false, false)}{row("CAF", (y) => y.financing.cafPos, false, false)}{row("Total ressources", (y) => y.financing.ressources, true, false)}
        {row("Solde cumulé", (y) => y.financing.cumul, true, true)}
      </tbody></table></div></Card>

      <Card title="Compte de résultat prévisionnel (SIG par canal)" className="mb-4"><div className="overflow-x-auto"><table className="w-full">{head}<tbody>
        {(Object.keys(LEVER_LABEL) as Lever[]).map((l) => row(`CA ${LEVER_LABEL[l]}`, (y) => y.byLever[l], false, false))}
        {row("Chiffre d'affaires", (y) => y.ca, true, false)}{row("Achats consommés (COGS Module 1)", (y) => -y.cogs, false, false)}{row("Marge brute", (y) => y.margeBrute, true, false)}
        <tr><td className={td + " text-xs text-brun-clair"}>Taux de marge brute</td>{r.years.map((y) => <td key={y.year} className={tdNum + " text-xs"}>{pct(y.margeRate)}</td>)}</tr>
        {row("Charges externes (dont leasing)", (y) => -y.external, false, false)}{row("Valeur ajoutée", (y) => y.va, true, false)}{row("Charges de personnel (dirigeante + salariés)", (y) => -y.personnel, false, false)}{row("EBE", (y) => y.ebe, true, true)}
        {row("Dotations aux amortissements", (y) => -y.depreciation, false, false)}{row("Résultat d'exploitation", (y) => y.rex, false, true)}{row("Résultat financier", (y) => y.financial, false, false)}{row("Impôt sur les sociétés", (y) => -y.tax, false, false)}{row("Résultat net", (y) => y.net, true, true)}{row("CAF", (y) => y.caf, false, false)}
      </tbody></table></div></Card>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Point mort par levier (si ce levier seul couvrait les charges fixes)">
          {!r.breakEven ? <Empty>—</Empty> : (
            <>
              <p className="mb-2 text-sm">Charges fixes annuelles : <strong>{eur(r.breakEven.fixedAnnual, 0)}</strong> · taux de marge sur coûts variables : <strong>{pct(r.breakEven.marginRate)}</strong></p>
              <table className="w-full"><tbody>{r.breakEven.byLever.filter((b) => b.volume != null).map((b) => <tr key={b.lever}><td className={td}>{b.label}</td><td className={tdNum}>{nb(b.volume, 1)} {b.unit}{b.perWeek != null ? ` (${nb(b.perWeek, 1)} / semaine)` : ""}</td></tr>)}</tbody></table>
            </>
          )}
        </Card>
        <Card title="Capacité physique (Module 2)">
          {r.capacity.monthly == null ? <p className="text-sm text-amber-800">Capacité non renseignée : saisissez plaques, cookies/plaque et cycle des fours, capacité des pétrins.</p> : (
            <p className="text-sm">Capacité : <strong>{nb(r.capacity.daily, 0)} cookies / jour</strong> ({nb(r.capacity.monthly, 0)} / mois) · goulot : {r.capacity.bottleneck} · charge max {pct(r.capacity.peakLoad, 0)}.</p>
          )}
        </Card>
      </div>

      <Card title="Plan de trésorerie mensuel TTC">
        <div className="overflow-x-auto"><table className="w-full">
          <thead><tr><th className={th}>Mois</th><th className={th + " text-right"}>CA HT</th><th className={th + " text-right"}>Encaissements</th><th className={th + " text-right"}>Apports / prêts</th><th className={th + " text-right"}>Décaissements</th><th className={th + " text-right"}>dont TVA</th><th className={th + " text-right"}>dont emprunts</th><th className={th + " text-right"}>Solde</th><th className={th + " text-right"}>Charge capacité</th></tr></thead>
          <tbody>{r.months.map((m, i) => { const load = r.capacity.series[i]?.load; return (
            <tr key={m.m} className={m.cashEnd < 0 ? "bg-red-50" : ""}><td className={td + " whitespace-nowrap"}>M{m.m} · {m.label}</td><td className={tdNum}>{eur(m.revenueTotal, 0)}</td><td className={tdNum}>{eur(m.receipts, 0)}</td><td className={tdNum}>{m.loanIn ? eur(m.loanIn, 0) : ""}</td><td className={tdNum}>{eur(m.disbursements, 0)}</td><td className={tdNum}>{m.vatPaid ? eur(m.vatPaid, 0) : ""}</td><td className={tdNum}>{m.loanPrincipal + m.interest ? eur(m.loanPrincipal + m.interest, 0) : ""}</td><td className={tdNum + " font-semibold" + (m.cashEnd < 0 ? " text-red-700" : "")}>{eur(m.cashEnd, 0)}</td><td className={tdNum + (load != null && load > 1 ? " font-bold text-red-700" : "")}>{load == null ? "—" : pct(load, 0)}</td></tr>
          ); })}</tbody>
        </table></div>
      </Card>
    </>
  );
}
