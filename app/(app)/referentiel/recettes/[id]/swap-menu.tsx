import { eur, pct } from "@/lib/format";
import { Badge, Tip, inputCls, btnCls } from "@/components/ui/kit";
import { FAMILY_LABEL, isEstimatedSupplier, type IngredientMeta } from "@/lib/engine";
import { swapIngredient, createIngredientAlt } from "../../actions";

export type SwapOption = { ing: IngredientMeta; deltaPerUnit: number; newRatio: number | null };

const PU: Record<string, string> = { KG: "kg", L: "L", PIECE: "pc" };

/** Menu « Remplacer » d'une ligne ingrédient : substituts de la même famille, impact par unité, ajout rapide. */
export function SwapMenu({ itemId, current, options, back, ratioNow }: { itemId: string; current: IngredientMeta; options: SwapOption[]; back: string; ratioNow: number | null }) {
  if (!current.family) return <span className="text-xs text-brun-clair">Famille non renseignée <Tip>Classez l&apos;ingrédient dans une famille (référentiel ingrédients) pour proposer des remplacements.</Tip></span>;
  const cheaper = options.filter((o) => o.deltaPerUnit < -1e-9).length;
  return (
    <details className="mt-1 text-xs">
      <summary className="cursor-pointer text-brun underline decoration-dotted">Remplacer ({options.length} dans « {FAMILY_LABEL[current.family] ?? current.family} »{cheaper ? `, ${cheaper} moins cher${cheaper > 1 ? "s" : ""}` : ""})</summary>
      <div className="mt-1 w-[min(90vw,640px)] rounded-md border border-bord bg-white p-2 shadow-md">
        {options.length === 0 ? <p className="text-brun-clair">Aucun autre ingrédient dans cette famille.</p> : (
          <table className="w-full">
            <thead><tr className="text-left text-[11px] uppercase text-brun-clair"><th className="py-1">Ingrédient</th><th className="py-1 text-right">Prix</th><th className="py-1 text-right">Coût / u.</th><th className="py-1 text-right">Part matière</th><th></th></tr></thead>
            <tbody>
              {options.map((o) => (
                <tr key={o.ing.id} className="border-t border-bord/60">
                  <td className="py-1 pr-2">{o.ing.name} {o.ing.is_organic ? <Badge tone="green">AB</Badge> : <Badge>non bio</Badge>}{isEstimatedSupplier(o.ing.supplier) && <> <Badge tone="amber">estimé</Badge></>}
                    {o.ing.supplier && <div className="text-[11px] text-brun-clair">{o.ing.supplier}</div>}</td>
                  <td className="py-1 text-right tabular-nums">{eur(o.ing.unit_cost_ht, 2)} / {PU[o.ing.purchase_unit]}</td>
                  <td className={`py-1 text-right tabular-nums ${o.deltaPerUnit < 0 ? "text-green-700" : "text-red-700"}`}>{o.deltaPerUnit > 0 ? "+" : ""}{eur(o.deltaPerUnit, 4)}</td>
                  <td className="py-1 text-right tabular-nums">{o.newRatio == null ? "—" : `${pct(ratioNow)} → ${pct(o.newRatio)}`}</td>
                  <td className="py-1 pl-2"><form action={swapIngredient}><input type="hidden" name="item_id" value={itemId} /><input type="hidden" name="to_id" value={o.ing.id} /><input type="hidden" name="back" value={back} /><button className="rounded bg-brun px-2 py-0.5 text-white">Choisir</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <details className="mt-2">
          <summary className="cursor-pointer text-brun">+ Nouvel ingrédient dans cette famille</summary>
          <form action={createIngredientAlt} className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            <input type="hidden" name="from_id" value={current.id} /><input type="hidden" name="item_id" value={itemId} /><input type="hidden" name="back" value={back} />
            <input name="name" required placeholder="Nom" className={inputCls + " sm:col-span-2"} />
            <input name="unit_cost_ht" required inputMode="decimal" placeholder={`Prix HT / ${PU[current.purchase_unit]}`} className={inputCls} />
            <label className="flex items-center gap-1"><input type="checkbox" name="is_organic" /> AB</label>
            <input name="supplier" placeholder="Fournisseur / source du prix" className={inputCls + " col-span-2 sm:col-span-3"} />
            <label className="flex items-center gap-1"><input type="checkbox" name="and_swap" value="1" defaultChecked /> et remplacer</label>
            <div className="col-span-2 sm:col-span-4"><button className={btnCls + " py-1 text-xs"}>Ajouter</button> <span className="text-brun-clair">Unité, perte et allergènes repris de « {current.name} » (à vérifier).</span></div>
          </form>
        </details>
      </div>
    </details>
  );
}
