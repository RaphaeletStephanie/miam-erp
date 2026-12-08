import Link from "next/link";
import type { ReactNode } from "react";
import { Tip, th, td, tdNum } from "@/components/ui/kit";
import { eur, label } from "@/lib/format";
import type { Tables } from "@/types/database";
import { LEVER_UNIT, type Lever } from "@/lib/engine";

/** Unité d'une ligne de ventes : texte entre parenthèses en fin de libellé, sinon unité du canal. */
export function unitOf(lbl: string, lever: Lever) {
  const m = lbl.match(/\(([^)]*)\)\s*$/);
  return m ? m[1] : LEVER_UNIT[lever];
}

/** Aides contextuelles du module Business Plan (une seule source, réutilisée partout). */
export const HELP = {
  // Scénario
  start_date: "Date d'ouverture : le mois 1 (M1) du prévisionnel. Tous les « mois de départ » sont comptés à partir d'ici (M1 = sept. 2027).",
  horizon: "Durée du prévisionnel. Les banques demandent en général 3 ans ; 5 ans pour un prêt long.",
  working_days: "Jours d'ouverture moyens par mois. Sert de multiplicateur aux ventes exprimées « par jour ». Ex. : boutique ouverte du mardi au samedi ≈ 21-22 jours.",
  seasonality: "Coefficient appliqué aux ventes de chaque mois calendaire : 1 = mois normal, 0,6 = 40 % de ventes en moins, 1,3 = +30 %, 0 = fermé (août). S'applique à toutes les ventes.",
  vat_period: "Rythme de déclaration et de paiement de la TVA (régime réel normal = mensuel ; réel simplifié = acomptes). Ne change que la trésorerie, pas le résultat.",
  opening_cash: "Argent déjà sur le compte au jour 1, en plus des apports et prêts saisis dans Financements. En général 0.",
  initial_stock_ht: "Premier stock de matières et emballages acheté avant d'ouvrir. Il fait partie du besoin en fonds de roulement (BFR) financé au démarrage.",
  supplier_payment_days: "Délai moyen de paiement des fournisseurs (0 = comptant, 30 = à 30 jours). Améliore la trésorerie, pas le résultat.",
  purchase_vat: "TVA payée sur les achats de matières (5,5 % pour l'alimentaire). Récupérable : effet trésorerie seulement.",
  production_minutes: "Temps de fabrication disponible par jour : sert à vérifier que le volume vendu est productible avec les fours et pétrins du Module 2.",
  cookie_weight: "Poids moyen d'un pâton cru : sert au calcul de capacité des pétrins.",
  corporate_tax: "Impôt sur les sociétés au taux PME : 15 % jusqu'à 42 500 € de bénéfice, 25 % au-delà ; les pertes sont reportées. À confirmer avec l'expert-comptable.",
  notes: "Texte de présentation repris en tête du dossier bancaire : projet, marché local, positionnement, logique des hypothèses.",
  // Ventes
  lever: "Canal de vente. Sert à regrouper le chiffre d'affaires dans le compte de résultat et à calculer le point mort par canal.",
  recipe: "Produit ou formule du Référentiel (Module 1) : le prix et le coût matière en sont repris automatiquement. Laisser « moyenne du canal » si la ligne regroupe plusieurs produits.",
  start_month: "Mois où ce canal démarre (1 = mois d'ouverture). Avant ce mois, aucune vente. Ex. : 7 = distributeur installé au 7e mois.",
  volume_start: "Volume vendu le mois du démarrage, dans l'unité de la ligne (par jour, par mois, abonnés…). Soyez prudent : c'est le volume d'un mois où personne ne vous connaît encore.",
  volume_target: "Volume « de croisière » visé une fois la clientèle installée, dans la même unité. Il est atteint au bout de la montée en charge, puis reste stable.",
  ramp_months: "Montée en charge : nombre de mois pour passer du volume de départ au volume de croisière, en progression régulière. Ex. : départ 6/jour, croisière 15/jour, 24 mois → environ +0,4/jour chaque mois, 15/jour atteint 2 ans après le démarrage. Plus il est long, plus le scénario est prudent.",
  monthly_factor: "Transforme le volume en ventes du mois. Volume par jour → jours ouvrés (22) ; abonnés hebdomadaires → 4,33 livraisons ; abonnés mensuels, séances par mois → 1 ; revendeurs → cookies livrés par point et par mois.",
  unit_price_ht: "Prix de vente hors taxes d'une vente. Vide = prix du Référentiel. Rappel : prix TTC ÷ 1,055 pour la TVA à 5,5 %.",
  extra_cost: "Coût HT par vente qui s'ajoute à la matière : expédition non refacturée, carton d'envoi, calage… Compté dans les achats consommés. 0 pour les ventes au comptoir.",
  cogs: "Coût matière (ingrédients + emballages) en % du prix HT. Vide = coût de revient calculé dans le Référentiel. Objectif M.I.A.M. : 25 % en moyenne.",
  units_per_sale: "Nombre de cookies contenus dans une vente (coffret de 8 = 8). Sert uniquement au contrôle de capacité de production.",
  vat_rate: "TVA collectée : 5,5 % pour les produits alimentaires à emporter ; 10 % sur place ; 20 % pour les prestations (ateliers, selon le cas : à valider).",
  payment_delay: "Délai entre la vente et l'encaissement (0 = comptant ; 30 = facture à 30 jours, ex. écoles et collectivités par mandat administratif).",
  override: "Facultatif : volumes mois par mois (M1;M2;M3…) qui remplacent la montée en charge. Utile pour un lancement irrégulier.",
  rationale: "Justification de l'hypothèse pour la banque (source, comparaison, contrat, test réalisé…). Reprise telle quelle dans le dossier.",
  // Charges
  category: "Nature de la charge. « Rémunération dirigeante » et « Salaires » vont en charges de personnel ; le reste en charges externes.",
  monthly_amount: "Montant mensuel HT. Pour une rémunération : montant NET versé à la personne ; les charges sociales s'ajoutent via le taux.",
  yearly_amounts: "Montant mensuel pour chaque année (année 1 ; année 2 ; année 3…). Prioritaire sur « montant × hausse annuelle ». Indispensable pour une rémunération qui démarre en année 2.",
  social_charges: "Charges sociales en % du net. Gérante majoritaire/égalitaire de SARL assimilée salariée : environ 75 à 82 % du net (patronales + salariales) ; TNS : environ 45 %. À faire confirmer par l'expert-comptable.",
  expense_period: "Mois de début et de fin de la charge (vide = jusqu'à la fin du prévisionnel).",
  growth: "Hausse annuelle appliquée chaque nouvelle année (inflation, indexation du loyer…). Ignorée si des montants par année sont saisis.",
  expense_vat: "TVA payée sur la charge (récupérable : effet trésorerie). 0 pour salaires, assurances, loyer non soumis.",
  // Financements
  loan_kind: "Apport = capital des associés (non remboursé) ; prêt d'honneur = prêt personnel à 0 % aux créateurs, apporté à la société ; emprunt bancaire ; subvention = aide non remboursable.",
  loan_month: "Mois où l'argent arrive sur le compte (1 = ouverture).",
  loan_rate: "Taux annuel hors assurance emprunteur.",
  loan_duration: "Durée totale de remboursement, différé compris.",
  loan_deferral: "Différé partiel : mois pendant lesquels on ne paie que les intérêts, au début du prêt.",
} as const;

