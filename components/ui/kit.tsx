import Link from "next/link";
import type { ReactNode } from "react";
import { ALLERGENS, ALLERGEN_LABEL, MATIERE_SCALE, type MatiereLevel } from "@/lib/engine/constants";
import { matiereLevel, type Feu } from "@/lib/engine/margin";

export const inputCls = "w-full rounded-lg border border-bord bg-white px-2.5 py-1.5 text-sm shadow-[inset_0_1px_0_rgb(58_35_23/0.04)] placeholder:text-brun-clair/60 focus:border-caramel focus:outline-none focus:ring-2 focus:ring-caramel/25 disabled:bg-creme/60 disabled:text-brun-clair";
export const btnCls = "inline-flex items-center justify-center gap-1.5 rounded-lg bg-brun px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-cacao active:translate-y-px disabled:opacity-60";
export const btnGhost = "inline-flex items-center justify-center gap-1.5 rounded-lg border border-bord bg-white px-3 py-1.5 text-sm font-medium text-brun transition-colors hover:border-brun/40 hover:bg-creme";
export const btnDanger = "inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-groseille transition-colors hover:bg-red-50 disabled:opacity-50";
export const th = "border-b-2 border-bord bg-creme/50 px-2 py-2 text-left text-xs font-semibold text-brun-clair first:rounded-tl-md last:rounded-tr-md";
export const td = "border-b border-bord/60 px-2 py-2 align-top text-sm";
export const tdNum = td + " text-right tabular-nums";

export type SP = Record<string, string | string[] | undefined>;
export const spGet = (sp: SP, k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[])[0] : (sp[k] as string | undefined));

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[1.75rem] leading-tight text-brun">{title}</h1>
        {subtitle && <p className="mt-0.5 max-w-[70ch] text-sm text-brun-clair">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function Tabs({ items, current }: { items: { href: string; label: string }[]; current: string }) {
  return (
    <nav className="mb-5 flex flex-wrap gap-2 border-b border-bord">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${i.href === current ? "border-caramel font-semibold text-brun" : "border-transparent text-brun-clair hover:border-bord hover:text-brun"}`}>{i.label}</Link>
      ))}
    </nav>
  );
}

export function Flash({ sp }: { sp: SP }) {
  const ok = spGet(sp, "ok"), err = spGet(sp, "err");
  if (err) return <p role="alert" className="mb-4 rounded-lg border-l-4 border-groseille bg-red-50 px-3 py-2 text-sm font-medium text-red-900">{err}</p>;
  if (ok) return <p role="status" className="mb-4 rounded-lg border-l-4 border-pistache bg-[#eef3e4] px-3 py-2 text-sm text-[#3d5019] [overflow-wrap:anywhere]">{ok}</p>;
  return null;
}

export function Card({ title, children, className = "", actions }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={`rounded-2xl border border-bord/80 bg-white p-4 shadow-[0_1px_2px_rgb(58_35_23/0.05)] sm:p-5 ${className}`}>
      {(title || actions) && <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-[1.05rem] text-brun">{title}</h2>{actions}</div>}
      {children}
    </section>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "red" | "amber" | "green" }) {
  const c = tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : tone === "green" ? "text-green-700" : "text-brun";
  return (
    <div className="rounded-2xl border border-bord/80 bg-white p-3.5 shadow-[0_1px_2px_rgb(58_35_23/0.05)]">
      <div className="text-xs font-medium text-brun-clair">{label}</div>
      <div className={`mt-1 font-display text-2xl font-semibold tabular-nums tracking-tight ${c}`}>{value}</div>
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

export { Tip } from "./tip";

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
  return <p className="rounded-xl border border-dashed border-bord bg-white/50 p-6 text-center text-sm text-brun-clair">{children}</p>;
}
