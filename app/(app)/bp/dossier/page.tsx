import Link from "next/link";
import type { ReactNode } from "react";
import { getCtx } from "@/lib/session";
import { loadBp } from "@/lib/data/bp";
import { runBusinessPlan, LEVER_LABEL, type Lever } from "@/lib/engine";
import { eur, pct, nb, label, today, date } from "@/lib/format";
import { Empty, btnGhost, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { BpNav, YearTable, monthLabel, yearLabel, unitOf } from "../ui";
import { incomeRows, financingRows, ratioRows, treasuryYearRows, MonthlyTreasury } from "../statements";
import { PrintButton } from "./print";

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function Section({ n, title, children, br = true }: { n: number; title: string; children: ReactNode; br?: boolean }) {
  return (
    <section className={`mb-8 ${br ? "print:break-before-page" : ""}`}>
      <h2 className="mb-3 border-b-2 border-caramel pb-1 font-display text-xl text-brun">{n}. {title}</h2>
      {children}
    </section>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const bp = await loadBp(supabase, spGet(sp, "s"));
  if (!bp) return <Empty>Aucun scénario.</Empty>;
  const { scenario: s, scenarios, input, assumptions, warnings, raw } = bp;
  const r = runBusinessPlan(input);
  const st = input.settings;
  const yl = r.years[r.years.length - 1];
  const others = await Promise.all(scenarios.map(async (x) => {
    if (x.id === s.id) return { s: x, r };
    const b = await loadBp(supabase, x.id);
    return { s: x, r: b ? runBusinessPlan(b.input) : null };
  }));
  const capex = r.lines.assets.reduce((t, a) => t + a.capex, 0);
  const funding = raw.loans.reduce((t, l) => t + Number(l.amount), 0);
  const startNeed = capex + st.initial_stock_ht;
  const pay = r.lines.expenses.filter((l) => l.payroll);
  const ext = r.lines.expenses.filter((l) => !l.payroll);
  const limits = [
    "Hypothèses de ventes : estimations prudentes à confronter au terrain (étude locale, tests de vente, précommandes).",
    "Prix des matières : relevés web à remplacer par des devis fournisseurs livrés à Marsauceux.",
    "Impôt sur les sociétés calculé au taux PME (15 % / 25 %) ; charges sociales de la gérante à confirmer par l'expert-comptable.",
    ...(r.years.some((y) => y.personnelDirigeants === 0) ? ["Aucune rémunération de la gérante sur au moins une année : le résultat présenté est supérieur à ce qu'il serait avec une rémunération."] : []),
    ...warnings,
  ];

  return (
    <div className="dossier mx-auto max-w-[1100px]">
      <div className="no-print">
        <BpNav current="/bp/dossier" sid={s.id} scenarios={scenarios} />
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-bord bg-white p-3 text-sm">
          <PrintButton />
          <Link className={btnGhost} href={`/bp/export?s=${s.id}&format=csv`}>Tableaux pour Excel (CSV)</Link>
          <span className="text-brun-clair">Dans la fenêtre d&apos;impression, choisissez « Enregistrer au format PDF », orientation portrait, marges par défaut.</span>
        </div>
      </div>

      <article className="rounded-2xl border border-bord bg-white p-6 sm:p-10 print:border-0 print:p-0">
        {/* Page de garde */}
        <header className="mb-10 border-b border-bord pb-8 text-center">
          <div className="text-5xl" aria-hidden>🍪</div>
          <h1 className="mt-3 font-display text-4xl font-semibold text-brun">M.I.A.M. — L&apos;Atelier des Saveurs</h1>
          <p className="mt-1 text-brun-clair">Manger. Imaginer. Apprendre. Marsauceux.</p>
          <p className="mt-6 font-display text-2xl text-brun">Prévisionnel financier sur {s.horizon_months / 12} ans</p>
          <p className="mt-1 text-sm text-brun-clair">Scénario « {s.name} » ({label(s.kind)}) · ouverture {monthLabel(s.start_date, 1).split(" · ")[1]} · édité le {date(today())}</p>
          <p className="mt-1 text-xs text-brun-clair">Montants en euros hors taxes, sauf trésorerie (TTC).</p>
        </header>

        <Section n={1} title="Synthèse" br={false}>
          <div className="mb-4 grid gap-3 sm:grid-cols-4">
            {[["Besoin de démarrage", eur(startNeed, 0), "investissements + stock"], ["Financement mobilisé", eur(funding, 0), "apports, prêts, aides"], [`CA année ${yl.year}`, eur(yl.ca, 0), `an 1 : ${eur(r.years[0].ca, 0)}`], ["Point bas de trésorerie", eur(r.treasury.lowest?.cash, 0), r.treasury.lowest?.label ?? ""]].map(([a, b, c]) => (
              <div key={a} className="rounded-xl border border-bord p-3"><div className="text-xs text-brun-clair">{a}</div><div className="font-display text-xl font-semibold tabular-nums text-brun">{b}</div><div className="text-xs text-brun-clair">{c}</div></div>
            ))}
          </div>
          <YearTable start={s.start_date} years={r.years} rows={[
            { label: "Chiffre d'affaires", values: r.years.map((y) => y.ca), bold: true },
            { label: "Marge brute", values: r.years.map((y) => y.margeBrute) },
            { label: "Rémunération de la gérante (chargée)", values: r.years.map((y) => y.personnelDirigeants) },
            { label: "EBE", values: r.years.map((y) => y.ebe), tone: "neg" },
            { label: "Résultat net", values: r.years.map((y) => y.net), bold: true, tone: "neg" },
            { label: "CAF", values: r.years.map((y) => y.caf) },
            { label: "Trésorerie fin d'année", values: r.years.map((y) => y.cashEnd), tone: "neg" },
          ]} />
        </Section>

        <Section n={2} title="Présentation du projet" br={false}>
          {s.notes ? <div className="whitespace-pre-line text-sm leading-relaxed">{s.notes}</div> : <p className="no-print rounded-lg border-l-4 border-amber-400 bg-amber-50 p-2 text-sm text-amber-900">À rédiger dans Hypothèses › Paramètres du scénario › Présentation du projet.</p>}
        </Section>

        <Section n={3} title="Hypothèses de ventes">
          <p className="mb-2 text-sm text-brun-clair">Ventes du mois = volume × multiplicateur × saisonnalité. Le volume progresse régulièrement du départ à la croisière pendant la montée en charge.</p>
          <div className="overflow-x-auto"><table className="w-full text-xs">
            <thead><tr><th className={th}>Ligne</th><th className={th}>Volume départ → croisière</th><th className={th}>Calendrier</th><th className={th + " text-right"}>Prix HT · matière</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>CA an {y.year}</th>)}</tr></thead>
            <tbody>
              {(Object.keys(LEVER_LABEL) as Lever[]).flatMap((lev) => {
                const rows = assumptions.map((a, i) => ({ a, i })).filter((x) => x.a.lever === lev);
                if (!rows.length) return [];
                return [
                  <tr key={lev} className="bg-creme/50"><td className={td + " font-semibold"} colSpan={4 + r.years.length}>{LEVER_LABEL[lev]}</td></tr>,
                  ...rows.map(({ a, i }) => { const L = r.lines.sales[i]; return (
                    <tr key={i}>
                      <td className={td}><div className="font-medium">{a.label}</div>{a.rationale && <div className="text-brun-clair">{a.rationale}</div>}</td>
                      <td className={td}>{nb(a.volume_start)} → {nb(a.volume_target)} {unitOf(a.label, a.lever)}<div className="text-brun-clair">moy. {L.byYear.map((b, k) => `an ${k + 1} : ${nb(b.avgVolume, 1)}`).join(" · ")}</div></td>
                      <td className={td}>dès {monthLabel(s.start_date, a.start_month)}<div className="text-brun-clair">croisière en {a.ramp_months} mois ({monthLabel(s.start_date, L.preview.cruiseMonth)})</div></td>
                      <td className={tdNum}>{eur(a.unit_price_ht)}<div className="text-brun-clair">{pct(a.cogs_ratio, 0)} · × {nb(a.monthly_factor)}</div></td>
                      {L.byYear.map((b, k) => <td key={k} className={tdNum}>{eur(b.revenue, 0)}</td>)}
                    </tr>
                  ); }),
                ];
              })}
              <tr className="bg-creme/40 font-semibold"><td className={td} colSpan={4}>Chiffre d&apos;affaires total</td>{r.years.map((y) => <td key={y.year} className={tdNum}>{eur(y.ca, 0)}</td>)}</tr>
            </tbody>
          </table></div>
          <p className="mt-3 text-xs text-brun-clair">Saisonnalité : {MONTHS.map((m, i) => `${m} ${nb(st.seasonality[i])}`).join(" · ")} (0 = fermé). Jours d&apos;ouverture : {st.working_days} / mois.</p>
        </Section>

        <Section n={4} title="Charges et rémunérations">
          <h3 className="mb-2 font-display text-base text-brun">Rémunérations</h3>
          <div className="mb-4 overflow-x-auto"><table className="w-full text-xs">
            <thead><tr><th className={th}>Personne</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>An {y.year} · net / mois</th>)}{r.years.map((y) => <th key={"c" + y.year} className={th + " text-right"}>An {y.year} · coût annuel</th>)}</tr></thead>
            <tbody>{pay.map((l) => <tr key={l.label}><td className={td}>{l.label}<div className="text-brun-clair">charges {nb(l.social_charges_pct)} % du net{l.rationale ? ` · ${l.rationale}` : ""}</div></td>{l.byYear.map((b, k) => <td key={k} className={tdNum}>{eur(b.months ? b.base / b.months : 0, 0)}</td>)}{l.byYear.map((b, k) => <td key={"c" + k} className={tdNum}>{eur(b.total, 0)}</td>)}</tr>)}</tbody>
          </table></div>
          <h3 className="mb-2 font-display text-base text-brun">Charges externes</h3>
          <YearTable start={s.start_date} years={r.years} rows={[
            ...ext.map((l) => ({ label: <span>{l.label}{l.rationale && <span className="block text-xs text-brun-clair">{l.rationale}</span>}</span>, values: l.byYear.map((b) => b.total) })),
            ...r.lines.assets.filter((a) => a.financing === "LEASING").map((a) => ({ label: `Leasing — ${a.name}`, values: a.byYear.map((b) => b.leasing) })),
            { label: "Total charges externes", values: r.years.map((y) => y.external), bold: true },
          ]} />
        </Section>

        <Section n={5} title="Investissements et financements">
          <div className="mb-4 overflow-x-auto"><table className="w-full text-xs">
            <thead><tr><th className={th}>Investissement</th><th className={th}>Mise en service</th><th className={th + " text-right"}>Montant HT</th><th className={th + " text-right"}>Amortissement</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>Dotation an {y.year}</th>)}</tr></thead>
            <tbody>
              {r.lines.assets.map((a) => <tr key={a.name + a.month}><td className={td}>{a.name}<div className="text-brun-clair">{label(a.financing)}</div></td><td className={td}>{monthLabel(s.start_date, a.month)}</td><td className={tdNum}>{a.financing === "LEASING" ? `${eur(a.monthly, 0)} / mois` : eur(a.capex, 0)}</td><td className={tdNum}>{a.financing === "LEASING" ? "—" : `${nb(a.duration / 12, 1)} ans`}</td>{a.byYear.map((b, k) => <td key={k} className={tdNum}>{a.financing === "LEASING" ? "—" : eur(b.depreciation, 0)}</td>)}</tr>)}
              <tr className="bg-creme/40 font-semibold"><td className={td} colSpan={2}>Total</td><td className={tdNum}>{eur(capex, 0)}</td><td className={td} />{r.years.map((y) => <td key={y.year} className={tdNum}>{eur(y.depreciation, 0)}</td>)}</tr>
            </tbody>
          </table></div>
          <div className="overflow-x-auto"><table className="w-full text-xs">
            <thead><tr><th className={th}>Financement</th><th className={th + " text-right"}>Montant</th><th className={th}>Conditions</th><th className={th + " text-right"}>Mensualité</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>Intérêts an {y.year}</th>)}{r.years.map((y) => <th key={"b" + y.year} className={th + " text-right"}>Restant dû fin an {y.year}</th>)}</tr></thead>
            <tbody>
              {r.lines.loans.map((l) => { const debt = l.kind === "EMPRUNT_BANCAIRE" || l.kind === "PRET_HONNEUR"; return (
                <tr key={l.label}><td className={td}>{l.label}<div className="text-brun-clair">{label(l.kind)}</div></td><td className={tdNum}>{eur(l.amount, 0)}</td><td className={td}>{monthLabel(s.start_date, l.start)}{l.duration ? ` · ${l.duration} mois · ${nb(l.rate)} %${l.deferral ? ` · différé ${l.deferral} mois` : ""}` : ""}</td><td className={tdNum}>{l.monthlyPayment ? eur(l.monthlyPayment, 0) : "—"}</td>{l.byYear.map((b, k) => <td key={k} className={tdNum}>{debt ? eur(b.interest, 0) : "—"}</td>)}{l.byYear.map((b, k) => <td key={"b" + k} className={tdNum}>{debt ? eur(b.balanceEnd, 0) : "—"}</td>)}</tr>
              ); })}
              <tr className="bg-creme/40 font-semibold"><td className={td}>Total</td><td className={tdNum}>{eur(funding, 0)}</td><td className={td} colSpan={2 + r.years.length * 2} /></tr>
            </tbody>
          </table></div>
        </Section>

        <Section n={6} title="Compte de résultat prévisionnel">
          <YearTable start={s.start_date} years={r.years} rows={incomeRows(r)} />
        </Section>

        <Section n={7} title="Plan de financement">
          <YearTable start={s.start_date} years={r.years} rows={financingRows(r)} />
        </Section>

        <Section n={8} title="Plan de trésorerie">
          <YearTable start={s.start_date} years={r.years} rows={treasuryYearRows(r)} />
          {r.years.map((y) => (
            <div key={y.year} className="mt-4 print:break-inside-avoid">
              <h3 className="mb-1 font-display text-base text-brun">Année {y.year} — {yearLabel(s.start_date, y.year, y.months)} (TTC)</h3>
              <MonthlyTreasury r={r} year={y.year} />
            </div>
          ))}
        </Section>

        <Section n={9} title="Ratios et point mort">
          <YearTable start={s.start_date} years={r.years} rows={ratioRows(r)} />
          {r.breakEven && <p className="mt-3 text-sm">Point mort (année {yl.year}) : charges fixes {eur(r.breakEven.fixedAnnual, 0)} ÷ taux de marge sur coûts variables {pct(r.breakEven.marginRate)} = <strong>{r.breakEven.caBreakEven == null ? "non atteignable" : `${eur(r.breakEven.caBreakEven, 0)} de CA annuel, soit ${eur(r.breakEven.caBreakEven / 12, 0)} par mois`}</strong> — CA prévu {eur(r.breakEven.caCurrent, 0)} ({r.breakEven.reached ? "atteint" : "non atteint"}).</p>}
          {r.capacity.monthly != null && <p className="mt-1 text-sm">Capacité de production : {nb(r.capacity.daily, 0)} cookies / jour (goulot : {r.capacity.bottleneck}) ; charge maximale prévue {pct(r.capacity.peakLoad, 0)}.</p>}
        </Section>

        <Section n={10} title="Sensibilité : comparaison des scénarios">
          <div className="overflow-x-auto"><table className="w-full text-xs">
            <thead><tr><th className={th}>Scénario</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>CA an {y.year}</th>)}{r.years.map((y) => <th key={"n" + y.year} className={th + " text-right"}>Résultat an {y.year}</th>)}<th className={th + " text-right"}>Point bas trésorerie</th></tr></thead>
            <tbody>{others.map(({ s: x, r: rx }) => (
              <tr key={x.id} className={x.id === s.id ? "font-semibold" : ""}><td className={td}>{x.name}</td>{r.years.map((y, i) => <td key={y.year} className={tdNum}>{eur(rx?.years[i]?.ca, 0)}</td>)}{r.years.map((y, i) => <td key={"n" + y.year} className={tdNum + ((rx?.years[i]?.net ?? 0) < 0 ? " text-red-700" : "")}>{eur(rx?.years[i]?.net, 0)}</td>)}<td className={tdNum}>{eur(rx?.treasury.lowest?.cash, 0)}</td></tr>
            ))}</tbody>
          </table></div>
        </Section>

        <Section n={11} title="Limites et points à confirmer" br={false}>
          <ul className="list-disc space-y-1 pl-5 text-sm">{limits.map((l) => <li key={l}>{l}</li>)}</ul>
          <p className="mt-4 text-xs text-brun-clair">Document généré depuis l&apos;ERP M.I.A.M. Les chiffres sont des prévisions, pas des engagements.</p>
        </Section>
      </article>
    </div>
  );
}
