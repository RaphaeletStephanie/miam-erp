"use client";
import { useMemo, useState } from "react";

export type PosProduct = { id: string; name: string; price_ttc: number; kind: string; stock: number; feu: string };

const fmt = (v: number) => v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

export function Terminal({ products, action }: { products: PosProduct[]; action: (f: FormData) => Promise<void> }) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [consumption, setConsumption] = useState<"EMPORTER" | "SUR_PLACE">("EMPORTER");
  const [busy, setBusy] = useState(false);
  const lines = useMemo(() => Object.entries(cart).filter(([, q]) => q > 0).map(([id, qty]) => ({ p: products.find((x) => x.id === id)!, qty })), [cart, products]);
  const total = lines.reduce((a, l) => a + l.p.price_ttc * l.qty, 0);
  const add = (id: string, d: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + d) }));
  return (
    <form action={async (f) => { setBusy(true); await action(f); }} className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <input type="hidden" name="cart" value={JSON.stringify(lines.map((l) => ({ id: l.p.id, qty: l.qty })))} />
      <input type="hidden" name="consumption" value={consumption} />
      <div className="grid grid-cols-2 content-start gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {products.map((p) => (
          <button type="button" key={p.id} onClick={() => add(p.id, 1)} className="relative min-h-24 rounded-xl border border-bord bg-white p-3 text-left shadow-sm active:scale-[0.98] active:bg-creme">
            <div className="font-medium leading-tight text-brun">{p.name}</div>
            <div className="mt-1 text-lg font-semibold tabular-nums">{fmt(p.price_ttc)}</div>
            <div className={`text-xs ${p.stock <= 0 ? "text-red-700" : "text-brun-clair"}`}>{p.kind === "COFFRET" ? "coffret · " : ""}vitrine : {p.stock}</div>
            {cart[p.id] ? <span className="absolute right-2 top-2 rounded-full bg-brun px-2 py-0.5 text-xs font-bold text-white">{cart[p.id]}</span> : null}
          </button>
        ))}
        {products.length === 0 && <p className="col-span-full text-sm text-brun-clair">Aucun produit avec prix boutique (Référentiel).</p>}
      </div>
      <aside className="flex flex-col rounded-xl border border-bord bg-white p-3 shadow-sm lg:sticky lg:top-4 lg:self-start">
        <div className="mb-2 grid grid-cols-2 overflow-hidden rounded-lg border border-bord text-sm">
          {(["EMPORTER", "SUR_PLACE"] as const).map((c) => <button type="button" key={c} onClick={() => setConsumption(c)} className={`py-2 ${consumption === c ? "bg-brun text-white" : "bg-white"}`}>{c === "EMPORTER" ? "À emporter · 5,5 %" : "Sur place · 10 %"}</button>)}
        </div>
        <ul className="min-h-24 flex-1 divide-y divide-bord text-sm">
          {lines.map((l) => (
            <li key={l.p.id} className="flex items-center gap-2 py-1.5">
              <span className="flex-1">{l.p.name}</span>
              <button type="button" onClick={() => add(l.p.id, -1)} className="h-8 w-8 rounded border border-bord">−</button>
              <span className="w-6 text-center tabular-nums">{l.qty}</span>
              <button type="button" onClick={() => add(l.p.id, 1)} className="h-8 w-8 rounded border border-bord">+</button>
              <span className="w-20 text-right tabular-nums">{fmt(l.p.price_ttc * l.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="my-3 flex items-baseline justify-between border-t border-bord pt-2"><span className="text-sm">Total TTC</span><span className="text-2xl font-bold tabular-nums text-brun">{fmt(total)}</span></div>
        <div className="grid grid-cols-2 gap-2">
          <button name="payment" value="ESPECES" disabled={!lines.length || busy} className="rounded-lg bg-green-700 py-4 text-lg font-semibold text-white disabled:opacity-40">💶 Espèces</button>
          <button name="payment" value="CB" disabled={!lines.length || busy} className="rounded-lg bg-brun py-4 text-lg font-semibold text-white disabled:opacity-40">💳 CB</button>
        </div>
        <button type="button" onClick={() => setCart({})} className="mt-2 text-xs text-brun-clair underline">Vider</button>
      </aside>
    </form>
  );
}
