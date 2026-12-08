"use client";
import { useState, type ReactNode } from "react";
import { F, inputCls, btnCls, btnGhost, btnDanger } from "@/components/ui/kit";
import { CAKE_TYPES, CAKE_FORMATS } from "@/lib/engine/taxonomy";

export const UNITS = ["g", "mg", "kg", "mL", "cL", "L"] as const;
export const USAGES = ["Pâte", "Garniture", "Décor", "Glaçage", "Nappage", "Insert", "Autre"] as const;
export const YIELD_LABELS = ["cookies", "personnes", "pièces", "portions"] as const;
export const DDM_UNITS: [string, string][] = [["JOURS", "jours"], ["SEMAINES", "semaines"], ["MOIS", "mois"]];
export const UTENSILS = ["Fouet", "Gants", "Saladier", "Spatule", "Plaque de cuisson", "Maryse", "Balance", "Robot pâtissier", "Poche à douille", "Papier cuisson", "Rouleau à pâtisserie", "Grille de refroidissement"] as const;

export type SheetIngredient = { qty: number | null; unit: string; name: string; usage: string };
export type SheetDefaults = {
  id?: string; name?: string; description?: string | null; cake_type?: string | null; cake_format?: string | null; yield_units?: number; yield_label?: string;
  prep_min?: number | null; bake_min?: number | null; bake_temp_c?: number | null; rest_min?: number | null;
  sheet_ingredients?: SheetIngredient[]; steps?: string[]; tips?: string | null;
  ddm_value?: number | null; ddm_unit?: string | null; utensils?: string[];
};

let seq = 0;
const key = () => ++seq;
const emptyIng = (): SheetIngredient => ({ qty: null, unit: "g", name: "", usage: "Pâte" });
const v = (x: number | null | undefined) => (x == null ? "" : String(x));

