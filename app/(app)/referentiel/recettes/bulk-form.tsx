"use client";
import { useRef, useState, type ReactNode, type FormEvent } from "react";
import { inputCls, btnCls, btnGhost } from "@/components/ui/kit";
import { CAKE_TYPES, CAKE_FORMATS, NON_CLASSE } from "@/lib/engine/taxonomy";
import { GAMMES } from "@/lib/engine/constants";

const KIND_OPTIONS: [string, string][] = [
  ["PATON", "N1 · Pâtes & pâtons"], ["COMPOSANT", "N2 · Préparations & composants"], ["PRODUIT_FINI", "N3 · Produits finis"],
  ["COFFRET", "Offre · Coffret / pack"], ["ABONNEMENT", "Offre · Abonnement"], ["KIT_ATELIER", "Offre · Kit atelier"],
];

/**
 * Encart à sélection multiple : cases à cocher `ids` dans le tableau enfant (+ case `data-all` en en-tête),
 * barre d'actions groupées visible dès qu'une ligne est cochée.
 */
export function BulkForm({ action, back, kind, cakeFields = false, children }: { action: (f: FormData) => Promise<void>; back: string; kind: string; cakeFields?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLFormElement>(null);
  const [count, setCount] = useState(0);
  const [op, setOp] = useState("");
  const [confirm, setConfirm] = useState(false);
  const boxes = () => Array.from(ref.current?.querySelectorAll<HTMLInputElement>('input[name="ids"]') ?? []);
  const sync = () => {
    const all = boxes();
    const n = all.filter((b) => b.checked).length;
    setCount(n);
    const head = ref.current?.querySelector<HTMLInputElement>("input[data-all]");
    if (head) { head.checked = n > 0 && n === all.length; head.indeterminate = n > 0 && n < all.length; }
    if (n === 0) { setConfirm(false); }
  };
  const onChange = (e: FormEvent<HTMLFormElement>) => {
    const t = e.target as EventTarget as HTMLInputElement;
    if (t.dataset && t.dataset.all !== undefined) boxes().forEach((b) => { b.checked = t.checked; });
    if (t.name === "ids" || t.dataset?.all !== undefined) sync();
  };
  const exportCsv = () => {
    const ids = boxes().filter((b) => b.checked).map((b) => b.value);
    const a = document.createElement("a");
    a.href = `/referentiel/recettes/export?ids=${encodeURIComponent(ids.join(","))}`;
    a.download = "";
    a.click();
  };
  const clear = () => { boxes().forEach((b) => { b.checked = false; }); sync(); };
  return (
    <form ref={ref} action={action} onChange={onChange}>
      <input type="hidden" name="back" value={back} />
      {children}
      {count > 0 && (
        <div className="sticky bottom-2 z-10 mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-brun/30 bg-creme p-2 shadow-md">
          <span className="text-sm font-medium text-brun">{count} sélectionnée(s)</span>
          <select name="op" value={op} onChange={(e) => { setOp(e.target.value); setConfirm(false); }} className={inputCls + " w-auto"} aria-label="Action groupée">
            <option value="">— Action —</option>
            <option value="delete">Supprimer</option>
            <option value="archive">Archiver (désactiver)</option>
            <option value="activate">Réactiver</option>
            <option value="fictif_on">Marquer FICTIF</option>
            <option value="fictif_off">Retirer FICTIF</option>
            <option value="set_kind">Changer de niveau…</option>
            {cakeFields && <option value="set_cake">Changer type / format…</option>}
            {cakeFields && <option value="set_gamme">Gamme et prix de gamme…</option>}
            <option value="duplicate">Dupliquer</option>
          </select>
          {op === "set_kind" && (
            <select name="kind" defaultValue={kind} className={inputCls + " w-auto"} aria-label="Nouveau niveau">
              {KIND_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          )}
          {op === "set_cake" && <>
            <select name="cake_type" defaultValue="" className={inputCls + " w-auto"} aria-label="Type"><option value="">Type inchangé</option>{CAKE_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value={NON_CLASSE}>Non classé</option></select>
            <select name="cake_format" defaultValue="" className={inputCls + " w-auto"} aria-label="Format"><option value="">Format inchangé</option>{CAKE_FORMATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}<option value={NON_CLASSE}>Non classé</option></select>
          </>}
          {op === "set_gamme" && <>
            <select name="gamme" defaultValue="CLASSIQUE" className={inputCls + " w-auto"} aria-label="Gamme">{(Object.keys(GAMMES) as (keyof typeof GAMMES)[]).map((g) => <option key={g} value={g}>{GAMMES[g].label} · {GAMMES[g].priceTtc.toFixed(2).replace(".", ",")} € TTC</option>)}<option value={NON_CLASSE}>Retirer la gamme</option></select>
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="gamme_price" value="1" defaultChecked /> appliquer le prix de gamme (boutique + distributeur)</label>
          </>}
          {op === "delete" && !confirm && <button type="button" className={btnCls + " bg-red-700 hover:bg-red-800"} onClick={() => setConfirm(true)}>Supprimer {count} recette(s)…</button>}
          {op === "delete" && confirm && <>
            <span className="text-sm text-red-800">Suppression définitive de {count} recette(s) et de leur nomenclature ?</span>
            <button className={btnCls + " bg-red-700 hover:bg-red-800"}>Confirmer</button>
            <button type="button" className={btnGhost} onClick={() => setConfirm(false)}>Annuler</button>
          </>}
          {op && op !== "delete" && <button className={btnCls}>Appliquer</button>}
          <button type="button" className={btnGhost} onClick={exportCsv}>Exporter CSV</button>
          <button type="button" className="text-sm text-brun underline" onClick={clear}>Tout désélectionner</button>
        </div>
      )}
    </form>
  );
}
