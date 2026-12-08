import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { ingredientLineCost, unitCogs, finishedUnitsIn, convertToEngineQuantity, convertChildQuantity, costBreakdown, costPerKg, unitWeightOf, effectiveYield, canContain, allowedChildKinds, compatibleChildUnits, prepCategories, prepCategoryLabel, isIntermediate, sheetLines, rawBatchWeight, KIND_LABELS, type SheetLine, type LineUnit, type RecipeKind } from "@/lib/engine";
import { eur, pct, label, nb } from "@/lib/format";
import { PageHeader, Flash, Card, Allergens, FeuBadge, F, Options, Kpi, Empty, Badge, inputCls, btnCls, btnDanger, btnGhost, th, td, tdNum, type SP } from "@/components/ui/kit";
import { deleteRecipe, addItem, updateItem, removeItem, updateRecipeSheet, updateRecipeProduction, updateRecipeCommercial, addProductToOffer, updateProductInOffer, createOfferFromProduct } from "../../actions";
import { cakeTypeLabel, cakeFormatLabel } from "@/lib/engine";
import { RecipeSheetForm, type SheetIngredient } from "../sheet-form";
import { PricingForm } from "./pricing-form";

const OFFER_KINDS = ["COFFRET", "ABONNEMENT", "KIT_ATELIER"] as const;
const isOffer = (k: string) => (OFFER_KINDS as readonly string[]).includes(k);
const qtyTxt = (q: number, u: string) => `${nb(q, u === "pc" ? 2 : q >= 100 ? 0 : 1)} ${u}`;
const ESTIMATE = /estimation|devis à obtenir|à confirmer/i;
const PU_TXT: Record<string, string> = { KG: "kg", L: "L", PIECE: "pc" };

