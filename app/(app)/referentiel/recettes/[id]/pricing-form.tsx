"use client";
import { useState } from "react";
import { channelDefs, toHt, fromHt, marginLine, minStoredPrice, resellerMargin, round2, type ChannelDef } from "@/lib/engine/pricing";
import { feu as feuOf } from "@/lib/engine/margin";
import { eur, pct, nb } from "@/lib/format";
import { FeuBadge, F, inputCls, btnCls, btnGhost, th, td, tdNum } from "@/components/ui/kit";

type Props = {
  action: (f: FormData) => Promise<void>;
  r: {
    id: string; kind: string; vat_rate: number; price_ttc: number | null; price_vending_ttc: number | null; price_showcase_ht: number | null; price_wholesale_ht: number | null;
    feu_green_max: number; feu_orange_max: number; daily_shop_forecast: number; is_active: boolean; notes: string | null; composition: unknown;
  };
  cogs: number | null;
  showComposition: boolean;
  showChannels: boolean;
};

const parse = (s: string) => { const t = s.trim().replace(/\s/g, "").replace(",", "."); if (!t) return null; const x = Number(t); return isFinite(x) && x >= 0 ? x : NaN; };
const fmt = (x: number | null | undefined) => (x == null || !isFinite(x) ? "" : String(round2(x)).replace(".", ","));

