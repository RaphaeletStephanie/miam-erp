import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadBp } from "@/lib/data/bp";
import { runBusinessPlan } from "@/lib/engine";
import { eur, pct, nb } from "@/lib/format";
import { PageHeader, Card, Empty, btnGhost, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { BpNav, YearTable } from "../ui";
import { incomeRows, financingRows, ratioRows, treasuryYearRows, MonthlyTreasury } from "../statements";

const ANCHORS = [["resultat", "Compte de résultat"], ["financement", "Plan de financement"], ["tresorerie", "Trésorerie"], ["ratios", "Ratios bancaires"], ["point-mort", "Point mort & capacité"]];

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const bp = await loadBp(supabase, spGet(sp, "s"));
  if (!bp) return <Empty>Aucun scénario.</Empty>;
  const { scenario: s, scenarios, input, warnings } = bp;
  const r = runBusinessPlan(input);
  return (
    <>
      <PageHeader title="États financiers prévisionnels" subtitle={`${s.name} · € HT (trésorerie en TTC) · calculés à partir des hypothèses`}>
        <Link className={btnGhost} href={`/bp/export?s=${s.id}&format=csv`}>Export Excel (CSV)</Link>
        <Link className={btnGhost} href={`/bp/export?s=${s.id}&format=md`}>Export texte</Link>
      </PageHeader>
      <BpNav current="/bp/resultats" sid={s.id} scenarios={scenarios} />
      {warnings.length > 0 && <div className="mb-4 rounded-lg border-l-4 border-amber-400 bg-amber-50 p-2 text-sm text-amber-900">{warnings.length} hypothèse(s) incomplète(s) — <Link className="underline" href={`/bp/hypotheses?s=${s.id}`}>voir les hypothèses</Link>.</div>}
      <nav className="sticky top-14 z-10 mb-4 flex flex-wrap gap-1.5 rounded-xl border border-bord bg-white/95 p-1.5 backdrop-blur" aria-label="Sections">
        {ANCHORS.map(([id, l]) => <a key={id} href={`#${id}`} className="rounded-lg px-2.5 py-1 text-sm text-brun hover:bg-creme">{l}</a>)}
      </nav>

      <Card title="Compte de résultat prévisionnel" className="mb-4"><div id="resultat" className="scroll-mt-28" />
        <YearTable start={s.start_date} years={r.years} rows={incomeRows(r)} />
      </Card>
      <Card title="Plan de financement" className="mb-4"><div id="financement" className="scroll-mt-28" />
        <YearTable start={s.start_date} years={r.years} rows={financingRows(r)} />
      </Card>
      <Card title="Trésorerie" className="mb-4"><div id="tresorerie" className="scroll-mt-28" />
        <YearTable start={s.start_date} years={r.years} rows={treasuryYearRows(r)} />
        {r.treasury.lowest && <p className="mt-2 text-sm">Point bas : <strong className={r.treasury.lowest.cash < 0 ? "text-red-700" : ""}>{eur(r.treasury.lowest.cash, 0)}</strong> ({r.treasury.lowest.label}).</p>}
        {r.years.map((y) => (
          <details key={y.year} className="mt-3" open={y.year === 1}>
            <summary className="cursor-pointer text-sm font-semibold text-brun">Détail mensuel — année {y.year}</summary>
            <div className="mt-2"><MonthlyTreasury r={r} year={y.year} /></div>
          </details>
        ))}
      </Card>
      <Card title="Ratios bancaires" className="mb-4"><div id="ratios" className="scroll-mt-28" />
        <YearTable start={s.start_date} years={r.years} rows={ratioRows(r)} />
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Point mort"><div id="point-mort" className="scroll-mt-28" />
          {!r.breakEven ? <Empty>—</Empty> : (
            <>
              <p className="mb-2 text-sm">CA à atteindre : <strong>{r.breakEven.caBreakEven == null ? "non atteignable" : eur(r.breakEven.caBreakEven, 0)}</strong> par an (charges fixes {eur(r.breakEven.fixedAnnual, 0)} ÷ marge sur coûts variables {pct(r.breakEven.marginRate)}). Prévu en dernière année : {eur(r.breakEven.caCurrent, 0)}.</p>
              <table className="w-full"><tbody>{r.breakEven.byLever.filter((b) => b.volume != null).map((b) => <tr key={b.lever}><td className={td}>{b.label} seul</td><td className={tdNum}>{nb(b.volume, 1)} {b.unit}{b.perWeek != null ? ` (${nb(b.perWeek, 1)} / semaine)` : ""}</td></tr>)}</tbody></table>
            </>
          )}
        </Card>
        <Card title="Capacité de production (Module 2)">
          {r.capacity.monthly == null ? <p className="text-sm text-amber-800">Capacité non renseignée : saisissez plaques, cookies par plaque et cycle des fours, capacité des pétrins dans Équipements.</p> : (
            <p className="text-sm">Capacité : <strong>{nb(r.capacity.daily, 0)} cookies / jour</strong> ({nb(r.capacity.monthly, 0)} / mois) · goulot : {r.capacity.bottleneck} · charge maximale prévue {pct(r.capacity.peakLoad, 0)}.{r.capacity.saturatedMonths.length > 0 && <strong className="text-red-700"> Saturation : {r.capacity.saturatedMonths.join(", ")}.</strong>}</p>
          )}
        </Card>
      </div>
    </>
  );
}
