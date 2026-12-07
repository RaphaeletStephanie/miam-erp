import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { KIND_LABELS, prepCategoryLabel, cakeTypeLabel, cakeFormatLabel, costPerKg, unitWeightOf, ALLERGEN_LABEL } from "@/lib/engine";

/** Export CSV (séparateur « ; », compatible Excel) des recettes sélectionnées. */
export async function GET(req: Request) {
  const ids = new Set((new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean));
  const { supabase } = await getCtx();
  const cat = await loadCatalog(supabase, { withFictitious: true });
  const rows = cat.recipes.filter((r) => ids.has(r.id));
  const n = (x: number | null | undefined, d = 4) => (x == null || !isFinite(x) ? "" : x.toFixed(d).replace(".", ","));
  const cell = (v: unknown) => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["Niveau", "Nom", "Sous-catégorie", "Type", "Format", "Rendement (unités / lot)", "Poids lot (g)", "Poids unitaire (g)", "Perte fabrication %", "COGS / unité HT", "Coût / kg HT", "Allergènes", "Actif", "Fictif"];
  const lines = rows.map((r) => {
    let perKg: number | null = null;
    try { perKg = r.cogs == null ? null : costPerKg(cat.bom, r.id); } catch { perKg = null; }
    return [
      KIND_LABELS[r.kind], r.name, prepCategoryLabel(r.kind, r.prep_category) ?? "",
      r.kind === "PRODUIT_FINI" ? cakeTypeLabel(r.cake_type) : "", r.kind === "PRODUIT_FINI" ? cakeFormatLabel(r.cake_format) : "",
      n(r.yield_units, 2), n(r.yield_weight_g, 0), n(unitWeightOf(r), 1), n(r.process_loss_pct, 1), n(r.cogs), n(perKg, 2),
      r.allergens.map((a) => ALLERGEN_LABEL[a] ?? a).join(", "), r.is_active ? "oui" : "non", r.is_fictitious ? "oui" : "non",
    ].map(cell).join(";");
  });
  const body = "﻿" + [head.join(";"), ...lines].join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="recettes_${stamp}.csv"` } });
}
