import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { ingredientLineCost, unitCogs, finishedUnitsIn, convertToEngineQuantity, convertChildQuantity, costBreakdown, costPerKg, unitWeightOf, effectiveYield, canContain, allowedChildKinds, compatibleChildUnits, prepCategories, prepCategoryLabel, isIntermediate, sheetLines, rawBatchWeight, weightCheck, inclusionShares, productAlerts, substitutesFor, costWithSwaps, organicShare, economyPlan, canBeSoldOrganic, BIO_MIN_SHARE, type IngredientMeta, isEstimatedSupplier, ingredientContributions, channelDefs, targetRatio, GAMMES, MATIERE_OBJECTIF_MOYEN, KIND_LABELS, type ProductAlert, type SheetLine, type LineUnit, type RecipeKind } from "@/lib/engine";
import { eur, pct, label, nb } from "@/lib/format";
import { Flash, Card, Allergens, MatiereBadge, Tip, F, Options, Empty, Badge, inputCls, btnCls, btnDanger, th, td, tdNum, type SP } from "@/components/ui/kit";
import { deleteRecipe, forkSubRecipe, addItem, updateItem, removeItem, updateRecipeSheet, updateRecipeProduction, updateRecipeCommercial, addProductToOffer, updateProductInOffer, createOfferFromProduct } from "../../actions";
import { cakeTypeLabel, cakeFormatLabel } from "@/lib/engine";
import { RecipeSheetForm, type SheetIngredient } from "../sheet-form";
import { PricingForm } from "./pricing-form";
import { SwapMenu, type SwapOption } from "./swap-menu";
import { applySwaps } from "../../actions";

const OFFER_KINDS = ["COFFRET", "ABONNEMENT", "KIT_ATELIER"] as const;
const isOffer = (k: string) => (OFFER_KINDS as readonly string[]).includes(k);
const qtyTxt = (q: number, u: string) => `${nb(q, u === "pc" ? 2 : q >= 100 ? 0 : 1)} ${u}`;
const PU_TXT: Record<string, string> = { KG: "kg", L: "L", PIECE: "pc" };

const ALERT_CLS: Record<ProductAlert["level"], string> = { CRITIQUE: "border-red-600 bg-red-50 text-red-900", ALERTE: "border-amber-500 bg-amber-50 text-amber-900", INFO: "border-sky-400 bg-sky-50 text-sky-900" };
const ALERT_ICON: Record<ProductAlert["level"], string> = { CRITIQUE: "⛔", ALERTE: "⚠", INFO: "ℹ" };

