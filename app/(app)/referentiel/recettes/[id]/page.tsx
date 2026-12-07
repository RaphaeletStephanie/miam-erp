import Link from "next/link";
import { notFound } from "next/navigation";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { ingredientLineCost, unitCogs, finishedUnitsIn, htFromTtc, convertToEngineQuantity, type LineUnit } from "@/lib/engine";
import { eur, pct, label, nb } from "@/lib/format";
import { PageHeader, Flash, Card, Allergens, FeuBadge, F, Options, Kpi, Empty, inputCls, btnCls, btnDanger, btnGhost, th, td, tdNum, type SP } from "@/components/ui/kit";
import { updateRecipe, deleteRecipe, addItem, updateItem, removeItem, updateRecipeSheet } from "../../actions";
import { cakeTypeLabel, cakeFormatLabel } from "@/lib/engine";
import { RecipeSheetForm, type SheetIngredient } from "../sheet-form";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const cat = await loadCatalog(supabase, { withFictitious: true });
  const r = cat.byId.get(id);
  if (!r) notFound();
  const items = cat.items.filter((x) => x.recipe_id === id);
  const usedBy = cat.items.filter((x) => x.child_recipe_id === id).map((x) => cat.byId.get(x.recipe_id)?.name).filter(Boolean);
  const unitHint = (iid: string) => { const i = cat.ingById.get(iid); return i?.purchase_unit === "PIECE" ? "pc" : i?.purchase_unit === "L" ? "ml" : "g"; };
  const showPrices = r.kind !== "PATON" && r.kind !== "KIT_ATELIER";
  const cookies = r.cogs != null ? finishedUnitsIn(cat.bom, r.id) : 0;
  return (
    <>
      <PageHeader title={r.name} subtitle={`${label(r.kind)}${r.cake_type ? ` · ${cakeTypeLabel(r.cake_type)}` : ""}${r.cake_format ? ` · ${cakeFormatLabel(r.cake_format)}` : ""} · TVA ${nb(r.vat_rate, 1)} %`}>
        <Link href="/referentiel/recettes" className={btnGhost}>← Recettes</Link>
      </PageHeader>
      <Flash sp={sp} />
      {r.error && <p className="mb-4 rounded-md bg-red-50 p-2 text-sm text-red-800">{r.error}</p>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="COGS / unité" value={r.cogs == null ? "—" : eur(r.cogs, 4)} hint={`Rendement : ${nb(r.yield_units)} unité(s) / lot`} />
        <Kpi label="Pire feu" value={<FeuBadge feu={r.worst} />} hint="≤ 28 % vert · ≤ 30 % orange · > 30 % rouge" />
        <Kpi label="Allergènes (propagés)" value={<Allergens list={r.allergens} />} />
        <Kpi label="Cookies contenus" value={nb(cookies)} hint={usedBy.length ? `Utilisé dans : ${usedBy.join(", ")}` : undefined} />
      </div>

      <Card title="Fiche recette" className="mb-4">
        <RecipeSheetForm action={updateRecipeSheet} submitLabel="Enregistrer la fiche" showCakeFields={r.kind === "PRODUIT_FINI" || r.kind === "PATON"} defaults={{
          id: r.id, name: r.name, description: r.description, cake_type: r.cake_type, cake_format: r.cake_format, yield_units: r.yield_units, yield_label: r.yield_label,
          prep_min: r.prep_min, bake_min: r.bake_min, bake_temp_c: r.bake_temp_c, rest_min: r.rest_min,
          sheet_ingredients: (Array.isArray(r.sheet_ingredients) ? r.sheet_ingredients : []) as SheetIngredient[],
          steps: (Array.isArray(r.steps) ? r.steps : []) as string[], tips: r.tips,
          ddm_value: r.ddm_value, ddm_unit: r.ddm_unit, utensils: r.utensils,
        }} />
      </Card>

      <Card title="Nomenclature (coût matière : ingrédients du référentiel)" className="mb-4">
        {items.length === 0 ? <Empty>Aucun composant.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className={th}>Composant</th><th className={th + " text-right"}>Quantité</th><th className={th + " text-right"}>Perte</th><th className={th + " text-right"}>Coût lot</th><th className={th + " text-right"}>Coût / unité</th><th className={th}></th></tr></thead>
              <tbody>
                {items.map((x) => {
                  const ing = x.ingredient_id ? cat.ingById.get(x.ingredient_id) : null;
                  const child = x.child_recipe_id ? cat.byId.get(x.child_recipe_id) : null;
                  let cost: number | null = null;
                  try {
                    if (ing) {
                      const conv = convertToEngineQuantity(Number(x.quantity), x.unit as LineUnit | null, ing);
                      cost = conv.value != null ? ingredientLineCost({ ...ing, allergens: ing.allergens }, conv.value) : null;
                    } else if (child) cost = x.quantity * unitCogs(cat.bom, child.id);
                  } catch { cost = null; }
                  return (
                    <tr key={x.id}>
                      <td className={td}>{ing ? <>{ing.name} <span className="text-xs text-brun-clair">({label(ing.kind)})</span></> : child ? <Link className="text-brun underline" href={`/referentiel/recettes/${child.id}`}>{child.name}</Link> : "?"}</td>
                      <td className={tdNum}>
                        <form action={updateItem} className="flex items-center justify-end gap-1">
                          <input type="hidden" name="id" value={x.id} /><input type="hidden" name="recipe_id" value={id} />
                          <input name="quantity" defaultValue={x.quantity} inputMode="decimal" className={inputCls + " w-24 text-right"} />
                          <span className="w-8 text-left text-xs">{ing ? (x.unit ?? unitHint(ing.id)) : "u."}</span>
                          <button className="text-xs text-brun underline">OK</button>
                        </form>
                      </td>
                      <td className={tdNum}>{ing ? pct(ing.loss_pct / 100, 0) : "—"}</td>
                      <td className={tdNum}>{eur(cost, 4)}</td>
                      <td className={tdNum}>{cost == null ? "—" : eur(cost / r.yield_units, 4)}</td>
                      <td className={td}><form action={removeItem}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="recipe_id" value={id} /><button className={btnDanger}>Retirer</button></form></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <form action={addItem} className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="recipe_id" value={id} />
          <F label="Ajouter un composant" className="min-w-64 flex-1">
            <select name="component" required className={inputCls}>
              <option value="">— choisir —</option>
              <optgroup label="Ingrédients & emballages (quantité en g / ml / pièces)">{cat.ingredients.map((i) => <option key={i.id} value={`I:${i.id}`}>{i.name} ({label(i.kind)})</option>)}</optgroup>
              <optgroup label="Sous-recettes (quantité en unités)">{cat.recipes.filter((x) => x.id !== id && x.kind !== "ABONNEMENT").map((x) => <option key={x.id} value={`R:${x.id}`}>{x.name} ({label(x.kind)})</option>)}</optgroup>
            </select>
          </F>
          <F label="Quantité"><input name="quantity" required inputMode="decimal" className={inputCls + " w-28"} /></F>
          <button className={btnCls}>Ajouter</button>
        </form>
      </Card>

      {showPrices && (
        <Card title="Feu tricolore par canal" className="mb-4">
          {r.feux.length === 0 ? <Empty>Renseignez au moins un prix et une nomenclature.</Empty> : (
            <table className="w-full max-w-2xl">
              <thead><tr><th className={th}>Canal</th><th className={th + " text-right"}>Prix HT</th><th className={th + " text-right"}>Ratio matière</th><th className={th + " text-right"}>Marge brute</th><th className={th}>Feu</th></tr></thead>
              <tbody>{r.feux.map((f) => <tr key={f.channel}><td className={td}>{label(f.channel)}</td><td className={tdNum}>{eur(f.priceHt)}</td><td className={tdNum}>{pct(f.ratio)}</td><td className={tdNum}>{eur(f.priceHt - (r.cogs ?? 0))}</td><td className={td}><FeuBadge feu={f.feu} /></td></tr>)}</tbody>
            </table>
          )}
        </Card>
      )}

      <Card title="Paramètres commerciaux" className="mb-4">
        <form action={updateRecipe} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input type="hidden" name="id" value={r.id} />
          <input type="hidden" name="name" value={r.name} /><input type="hidden" name="yield_units" value={r.yield_units} /><input type="hidden" name="shelf_life_days" value={r.shelf_life_days ?? ""} />
          <F label="Type"><select name="kind" defaultValue={r.kind} className={inputCls}><Options items={[["PATON", "Pâton"], ["PRODUIT_FINI", "Produit fini"], ["COFFRET", "Coffret"], ["ABONNEMENT", "Abonnement"], ["KIT_ATELIER", "Kit atelier"]]} /></select></F>
          <F label="TVA"><select name="vat_rate" defaultValue={String(r.vat_rate)} className={inputCls}><Options items={[["5.5", "5,5 %"], ["10", "10 %"], ["20", "20 %"]]} /></select></F>
          <F label="Poids unitaire (g)"><input name="unit_weight_g" defaultValue={r.unit_weight_g ?? ""} className={inputCls} /></F>
          <F label="Perte cuisson %"><input name="bake_loss_pct" defaultValue={r.bake_loss_pct} className={inputCls} /></F>
          <F label={r.kind === "ABONNEMENT" ? "Prix formule TTC" : "Prix boutique TTC"}><input name="price_ttc" defaultValue={r.price_ttc ?? ""} className={inputCls} /></F>
          <F label="Prix distributeur TTC"><input name="price_vending_ttc" defaultValue={r.price_vending_ttc ?? ""} className={inputCls} /></F>
          <F label="Revendeur vitrine HT"><input name="price_showcase_ht" defaultValue={r.price_showcase_ht ?? ""} className={inputCls} /></F>
          <F label="Revendeur grossiste HT"><input name="price_wholesale_ht" defaultValue={r.price_wholesale_ht ?? ""} className={inputCls} /></F>
          <F label="Seuil vert ≤ %"><input name="feu_green_max" defaultValue={nb(r.feu_green_max * 100)} className={inputCls} /></F>
          <F label="Seuil orange ≤ %"><input name="feu_orange_max" defaultValue={nb(r.feu_orange_max * 100)} className={inputCls} /></F>
          <F label="Prévision boutique / jour"><input name="daily_shop_forecast" defaultValue={r.daily_shop_forecast} className={inputCls} /></F>
          <label className="flex items-end gap-1.5 text-sm"><input type="checkbox" name="is_active" defaultChecked={r.is_active} /> Actif</label>
          <F label="Composition libre (JSON : assortiment variable)" className="lg:col-span-3"><textarea name="composition" rows={2} defaultValue={JSON.stringify(r.composition)} className={inputCls + " font-mono text-xs"} /></F>
          <F label="Notes" className="lg:col-span-3"><textarea name="notes" rows={2} defaultValue={r.notes ?? ""} className={inputCls} /></F>
          <div className="lg:col-span-6 flex gap-2"><button className={btnCls}>Enregistrer</button></div>
        </form>
        {r.price_ttc != null && <p className="mt-2 text-xs text-brun-clair">Prix HT boutique/formule : {eur(htFromTtc(r.price_ttc, r.vat_rate))}</p>}
        <form action={deleteRecipe} className="mt-3"><input type="hidden" name="id" value={r.id} /><button className={btnDanger} disabled={usedBy.length > 0}>Supprimer la recette</button></form>
      </Card>
    </>
  );
}
