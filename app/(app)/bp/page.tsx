import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadBp } from "@/lib/data/bp";
import { runBusinessPlan, LEVER_LABEL, type Lever } from "@/lib/engine";
import { eur, pct, nb, label } from "@/lib/format";
import { PageHeader, Flash, Card, Kpi, Empty, Tip, btnCls, btnGhost, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { BpNav, YearTable, Bars, CashCurve, monthLabel } from "./ui";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const bp = await loadBp(supabase, spGet(sp, "s"));
  if (!bp) return <Empty>Aucun scénario.</Empty>;
  const { scenario: s, scenarios, input, warnings, raw } = bp;
  const r = runBusinessPlan(input);
  const y1 = r.years[0], yl = r.years[r.years.length - 1];
  const others = await Promise.all(scenarios.map(async (x) => {
    if (x.id === s.id) return { s: x, r };
    const b = await loadBp(supabase, x.id);
    return { s: x, r: b ? runBusinessPlan(b.input) : null };
  }));
  const pct0 = (v: number | null) => pct(v, 0);
  const missingRationale = raw.assumptions.filter((a) => !a.rationale).length;
  const noPay = r.years.filter((y) => y.personnelDirigeants === 0).map((y) => y.year);
  const checks: [boolean, string, string][] = [
    [!!s.notes, "Présentation du projet rédigée", `/bp/hypotheses?s=${s.id}&section=general`],
    [missingRationale === 0, missingRationale ? `${missingRationale} ligne(s) de ventes sans justification` : "Toutes les ventes sont justifiées", `/bp/hypotheses?s=${s.id}&section=ventes`],
    [noPay.length === 0, noPay.length ? `Rémunération de la gérante à 0 € en année ${noPay.join(", ")}` : "Rémunération de la gérante définie chaque année", `/bp/hypotheses?s=${s.id}&section=charges`],
    [warnings.length === 0, warnings.length ? `${warnings.length} prix ou coût matière manquant(s)` : "Prix et coûts matière complets", `/bp/hypotheses?s=${s.id}&section=ventes`],
    [r.treasury.negativeMonths.length === 0, r.treasury.negativeMonths.length ? `Trésorerie négative ${r.treasury.negativeMonths.length} mois` : "Trésorerie toujours positive", `/bp/resultats?s=${s.id}#tresorerie`],
    [r.capacity.monthly != null && r.capacity.saturatedMonths.length === 0, r.capacity.monthly == null ? "Capacité de production non renseignée" : r.capacity.saturatedMonths.length ? "Production saturée certains mois" : "Production compatible avec le matériel", "/equipements"],
  ];

  return (
    <>
      <PageHeader title="Business Plan" subtitle={`Tableau de bord · ${s.name} · ouverture ${monthLabel(s.start_date, 1).split(" · ")[1]} · ${s.horizon_months / 12} ans · € HT`}>
        <Link className={btnCls} href={`/bp/dossier?s=${s.id}`}>Ouvrir le dossier bancaire</Link>
      </PageHeader>
      <BpNav current="/bp" sid={s.id} scenarios={scenarios} />
      <Flash sp={sp} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kpi label="Chiffre d'affaires an 1" value={eur(y1?.ca, 0)} hint={`an ${yl?.year} : ${eur(yl?.ca, 0)}`} />
        <Kpi label="EBE an 1" value={eur(y1?.ebe, 0)} tone={(y1?.ebe ?? 0) < 0 ? "red" : "green"} hint={`an ${yl?.year} : ${eur(yl?.ebe, 0)}`} />
        <Kpi label={`Résultat net an ${yl?.year}`} value={eur(yl?.net, 0)} tone={(yl?.net ?? 0) < 0 ? "red" : "green"} hint={`an 1 : ${eur(y1?.net, 0)}`} />
        <Kpi label="Point bas de trésorerie" value={eur(r.treasury.lowest?.cash, 0)} hint={r.treasury.lowest?.label} tone={(r.treasury.lowest?.cash ?? 0) < 0 ? "red" : undefined} />
        <Kpi label="CA nécessaire (point mort)" value={r.breakEven?.caBreakEven == null ? "non atteignable" : eur(r.breakEven.caBreakEven, 0)} hint={r.breakEven ? (r.breakEven.reached ? `atteint en an ${yl?.year}` : `non atteint en an ${yl?.year}`) : undefined} tone={r.breakEven?.reached ? "green" : "red"} />
      </div>

      <div className="mb-4 grid gap-4 xl:grid-cols-[1fr_22rem]">
        <Card title="Synthèse par année" actions={<Link href={`/bp/resultats?s=${s.id}`} className="text-sm text-brun underline-offset-2 hover:underline">États détaillés →</Link>}>
          <YearTable start={s.start_date} years={r.years} rows={[
            { label: "Chiffre d'affaires", values: r.years.map((y) => y.ca), bold: true },
            { label: "Taux de marge matière", values: r.years.map((y) => y.margeRate), fmt: pct0, tone: "muted", help: "Marge brute ÷ CA = 1 − coût matière moyen." },
            { label: "Charges externes", values: r.years.map((y) => -y.external), help: "Loyer, énergie, assurances, honoraires, communication, leasing…" },
            { label: "Rémunération de la gérante (chargée)", values: r.years.map((y) => -y.personnelDirigeants), help: "Net versé + charges sociales. Détail et saisie : Hypothèses › Charges & rémunérations." },
            { label: "Autres salaires (chargés)", values: r.years.map((y) => -(y.personnel - y.personnelDirigeants)) },
            { label: "EBE", values: r.years.map((y) => y.ebe), bold: true, tone: "neg", help: "Excédent brut d'exploitation : ce que l'activité dégage avant amortissements, intérêts et impôt. Premier indicateur regardé par la banque." },
            { label: "Résultat net", values: r.years.map((y) => y.net), bold: true, tone: "neg" },
            { label: "Capacité d'autofinancement (CAF)", values: r.years.map((y) => y.caf), help: "Résultat net + amortissements : l'argent généré qui sert à rembourser les prêts." },
            { label: "Remboursement des prêts (capital)", values: r.years.map((y) => -y.financing.repayments) },
            { label: "Trésorerie fin d'année", values: r.years.map((y) => y.cashEnd), bold: true, tone: "neg" },
          ]} />
        </Card>
        <Card title="Prêt pour la banque ?">
          <ul className="space-y-2 text-sm">
            {checks.map(([ok, txt, href]) => (
              <li key={txt} className="flex items-start gap-2"><span aria-hidden className={ok ? "text-green-700" : "text-amber-600"}>{ok ? "✔" : "●"}</span><Link href={href} className={ok ? "text-brun-clair" : "font-medium text-brun hover:underline"}>{txt}</Link></li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title={`Chiffre d'affaires par canal — année ${yl?.year}`}>
          <Bars items={(Object.keys(LEVER_LABEL) as Lever[]).map((l) => ({ label: LEVER_LABEL[l], value: yl?.byLever[l] ?? 0, hint: yl?.ca ? pct((yl.byLever[l] ?? 0) / yl.ca, 0) : undefined })).sort((a, b) => b.value - a.value)} />
          <p className="mt-2 text-xs text-brun-clair">An 1 : {(Object.keys(LEVER_LABEL) as Lever[]).filter((l) => y1?.byLever[l]).map((l) => `${LEVER_LABEL[l]} ${eur(y1.byLever[l], 0)}`).join(" · ")}</p>
        </Card>
        <Card title="Trésorerie fin de mois (TTC)">
          <CashCurve points={r.months.map((m) => ({ label: m.label, v: m.cashEnd }))} />
          {r.treasury.negativeMonths.length > 0 && <p className="mt-2 text-sm font-medium text-red-700">Trésorerie négative : {r.treasury.negativeMonths.join(", ")}.</p>}
        </Card>
      </div>

      <Card title="Comparaison des scénarios" className="mb-4" actions={<Tip wide>Les banques apprécient de voir un scénario prudent : s&apos;il reste remboursable dans le pessimiste, le dossier est solide.</Tip>}>
        <div className="overflow-x-auto"><table className="w-full">
          <thead><tr><th className={th}>Scénario</th>{r.years.map((y) => <th key={y.year} className={th + " text-right"}>CA an {y.year}</th>)}<th className={th + " text-right"}>Résultat net an {yl?.year}</th><th className={th + " text-right"}>Point bas trésorerie</th><th className={th + " text-right"}>Point mort atteint</th></tr></thead>
          <tbody>{others.map(({ s: x, r: rx }) => (
            <tr key={x.id} className={x.id === s.id ? "bg-creme/40 font-semibold" : ""}>
              <td className={td}><Link href={`/bp?s=${x.id}`} className="hover:underline">{x.is_active ? "★ " : ""}{x.name}</Link> <span className="text-xs text-brun-clair">{label(x.kind)}</span></td>
              {r.years.map((y, i) => <td key={y.year} className={tdNum}>{eur(rx?.years[i]?.ca, 0)}</td>)}
              <td className={tdNum + ((rx?.years[rx.years.length - 1]?.net ?? 0) < 0 ? " text-red-700" : "")}>{eur(rx?.years[rx.years.length - 1]?.net, 0)}</td>
              <td className={tdNum + ((rx?.treasury.lowest?.cash ?? 0) < 0 ? " text-red-700" : "")}>{eur(rx?.treasury.lowest?.cash, 0)}</td>
              <td className={tdNum}>{rx?.breakEven?.reached ? "oui" : "non"}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </Card>

      {r.breakEven && (
        <Card title={`Point mort (année ${yl?.year})`}>
          <p className="mb-2 text-sm">Charges fixes annuelles <strong>{eur(r.breakEven.fixedAnnual, 0)}</strong> ÷ taux de marge sur coûts variables <strong>{pct(r.breakEven.marginRate)}</strong> = CA à atteindre <strong>{r.breakEven.caBreakEven == null ? "—" : eur(r.breakEven.caBreakEven, 0)}</strong> (prévu : {eur(r.breakEven.caCurrent, 0)}).
            Soit environ <strong>{r.breakEven.caBreakEven == null ? "—" : eur(r.breakEven.caBreakEven / 12, 0)} HT par mois</strong>.</p>
          <p className="text-xs text-brun-clair">Si un seul canal devait tout couvrir : {r.breakEven.byLever.filter((b) => b.volume != null).map((b) => `${b.label} ${nb(b.volume, 1)} ${b.unit}`).join(" · ")}.</p>
          <div className="mt-3"><Link href={`/bp/hypotheses?s=${s.id}`} className={btnGhost}>Ajuster les hypothèses</Link></div>
        </Card>
      )}
    </>
  );
}
