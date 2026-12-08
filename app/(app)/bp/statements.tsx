import { LEVER_LABEL, type Lever, type runBusinessPlan } from "@/lib/engine";
import { eur, nb, pct } from "@/lib/format";
import { th, td, tdNum } from "@/components/ui/kit";
import type { YRow } from "./ui";

type R = ReturnType<typeof runBusinessPlan>;
const LEVERS = Object.keys(LEVER_LABEL) as Lever[];
const p0 = (v: number | null) => pct(v, 1);
const ratioX = (v: number | null) => (v == null ? "—" : `${nb(v, 1)}`);

/** Compte de résultat détaillé (lignes de charges une par une). */
export function incomeRows(r: R): YRow[] {
  const ext = r.lines.expenses.map((l, i) => ({ l, i })).filter((z) => !z.l.payroll);
  const pay = r.lines.expenses.map((l, i) => ({ l, i })).filter((z) => z.l.payroll);
  const leasing = r.lines.assets.filter((a) => a.financing === "LEASING");
  return [
    ...LEVERS.filter((l) => r.years.some((y) => y.byLever[l])).map((l) => ({ label: `Ventes — ${LEVER_LABEL[l]}`, values: r.years.map((y) => y.byLever[l]), indent: true })),
    { label: "Chiffre d'affaires HT", values: r.years.map((y) => y.ca), bold: true },
    { label: "Achats consommés (matières + emballages)", values: r.years.map((y) => -y.cogs), help: "Coût matière des produits vendus, issu des fiches recettes du Référentiel." },
    { label: "Marge brute", values: r.years.map((y) => y.margeBrute), bold: true },
    { label: "taux de marge brute", values: r.years.map((y) => y.margeRate), fmt: p0, tone: "muted" },
    ...ext.map(({ l }) => ({ label: l.label, values: l.byYear.map((b) => -b.total), indent: true })),
    ...leasing.map((a) => ({ label: `Leasing — ${a.name}`, values: a.byYear.map((b) => -b.leasing), indent: true })),
    { label: "Charges externes", values: r.years.map((y) => -y.external), bold: true },
    { label: "Valeur ajoutée", values: r.years.map((y) => y.va), bold: true },
    ...pay.flatMap(({ l }) => [
      { label: `${l.label} — net versé`, values: l.byYear.map((b) => -b.base), indent: true },
      { label: `${l.label} — charges sociales`, values: l.byYear.map((b) => -b.charges), indent: true, tone: "muted" as const },
    ]),
    { label: "Charges de personnel", values: r.years.map((y) => -y.personnel), bold: true },
    { label: "Excédent brut d'exploitation (EBE)", values: r.years.map((y) => y.ebe), bold: true, tone: "neg", help: "Ce que l'activité dégage avant amortissements, intérêts et impôt." },
    { label: "Dotations aux amortissements", values: r.years.map((y) => -y.depreciation) },
    { label: "Résultat d'exploitation", values: r.years.map((y) => y.rex), bold: true, tone: "neg" },
    { label: "Intérêts d'emprunts", values: r.years.map((y) => y.financial) },
    { label: "Résultat courant avant impôt", values: r.years.map((y) => y.rcai), tone: "neg" },
    { label: "Impôt sur les sociétés", values: r.years.map((y) => -y.tax), help: "Taux PME 15 % jusqu'à 42 500 €, 25 % au-delà, pertes reportées." },
    { label: "Résultat net", values: r.years.map((y) => y.net), bold: true, tone: "neg" },
    { label: "Capacité d'autofinancement (CAF)", values: r.years.map((y) => y.caf), bold: true, help: "Résultat net + amortissements." },
  ];
}

export function financingRows(r: R): YRow[] {
  return [
    { label: "Investissements HT", values: r.years.map((y) => y.financing.capex), indent: true },
    { label: "Besoin en fonds de roulement (stock de départ)", values: r.years.map((y) => y.financing.bfr), indent: true },
    { label: "Remboursement du capital des prêts", values: r.years.map((y) => y.financing.repayments), indent: true },
    { label: "Insuffisance d'autofinancement", values: r.years.map((y) => y.financing.cafNeg), indent: true },
    { label: "Total des besoins", values: r.years.map((y) => y.financing.emplois), bold: true },
    { label: "Apports des associés", values: r.years.map((y) => y.financing.apports), indent: true },
    { label: "Prêts d'honneur", values: r.years.map((y) => y.financing.pretsHonneur), indent: true },
    { label: "Emprunts bancaires", values: r.years.map((y) => y.financing.emprunts), indent: true },
    { label: "Subventions", values: r.years.map((y) => y.financing.subventions), indent: true },
    { label: "Capacité d'autofinancement", values: r.years.map((y) => y.financing.cafPos), indent: true },
    { label: "Total des ressources", values: r.years.map((y) => y.financing.ressources), bold: true },
    { label: "Excédent / déficit de l'année", values: r.years.map((y) => y.financing.solde), tone: "neg" },
    { label: "Solde cumulé", values: r.years.map((y) => y.financing.cumul), bold: true, tone: "neg", help: "Doit rester positif : sinon le financement prévu ne couvre pas les besoins." },
  ];
}

