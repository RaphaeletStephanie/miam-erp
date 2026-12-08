import Link from "next/link";
import type { ReactNode } from "react";
import { ALLERGENS, ALLERGEN_LABEL, MATIERE_SCALE, type MatiereLevel } from "@/lib/engine/constants";
import { matiereLevel, type Feu } from "@/lib/engine/margin";

export const inputCls = "w-full rounded-md border border-bord bg-white px-2.5 py-1.5 text-sm focus:border-brun focus:outline-none focus:ring-1 focus:ring-brun";
export const btnCls = "inline-flex items-center justify-center rounded-md bg-brun px-3.5 py-1.5 text-sm font-medium text-white hover:bg-brun-clair disabled:opacity-60";
export const btnGhost = "inline-flex items-center justify-center rounded-md border border-bord bg-white px-3 py-1.5 text-sm hover:bg-creme";
export const btnDanger = "inline-flex items-center justify-center rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs text-red-700 hover:bg-red-50";
export const th = "border-b border-bord px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-brun-clair";
export const td = "border-b border-bord/60 px-2 py-1.5 align-top text-sm";
export const tdNum = td + " text-right tabular-nums";

export type SP = Record<string, string | string[] | undefined>;
export const spGet = (sp: SP, k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[])[0] : (sp[k] as string | undefined));

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-brun">{title}</h1>
        {subtitle && <p className="text-sm text-brun-clair">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Tabs({ items, current }: { items: { href: string; label: string }[]; current: string }) {
  return (
    <nav className="mb-4 flex flex-wrap gap-1 border-b border-bord">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={`-mb-px rounded-t-md border px-3 py-1.5 text-sm ${i.href === current ? "border-bord border-b-creme bg-creme font-medium text-brun" : "border-transparent text-brun-clair hover:text-brun"}`}>{i.label}</Link>
      ))}
    </nav>
  );
}

export function Flash({ sp }: { sp: SP }) {
  const ok = spGet(sp, "ok"), err = spGet(sp, "err");
  if (err) return <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{err}</p>;
  if (ok) return <p role="status" className="mb-4 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{ok}</p>;
  return null;
}

export function Card({ title, children, className = "", actions }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={`rounded-xl border border-bord bg-white p-4 shadow-sm ${className}`}>
      {(title || actions) && <div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-semibold text-brun">{title}</h2>{actions}</div>}
      {children}
    </section>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "red" | "amber" | "green" }) {
  const c = tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : tone === "green" ? "text-green-700" : "text-brun";
  return (
    <div className="rounded-xl border border-bord bg-white p-3 shadow-sm">
      <div className="text-xs uppercase tracking-wide text-brun-clair">{label}</div>
      <div className={`mt-1 text-xl font-semibold tabular-nums ${c}`}>{value}</div>
      {hint && <div className="text-xs text-brun-clair">{hint}</div>}
    </div>
  );
}

const FEU_CLS: Record<Feu, string> = { VERT: "bg-green-100 text-green-800", ORANGE: "bg-amber-100 text-amber-900", ROUGE: "bg-red-100 text-red-800", NA: "bg-gray-100 text-gray-600" };
const FEU_TXT: Record<Feu, string> = { VERT: "● Vert", ORANGE: "● Orange", ROUGE: "● Rouge", NA: "○ n/d" };
/** Feu de part matière. Avec `ratio`, affiche le niveau de l'échelle à 5 niveaux (Excellent → Critique). */
export function FeuBadge({ feu, title, ratio }: { feu: Feu; title?: string; ratio?: number | null }) {
  if (ratio !== undefined) return <MatiereBadge ratio={ratio} title={title} />;
  return <span title={title} className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${FEU_CLS[feu]}`}>{FEU_TXT[feu]}</span>;
}

const LEVEL_CLS: Record<MatiereLevel, string> = {
  EXCELLENT: "bg-green-600 text-white", BON: "bg-green-100 text-green-800", SURVEILLER: "bg-amber-100 text-amber-900",
  OPTIMISER: "bg-red-100 text-red-800", CRITIQUE: "bg-red-700 text-white", NA: "bg-gray-100 text-gray-600",
};
const LEVEL_DOT: Record<MatiereLevel, string> = { EXCELLENT: "●", BON: "●", SURVEILLER: "●", OPTIMISER: "▲", CRITIQUE: "■", NA: "○" };
export function MatiereBadge({ ratio, title, withPct = false }: { ratio: number | null | undefined; title?: string; withPct?: boolean }) {
  const lvl = matiereLevel(ratio);
  const s = MATIERE_SCALE.find((x) => x.key === lvl);
  const p = ratio == null || !isFinite(ratio) ? "" : `${(ratio * 100).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
  return <span title={title ?? (s ? `Part matière ${p} · ${s.label} (${s.hint})` : "Part matière non calculable")} className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${LEVEL_CLS[lvl]}`}>{LEVEL_DOT[lvl]} {withPct && p ? `${p} · ` : ""}{s?.label ?? "n/d"}</span>;
}

/** Info-bulle : « ⓘ » au survol ou au focus (clavier / tactile). */
export function Tip({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <span tabIndex={0} className="group relative inline-flex cursor-help align-middle text-brun-clair outline-none" aria-label="Aide">
      <span className="ml-0.5 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-current text-[9px] font-bold leading-none">i</span>
      <span role="tooltip" className={`pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-1.5 -translate-x-1/2 rounded-md bg-brun px-2.5 py-1.5 text-left text-xs font-normal normal-case leading-snug tracking-normal text-white opacity-0 shadow-lg transition group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100 ${wide ? "w-80" : "w-60"}`}>{children}</span>
    </span>
  );
}

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: "gray" | "red" | "amber" | "green" | "brun" }) {
  const c = { gray: "bg-gray-100 text-gray-700", red: "bg-red-100 text-red-800", amber: "bg-amber-100 text-amber-900", green: "bg-green-100 text-green-800", brun: "bg-creme text-brun border border-bord" }[tone];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${c}`}>{children}</span>;
}

export function Allergens({ list }: { list: string[] }) {
  if (!list.length) return <span className="text-xs text-brun-clair">Aucun</span>;
  return <span className="flex flex-wrap gap-1">{list.map((a) => <span key={a} className="rounded bg-orange-50 px-1.5 py-0.5 text-xs font-semibold text-orange-800">{ALLERGEN_LABEL[a] ?? a}</span>)}</span>;
}

export function AllergenPicker({ name = "allergens", selected = [] }: { name?: string; selected?: string[] }) {
  return (
    <fieldset className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4 lg:grid-cols-7">
      {ALLERGENS.map(([code, lbl]) => (
        <label key={code} className="flex items-center gap-1.5 text-xs">
          <input type="checkbox" name={name} value={code} defaultChecked={selected.includes(code)} /> {lbl}
        </label>
      ))}
    </fieldset>
  );
}

export function F({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return <label className={`block text-xs font-medium text-brun-clair ${className}`}>{label}<div className="mt-0.5 text-texte">{children}</div></label>;
}

export function Options({ items, empty }: { items: [string, string][]; empty?: string }) {
  return <>{empty !== undefined && <option value="">{empty}</option>}{items.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-bord p-4 text-center text-sm text-brun-clair">{children}</p>;
}
