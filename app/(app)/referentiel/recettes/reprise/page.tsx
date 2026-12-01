import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadRepriseQueue } from "@/lib/data/reprise";
import { similarity, normalizeLegacyUnit, LINE_UNITS } from "@/lib/engine";
import { PageHeader, Flash, Card, Empty, F, inputCls, btnCls, btnGhost, type SP } from "@/components/ui/kit";
import { validateRepriseLines, createIngredientFromSheetLine } from "./actions";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const [queue, ingR] = await Promise.all([
    loadRepriseQueue(supabase),
    supabase.from("ingredients").select("id,name,is_fictitious,needs_completion").order("name"),
  ]);
  const candidates = ingR.data ?? [];

  return (
    <>
      <PageHeader title="Reprise des recettes" subtitle="Recettes dont la fiche contient des ingrédients en texte libre non reliés au référentiel. Rien n'est enregistré sans validation ligne par ligne ; le texte d'origine est conservé.">
        <Link href="/referentiel/recettes" className={btnGhost}>← Recettes</Link>
      </PageHeader>
      <Flash sp={sp} />

      {queue.length === 0 ? (
        <Empty>Aucune recette à reprendre : toutes les fiches ont leurs ingrédients reliés au référentiel.</Empty>
      ) : (
        queue.map(({ recipe, remaining }) => (
          <Card key={recipe.id} title={`${recipe.name} — ${remaining.length} ligne(s) à relier`} className="mb-4">
            <form action={validateRepriseLines} className="grid gap-3">
              <input type="hidden" name="recipe_id" value={recipe.id} />
              {remaining.map(({ line, i }) => {
                const norm = normalizeLegacyUnit(Number(line.qty) || 0, line.unit);
                const scored = candidates
                  .map((c) => ({ ...c, score: similarity(line.name || "", c.name) }))
                  .sort((a, b) => b.score - a.score)
                  .slice(0, 8);
                const best = scored[0];
                return (
                  <div key={i} className="rounded-md border border-bord p-3">
                    <div className="mb-2 text-sm text-brun-clair">
                      Texte d&apos;origine : <strong>{line.qty ?? "?"} {line.unit}</strong> « {line.name} »{line.usage ? ` — ${line.usage}` : ""}
                    </div>
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="flex items-center gap-1.5 text-sm">
                        <input type="checkbox" name={`validate_${i}`} defaultChecked={!!best && best.score >= 0.5} /> Valider
                      </label>
                      <F label="Ingrédient le plus proche" className="min-w-56 flex-1">
                        <select name={`ingredient_${i}`} defaultValue={best?.id ?? ""} className={inputCls}>
                          <option value="">— aucun —</option>
                          {scored.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} — {Math.round(c.score * 100)} %{c.is_fictitious ? " [FICTIF]" : ""}{c.needs_completion ? " [À COMPLÉTER]" : ""}
                            </option>
                          ))}
                        </select>
                      </F>
                      <F label="Quantité"><input name={`qty_${i}`} defaultValue={norm.quantity} inputMode="decimal" className={inputCls + " w-24"} /></F>
                      <F label="Unité">
                        <select name={`unit_${i}`} defaultValue={norm.unit} className={inputCls + " w-24"}>
                          {LINE_UNITS.map((u) => <option key={u} value={u}>{u === "piece" ? "pièce" : u}</option>)}
                        </select>
                      </F>
                      <button type="submit" formAction={createIngredientFromSheetLine} name="create_pos" value={i} className={btnGhost}>
                        + Créer l&apos;ingrédient
                      </button>
                    </div>
                  </div>
                );
              })}
              <div><button className={btnCls}>Valider les lignes cochées</button></div>
            </form>
          </Card>
        ))
      )}
    </>
  );
}
