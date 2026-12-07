import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { loadRepriseQueue } from "@/lib/data/reprise";
import { eur, pct, label } from "@/lib/format";
import { PageHeader, Flash, Card, Allergens, FeuBadge, Empty, btnGhost, btnCls, Badge, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { filterSortCakes, cakeTypeLabel, cakeFormatLabel, type CakeSortKey } from "@/lib/engine";
import { CakeFilters } from "./cake-filters";
import { createRecipeSheet } from "../actions";
import { RecipeSheetForm } from "./sheet-form";
import { RefTabs } from "../tabs";

const KINDS: [string, string][] = [["PATON", "Niveau 2 · Semi-fini / pâton"], ["PRODUIT_FINI", "Niveau 3 · Produit fini"], ["COFFRET", "Niveau 3 · Coffret / pack"], ["ABONNEMENT", "Niveau 3 · Formule abonnement"], ["KIT_ATELIER", "Niveau 4 · Kit atelier (par participant)"]];

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const [cat, repriseQueue] = await Promise.all([
    loadCatalog(supabase, { withFictitious: true }),
    loadRepriseQueue(supabase),
  ]);
  const f = { type: spGet(sp, "type"), format: spGet(sp, "format"), sort: spGet(sp, "sort"), dir: spGet(sp, "dir") };
  const showNew = spGet(sp, "nouveau") === "1";
  /** URL de la page en conservant filtres/tri, avec surcharges. */
  const href = (o: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ type: f.type, format: f.format, sort: f.sort, dir: f.dir, nouveau: showNew ? "1" : undefined, ...o })) if (v) q.set(k, v);
    const s = q.toString();
    return "/referentiel/recettes" + (s ? `?${s}` : "");
  };
  const sortTh = (key: CakeSortKey, text: string, extra = "") => {
    const cur = (f.sort ?? "name") === key;
    const dir = cur && f.dir !== "desc" ? "desc" : "asc";
    return <th className={th + extra}><Link href={href({ sort: key, dir })} scroll={false} className="hover:underline">{text}{cur ? (f.dir === "desc" ? " ▼" : " ▲") : ""}</Link></th>;
  };
  return (
    <>
      <PageHeader title="Référentiel" subtitle="Niveaux 2 à 4 : COGS récursif, allergènes propagés, feu tricolore par canal.">
        {!showNew && <Link href={href({ nouveau: "1" })} className={btnCls}>+ Nouvelle recette</Link>}
        <Link href="/referentiel/recettes/reprise" className={btnGhost}>
          ↻ Reprise des recettes {repriseQueue.length > 0 && <Badge tone="amber">{repriseQueue.length}</Badge>}
        </Link>
      </PageHeader>
      <RefTabs current="/referentiel/recettes" />
      <Flash sp={sp} />
      {showNew && (
        <Card title="Nouvelle recette" className="mb-4" actions={<Link href={href({ nouveau: undefined })} className={btnGhost}>✕ Fermer</Link>}>
          <RecipeSheetForm action={createRecipeSheet} submitLabel="Créer la recette" />
        </Card>
      )}
      {KINDS.map(([k, l]) => {
        const all = cat.recipes.filter((r) => r.kind === k);
        const pf = k === "PRODUIT_FINI";
        const rs = pf ? filterSortCakes(all, f) : all;
        return (
          <Card key={k} title={l} className="mb-4">
            {pf && all.length > 0 && <CakeFilters count={rs.length} total={all.length} />}
            {rs.length === 0 ? <Empty>{all.length ? "Aucun produit pour ce filtre." : "Aucune."}</Empty> : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>{pf
                    ? <tr>{sortTh("name", "Nom")}{sortTh("type", "Type")}{sortTh("format", "Format")}{sortTh("cogs", "COGS / unité", " text-right")}<th className={th}>Feux par canal</th><th className={th}>Allergènes</th></tr>
                    : <tr><th className={th}>Nom</th><th className={th + " text-right"}>COGS / unité</th><th className={th}>Feux par canal</th><th className={th}>Allergènes</th></tr>}</thead>
                  <tbody>
                    {rs.map((r) => (
                      <tr key={r.id} className={r.is_active ? "" : "opacity-50"}>
                        <td className={td}><Link href={`/referentiel/recettes/${r.id}`} className="font-medium text-brun underline-offset-2 hover:underline">{r.name}</Link>{r.error && <div className="text-xs text-red-700">{r.error}</div>}</td>
                        {pf && <><td className={td}>{r.cake_type ? cakeTypeLabel(r.cake_type) : <span className="text-xs text-brun-clair">Non classé</span>}</td><td className={td}>{r.cake_format ? cakeFormatLabel(r.cake_format) : <span className="text-xs text-brun-clair">Non classé</span>}</td></>}
                        <td className={tdNum}>{r.cogs == null ? <span className="text-xs text-brun-clair">nomenclature vide</span> : eur(r.cogs, 4)}</td>
                        <td className={td}><div className="flex flex-wrap gap-1">{r.feux.length ? r.feux.map((x) => <span key={x.channel} className="text-xs">{label(x.channel)} <FeuBadge feu={x.feu} title={pct(x.ratio)} /></span>) : <span className="text-xs text-brun-clair">{k === "PATON" || k === "KIT_ATELIER" ? "non vendu seul" : "prix non fixé"}</span>}</div></td>
                        <td className={td}><Allergens list={r.allergens} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        );
      })}
    </>
  );
}
