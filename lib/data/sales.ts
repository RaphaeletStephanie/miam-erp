import "server-only";
import { directChildren, explode, type Bom } from "@/lib/engine";
import type { Catalog } from "./catalog";
import type { Database } from "@/types/database";
type Mv = Database["public"]["Tables"]["stock_movements"]["Insert"];
type Zone = Database["public"]["Enums"]["stock_zone"];

/**
 * Sorties de stock d'une vente. Un coffret / pack non pré-assemblé (stock insuffisant) est décomposé
 * automatiquement en ses produits finis.
 */
export function saleMovements(cat: Catalog, lines: { recipeId: string; qty: number }[], zone: Zone, stockOf: (recipeId: string) => number, extra: Partial<Mv>): Mv[] {
  const rows: Mv[] = [];
  for (const l of lines) {
    const r = cat.byId.get(l.recipeId);
    if (!r) continue;
    if (r.kind === "PRODUIT_FINI" || stockOf(r.id) >= l.qty) {
      rows.push({ ...extra, recipe_id: r.id, zone, quantity: -l.qty, reason: "VENTE", unit_cost_ht: r.cogs });
    } else {
      for (const c of finishedOf(cat.bom, r.id, l.qty)) rows.push({ ...extra, recipe_id: c.recipeId, zone, quantity: -c.qty, reason: "VENTE", unit_cost_ht: cat.byId.get(c.recipeId)?.cogs, notes: `Décomposition ${r.name}` });
    }
  }
  return rows;
}

/** Produits finis contenus (coffret / formule / kit), quantités. */
export function finishedOf(bom: Bom, recipeId: string, qty: number) {
  const direct = directChildren(bom, recipeId);
  if (direct.length && direct.every((d) => bom.recipes.get(d.recipeId)?.kind === "PRODUIT_FINI")) return direct.map((d) => ({ recipeId: d.recipeId, qty: d.qty * qty }));
  const ex = explode(bom, recipeId, qty, ["PRODUIT_FINI", "PATON", "COMPOSANT"]);
  return [...ex.recipes.entries()].filter(([id]) => bom.recipes.get(id)?.kind === "PRODUIT_FINI").map(([id, q]) => ({ recipeId: id, qty: q }));
}
