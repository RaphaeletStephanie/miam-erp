import Link from "next/link";
import { notFound } from "next/navigation";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { ingredientLineCost, unitCogs, finishedUnitsIn, htFromTtc, convertToEngineQuantity, convertChildQuantity, costBreakdown, costPerKg, unitWeightOf, effectiveYield, canContain, allowedChildKinds, compatibleChildUnits, prepCategories, prepCategoryLabel, isIntermediate, KIND_LABELS, type LineUnit, type RecipeKind } from "@/lib/engine";
import { eur, pct, label, nb } from "@/lib/format";
import { PageHeader, Flash, Card, Allergens, FeuBadge, F, Options, Kpi, Empty, inputCls, btnCls, btnDanger, btnGhost, th, td, tdNum, type SP } from "@/components/ui/kit";
import { updateRecipe, deleteRecipe, addItem, updateItem, removeItem, updateRecipeSheet, updateRecipeProduction } from "../../actions";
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
  const showPrices = !isIntermediate(r.kind) && r.kind !== "KIT_ATELIER";
  let breakdown: ReturnType<typeof costBreakdown> | null = null, perKg: number | null = null;
  try { if (r.cogs != null) { breakdown = costBreakdown(cat.bom, r.id); perKg = costPerKg(cat.bom, r.id); } } catch { breakdown = null; }
  const allowedKinds = allowedChildKinds(r.kind);
  const childOptions = cat.recipes.filter((x) => x.id !== id && canContain(r.kind, x.kind));
  const uw = unitWeightOf(r);
  const cookies = r.cogs != null ? finishedUnitsIn(cat.bom, r.id) : 0;
  return (
    <>
      <PageHeader title={r.name} subtitle={`${KIND_LABELS[r.kind]}${prepCategoryLabel(r.kind, r.prep_category) ? ` · ${prepCategoryLabel(r.kind, r.prep_category)}` : ""}${r.cake_type ? ` · ${cakeTypeLabel(r.cake_type)}` : ""}${r.cake_format ? ` · ${cakeFormatLabel(r.cake_format)}` : ""} · TVA ${nb(r.vat_rate, 1)} %`}>
        <Link href="/referentiel/recettes" className={btnGhost}>← Recettes</Link>
      </PageHeader>
      <Flash sp={sp} />
      {r.error && <p className="mb-4 rounded-md bg-red-50 p-2 text-sm text-red-800">{r.error}</p>}
      {r.levelWarnings.length > 0 && <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900">⚠ Règle des niveaux : {KIND_LABELS[r.kind]} ne devrait pas contenir {r.levelWarnings.join(", ")}. Retirez ces composants ou changez le niveau.</p>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="COGS / unité" value={r.cogs == null ? "—" : eur(r.cogs, 4)} hint={`Rendement : ${nb(r.yield_units)} unité(s) / lot${Number(r.process_loss_pct) ? ` · réel ${nb(effectiveYield(r), 1)} (perte ${nb(r.process_loss_pct, 1)} %)` : ""}${perKg != null ? ` · ${eur(perKg, 2)} / kg` : ""}`} />
        <Kpi label="Pire feu" value={<FeuBadge feu={r.worst} />} hint="≤ 28 % vert · ≤ 30 % orange · > 30 % rouge" />
        <Kpi label="Allergènes (propagés)" value={<Allergens list={r.allergens} />} />
        <Kpi label="Cookies contenus" value={nb(cookies)} hint={usedBy.length ? `Utilisé dans : ${usedBy.join(", ")}` : undefined} />
      </div>

      <Card title="Niveau et paramètres de production" className="mb-4">
        <form action={updateRecipeProduction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input type="hidden" name="id" value={r.id} />
          <F label="Niveau / catégorie" className="lg:col-span-2"><select name="kind" defaultValue={r.kind} className={inputCls}><Options items={(Object.keys(KIND_LABELS) as RecipeKind[]).map((k) => [k, KIND_LABELS[k]])} /></select></F>
          <F label="Sous-catégorie (N1 / N2)" className="lg:col-span-2"><select name="prep_category" defaultValue={r.prep_category ?? ""} className={inputCls} disabled={!isIntermediate(r.kind)}><Options empty="— Non classé —" items={prepCategories(r.kind)} /></select></F>
          <F label="Poids d'un lot (g)"><input name="yield_weight_g" defaultValue={r.yield_weight_g ?? ""} inputMode="decimal" placeholder={`${nb(r.yield_units)} unité(s)`} className={inputCls} /></F>
          <F label="Poids unitaire (g)"><input name="unit_weight_g" defaultValue={r.unit_weight_g ?? ""} inputMode="decimal" placeholder={uw ? nb(uw, 1) : "calculé"} className={inputCls} /></F>
          <F label="Perte de fabrication %"><input name="process_loss_pct" defaultValue={r.process_loss_pct} inputMode="decimal" className={inputCls} /></F>
          <F label="DDM frais (j)"><input value={r.shelf_life_days ?? ""} readOnly disabled className={inputCls} title="Saisie dans la fiche recette (conservation)" /></F>
          <F label="DDM surgelé (j)"><input name="shelf_life_frozen_days" defaultValue={r.shelf_life_frozen_days ?? ""} inputMode="numeric" className={inputCls} /></F>
          <div className="flex items-end lg:col-span-3"><button className={btnCls}>Enregistrer</button></div>
        </form>
        <p className="mt-2 text-xs text-brun-clair">Le poids (lot ou unitaire) permet d&apos;utiliser cette recette en g / kg dans une autre et de calculer son coût au kg. La perte de fabrication réduit le rendement réel et augmente le coût unitaire. Contenu autorisé : {allowedKinds.length ? ["Matières premières", ...allowedKinds.map((k) => KIND_LABELS[k])].join(", ") : "matières premières uniquement"}.</p>
        {breakdown && r.cogs != null && r.cogs > 0 && (
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            <span className="font-medium text-brun">Coût par niveau / unité :</span>
            {(["MP", "N1", "N2", "N3", "OFFRE"] as const).filter((k) => breakdown[k] > 1e-9).map((k) => <span key={k}>{k === "MP" ? "Matières premières" : k === "OFFRE" ? "Offres" : k} {eur(breakdown[k], 4)} <span className="text-xs text-brun-clair">({pct(breakdown[k] / (r.cogs ?? 1), 0)})</span></span>)}
          </div>
        )}
      </Card>

      <Card title="Fiche recette" className="mb-4">
        <RecipeSheetForm action={updateRecipeSheet} submitLabel="Enregistrer la fiche" showCakeFields={r.kind === "PRODUIT_FINI"} defaults={{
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
                    } else if (child) { const conv = convertChildQuantity(Number(x.quantity), x.unit, child); cost = conv.value == null ? null : conv.value * unitCogs(cat.bom, child.id); }
                  } catch { cost = null; }
                  return (
                    <tr key={x.id}>
                      <td className={td}>{ing ? <>{ing.name} <span className="text-xs text-brun-clair">(MP · {label(ing.kind)})</span></> : child ? <><Link className="text-brun underline" href={`/referentiel/recettes/${child.id}`}>{child.name}</Link> <span className="text-xs text-brun-clair">({KIND_LABELS[child.kind]})</span></> : "?"}</td>
                      <td className={tdNum}>
                        <form action={updateItem} className="flex items-center justify-end gap-1">
                          <input type="hidden" name="id" value={x.id} /><input type="hidden" name="recipe_id" value={id} />
                          <input name="quantity" defaultValue={x.quantity} inputMode="decimal" className={inputCls + " w-24 text-right"} />
                          {ing ? <span className="w-8 text-left text-xs">{x.unit ?? unitHint(ing.id)}</span> : child ? (
                            <select name="child_unit" defaultValue={x.unit ?? ""} className={inputCls + " w-20"} aria-label="Unité">
                              {compatibleChildUnits(child).map((u) => <option key={u} value={u === "piece" ? "" : u}>{u === "piece" ? "u." : u}</option>)}
                              {x.unit && !(compatibleChildUnits(child) as string[]).includes(x.unit) && <option value={x.unit}>{x.unit} (poids ?)</option>}
                            </select>
                          ) : <span className="w-8 text-xs">u.</span>}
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
              {allowedKinds.map((k) => { const opts = childOptions.filter((x) => x.kind === k); return opts.length ? <optgroup key={k} label={`${KIND_LABELS[k]} (unités, ou g / kg si poids connu)`}>{opts.map((x) => <option key={x.id} value={`R:${x.id}`}>{x.name}{unitWeightOf(x) ? ` · ${nb(unitWeightOf(x) ?? 0, 1)} g/u.` : ""}</option>)}</optgroup> : null; })}
            </select>
          </F>
          <F label="Quantité"><input name="quantity" required inputMode="decimal" className={inputCls + " w-28"} /></F>
          <F label="Unité (sous-recette)"><select name="unit" className={inputCls + " w-28"}><option value="">unité(s)</option><option value="g">g</option><option value="kg">kg</option></select></F>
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
          <input type="hidden" name="kind" value={r.kind} /><input type="hidden" name="unit_weight_g" value={r.unit_weight_g ?? ""} />
          <F label="TVA"><select name="vat_rate" defaultValue={String(r.vat_rate)} className={inputCls}><Options items={[["5.5", "5,5 %"], ["10", "10 %"], ["20", "20 %"]]} /></select></F>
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