function Fig({ label, tip, value, sub }: { label: string; tip?: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-bord/70 bg-creme/50 px-3 py-2.5">
      <div className="text-xs font-medium text-brun-clair">{label}{tip && <Tip>{tip}</Tip>}</div>
      <div className="mt-0.5 font-display text-lg font-semibold tabular-nums tracking-tight text-brun">{value}</div>
      {sub && <div className="text-xs text-brun-clair">{sub}</div>}
    </div>
  );
}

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
  const bakeLoss = Number(r.bake_loss_pct) || 0;
  const wc = weightCheck(raw.grams, r.yield_units, bakeLoss, r.unit_weight_g);

  // Offres commerciales contenant ce produit.
  const offerable = r.kind === "PRODUIT_FINI" || r.kind === "COFFRET";
  const inOffers = cat.items.filter((x) => x.child_recipe_id === id).map((x) => ({ x, o: cat.byId.get(x.recipe_id) })).filter((l) => l.o && isOffer(l.o.kind));
  const offerTargets = cat.recipes.filter((o) => isOffer(o.kind) && o.id !== id && canContain(o.kind, r.kind));
  // En-tête : chiffres clés et alertes.
  const defs = showPrices ? channelDefs(r.kind) : [];
  const boutique = r.feux.find((f) => f.channel === (r.kind === "ABONNEMENT" ? "ABONNEMENT" : "BOUTIQUE"));
  const contributions = r.cogs != null ? (() => { try { return ingredientContributions(cat.bom, id); } catch { return []; } })() : [];
  const leafIngs = contributions.map((c) => cat.ingById.get(c.id)).filter((i): i is NonNullable<typeof i> => !!i);
  const costChange = r.materialCostPrev && r.materialCost != null ? r.materialCost / r.materialCostPrev - 1 : null;
  // Remplacements par famille, part bio, version économique.
  const metaList: IngredientMeta[] = cat.ingredients.map((i) => ({ id: i.id, name: i.name, family: i.family, purchase_unit: i.purchase_unit, unit_cost_ht: Number(i.unit_cost_ht), is_organic: i.is_organic, is_fictitious: i.is_fictitious, kind: i.kind, unit_weight_g: i.unit_weight_g, density: i.density, supplier: i.supplier }));
  const metaById = new Map(metaList.map((m) => [m.id, m]));
  const usageCount = (rid: string) => new Set(cat.items.filter((y) => y.child_recipe_id === rid).map((y) => y.recipe_id)).size;
  const back = `/referentiel/recettes/${id}`;
  const priceHtRef = boutique?.priceHt ?? null;
  const baseCost = r.cogs != null ? (() => { try { return costWithSwaps(cat.bom, id); } catch { return null; } })() : null;
  const ratioNow = baseCost && priceHtRef ? baseCost.material / priceHtRef : null;
  const swapOptions = (recipeId: string, ingId: string): SwapOption[] => {
    const m = metaById.get(ingId);
    if (!m || !baseCost) return [];
    return substitutesFor(m, metaList).map((o) => {
      try {
        const c = costWithSwaps(cat.bom, id, [{ recipeId, fromId: ingId, toId: o.id }]);
        return { ing: o, deltaPerUnit: c.cogs - baseCost.cogs, newRatio: priceHtRef ? c.material / priceHtRef : null };
      } catch { return { ing: o, deltaPerUnit: NaN, newRatio: null }; }
    });
  };
  const organic = r.cogs != null ? (() => { try { return organicShare(cat.bom, id, metaById); } catch { return null; } })() : null;
  const ownChildren = items.filter((x) => x.child_recipe_id && usageCount(x.child_recipe_id) <= 1).map((x) => x.child_recipe_id!);
  const sharedChildren = items.filter((x) => x.child_recipe_id && usageCount(x.child_recipe_id) > 1).map((x) => cat.byId.get(x.child_recipe_id!)?.name).filter(Boolean);
  const economy = r.cogs != null && !isIntermediate(r.kind) ? (() => { try { return economyPlan(cat.bom, id, [id, ...ownChildren], metaList); } catch { return null; } })() : null;
  const alerts = productAlerts({
    channels: defs.map((d) => { const f = r.feux.find((x) => x.channel === d.key); return { label: d.label, ratio: f?.ratio ?? null, priceHt: f?.priceHt ?? 0, basis: d.basis, priceShown: Number(r[d.field] ?? 0) }; }).filter((c) => c.ratio != null),
    gamme: r.gammeKey ? { label: GAMMES[r.gammeKey].label, max: GAMMES[r.gammeKey].max } : null,
    weight: r.kind === "PRODUIT_FINI" && wc ? { cooked: wc.cooked, unitWeight: r.unit_weight_g != null ? Number(r.unit_weight_g) : null, gap: wc.gap, alert: wc.alert } : null,
    description: r.kind === "PRODUIT_FINI" ? r.description : null,
    inclusions: r.kind === "PRODUIT_FINI" ? inclusionShares(sheet, raw.grams) : [],
    estimated: leafIngs.filter((i) => isEstimatedSupplier(i.supplier)).map((i) => i.name),
    fictitious: leafIngs.filter((i) => i.is_fictitious).map((i) => i.name),
    incomplete: leafIngs.filter((i) => i.needs_completion).map((i) => i.name),
    costChange, notes: r.notes, hasBom: items.length > 0, hasPrice: r.feux.length > 0, sellable: showPrices,
    organic: organic ? { share: organic.share, unknown: organic.unknown } : null,
    gammePrice: r.kind === "PRODUIT_FINI" && r.gammeKey ? { label: GAMMES[r.gammeKey].label, priceTtc: GAMMES[r.gammeKey].priceTtc, channels: defs.filter((d) => d.gammePriced).map((d) => ({ label: d.label, ttc: r[d.field] != null ? Number(r[d.field]) : null })) } : null,
  });
  const target = targetRatio(r.gammeKey);
  const shownWeight = r.unit_weight_g ? Number(r.unit_weight_g) : uw ?? wc?.cooked ?? null;
  const yieldTxt = `${nb(r.yield_units)} ${r.yield_label ?? "unité(s)"}${Number(r.process_loss_pct) ? `, ${nb(effY, 2)} vendables après ${nb(r.process_loss_pct, 1)} % de perte` : ""}`;

  return (
    <>
      <Flash sp={sp} />
      <section className="mb-4 rounded-2xl border border-bord/80 bg-white p-4 shadow-[0_1px_2px_rgb(58_35_23/0.05)] sm:p-5">
        <div className="mb-1 text-xs"><Link href="/referentiel/recettes" className="text-brun-clair hover:text-brun hover:underline">← Référentiel · Recettes</Link></div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold leading-tight text-brun">{r.name}</h1>
            {r.description && <p className="mt-0.5 text-sm text-brun-clair">{r.description}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone="brun">{KIND_LABELS[r.kind]}</Badge>
              {prepCategoryLabel(r.kind, r.prep_category) && <Badge>{prepCategoryLabel(r.kind, r.prep_category)}</Badge>}
              {r.cake_type && <Badge>{cakeTypeLabel(r.cake_type)}</Badge>}
              {r.cake_format && <Badge>{cakeFormatLabel(r.cake_format)}</Badge>}
              {r.gammeKey ? <Badge tone="brun">Gamme {GAMMES[r.gammeKey].label}</Badge> : showPrices && r.kind === "PRODUIT_FINI" && <Badge>Gamme non définie</Badge>}
              <Badge>TVA {nb(r.vat_rate, 1)} %</Badge>
              {r.is_active ? <Badge tone="green">Actif</Badge> : <Badge>Archivé</Badge>}
              {r.is_fictitious && <Badge tone="red">FICTIF</Badge>}
            </div>
          </div>
          {showPrices && boutique && <div className="text-right"><div className="text-xs font-medium text-brun-clair">Part matière {r.kind === "ABONNEMENT" ? "formule" : "boutique"}</div><MatiereBadge ratio={boutique.ratio} withPct /></div>}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {showPrices ? <>
            <Fig label={r.kind === "ABONNEMENT" ? "Prix formule" : "Prix boutique"} value={r.price_ttc != null ? `${eur(r.price_ttc)} TTC` : "—"} sub={boutique ? `${eur(boutique.priceHt)} HT` : "prix non fixé"} />
            <Fig label="Coût matière / u." tip="Ingrédients et préparations, pertes incluses, ÷ unités vendables. Hors emballages." value={r.materialCost == null ? "—" : eur(r.materialCost, 3)}
              sub={<>{r.packagingCost ? `+ ${eur(r.packagingCost, 3)} emballage` : "sans emballage"}{costChange != null && <span className={costChange > 0 ? " text-red-700" : " text-green-700"}> · {costChange > 0 ? "▲ +" : "▼ "}{pct(costChange)}</span>}</>} />
            <Fig label="Marge brute matière" tip="Prix HT − coût matière. Ce n'est pas le bénéfice : emballages, salaires, charges, énergie, loyer et frais commerciaux restent à financer." value={boutique && r.materialCost != null ? eur(boutique.priceHt - r.materialCost) : "—"} sub={boutique && r.materialCost != null ? `${pct(1 - (boutique.ratio ?? 0))} du prix HT · ${eur(boutique.priceHt - r.materialCost - (r.packagingCost ?? 0))} après emballage` : undefined} />
            <Fig label="Objectif part matière" tip={r.gammeKey ? `Gamme ${GAMMES[r.gammeKey].label} : cible ${pct(GAMMES[r.gammeKey].min, 0)}–${pct(GAMMES[r.gammeKey].target, 0)}, max ${pct(GAMMES[r.gammeKey].max, 0)}.` : `Sans gamme : objectif moyen ${pct(MATIERE_OBJECTIF_MOYEN, 0)}.`} value={`≤ ${pct(target, 0)}`} sub={r.gammeKey ? `max ${pct(GAMMES[r.gammeKey].max, 0)}` : "objectif moyen MIAM"} />
          </> : <>
            <Fig label="Coût / unité" tip="Coût de revient complet (matières + emballages) ÷ unités vendables." value={r.cogs == null ? "—" : eur(r.cogs, 4)} sub={`lot de ${nb(r.yield_units)}${Number(r.process_loss_pct) ? `, ${nb(effY, 2)} vendables` : ""}`} />
            <Fig label="Coût au kg" value={perKg == null ? "—" : eur(perKg, 2)} sub={perKg == null ? "poids à renseigner" : undefined} />
            <Fig label="Utilisé dans" value={nb(usedBy.length)} sub={usedBy.slice(0, 2).join(", ") || undefined} />
            {isOffer(r.kind) ? <Fig label="Cookies contenus" value={nb(cookies)} /> : <Fig label="Perte fabrication" value={`${nb(r.process_loss_pct, 1)} %`} />}
          </>}
          <Fig label="Poids / u." tip="Poids unitaire saisi, sinon poids du lot ÷ rendement, sinon poids cuit calculé depuis la nomenclature." value={shownWeight ? `${nb(shownWeight, 0)} g` : "—"} sub={r.ddm_value ? `DDM ${r.ddm_value} ${(r.ddm_unit ?? "JOURS").toLowerCase()}` : undefined} />
          <Fig label="Part bio" tip={`Poids des ingrédients agricoles bio ÷ poids des ingrédients agricoles (hors sel, eau, poudres levantes, bicarbonate, emballages). Mention bio possible à partir de ${pct(BIO_MIN_SHARE, 0)} (règlement UE 2018/848), sous réserve de certification de l'atelier. Indicateur interne.`} value={organic?.share == null ? "—" : pct(organic.share, 0)} sub={organic?.share == null ? undefined : canBeSoldOrganic(organic.share) ? "mention bio possible" : "non vendable comme bio"} />
          <Fig label="Allergènes" tip="Propagés depuis tous les ingrédients et sous-recettes. Information interne : aucune allégation avant validation réglementaire." value={<span className="text-sm font-normal"><Allergens list={r.allergens} /></span>} />
        </div>

        {(alerts.length > 0 || r.error || r.levelWarnings.length > 0) ? (
          <div className="mt-3 grid gap-1.5">
            {r.error && <div className={`rounded-md border-l-4 px-3 py-1.5 text-sm ${ALERT_CLS.CRITIQUE}`}>⛔ <strong>Calcul impossible</strong> — {r.error}</div>}
            {r.levelWarnings.length > 0 && <div className={`rounded-md border-l-4 px-3 py-1.5 text-sm ${ALERT_CLS.ALERTE}`}>⚠ <strong>Règle des niveaux</strong> — {KIND_LABELS[r.kind]} ne devrait pas contenir {r.levelWarnings.join(", ")}.</div>}
            {alerts.map((a, i) => <div key={i} className={`rounded-md border-l-4 px-3 py-1.5 text-sm ${ALERT_CLS[a.level]}`}>{ALERT_ICON[a.level]} <strong>{a.title}</strong> — {a.detail}</div>)}
          </div>
        ) : <p className="mt-3 text-sm text-green-700">✓ Aucune alerte.</p>}
      </section>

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
        {wc && r.kind === "PRODUIT_FINI" && (
          <p className={`mt-2 rounded-md px-2 py-1 text-sm ${wc.alert ? "border border-amber-200 bg-amber-50 text-amber-900" : "text-brun"}`}>
            Contrôle du poids : lot cru {nb(raw.grams, 0)} g{raw.complete ? "" : " (hors ingrédients à la pièce)"} ÷ {nb(r.yield_units)} = {nb(wc.rawPerPiece, 1)} g cru / pièce
            {bakeLoss ? ` → ${nb(wc.cooked, 1)} g cuit (perte cuisson ${nb(bakeLoss, 1)} %)` : ""}
            {r.unit_weight_g ? ` · poids unitaire saisi ${nb(r.unit_weight_g, 1)} g` : ""}
            {wc.alert && wc.gap != null ? ` ⚠ écart ${wc.gap > 0 ? "+" : ""}${pct(wc.gap)}` : ""}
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
                <th className={th}>Composant</th>
                <th className={th + " text-right"}>Quantité / lot <Tip>Quantité pour un lot complet ({nb(r.yield_units)} unités programmées). Modifiable : saisir puis OK.</Tip></th>
                <th className={th + " text-right"}>Par u. vendable <Tip>Quantité du lot ÷ unités vendables ({nb(effY, 2)}).</Tip></th>
                <th className={th + " text-right"}>Prix d&apos;achat HT</th>
                <th className={th + " text-right"}>Perte <Tip>Perte matière de l&apos;ingrédient (épluchage, casse…) : la quantité achetée = quantité × (1 + perte).</Tip></th>
                <th className={th + " text-right"}>Coût lot</th>
                <th className={th + " text-right"}>Coût / u. vendable <Tip wide>Coût lot ÷ {nb(effY, 2)} unités vendables ({nb(r.yield_units)} programmées − {nb(r.process_loss_pct, 1)} % de perte de fabrication). Le coût des pièces perdues est supporté par les pièces vendues.</Tip></th>
                <th className={th + " text-right"}>Part</th><th className={th}></th>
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
                          {ing ? <>{ing.name} <span className="text-xs text-brun-clair">(MP · {label(ing.kind)})</span></> : child ? <><Link className="text-brun underline" href={`/referentiel/recettes/${child.id}`}>{child.name}</Link> <span className="text-xs text-brun-clair">({KIND_LABELS[child.kind]})</span>
                            {(() => { const n = new Set(cat.items.filter((y) => y.child_recipe_id === child.id).map((y) => y.recipe_id)).size; return (
                              <form action={forkSubRecipe} className="mt-1 flex flex-wrap items-center gap-1 text-xs text-brun-clair">
                                <input type="hidden" name="product_id" value={id} /><input type="hidden" name="item_id" value={x.id} />
                                <span>{n > 1 ? `Partagée par ${n} recettes` : "Utilisée uniquement ici"} ·</span>
                                <button className="text-brun underline">Dupliquer pour ce produit</button>
                                <Tip wide>Crée une copie de « {child.name} » propre à ce produit (ingrédients, quantités, poids, perte), la met à la place de l&apos;originale dans cette nomenclature, puis ouvre la copie pour la modifier. Les autres recettes gardent l&apos;originale.{n <= 1 ? " Comme elle n'est utilisée qu'ici, vous pouvez aussi la modifier directement (lien)." : ""}</Tip>
                              </form>
                            ); })()}</> : "?"}
                          {ing?.is_fictitious && <> <Badge tone="red">FICTIF</Badge></>}
                          {ing?.needs_completion && <> <Badge tone="amber">à compléter</Badge></>}
                          {ing && isEstimatedSupplier(ing.supplier) && <> <Badge tone="amber">prix estimé</Badge></>}
                          {ing && ing.kind !== "EMBALLAGE" && metaById.get(ing.id) && <SwapMenu itemId={x.id} current={metaById.get(ing.id)!} options={swapOptions(id, ing.id)} back={back} ratioNow={ratioNow} />}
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
                            <td className={td + " pl-6 text-xs"}>↳ {s.name}{sIng && isEstimatedSupplier(sIng.supplier) ? " · prix estimé" : ""}{sIng?.is_fictitious ? " · FICTIF" : ""}{sIng && !sIng.is_organic ? " · non bio" : ""}
                              {(() => { const subItem = child && sIng ? cat.items.find((y) => y.recipe_id === child.id && y.ingredient_id === sIng.id) : undefined; const m = sIng ? metaById.get(sIng.id) : undefined;
                                return child && subItem && m && usageCount(child.id) <= 1 ? <SwapMenu itemId={subItem.id} current={m} options={swapOptions(child.id, m.id)} back={back} ratioNow={ratioNow} /> : null; })()}</td>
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
                <tr><td className={td} colSpan={5}>Sous-total matières (ingrédients + préparations) <Tip>Base de la part matière.</Tip></td><td className={tdNum}>{eur(matLot, 2)}</td><td className={tdNum}>{eur(matLot / effY, 4)}</td><td className={tdNum}>{totalLot > 0 ? pct(matLot / totalLot, 0) : "—"}</td><td className={td}></td></tr>
                {packLot > 0 && <tr><td className={td} colSpan={5}>Sous-total emballages</td><td className={tdNum}>{eur(packLot, 2)}</td><td className={tdNum}>{eur(packLot / effY, 4)}</td><td className={tdNum}>{totalLot > 0 ? pct(packLot / totalLot, 0) : "—"}</td><td className={td}></td></tr>}
                <tr className="font-semibold text-brun">
                  <td className={td} colSpan={5}>Total lot{missingCost ? " (lignes non chiffrées exclues)" : ""}{raw.grams > 0 ? ` · ${nb(raw.grams, 0)} g cru` : ""}</td>
                  <td className={tdNum}>{eur(totalLot, 2)}</td><td className={tdNum}>{eur(totalLot / effY, 4)}</td><td className={tdNum}>100 %</td><td className={td}></td>
                </tr>
                <tr className="text-brun-clair">
                  <td className={td} colSpan={6}>÷ {nb(r.yield_units)} unités programmées (sans perte) <Tip>Coût théorique si toutes les pièces du lot sont vendables.</Tip></td>
                  <td className={tdNum}>{eur(totalLot / (Number(r.yield_units) || 1), 4)}</td><td className={td} colSpan={2}></td>
                </tr>
                {Number(r.process_loss_pct) > 0 && <tr className="text-brun">
                  <td className={td} colSpan={6}>÷ {nb(effY, 2)} unités vendables (perte de fabrication {nb(r.process_loss_pct, 1)} %) → <strong>coût de revient retenu</strong> <Tip wide>{nb(r.yield_units)} × (1 − {nb(r.process_loss_pct, 1)} %) = {nb(effY, 2)}. Écart avec le coût théorique : {eur(totalLot / effY - totalLot / (Number(r.yield_units) || 1), 4)} / u., soit le coût des pièces perdues. Réglage : encart « Niveau et paramètres de production ».</Tip></td>
                  <td className={tdNum + " font-semibold"}>{eur(totalLot / effY, 4)}</td><td className={td} colSpan={2}></td>
                </tr>}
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
        <PricingForm action={updateRecipeCommercial} materialCost={r.materialCost} packagingCost={r.packagingCost} showChannels={showPrices} showComposition={isOffer(r.kind)} showGamme={r.kind === "PRODUIT_FINI" || r.kind === "COFFRET"}
          r={{ id: r.id, kind: r.kind, vat_rate: Number(r.vat_rate), price_ttc: r.price_ttc, price_vending_ttc: r.price_vending_ttc, price_showcase_ht: r.price_showcase_ht, price_wholesale_ht: r.price_wholesale_ht, gamme: r.gamme, daily_shop_forecast: r.daily_shop_forecast, is_active: r.is_active, notes: r.notes, composition: r.composition }} />
      </Card>

      {economy && (
        <Card title="Version économique" className="mb-4" actions={<Tip wide>Pour chaque ingrédient du produit et de ses sous-recettes propres, le moins cher de sa famille. Les économies s&apos;additionnent. Cochez puis « Appliquer » : les lignes sont remplacées (quantités conservées). Les prix « estimés » viennent de relevés web à confirmer par devis.</Tip>}>
          {economy.lines.length === 0 ? <p className="text-sm text-brun-clair">Aucun ingrédient moins cher dans les familles concernées.{sharedChildren.length ? ` Sous-recette partagée non modifiable ici : ${sharedChildren.join(", ")} (« Dupliquer pour ce produit » pour l'inclure).` : ""}</p> : (
            <form action={applySwaps}>
              <input type="hidden" name="back" value={back} />
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr><th className={th}></th><th className={th}>Actuel</th><th className={th}>Remplacé par</th><th className={th}>Dans</th><th className={th + " text-right"}>Économie / u.</th></tr></thead>
                  <tbody>{economy.lines.map((l) => {
                    const from = metaById.get(l.fromId), to = metaById.get(l.toId);
                    const itemIds = cat.items.filter((y) => y.recipe_id === l.recipeId && y.ingredient_id === l.fromId).map((y) => y.id);
                    return (
                      <tr key={`${l.recipeId}-${l.fromId}`}>
                        <td className={td}><input type="checkbox" name="swap" value={`${itemIds.join(",")}:${l.toId}`} defaultChecked aria-label={`Remplacer ${from?.name}`} /></td>
                        <td className={td}>{from?.name} <span className="text-xs text-brun-clair">{eur(from?.unit_cost_ht, 2)}</span></td>
                        <td className={td}>{to?.name} <span className="text-xs text-brun-clair">{eur(to?.unit_cost_ht, 2)}</span>{l.losesOrganic && <> <Badge>non bio</Badge></>}{to && isEstimatedSupplier(to.supplier) && <> <Badge tone="amber">estimé</Badge></>}</td>
                        <td className={td + " text-xs"}>{l.recipeId === id ? "ce produit" : cat.byId.get(l.recipeId)?.name}</td>
                        <td className={tdNum + " text-green-700"}>−{eur(l.savingPerUnit, 4)}</td>
                      </tr>
                    );
                  })}</tbody>
                  <tfoot><tr className="font-semibold text-brun">
                    <td className={td} colSpan={4}>Tout appliqué : coût {eur(economy.before.cogs, 3)} → {eur(economy.after.cogs, 3)} / u.{priceHtRef ? ` · part matière ${pct(economy.before.material / priceHtRef)} → ${pct(economy.after.material / priceHtRef)}` : ""}</td>
                    <td className={tdNum + " text-green-700"}>−{eur(economy.before.cogs - economy.after.cogs, 4)}</td>
                  </tr></tfoot>
                </table>
              </div>
              {sharedChildren.length > 0 && <p className="mt-1 text-xs text-brun-clair">Sous-recette partagée non incluse : {sharedChildren.join(", ")} — « Dupliquer pour ce produit » pour l&apos;inclure.</p>}
              {economy.lines.some((l) => l.losesOrganic) && <p className="mt-1 text-xs text-amber-800">Des remplacements non bio feront perdre la mention bio si la part bio passe sous {pct(BIO_MIN_SHARE, 0)}.</p>}
              <button className={btnCls + " mt-2"}>Appliquer les remplacements cochés</button>
            </form>
          )}
        </Card>
      )}

      {showPrices && contributions.length > 0 && r.materialCost != null && (
        <Card title="Évolution et sensibilité du coût matière" className="mb-4" actions={<Tip wide>Impact d&apos;une hausse de 10 % du prix d&apos;achat de chaque ingrédient sur le coût matière par unité et sur la part matière {r.kind === "ABONNEMENT" ? "de la formule" : "boutique"}. Évolution : comparaison avec le prix d&apos;achat précédent enregistré dans le référentiel ingrédients.</Tip>}>
          <div className="overflow-x-auto">
            <table className="w-full max-w-4xl">
              <thead><tr><th className={th}>Ingrédient</th><th className={th + " text-right"}>Coût / u.</th><th className={th + " text-right"}>Part du coût matière</th><th className={th + " text-right"}>Prix d&apos;achat</th><th className={th + " text-right"}>Si +10 %</th><th className={th + " text-right"}>Part matière</th></tr></thead>
              <tbody>{contributions.filter((c) => !c.packaging).slice(0, 8).map((c) => {
                const ing = cat.ingById.get(c.id);
                const prev = ing?.previous_unit_cost_ht != null && Number(ing.previous_unit_cost_ht) !== Number(ing.unit_cost_ht) ? Number(ing.previous_unit_cost_ht) : null;
                const newRatio = boutique ? (r.materialCost! + 0.1 * c.cost) / boutique.priceHt : null;
                return (
                  <tr key={c.id}>
                    <td className={td}>{c.name}{ing && isEstimatedSupplier(ing.supplier) && <> <Badge tone="amber">estimé</Badge></>}</td>
                    <td className={tdNum}>{eur(c.cost, 4)}</td>
                    <td className={tdNum}>{pct(c.cost / r.materialCost!, 0)}</td>
                    <td className={tdNum}>{ing ? `${eur(ing.unit_cost_ht, 2)} / ${PU_TXT[ing.purchase_unit]}` : "—"}{prev != null && <div className={`text-xs ${Number(ing!.unit_cost_ht) > prev ? "text-red-700" : "text-green-700"}`}>avant {eur(prev, 2)} ({Number(ing!.unit_cost_ht) > prev ? "+" : ""}{pct(Number(ing!.unit_cost_ht) / prev - 1)})</div>}</td>
                    <td className={tdNum}>+{eur(0.1 * c.cost, 4)}</td>
                    <td className={tdNum}>{newRatio == null ? "—" : <span className="inline-flex items-center gap-1">{pct(boutique!.ratio)} → {pct(newRatio)}</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {r.materialCostPrev != null && <p className="mt-2 text-sm">Coût matière aux prix d&apos;achat précédents : {eur(r.materialCostPrev, 4)} → actuel {eur(r.materialCost, 4)} ({costChange != null && costChange > 0 ? "+" : ""}{pct(costChange)}).</p>}
        </Card>
      )}

      {offerable && (
        <Card title="Offres commerciales" className="mb-4">
          {inOffers.length === 0 ? <p className="mb-3 text-sm text-brun-clair">Ce produit n&apos;est dans aucune offre.</p> : (
            <div className="mb-3 overflow-x-auto">
              <table className="w-full">
                <thead><tr><th className={th}>Offre</th><th className={th + " text-right"}>Quantité / offre</th><th className={th + " text-right"}>Coût du produit</th><th className={th + " text-right"}>Part du coût de l&apos;offre</th><th className={th + " text-right"}>Prix offre TTC</th><th className={th}>Part matière offre</th><th className={th}></th></tr></thead>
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
                      <td className={td}>{(() => { const f = o!.feux.find((x) => x.channel === (o!.kind === "ABONNEMENT" ? "ABONNEMENT" : "BOUTIQUE")); return f ? <MatiereBadge ratio={f.ratio} withPct /> : <span className="text-xs text-brun-clair">prix non fixé</span>; })()}</td>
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
