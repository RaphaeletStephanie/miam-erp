import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadCatalog, type RecipeView } from "@/lib/data/catalog";
import { loadRepriseQueue } from "@/lib/data/reprise";
import { eur, pct, label, nb } from "@/lib/format";
import { PageHeader, Flash, Card, Allergens, FeuBadge, MatiereBadge, Tip, Empty, btnGhost, btnCls, Badge, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { weightedMaterialRatio, MATIERE_OBJECTIF_MOYEN, filterSortCakes, cakeTypeLabel, cakeFormatLabel, costPerKg, unitWeightOf, prepCategoryLabel, KIND_LABELS, PRODUCTION_LEVELS, type CakeSortKey, type RecipeKind } from "@/lib/engine";
import { CakeFilters } from "./cake-filters";
import { BulkForm } from "./bulk-form";
import { createRecipeSheet, bulkRecipes } from "../actions";
import { RecipeSheetForm } from "./sheet-form";
import { RefTabs } from "../tabs";

const SECTIONS: { kind: RecipeKind; title: string; hint: string }[] = [
  ...PRODUCTION_LEVELS.map((l) => ({
    kind: l.kind, title: l.label,
    hint: l.level === "N1" ? "Pâtes brutes préparées et portionnées · composées de matières premières uniquement."
      : l.level === "N2" ? "Garnitures, cœurs, toppings, pralinés… · matières premières, pâtons N1 et autres préparations N2."
        : "Produits assemblés, cuits et prêts à vendre · matières premières, N1 et N2.",
  })),
  { kind: "COFFRET", title: "Offres · Coffrets / packs", hint: "Hors niveaux de production : assemblages de produits." },
  { kind: "ABONNEMENT", title: "Offres · Formules abonnement", hint: "Hors niveaux de production." },
  { kind: "KIT_ATELIER", title: "Offres · Kits atelier (par participant)", hint: "Hors niveaux de production : peuvent contenir des pâtons N1 ou des préparations N2." },
];
const KIND_CHOICES: [string, string][] = (Object.keys(KIND_LABELS) as RecipeKind[]).map((k) => [k, KIND_LABELS[k]]);

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const [cat, repriseQueue] = await Promise.all([
    loadCatalog(supabase, { withFictitious: true }),
    loadRepriseQueue(supabase),
  ]);
  const f = { type: spGet(sp, "type"), format: spGet(sp, "format"), sort: spGet(sp, "sort"), dir: spGet(sp, "dir") };
  const showNew = spGet(sp, "nouveau") === "1";
  const newKind = KIND_CHOICES.some(([k]) => k === spGet(sp, "niveau")) ? (spGet(sp, "niveau") as string) : "PRODUIT_FINI";
  /** URL de la page en conservant filtres/tri, avec surcharges. */
  const href = (o: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ type: f.type, format: f.format, sort: f.sort, dir: f.dir, nouveau: showNew ? "1" : undefined, niveau: showNew ? newKind : undefined, ...o })) if (v) q.set(k, v);
    const s = q.toString();
    return "/referentiel/recettes" + (s ? `?${s}` : "");
  };
  const back = href({ nouveau: undefined, niveau: undefined });
  const sortTh = (key: CakeSortKey, text: string, extra = "") => {
    const cur = (f.sort ?? "name") === key;
    const dir = cur && f.dir !== "desc" ? "desc" : "asc";
    return <th className={th + extra}><Link href={href({ sort: key, dir })} scroll={false} className="hover:underline">{text}{cur ? (f.dir === "desc" ? " ▼" : " ▲") : ""}</Link></th>;
  };
  // Part matière moyenne pondérée par les prévisions boutique (produits réels actifs uniquement).
  const weighted = cat.recipes.filter((r) => r.is_active && !r.is_fictitious && (r.kind === "PRODUIT_FINI" || r.kind === "COFFRET") && r.materialCost != null)
    .map((r) => ({ r, f: r.feux.find((x) => x.channel === "BOUTIQUE") })).filter((x) => x.f && x.r.daily_shop_forecast > 0);
  const avg = weightedMaterialRatio(weighted.map(({ r, f }) => ({ materialCost: r.materialCost ?? 0, priceHt: f!.priceHt, volume: r.daily_shop_forecast })));
  const usedCount = new Map<string, number>();
  for (const it of cat.items) if (it.child_recipe_id) usedCount.set(it.child_recipe_id, (usedCount.get(it.child_recipe_id) ?? 0) + 1);
  const blocked = (spGet(sp, "blocked") ?? "").split(",").map((id) => cat.byId.get(id)).filter((r): r is RecipeView => !!r);

  const nameCell = (r: RecipeView) => (
    <td className={td}>
      <Link href={`/referentiel/recettes/${r.id}`} className="font-medium text-brun underline-offset-2 hover:underline">{r.name}</Link>
      {r.is_fictitious && <> <Badge tone="amber">FICTIF</Badge></>}
      {!r.is_active && <> <Badge>Archivée</Badge></>}
      {r.error && <div className="text-xs text-red-700">{r.error}</div>}
      {r.levelWarnings.length > 0 && <div className="text-xs text-amber-800">⚠ Hors règle des niveaux : {r.levelWarnings.join(", ")}</div>}
    </td>
  );
  const box = (r: RecipeView) => <td className={td + " w-8"}><input type="checkbox" name="ids" value={r.id} aria-label={`Sélectionner ${r.name}`} /></td>;
  const allBox = <th className={th + " w-8"}><input type="checkbox" data-all="" aria-label="Tout sélectionner" /></th>;

  return (
    <>
      <PageHeader title="Référentiel" subtitle="MP → N1 pâtes & pâtons → N2 préparations & composants → N3 produits finis · COGS récursif, allergènes propagés, feu tricolore.">
        {!showNew && <Link href={href({ nouveau: "1", niveau: "PRODUIT_FINI" })} className={btnCls}>+ Nouvelle recette</Link>}
        <Link href="/referentiel/recettes/reprise" className={btnGhost}>
          ↻ Reprise des recettes {repriseQueue.length > 0 && <Badge tone="amber">{repriseQueue.length}</Badge>}
        </Link>
      </PageHeader>
      <RefTabs current="/referentiel/recettes" />
      <Flash sp={sp} />
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-bord bg-white px-4 py-3 text-sm shadow-sm">
        <span className="font-medium text-brun">Part matière moyenne pondérée <Tip wide>Σ coût matière (hors emballages) × prévision boutique / jour ÷ Σ prix boutique HT × prévision. Produits réels actifs ayant un prix boutique et une prévision &gt; 0. Objectif MIAM : {pct(MATIERE_OBJECTIF_MOYEN, 0)}. La marge matière n&apos;est pas le bénéfice : emballages, salaires, charges, énergie, loyer et frais commerciaux restent à financer.</Tip></span>
        {avg == null ? <span className="text-brun-clair">non calculable (prix boutique ou prévisions manquants)</span> : <>
          <span className="text-lg font-semibold tabular-nums">{pct(avg)}</span><MatiereBadge ratio={avg} />
          <span className={avg <= MATIERE_OBJECTIF_MOYEN ? "text-green-700" : "text-red-700"}>{avg <= MATIERE_OBJECTIF_MOYEN ? "≤" : ">"} objectif {pct(MATIERE_OBJECTIF_MOYEN, 0)}</span>
          <span className="text-xs text-brun-clair">sur {weighted.length} produit(s)</span>
        </>}
      </div>
      {blocked.length > 0 && (
        <Card className="mb-4 border-amber-300 bg-amber-50" title={`${blocked.length} recette(s) non supprimée(s)`}>
          <p className="mb-2 text-sm">{blocked.map((r) => r.name).join(", ")} — utilisée(s) ailleurs ou liée(s) à l&apos;historique. Vous pouvez les archiver : elles disparaissent des listes de production et de vente sans perdre l&apos;historique.</p>
          <form action={bulkRecipes} className="flex gap-2">
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="op" value="archive" />
            {blocked.map((r) => <input key={r.id} type="hidden" name="ids" value={r.id} />)}
            <button className={btnCls}>Archiver ces {blocked.length} recette(s)</button>
            <Link href={back} className={btnGhost}>Ignorer</Link>
          </form>
        </Card>
      )}
      {showNew && (
        <Card title="Nouvelle recette" className="mb-4" actions={<Link href={href({ nouveau: undefined, niveau: undefined })} className={btnGhost}>✕ Fermer</Link>}>
          <RecipeSheetForm action={createRecipeSheet} submitLabel="Créer la recette" kindChoice={{ value: newKind, options: KIND_CHOICES }} />
        </Card>
      )}
      {SECTIONS.map(({ kind: k, title, hint }, idx) => {
        const all = cat.recipes.filter((r) => r.kind === k);
        const pf = k === "PRODUIT_FINI";
        const inter = k === "PATON" || k === "COMPOSANT";
        const rs = pf ? filterSortCakes(all, f) : [...all].sort((a, b) => (a.prep_category ?? "~").localeCompare(b.prep_category ?? "~") || a.name.localeCompare(b.name, "fr"));
        return (
          <div key={k}>
            {idx === 3 && <h2 className="mb-2 mt-6 text-lg font-semibold text-brun">Offres commerciales <span className="text-sm font-normal text-brun-clair">(hors niveaux de production)</span></h2>}
            <Card title={`${title} (${all.length})`} className="mb-4" actions={<Link href={href({ nouveau: "1", niveau: k })} className={btnGhost}>+ Ajouter</Link>}>
              <p className="-mt-2 mb-2 text-xs text-brun-clair">{hint}</p>
              {pf && all.length > 0 && <CakeFilters count={rs.length} total={all.length} />}
              {rs.length === 0 ? <Empty>{all.length ? "Aucun produit pour ce filtre." : "Aucune."}</Empty> : (
                <BulkForm action={bulkRecipes} back={back} kind={k} cakeFields={pf}>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>{pf
                        ? <tr>{allBox}{sortTh("name", "Nom")}{sortTh("type", "Type")}{sortTh("format", "Format")}{sortTh("cogs", "COGS / unité", " text-right")}<th className={th}>Feux par canal</th><th className={th}>Allergènes</th></tr>
                        : inter
                          ? <tr>{allBox}<th className={th}>Nom</th><th className={th}>Sous-catégorie</th><th className={th + " text-right"}>Poids unité</th><th className={th + " text-right"}>COGS / unité</th><th className={th + " text-right"}>Coût / kg</th><th className={th + " text-right"}>Utilisé dans</th><th className={th}>Allergènes</th></tr>
                          : <tr>{allBox}<th className={th}>Nom</th><th className={th + " text-right"}>COGS / unité</th><th className={th}>Feux par canal</th><th className={th}>Allergènes</th></tr>}</thead>
                      <tbody>
                        {rs.map((r) => {
                          let perKg: number | null = null;
                          if (inter && r.cogs != null) { try { perKg = costPerKg(cat.bom, r.id); } catch { perKg = null; } }
                          const w = unitWeightOf(r);
                          return (
                            <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
                              {box(r)}
                              {nameCell(r)}
                              {pf && <><td className={td}>{r.cake_type ? cakeTypeLabel(r.cake_type) : <span className="text-xs text-brun-clair">Non classé</span>}</td><td className={td}>{r.cake_format ? cakeFormatLabel(r.cake_format) : <span className="text-xs text-brun-clair">Non classé</span>}</td></>}
                              {inter && <><td className={td}>{prepCategoryLabel(r.kind, r.prep_category) ?? <span className="text-xs text-brun-clair">Non classé</span>}</td><td className={tdNum}>{w ? `${nb(w, 1)} g` : <span className="text-xs text-amber-700">poids ?</span>}</td></>}
                              <td className={tdNum}>{r.cogs == null ? <span className="text-xs text-brun-clair">nomenclature vide</span> : eur(r.cogs, 4)}</td>
                              {inter
                                ? <><td className={tdNum}>{perKg == null ? "—" : eur(perKg, 2)}</td><td className={tdNum}>{usedCount.get(r.id) ?? 0}</td></>
                                : <td className={td}><div className="flex flex-wrap gap-1">{r.feux.length ? r.feux.map((x) => <span key={x.channel} className="text-xs">{label(x.channel)} <FeuBadge feu={x.feu} ratio={x.ratio} /></span>) : <span className="text-xs text-brun-clair">{k === "KIT_ATELIER" ? "non vendu seul" : "prix non fixé"}</span>}</div></td>}
                              <td className={td}><Allergens list={r.allergens} /></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </BulkForm>
              )}
            </Card>
          </div>
        );
      })}
    </>
  );
}
