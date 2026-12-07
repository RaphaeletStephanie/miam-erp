"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { inputCls } from "@/components/ui/kit";
import { CAKE_TYPES, CAKE_FORMATS, NON_CLASSE } from "@/lib/engine/taxonomy";

/** Filtres Type / Format du tableau Produits finis (paramètres d'URL `type` et `format`). */
export function CakeFilters({ count, total }: { count: number; total: number }) {
  const router = useRouter();
  const sp = useSearchParams();
  const set = (o: Record<string, string>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(o)) { if (v) q.set(k, v); else q.delete(k); }
    q.delete("ok"); q.delete("err");
    router.replace(`?${q.toString()}`, { scroll: false });
  };
  const sel = (k: string, opts: [string, string][], all: string) => (
    <select aria-label={all} value={sp.get(k) ?? ""} onChange={(e) => set({ [k]: e.target.value })} className={inputCls + " w-auto"}>
      <option value="">{all}</option>
      {opts.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
      <option value={NON_CLASSE}>Non classé</option>
    </select>
  );
  const active = sp.get("type") || sp.get("format");
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {sel("type", CAKE_TYPES, "Tous les types")}
      {sel("format", CAKE_FORMATS, "Tous les formats")}
      {active && <button type="button" className="text-sm text-brun underline" onClick={() => set({ type: "", format: "" })}>Réinitialiser</button>}
      <span className="text-xs text-brun-clair">{count} / {total} produit(s)</span>
    </div>
  );
}