/** Prix & marges par canal : saisie HT ou TTC, recalcul immédiat (marge, coefficient, part matière, feu, prix mini vert). */
export function PricingForm({ action, r, cogs, showComposition, showChannels }: Props) {
  const defs = channelDefs(r.kind);
  const [vat, setVat] = useState(Number(r.vat_rate));
  const [green, setGreen] = useState(fmt(Number(r.feu_green_max) * 100));
  const [orange, setOrange] = useState(fmt(Number(r.feu_orange_max) * 100));
  // Valeur stockée par canal (TTC ou HT selon le canal) + texte en cours de saisie dans la colonne non stockée.
  const [stored, setStored] = useState<Record<string, string>>(() => Object.fromEntries(defs.map((d) => [d.key, fmt(r[d.field])])));
  const [editing, setEditing] = useState<{ key: string; side: "HT" | "TTC"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  const g = (parse(green) ?? 28) / 100, o = (parse(orange) ?? 30) / 100;
  const publicTtc = parse(stored.BOUTIQUE ?? "");

  const rows = defs.map((d) => {
    const s = parse(stored[d.key] ?? "");
    const ht = s == null || isNaN(s) ? null : toHt(s, d.basis, vat);
    const ttc = ht == null ? null : ht * (1 + vat / 100);
    const m = cogs != null && ht != null ? marginLine(cogs, ht) : null;
    return { d, s, ht, ttc, m, feu: m ? feuOf(m.ratio, g, o) : "NA" as const, invalid: s != null && isNaN(s) };
  });

  const setFrom = (d: ChannelDef, side: "HT" | "TTC", text: string) => {
    setDirty(true);
    setEditing({ key: d.key, side, text });
    const x = parse(text);
    if (x == null) { setStored({ ...stored, [d.key]: "" }); return; }
    if (isNaN(x)) return;
    const ht = side === "HT" ? x : x / (1 + vat / 100);
    setStored({ ...stored, [d.key]: side === d.basis ? text : fmt(fromHt(ht, d.basis, vat)) });
  };
  const cell = (d: ChannelDef, side: "HT" | "TTC", value: number | null) =>
    editing && editing.key === d.key && editing.side === side ? editing.text : fmt(value);

  return (
    <form action={action} onSubmit={() => setDirty(false)} className="grid gap-4">
      <input type="hidden" name="id" value={r.id} />
      {showChannels && <>
      {defs.map((d) => <input key={d.key} type="hidden" name={d.field} value={(stored[d.key] ?? "").replace(",", ".")} />)}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead><tr>
            <th className={th}>Canal</th><th className={th + " text-right"}>Prix HT</th><th className={th + " text-right"}>Prix TTC</th>
            <th className={th + " text-right"}>Marge brute</th><th className={th + " text-right"}>Taux de marge</th><th className={th + " text-right"}>Coef.</th>
            <th className={th + " text-right"}>Part matière</th><th className={th}>Feu</th><th className={th + " text-right"}>Prix mini feu vert</th>
          </tr></thead>
          <tbody>
            {rows.map(({ d, ht, ttc, m, feu, invalid }) => {
              const min = cogs != null && g > 0 ? minStoredPrice(cogs, g, d.basis, vat) : null;
              const rm = d.reseller && ht != null ? resellerMargin(publicTtc != null && !isNaN(publicTtc) ? publicTtc : null, vat, ht) : null;
              return (
                <tr key={d.key}>
                  <td className={td}>
                    <div className="font-medium">{d.label}</div>
                    <div className="text-xs text-brun-clair">Référence {d.basis}{d.reseller ? " · TTC indicatif" : ""}</div>
                    {rm != null && <div className="text-xs text-brun-clair">Marge revendeur au prix boutique : {pct(rm, 0)}</div>}
                  </td>
                  {(["HT", "TTC"] as const).map((side) => (
                    <td key={side} className={tdNum}>
                      <input aria-label={`${d.label} ${side}`} inputMode="decimal" value={cell(d, side, side === "HT" ? ht : ttc)} onFocus={() => setEditing({ key: d.key, side, text: fmt(side === "HT" ? ht : ttc) })} onBlur={() => setEditing(null)} onChange={(e) => setFrom(d, side, e.target.value)}
                        className={`${inputCls} w-24 text-right ${side === d.basis ? "font-semibold" : ""} ${invalid ? "border-red-400" : ""}`} placeholder="—" />
                    </td>
                  ))}
                  <td className={tdNum}>{m ? eur(m.marginEur) : "—"}</td>
                  <td className={tdNum}>{m ? pct(m.marginRate) : "—"}</td>
                  <td className={tdNum}>{m?.coef != null ? `× ${nb(m.coef, 2)}` : "—"}</td>
                  <td className={tdNum}>{m ? pct(m.ratio) : "—"}</td>
                  <td className={td}><FeuBadge feu={feu} /></td>
                  <td className={tdNum}>
                    {min == null || !isFinite(min) ? "—" : (
                      <span className="flex items-center justify-end gap-1.5">
                        <span>{eur(min)} {d.basis}</span>
                        <button type="button" className="text-xs text-brun underline" onClick={() => { setDirty(true); setEditing(null); setStored({ ...stored, [d.key]: fmt(min) }); }}>appliquer</button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-brun-clair">
        Coût de revient matière / unité : <strong>{cogs == null ? "— (nomenclature vide)" : eur(cogs, 4)}</strong>. Saisissez le HT ou le TTC : l&apos;autre se calcule (TVA {nb(vat, 1)} %). Colonne en gras = valeur enregistrée (TTC arrondi au centime pour la vente directe, HT pour les revendeurs). Prix mini = coût ÷ seuil vert, arrondi au centime supérieur.
      </p>
      </>}

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <F label="TVA"><select name="vat_rate" value={String(vat)} onChange={(e) => { setDirty(true); setEditing(null); setVat(Number(e.target.value)); }} className={inputCls}><option value="5.5">5,5 %</option><option value="10">10 %</option><option value="20">20 %</option></select></F>
        <F label="Seuil vert ≤ %"><input name="feu_green_max" value={green} onChange={(e) => { setDirty(true); setGreen(e.target.value); }} inputMode="decimal" className={inputCls} /></F>
        <F label="Seuil orange ≤ %"><input name="feu_orange_max" value={orange} onChange={(e) => { setDirty(true); setOrange(e.target.value); }} inputMode="decimal" className={inputCls} /></F>
        <F label="Prévision boutique / jour"><input name="daily_shop_forecast" defaultValue={r.daily_shop_forecast} onChange={() => setDirty(true)} inputMode="numeric" className={inputCls} /></F>
        <label className="flex items-end gap-1.5 pb-1.5 text-sm"><input type="checkbox" name="is_active" defaultChecked={r.is_active} onChange={() => setDirty(true)} /> Actif</label>
        <F label="Notes" className="sm:col-span-3 lg:col-span-6"><textarea name="notes" rows={2} defaultValue={r.notes ?? ""} onChange={() => setDirty(true)} className={inputCls} /></F>
        {showComposition && <F label="Composition libre (JSON : assortiment variable)" className="sm:col-span-3 lg:col-span-6"><textarea name="composition" rows={2} defaultValue={JSON.stringify(r.composition ?? {})} onChange={() => setDirty(true)} className={inputCls + " font-mono text-xs"} /></F>}
      </div>
      <div className="flex items-center gap-3">
        <button className={btnCls}>Enregistrer prix et paramètres</button>
        {dirty && <><span className="text-xs font-medium text-amber-700">Modifications non enregistrées</span><button type="button" className={btnGhost} onClick={() => window.location.reload()}>Annuler</button></>}
      </div>
    </form>
  );
}
