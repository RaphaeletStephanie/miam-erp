import { getCtx } from "@/lib/session";
import { loadCatalog, loadStock, type Ingredient } from "@/lib/data/catalog";
import { inflationAlert, INGREDIENT_FAMILIES, FAMILY_LABEL } from "@/lib/engine";
import { eur, pct, label, qtyUnit, dateTime } from "@/lib/format";
import { PageHeader, Flash, Card, Allergens, AllergenPicker, F, Options, Badge, Empty, inputCls, btnCls, btnDanger, th, td, tdNum, type SP } from "@/components/ui/kit";
import { saveIngredient, deleteIngredient } from "./actions";
import { RefTabs } from "./tabs";

function IngredientForm({ i }: { i?: Ingredient }) {
  return (
    <form action={saveIngredient} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
      {i && <input type="hidden" name="id" value={i.id} />}
      <F label="Nom" className="lg:col-span-2"><input name="name" required defaultValue={i?.name} className={inputCls} /></F>
      <F label="Type"><select name="kind" defaultValue={i?.kind ?? "INGREDIENT"} className={inputCls}><Options items={[["INGREDIENT", "Ingrédient"], ["EMBALLAGE", "Emballage"]]} /></select></F>
      <F label="Unité d'achat"><select name="purchase_unit" defaultValue={i?.purchase_unit ?? "KG"} className={inputCls}><Options items={[["KG", "kg (saisie en g)"], ["L", "L (saisie en ml)"], ["PIECE", "pièce"]]} /></select></F>
      <F label="Prix HT / unité d'achat"><input name="unit_cost_ht" required inputMode="decimal" defaultValue={i?.unit_cost_ht} className={inputCls} /></F>
      <F label="% perte"><input name="loss_pct" inputMode="decimal" defaultValue={i?.loss_pct ?? 0} className={inputCls} /></F>
      <F label="Fournisseur" className="lg:col-span-2"><input name="supplier" defaultValue={i?.supplier ?? ""} className={inputCls} /></F>
      <F label="Famille (remplacements)"><select name="family" defaultValue={i?.family ?? ""} className={inputCls}><Options empty="— Non classé —" items={INGREDIENT_FAMILIES.map(([k, l]) => [k, l])} /></select></F>
      <F label="Stock mini (g / ml / pc)"><input name="min_stock" inputMode="decimal" defaultValue={i?.min_stock ?? 0} className={inputCls} /></F>
      <div className="flex items-end gap-4 text-sm lg:col-span-3">
        <label className="flex items-center gap-1.5"><input type="checkbox" name="is_organic" defaultChecked={i?.is_organic} /> AB</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" name="is_local" defaultChecked={i?.is_local} /> Local</label>
      </div>
      <div className="lg:col-span-6"><div className="mb-1 text-xs font-medium text-brun-clair">Allergènes INCO</div><AllergenPicker selected={i?.allergens ?? []} /></div>
      <div className="lg:col-span-6"><button className={btnCls}>{i ? "Enregistrer" : "Ajouter"}</button></div>
    </form>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const [cat, stock] = await Promise.all([loadCatalog(supabase, { withFictitious: true }), loadStock(supabase)]);
  const st = stock.sum((r) => r.ingredient_id != null);
  const usedIn = new Map<string, number>();
  cat.items.forEach((x) => x.ingredient_id && usedIn.set(x.ingredient_id, (usedIn.get(x.ingredient_id) ?? 0) + 1));
  return (
    <>
      <PageHeader title="Référentiel" subtitle="Niveau 1 : ingrédients et emballages — toute modification de prix recalcule COGS, feux et marges partout." />
      <RefTabs current="/referentiel" />
      <Flash sp={sp} />
      {cat.inflation.length > 0 && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <strong>Alerte inflation fournisseur (&gt; +5 %) :</strong>{" "}
          {cat.inflation.map((x) => `${x.i.name} (${pct(x.change)})`).join(" · ")}
        </div>
      )}
      <Card title="Nouvel ingrédient / emballage" className="mb-4"><IngredientForm /></Card>
      <Card title={`${cat.ingredients.length} article(s)`}>
        {cat.ingredients.length === 0 ? <Empty>Aucun ingrédient saisi.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className={th}>Nom</th><th className={th}>Type</th><th className={th + " text-right"}>Prix HT</th><th className={th + " text-right"}>Variation</th><th className={th + " text-right"}>Perte</th><th className={th}>Allergènes</th><th className={th}>Labels</th><th className={th + " text-right"}>Stock</th><th className={th}></th></tr></thead>
              <tbody>
                {cat.ingredients.map((i) => {
                  const inf = inflationAlert(i.previous_unit_cost_ht, i.unit_cost_ht);
                  const s = st.get(i.id) ?? 0;
                  return (
                    <tr key={i.id}>
                      <td className={td}>
                        <details>
                          <summary className="cursor-pointer font-medium">{i.name}</summary>
                          <div className="mt-2 w-[min(90vw,900px)] rounded-md border border-bord bg-creme p-3">
                            <IngredientForm i={i} />
                            <p className="mt-2 text-xs text-brun-clair">Historique : {(i.price_history as { at: string; cost: number }[]).map((h) => `${dateTime(h.at)} → ${eur(h.cost, 4)}`).join(" · ")}</p>
                            <form action={deleteIngredient} className="mt-2"><input type="hidden" name="id" value={i.id} /><button className={btnDanger} disabled={(usedIn.get(i.id) ?? 0) > 0}>Supprimer{usedIn.get(i.id) ? ` (utilisé dans ${usedIn.get(i.id)} recette(s))` : ""}</button></form>
                          </div>
                        </details>
                        <div className="text-xs text-brun-clair">{i.family ? FAMILY_LABEL[i.family] ?? i.family : "Famille non classée"}{i.supplier ? ` · ${i.supplier}` : ""}</div>
                      </td>
                      <td className={td}>{label(i.kind)}</td>
                      <td className={tdNum}>{eur(i.unit_cost_ht, 4)} / {label(i.purchase_unit)}</td>
                      <td className={tdNum}>{inf.change == null ? "—" : <Badge tone={inf.alert ? "red" : inf.change < 0 ? "green" : "gray"}>{inf.change > 0 ? "+" : ""}{pct(inf.change)}</Badge>}</td>
                      <td className={tdNum}>{pct(i.loss_pct / 100, 0)}</td>
                      <td className={td}><Allergens list={i.allergens} /></td>
                      <td className={td}>{i.is_organic && <Badge tone="green">AB</Badge>} {i.is_local && <Badge tone="brun">Local</Badge>}</td>
                      <td className={tdNum}><span className={s < i.min_stock ? "font-semibold text-red-700" : ""}>{qtyUnit(s, i.purchase_unit)}</span></td>
                      <td className={td}></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