/** Libellé de champ avec info-bulle. */
export function FT({ label: l, help, children, className = "" }: { label: string; help?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block text-xs font-medium text-brun-clair ${className}`}>
      <span className="inline-flex items-center gap-1">{l}{help && <Tip>{help}</Tip>}</span>
      <div className="mt-0.5 text-texte">{children}</div>
    </label>
  );
}

/** Mois relatif → libellé lisible (« M7 · mars 28 »). */
export function monthLabel(start: string, m: number) {
  const s = new Date(start + "T00:00:00Z");
  const d = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + m - 1, 1));
  return `M${m} · ${d.toLocaleDateString("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" })}`;
}

/** Libellé d'année d'exercice (« Année 1 · sept. 27 → août 28 »). */
export function yearLabel(start: string, y: number, months = 12) {
  const s = new Date(start + "T00:00:00Z");
  const a = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + (y - 1) * 12, 1));
  const b = new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + (y - 1) * 12 + months - 1, 1));
  const f = (d: Date) => d.toLocaleDateString("fr-FR", { month: "short", year: "2-digit", timeZone: "UTC" });
  return `${f(a)} → ${f(b)}`;
}

/** Tableau « une ligne par poste, une colonne par année ». */
export type YRow = { label: ReactNode; values: (number | null)[]; bold?: boolean; tone?: "neg" | "muted"; fmt?: (v: number | null) => string; help?: string; indent?: boolean };
export function YearTable({ years, rows, start, first = "" }: { years: { year: number; months: number }[]; rows: YRow[]; start: string; first?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead><tr><th className={th}>{first}</th>{years.map((y) => <th key={y.year} className={th + " text-right whitespace-nowrap"}>Année {y.year}<div className="font-normal">{yearLabel(start, y.year, y.months)}</div></th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={r.bold ? "bg-creme/40 font-semibold" : ""}>
              <td className={td + (r.indent ? " pl-5" : "") + (r.tone === "muted" ? " text-xs text-brun-clair" : "")}><span className="inline-flex items-center gap-1">{r.label}{r.help && <Tip>{r.help}</Tip>}</span></td>
              {r.values.map((v, j) => <td key={j} className={tdNum + (r.tone === "neg" && v != null && v < 0 ? " text-red-700" : "") + (r.tone === "muted" ? " text-xs text-brun-clair" : "")}>{(r.fmt ?? ((x) => eur(x, 0)))(v)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const BP_TABS = [
  { path: "/bp", label: "Tableau de bord" },
  { path: "/bp/hypotheses", label: "Hypothèses" },
  { path: "/bp/resultats", label: "États financiers" },
  { path: "/bp/dossier", label: "Dossier bancaire" },
];

/** Sélecteur de scénario + onglets du module. */
export function BpNav({ current, sid, scenarios, extra = "" }: { current: string; sid: string; scenarios: Tables<"bp_scenarios">[]; extra?: string }) {
  return (
    <div className="no-print">
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-brun-clair">Scénario<Tip>Chaque scénario a ses propres hypothèses. ★ = scénario de référence (celui présenté en premier à la banque). Dupliquez un scénario pour tester une variante sans toucher à l&apos;original.</Tip></span>
        {scenarios.map((s) => <Link key={s.id} href={`${current}?s=${s.id}${extra}`} className={`rounded-full border px-3 py-1 text-sm ${s.id === sid ? "border-brun bg-brun text-white" : "border-bord bg-white hover:bg-creme"}`}>{s.is_active ? "★ " : ""}{s.name} <span className="opacity-70">· {label(s.kind)}</span></Link>)}
      </div>
      <nav className="mb-5 flex flex-wrap gap-2 border-b border-bord">
        {BP_TABS.map((t) => <Link key={t.path} href={`${t.path}?s=${sid}`} className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${t.path === current ? "border-caramel font-semibold text-brun" : "border-transparent text-brun-clair hover:border-bord hover:text-brun"}`}>{t.label}</Link>)}
      </nav>
    </div>
  );
}