export function ratioRows(r: R): YRow[] {
  return [
    { label: "Marge brute / CA", values: r.ratios.map((x) => x.margeRate), fmt: p0 },
    { label: "EBE / CA", values: r.ratios.map((x) => x.ebeRate), fmt: p0, help: "Rentabilité de l'exploitation. Une biscuiterie artisanale saine vise souvent 10 à 20 %." },
    { label: "Résultat net / CA", values: r.ratios.map((x) => x.netRate), fmt: p0 },
    { label: "Personnel / CA", values: r.ratios.map((x) => x.personnelRate), fmt: p0 },
    { label: "Annuités d'emprunts (capital + intérêts)", values: r.ratios.map((x) => x.debtService) },
    { label: "CAF ÷ remboursements", values: r.ratios.map((x) => x.coverage), fmt: ratioX, help: "Couverture des remboursements par l'autofinancement. Les banques attendent au moins 1,2 à 1,5." },
    { label: "Dettes financières fin d'année", values: r.ratios.map((x) => x.debtEnd) },
    { label: "Capitaux propres estimés", values: r.ratios.map((x) => x.equityEnd), tone: "neg", help: "Apports + résultats cumulés (bénéfices conservés). Estimation hors subvention d'investissement." },
    { label: "Dettes ÷ CAF (années de remboursement)", values: r.ratios.map((x) => x.repaymentYears), fmt: ratioX, help: "Nombre d'années de CAF pour rembourser toutes les dettes. Repère bancaire : moins de 3 à 4 ans." },
  ];
}

export function treasuryYearRows(r: R): YRow[] {
  const sum = (y: number, f: (m: R["months"][number]) => number) => r.months.slice(y * 12, y * 12 + 12).reduce((t, m) => t + f(m), 0);
  return [
    { label: "Encaissements clients (TTC)", values: r.years.map((_, i) => sum(i, (m) => m.receipts)) },
    { label: "Apports, prêts, subventions", values: r.years.map((_, i) => sum(i, (m) => m.loanIn)) },
    { label: "Décaissements (TTC)", values: r.years.map((_, i) => -sum(i, (m) => m.disbursements)) },
    { label: "dont TVA reversée", values: r.years.map((_, i) => -sum(i, (m) => m.vatPaid)), tone: "muted" },
    { label: "dont prêts (capital + intérêts)", values: r.years.map((_, i) => -sum(i, (m) => m.loanPrincipal + m.interest)), tone: "muted" },
    { label: "Trésorerie fin d'année", values: r.years.map((y) => y.cashEnd), bold: true, tone: "neg" },
  ];
}

/** Plan de trésorerie mensuel d'une année. */
export function MonthlyTreasury({ r, year }: { r: R; year: number }) {
  const ms = r.months.slice((year - 1) * 12, year * 12);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead><tr><th className={th}>Mois</th><th className={th + " text-right"}>CA HT</th><th className={th + " text-right"}>Encaissements</th><th className={th + " text-right"}>Apports / prêts</th><th className={th + " text-right"}>Décaissements</th><th className={th + " text-right"}>dont TVA</th><th className={th + " text-right"}>dont prêts</th><th className={th + " text-right"}>Solde fin de mois</th><th className={th + " text-right"}>Charge de production</th></tr></thead>
        <tbody>{ms.map((m) => { const load = r.capacity.series[m.m - 1]?.load; return (
          <tr key={m.m} className={m.cashEnd < 0 ? "bg-red-50" : ""}>
            <td className={td + " whitespace-nowrap"}>M{m.m} · {m.label}{m.season === 0 ? " (fermé)" : ""}</td>
            <td className={tdNum}>{eur(m.revenueTotal, 0)}</td><td className={tdNum}>{eur(m.receipts, 0)}</td><td className={tdNum}>{m.loanIn ? eur(m.loanIn, 0) : ""}</td>
            <td className={tdNum}>{eur(m.disbursements, 0)}</td><td className={tdNum}>{m.vatPaid ? eur(m.vatPaid, 0) : ""}</td><td className={tdNum}>{m.loanPrincipal + m.interest ? eur(m.loanPrincipal + m.interest, 0) : ""}</td>
            <td className={tdNum + " font-semibold" + (m.cashEnd < 0 ? " text-red-700" : "")}>{eur(m.cashEnd, 0)}</td>
            <td className={tdNum + (load != null && load > 1 ? " font-bold text-red-700" : "")}>{load == null ? "—" : pct(load, 0)}</td>
          </tr>
        ); })}</tbody>
      </table>
    </div>
  );
}