/** `ingredientsFromBom` : liste d'ingrédients dérivée de la nomenclature (lecture seule) à la place de la saisie libre. */
export function RecipeSheetForm({ action, defaults = {}, submitLabel, showCakeFields = true, kindChoice, ingredientsFromBom }: { action: (f: FormData) => Promise<void>; defaults?: SheetDefaults; submitLabel: string; showCakeFields?: boolean; kindChoice?: { value: string; options: [string, string][] }; ingredientsFromBom?: ReactNode }) {
  const [ings, setIngs] = useState(() => (defaults.sheet_ingredients?.length ? defaults.sheet_ingredients : [emptyIng()]).map((x) => ({ ...x, k: key() })));
  const [steps, setSteps] = useState(() => (defaults.steps?.length ? defaults.steps : [""]).map((t) => ({ t, k: key() })));
  const extraUtensils = (defaults.utensils ?? []).filter((u) => !(UTENSILS as readonly string[]).includes(u));

  return (
    <form action={action} className="grid gap-4">
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {kindChoice && <F label="Niveau / catégorie" className="sm:col-span-2"><select name="kind" defaultValue={kindChoice.value} className={inputCls}>{kindChoice.options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></F>}
        <F label="Nom de la recette"><input name="name" required defaultValue={defaults.name ?? ""} placeholder="Cookie tri choc" className={inputCls} /></F>
        <F label="Quantité programmée">
          <div className="flex gap-2">
            <input name="yield_units" required inputMode="decimal" defaultValue={v(defaults.yield_units)} placeholder="20" className={inputCls + " w-28"} />
            <select name="yield_label" defaultValue={defaults.yield_label ?? "cookies"} className={inputCls}>{YIELD_LABELS.map((u) => <option key={u} value={u}>{u}</option>)}</select>
          </div>
        </F>
        {showCakeFields && <>
        <F label="Type de gâteau">
          <select name="cake_type" defaultValue={defaults.cake_type ?? ""} className={inputCls}>
            <option value="">— Non classé —</option>
            {CAKE_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </F>
        <F label="Format">
          <select name="cake_format" defaultValue={defaults.cake_format ?? ""} className={inputCls}>
            <option value="">— Non classé —</option>
            {CAKE_FORMATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </F>
        </>}
        <F label="Description de la recette" className="sm:col-span-2"><textarea name="description" rows={2} defaultValue={defaults.description ?? ""} placeholder="Cookie chocolat noir, chocolat au lait et chocolat blanc" className={inputCls} /></F>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <F label="Temps de préparation (min)"><input name="prep_min" inputMode="numeric" defaultValue={v(defaults.prep_min)} className={inputCls} /></F>
        <F label="Temps de cuisson (min)"><input name="bake_min" inputMode="numeric" defaultValue={v(defaults.bake_min)} className={inputCls} /></F>
        <F label="Température de cuisson (°C)"><input name="bake_temp_c" inputMode="numeric" defaultValue={v(defaults.bake_temp_c)} className={inputCls} /></F>
        <F label="Temps de repos (min)"><input name="rest_min" inputMode="numeric" defaultValue={v(defaults.rest_min)} className={inputCls} /></F>
      </div>

      {ingredientsFromBom ? (
        <fieldset className="rounded-md border border-bord p-3">
          <legend className="px-1 text-sm font-semibold text-brun">Ingrédients (depuis la nomenclature)</legend>
          <input type="hidden" name="ingredients_from_bom" value="1" />
          {ingredientsFromBom}
        </fieldset>
      ) : (
      <fieldset className="rounded-md border border-bord p-3">
        <legend className="px-1 text-sm font-semibold text-brun">Ingrédients</legend>
        <div className="grid gap-2">
          <div className="hidden gap-2 text-xs font-semibold uppercase text-brun-clair sm:grid sm:grid-cols-[6rem_6rem_1fr_9rem_auto]"><span>Quantité</span><span>Unité</span><span>Ingrédient</span><span>Utilisation</span><span /></div>
          {ings.map((x, i) => (
            <div key={x.k} className="grid grid-cols-2 gap-2 sm:grid-cols-[6rem_6rem_1fr_9rem_auto]">
              <input name="ing_qty" inputMode="decimal" defaultValue={v(x.qty)} placeholder="Qté" className={inputCls} />
              <select name="ing_unit" defaultValue={x.unit} className={inputCls}>{UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</select>
              <input name="ing_name" defaultValue={x.name} placeholder="Farine T65" className={inputCls + " col-span-2 sm:col-span-1"} />
              <select name="ing_usage" defaultValue={x.usage} className={inputCls}>{USAGES.map((u) => <option key={u} value={u}>{u}</option>)}</select>
              <button type="button" className={btnDanger} onClick={() => setIngs(ings.filter((_, j) => j !== i))} disabled={ings.length === 1}>Retirer</button>
            </div>
          ))}
        </div>
        <button type="button" className={btnGhost + " mt-2"} onClick={() => setIngs([...ings, { ...emptyIng(), k: key() }])}>+ Ingrédient</button>
      </fieldset>
      )}

      <fieldset className="rounded-md border border-bord p-3">
        <legend className="px-1 text-sm font-semibold text-brun">Étapes</legend>
        <div className="grid gap-2">
          {steps.map((s, i) => (
            <div key={s.k} className="flex items-start gap-2">
              <span className="mt-1.5 w-14 shrink-0 text-sm font-medium text-brun-clair">Étape {i + 1}</span>
              <textarea name="step" rows={2} defaultValue={s.t} className={inputCls} />
              <button type="button" className={btnDanger} onClick={() => setSteps(steps.filter((_, j) => j !== i))} disabled={steps.length === 1}>Retirer</button>
            </div>
          ))}
        </div>
        <button type="button" className={btnGhost + " mt-2"} onClick={() => setSteps([...steps, { t: "", k: key() }])}>+ Étape</button>
      </fieldset>

      <F label="Conseils"><textarea name="tips" rows={3} defaultValue={defaults.tips ?? ""} className={inputCls} /></F>

      <F label="Conservation : DDM">
        <div className="flex gap-2">
          <input name="ddm_value" inputMode="numeric" defaultValue={v(defaults.ddm_value)} placeholder="10" className={inputCls + " w-28"} />
          <select name="ddm_unit" defaultValue={defaults.ddm_unit ?? "JOURS"} className={inputCls + " w-40"}>{DDM_UNITS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
      </F>

      <fieldset className="rounded-md border border-bord p-3">
        <legend className="px-1 text-sm font-semibold text-brun">Ustensiles</legend>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
          {[...UTENSILS, ...extraUtensils].map((u) => (
            <label key={u} className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="utensils" value={u} defaultChecked={defaults.utensils?.includes(u)} /> {u}</label>
          ))}
        </div>
      </fieldset>

      <div><button className={btnCls}>{submitLabel}</button></div>
    </form>
  );
}