/** Barres horizontales simples (sans bibliothèque). */
export function Bars({ items, max }: { items: { label: string; value: number; hint?: string }[]; max?: number }) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-1.5">
      {items.map((i) => (
        <div key={i.label} className="grid grid-cols-[minmax(8rem,14rem)_1fr_auto] items-center gap-2 text-sm">
          <span className="truncate text-brun-clair">{i.label}</span>
          <span className="h-3 rounded-full bg-creme"><span className="block h-3 rounded-full bg-caramel" style={{ width: `${Math.max(0, Math.min(100, (i.value / m) * 100))}%` }} /></span>
          <span className="tabular-nums">{eur(i.value, 0)}{i.hint && <span className="ml-1 text-xs text-brun-clair">{i.hint}</span>}</span>
        </div>
      ))}
    </div>
  );
}

/** Courbe de trésorerie (SVG) avec ligne zéro. */
export function CashCurve({ points }: { points: { label: string; v: number }[] }) {
  if (!points.length) return null;
  const W = 720, H = 160, P = 24;
  const min = Math.min(0, ...points.map((p) => p.v)), max = Math.max(0, ...points.map((p) => p.v));
  const span = max - min || 1;
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, points.length - 1);
  const y = (v: number) => H - P - ((v - min) * (H - 2 * P)) / span;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const low = points.reduce((a, b, i) => (b.v < points[a].v ? i : a), 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Évolution de la trésorerie fin de mois">
      <line x1={P} x2={W - P} y1={y(0)} y2={y(0)} stroke="currentColor" className="text-bord" strokeDasharray="4 4" />
      <path d={d} fill="none" stroke="currentColor" className="text-caramel" strokeWidth={2.5} />
      {points.map((p, i) => (i % 6 === 0 ? <text key={i} x={x(i)} y={H - 4} fontSize={10} textAnchor="middle" className="fill-brun-clair">{p.label}</text> : null))}
      <circle cx={x(low)} cy={y(points[low].v)} r={4} className={points[low].v < 0 ? "fill-red-600" : "fill-brun"} />
      <text x={Math.min(W - 80, x(low) + 6)} y={y(points[low].v) + 14} fontSize={11} className="fill-brun">Point bas {eur(points[low].v, 0)}</text>
      <text x={P} y={12} fontSize={10} className="fill-brun-clair">{eur(max, 0)}</text>
      {min < 0 && <text x={P} y={H - P + 12} fontSize={10} className="fill-red-700">{eur(min, 0)}</text>}
    </svg>
  );
}