/** Liste d'ingrédients de la fiche recette, dérivée de la nomenclature (un lot). */
function SheetFromBom({ lines, yieldTxt }: { lines: SheetLine[]; yieldTxt: string }) {
  const isFood = (l: SheetLine) => l.type === "sub" || !l.packaging;
  const row = (l: SheetLine, depth: number, k: string): ReactNode => l.type === "ing" ? (
    <tr key={k}><td className={tdNum + " w-28"}>{qtyTxt(l.qty, l.unit)}</td><td className={td} style={{ paddingLeft: `${0.5 + depth * 1.25}rem` }}>{depth > 0 ? "↳ " : ""}{l.name}</td></tr>
  ) : (
    <Fragment key={k}>
      <tr className="bg-creme/60"><td className={tdNum + " w-28 font-medium"}>{l.grams != null ? qtyTxt(l.grams, "g") : `${nb(l.units, 2)} u.`}</td><td className={td + " font-medium"} style={{ paddingLeft: `${0.5 + depth * 1.25}rem` }}>{depth > 0 ? "↳ " : ""}{l.name} <span className="text-xs font-normal text-brun-clair">— dont :</span></td></tr>
      {l.lines.filter(isFood).map((x, i) => row(x, depth + 1, `${k}.${i}`))}
    </Fragment>
  );
  const pack = lines.filter((l): l is Extract<SheetLine, { type: "ing" }> => l.type === "ing" && l.packaging);
  return (
    <div className="grid gap-2">
      <p className="text-xs text-brun-clair">Quantités pour un lot ({yieldTxt}). Pour les modifier : encart Nomenclature.</p>
      <table className="w-full max-w-2xl"><tbody>{lines.filter(isFood).map((l, i) => row(l, 0, String(i)))}</tbody></table>
      {pack.length > 0 && <p className="text-xs text-brun-clair">Conditionnement : {pack.map((l) => `${l.name} × ${nb(l.qty, 0)}`).join(" · ")}</p>}
    </div>
  );
}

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
  const effY = effectiveYield(r);

  // Nomenclature détaillée : coût de chaque ligne, sous-recettes dépliées (un niveau).
  const lines = items.map((x) => {
    const ing = x.ingredient_id ? cat.ingById.get(x.ingredient_id) : null;
    const child = x.child_recipe_id ? cat.byId.get(x.child_recipe_id) : null;
    let cost: number | null = null, engineQty: number | null = null, childUnits: number | null = null, sub: SheetLine[] = [];
    try {
      if (ing) {
        const conv = convertToEngineQuantity(Number(x.quantity), x.unit as LineUnit | null, ing);
        engineQty = conv.value;
        cost = conv.value != null ? ingredientLineCost({ ...ing, allergens: ing.allergens }, conv.value) : null;
      } else if (child) {
        const conv = convertChildQuantity(Number(x.quantity), x.unit, child);
        childUnits = conv.value;
        cost = conv.value == null ? null : conv.value * unitCogs(cat.bom, child.id);
        if (conv.value != null) sub = sheetLines(cat.bom, child.id, conv.value / effectiveYield(child));
      }
    } catch { cost = null; }
    return { x, ing, child, cost, engineQty, childUnits, sub };
  });
  const sum = (pred: (l: (typeof lines)[number]) => boolean) => lines.filter(pred).reduce((a, l) => a + (l.cost ?? 0), 0);
  const totalLot = sum(() => true), packLot = sum((l) => l.ing?.kind === "EMBALLAGE"), matLot = totalLot - packLot;
  const missingCost = lines.some((l) => l.cost == null);

  // Fiche recette et contrôle de poids.
  const sheet = sheetLines(cat.bom, id);
  const raw = rawBatchWeight(sheet);
  const rawPerPiece = raw.grams > 0 ? raw.grams / (Number(r.yield_units) || 1) : null;
  const bakeLoss = Number(r.bake_loss_pct) || 0;
  const cooked = rawPerPiece != null ? rawPerPiece * (1 - bakeLoss / 100) : null;
  const gap = cooked != null && r.unit_weight_g ? Number(r.unit_weight_g) / cooked - 1 : null;

  // Offres commerciales contenant ce produit.
  const offerable = r.kind === "PRODUIT_FINI" || r.kind === "COFFRET";
  const inOffers = cat.items.filter((x) => x.child_recipe_id === id).map((x) => ({ x, o: cat.byId.get(x.recipe_id) })).filter((l) => l.o && isOffer(l.o.kind));
  const offerTargets = cat.recipes.filter((o) => isOffer(o.kind) && o.id !== id && canContain(o.kind, r.kind));
  const yieldTxt = `${nb(r.yield_units)} ${r.yield_label ?? "unité(s)"}${Number(r.process_loss_pct) ? `, ${nb(effY, 2)} vendables après ${nb(r.process_loss_pct, 1)} % de perte` : ""}`;

  return (
    <>
      <PageHeader title={r.name} subtitle={`${KIND_LABELS[r.kind]}${prepCategoryLabel(r.kind, r.prep_category) ? ` · ${prepCategoryLabel(r.kind, r.prep_category)}` : ""}${r.cake_type ? ` · ${cakeTypeLabel(r.cake_type)}` : ""}${r.cake_format ? ` · ${cakeFormatLabel(r.cake_format)}` : ""} · TVA ${nb(r.vat_rate, 1)} %`}>
        <Link href="/referentiel/recettes" className={btnGhost}>← Recettes</Link>
      </PageHeader>
      <Flash sp={sp} />
      {r.error && <p className="mb-4 rounded-md bg-red-50 p-2 text-sm text-red-800">{r.error}</p>}
      {r.levelWarnings.length > 0 && <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900">⚠ Règle des niveaux : {KIND_LABELS[r.kind]} ne devrait pas contenir {r.levelWarnings.join(", ")}. Retirez ces composants ou changez le niveau.</p>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="COGS / unité" value={r.cogs == null ? "—" : eur(r.cogs, 4)} hint={`Rendement : ${nb(r.yield_units)} unité(s) / lot${Number(r.process_loss_pct) ? ` · réel ${nb(effY, 1)} (perte ${nb(r.process_loss_pct, 1)} %)` : ""}${perKg != null ? ` · ${eur(perKg, 2)} / kg` : ""}`} />
        <Kpi label="Pire feu" value={<FeuBadge feu={r.worst} />} hint={`≤ ${nb(r.feu_green_max * 100)} % vert · ≤ ${nb(r.feu_orange_max * 100)} % orange · au-delà rouge`} />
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
          <F label="Perte cuisson % (poids)"><input name="bake_loss_pct" defaultValue={r.bake_loss_pct} inputMode="decimal" className={inputCls} /></F>
          <F label="DDM frais (j)"><input value={r.shelf_life_days ?? ""} readOnly disabled className={inputCls} title="Saisie dans la fiche recette (conservation)" /></F>
          <F label="DDM surgelé (j)"><input name="shelf_life_frozen_days" defaultValue={r.shelf_life_frozen_days ?? ""} inputMode="numeric" className={inputCls} /></F>
          <div className="flex items-end lg:col-span-2"><button className={btnCls}>Enregistrer</button></div>
        </form>
        <p className="mt-2 text-xs text-brun-clair">Le poids (lot ou unitaire) permet d&apos;utiliser cette recette en g / kg dans une autre et de calculer son coût au kg. La perte de fabrication (pièces non vendables) réduit le rendement réel et augmente le coût unitaire. La perte cuisson (évaporation) sert uniquement au contrôle du poids cuit, pas au coût. Contenu autorisé : {allowedKinds.length ? ["Matières premières", ...allowedKinds.map((k) => KIND_LABELS[k])].join(", ") : "matières premières uniquement"}.</p>
        {rawPerPiece != null && r.kind === "PRODUIT_FINI" && (
          <p className={`mt-2 rounded-md px-2 py-1 text-sm ${gap != null && Math.abs(gap) > 0.03 ? "border border-amber-200 bg-amber-50 text-amber-900" : "text-brun"}`}>
            Contrôle du poids : lot cru {nb(raw.grams, 0)} g{raw.complete ? "" : " (hors ingrédients à la pièce)"} ÷ {nb(r.yield_units)} = {nb(rawPerPiece, 1)} g cru / pièce
            {bakeLoss ? ` → ${nb(cooked, 1)} g cuit (perte cuisson ${nb(bakeLoss, 1)} %)` : ""}
            {r.unit_weight_g ? ` · poids unitaire saisi ${nb(r.unit_weight_g, 1)} g` : ""}
            {gap != null && Math.abs(gap) > 0.03 ? ` ⚠ écart ${gap > 0 ? "+" : ""}${pct(gap)}` : ""}
          </p>
        )}
        {breakdown && r.cogs != null && r.cogs > 0 && (
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            <span className="font-medium text-brun">Coût par niveau / unité :</span>
            {(["MP", "N1", "N2", "N3", "OFFRE"] as const).filter((k) => breakdown[k] > 1e-9).map((k) => <span key={k}>{k === "MP" ? "Matières premières" : k === "OFFRE" ? "Offres" : k} {eur(breakdown[k], 4)} <span className="text-xs text-brun-clair">({pct(breakdown[k] / (r.cogs ?? 1), 0)})</span></span>)}
          </div>
        )}
      </Card>

      <Card title="Fiche recette" className="mb-4">
        <RecipeSheetForm action={updateRecipeSheet} submitLabel="Enregistrer la fiche" showCakeFields={r.kind === "PRODUIT_FINI"}
          ingredientsFromBom={items.length > 0 ? <SheetFromBom lines={sheet} yieldTxt={yieldTxt} /> : undefined}
          defaults={{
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
              <thead><tr>
                <th className={th}>Composant</th><th className={th + " text-right"}>Quantité / lot</th><th className={th + " text-right"}>Par unité</th><th className={th + " text-right"}>Prix d&apos;achat HT</th>
                <th className={th + " text-right"}>Perte</th><th className={th + " text-right"}>Coût lot</th><th className={th + " text-right"}>Coût / unité</th><th className={th + " text-right"}>Part</th><th className={th}></th>
              </tr></thead>
              <tbody>
                {lines.map(({ x, ing, child, cost, engineQty, childUnits, sub }) => {
                  const perUnit = ing && engineQty != null ? qtyTxt(engineQty / effY, PU_TXT[ing.purchase_unit] === "kg" ? "g" : PU_TXT[ing.purchase_unit] === "L" ? "mL" : "pc")
                    : child && childUnits != null ? (unitWeightOf(child) ? qtyTxt((childUnits * (unitWeightOf(child) ?? 0)) / effY, "g") : `${nb(childUnits / effY, 3)} u.`) : "—";
                  const childCogs = child?.cogs ?? null, childW = child ? unitWeightOf(child) : null;
                  return (
                    <Fragment key={x.id}>
                      <tr>
                        <td className={td}>
                          {ing ? <>{ing.name} <span className="text-xs text-brun-clair">(MP · {label(ing.kind)})</span></> : child ? <><Link className="text-brun underline" href={`/referentiel/recettes/${child.id}`}>{child.name}</Link> <span className="text-xs text-brun-clair">({KIND_LABELS[child.kind]})</span></> : "?"}
                          {ing?.is_fictitious && <> <Badge tone="red">FICTIF</Badge></>}
                          {ing?.needs_completion && <> <Badge tone="amber">à compléter</Badge></>}
                          {ing && ESTIMATE.test(ing.supplier ?? "") && <> <Badge tone="amber">prix estimé</Badge></>}
                          {child?.is_fictitious && <> <Badge tone="red">FICTIF</Badge></>}
                        </td>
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
                        <td className={tdNum}>{perUnit}</td>
                        <td className={tdNum}>{ing ? `${eur(ing.unit_cost_ht, 2)} / ${PU_TXT[ing.purchase_unit]}` : childCogs != null ? <>{eur(childCogs, 3)} / u.{childW ? <div className="text-xs text-brun-clair">{eur((childCogs / childW) * 1000, 2)} / kg</div> : null}</> : "—"}</td>
                        <td className={tdNum}>{ing ? pct(ing.loss_pct / 100, 0) : "—"}</td>
                        <td className={tdNum}>{eur(cost, 2)}</td>
                        <td className={tdNum}>{cost == null ? "—" : eur(cost / effY, 4)}</td>
                        <td className={tdNum}>{cost == null || !(totalLot > 0) ? "—" : pct(cost / totalLot, 0)}</td>
                        <td className={td}><form action={removeItem}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="recipe_id" value={id} /><button className={btnDanger}>Retirer</button></form></td>
                      </tr>
                      {sub.map((s, i) => {
                        const sIng = s.type === "ing" ? cat.ingById.get(s.id) : null;
                        const sCost = s.type === "ing" && sIng ? ingredientLineCost({ ...sIng, allergens: sIng.allergens }, s.qty) : null;
                        return (
                          <tr key={`${x.id}-${i}`} className="text-xs text-brun-clair">
                            <td className={td + " pl-6 text-xs"}>↳ {s.name}{sIng && ESTIMATE.test(sIng.supplier ?? "") ? " · prix estimé" : ""}{sIng?.is_fictitious ? " · FICTIF" : ""}</td>
                            <td className={tdNum + " text-xs"}>{s.type === "ing" ? qtyTxt(s.qty, s.unit) : s.grams != null ? qtyTxt(s.grams, "g") : `${nb(s.units, 2)} u.`}</td>
                            <td className={tdNum + " text-xs"}>{s.type === "ing" ? qtyTxt(s.qty / effY, s.unit) : ""}</td>
                            <td className={tdNum + " text-xs"}>{sIng ? `${eur(sIng.unit_cost_ht, 2)} / ${PU_TXT[sIng.purchase_unit]}` : ""}</td>
                            <td className={tdNum + " text-xs"}></td>
                            <td className={tdNum + " text-xs"}>{sCost == null ? "" : eur(sCost, 2)}</td>
                            <td className={tdNum + " text-xs"}>{sCost == null ? "" : eur(sCost / effY, 4)}</td>
                            <td className={tdNum + " text-xs"}>{sCost == null || !(totalLot > 0) ? "" : pct(sCost / totalLot, 0)}</td>
                            <td className={td}></td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </tbody>
              <tfoot className="text-sm">
                {packLot > 0 && <>
                  <tr><td className={td} colSpan={5}>Sous-total matières (ingrédients + préparations)</td><td className={tdNum}>{eur(matLot, 2)}</td><td className={tdNum}>{eur(matLot / effY, 4)}</td><td className={tdNum}>{totalLot > 0 ? pct(matLot / totalLot, 0) : "—"}</td><td className={td}></td></tr>
                  <tr><td className={td} colSpan={5}>Sous-total emballages</td><td className={tdNum}>{eur(packLot, 2)}</td><td className={tdNum}>{eur(packLot / effY, 4)}</td><td className={tdNum}>{totalLot > 0 ? pct(packLot / totalLot, 0) : "—"}</td><td className={td}></td></tr>
                </>}
                <tr className="font-semibold text-brun">
                  <td className={td} colSpan={5}>Total{missingCost ? " (lignes non chiffrées exclues)" : ""} · lot de {nb(r.yield_units)}{Number(r.process_loss_pct) ? `, ${nb(effY, 2)} vendables` : ""}{raw.grams > 0 ? ` · ${nb(raw.grams, 0)} g cru` : ""}</td>
                  <td className={tdNum}>{eur(totalLot, 2)}</td><td className={tdNum}>{eur(totalLot / effY, 4)}</td><td className={tdNum}>100 %</td><td className={td}></td>
                </tr>
              </tfoot>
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

      <Card title={showPrices ? "Prix & marges par canal" : "Paramètres"} className="mb-4">
        <PricingForm action={updateRecipeCommercial} cogs={r.cogs} showChannels={showPrices} showComposition={isOffer(r.kind)}
          r={{ id: r.id, kind: r.kind, vat_rate: Number(r.vat_rate), price_ttc: r.price_ttc, price_vending_ttc: r.price_vending_ttc, price_showcase_ht: r.price_showcase_ht, price_wholesale_ht: r.price_wholesale_ht, feu_green_max: Number(r.feu_green_max), feu_orange_max: Number(r.feu_orange_max), daily_shop_forecast: r.daily_shop_forecast, is_active: r.is_active, notes: r.notes, composition: r.composition }} />
      </Card>

      {offerable && (
        <Card title="Offres commerciales" className="mb-4">
          {inOffers.length === 0 ? <p className="mb-3 text-sm text-brun-clair">Ce produit n&apos;est dans aucune offre.</p> : (
            <div className="mb-3 overflow-x-auto">
              <table className="w-full">
                <thead><tr><th className={th}>Offre</th><th className={th + " text-right"}>Quantité / offre</th><th className={th + " text-right"}>Coût du produit</th><th className={th + " text-right"}>Part du coût de l&apos;offre</th><th className={th + " text-right"}>Prix offre TTC</th><th className={th}>Feu offre</th><th className={th}></th></tr></thead>
                <tbody>{inOffers.map(({ x, o }) => {
                  const units = convertChildQuantity(Number(x.quantity), x.unit, r).value;
                  const contrib = units != null && r.cogs != null ? (units * r.cogs) / effectiveYield(o!) : null;
                  return (
                    <tr key={x.id}>
                      <td className={td}><Link className="text-brun underline" href={`/referentiel/recettes/${o!.id}`}>{o!.name}</Link> <span className="text-xs text-brun-clair">({KIND_LABELS[o!.kind]})</span>{o!.is_fictitious && <> <Badge tone="red">FICTIF</Badge></>}</td>
                      <td className={tdNum}>
                        {x.unit ? `${nb(x.quantity)} ${x.unit}` : (
                          <form action={updateProductInOffer} className="flex items-center justify-end gap-1">
                            <input type="hidden" name="product_id" value={id} /><input type="hidden" name="item_id" value={x.id} />
                            <input name="quantity" defaultValue={x.quantity} inputMode="decimal" className={inputCls + " w-20 text-right"} /><span className="text-xs">u.</span>
                            <button className="text-xs text-brun underline">OK</button>
                          </form>
                        )}
                      </td>
                      <td className={tdNum}>{eur(contrib, 2)}</td>
                      <td className={tdNum}>{contrib != null && o!.cogs ? pct(contrib / o!.cogs, 0) : "—"}</td>
                      <td className={tdNum}>{eur(o!.price_ttc)}</td>
                      <td className={td}><FeuBadge feu={o!.worst} /></td>
                      <td className={td}><form action={updateProductInOffer}><input type="hidden" name="product_id" value={id} /><input type="hidden" name="item_id" value={x.id} /><input type="hidden" name="remove" value="1" /><button className={btnDanger}>Retirer</button></form></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
          <div className="grid gap-3 lg:grid-cols-3">
            <form action={addProductToOffer} className="grid content-start gap-2 rounded-md border border-bord p-3">
              <h3 className="text-sm font-semibold text-brun">Ajouter à une offre existante</h3>
              <input type="hidden" name="product_id" value={id} />
              {offerTargets.length === 0 ? <p className="text-xs text-brun-clair">Aucune offre compatible.</p> : <>
                <F label="Offre"><select name="offer_id" required className={inputCls}><option value="">— choisir —</option>
                  {OFFER_KINDS.map((k) => { const opts = offerTargets.filter((o) => o.kind === k); return opts.length ? <optgroup key={k} label={KIND_LABELS[k]}>{opts.map((o) => <option key={o.id} value={o.id}>{o.name}{o.is_fictitious ? " (FICTIF)" : ""}{o.price_ttc != null ? ` · ${eur(o.price_ttc)} TTC` : ""}</option>)}</optgroup> : null; })}
                </select></F>
                <F label="Quantité (unités)"><input name="quantity" required defaultValue="1" inputMode="decimal" className={inputCls} /></F>
                <div><button className={btnCls}>Ajouter</button></div>
              </>}
            </form>
            <form action={createOfferFromProduct} className="grid content-start gap-2 rounded-md border border-bord p-3">
              <h3 className="text-sm font-semibold text-brun">Créer une offre avec ce produit</h3>
              <input type="hidden" name="product_id" value={id} /><input type="hidden" name="with_product" value="1" /><input type="hidden" name="vat_rate" value={String(r.vat_rate)} />
              <F label="Type"><select name="kind" className={inputCls}><option value="COFFRET">{KIND_LABELS.COFFRET}</option><option value="ABONNEMENT">{KIND_LABELS.ABONNEMENT}</option></select></F>
              <F label="Nom"><input name="name" required defaultValue={`Coffret ${r.name}`} className={inputCls} /></F>
              <div className="grid grid-cols-2 gap-2">
                <F label="Quantité (unités)"><input name="quantity" required defaultValue="6" inputMode="decimal" className={inputCls} /></F>
                <F label="Prix TTC (optionnel)"><input name="price_ttc" inputMode="decimal" className={inputCls} /></F>
              </div>
              <div><button className={btnCls}>Créer et ouvrir</button></div>
            </form>
            <form action={createOfferFromProduct} className="grid content-start gap-2 rounded-md border border-bord p-3">
              <h3 className="text-sm font-semibold text-brun">Créer une offre vide</h3>
              <input type="hidden" name="product_id" value={id} /><input type="hidden" name="vat_rate" value={String(r.vat_rate)} />
              <F label="Type"><select name="kind" className={inputCls}><option value="COFFRET">{KIND_LABELS.COFFRET}</option><option value="ABONNEMENT">{KIND_LABELS.ABONNEMENT}</option></select></F>
              <F label="Nom"><input name="name" required placeholder="Box goûter découverte" className={inputCls} /></F>
              <F label="Prix TTC (optionnel)"><input name="price_ttc" inputMode="decimal" className={inputCls} /></F>
              <div><button className={btnCls}>Créer et ouvrir</button></div>
            </form>
          </div>
          <p className="mt-2 text-xs text-brun-clair">Une nouvelle offre s&apos;ouvre sur sa fiche : composez-la (nomenclature) et fixez ses prix. TVA reprise du produit ({nb(r.vat_rate, 1)} %), modifiable ensuite.</p>
        </Card>
      )}

      <form action={deleteRecipe} className="mb-4"><input type="hidden" name="id" value={r.id} /><button className={btnDanger} disabled={usedBy.length > 0} title={usedBy.length ? `Utilisée dans : ${usedBy.join(", ")}` : undefined}>Supprimer la recette</button></form>
    </>
  );
}
