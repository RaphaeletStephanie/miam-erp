"use client";
import { useState } from "react";
import { channelDefs, toHt, fromHt, marginLine, minStoredPrice, resellerMargin, round2, type ChannelDef } from "@/lib/engine/pricing";
import { targetRatio, gammeStatus } from "@/lib/engine/margin";
import { GAMMES, MATIERE_SCALE, MATIERE_OBJECTIF_MOYEN, parseGamme, type Gamme } from "@/lib/engine/constants";
import { eur, pct, nb } from "@/lib/format";
import { MatiereBadge, Tip, F, inputCls, btnCls, btnGhost, th, td, tdNum } from "@/components/ui/kit";

type Props = {
  action: (f: FormData) => Promise<void>;
  r: {
    id: string; kind: string; vat_rate: number; price_ttc: number | null; price_vending_ttc: number | null; price_showcase_ht: number | null; price_wholesale_ht: number | null;
    gamme: string | null; daily_shop_forecast: number; is_active: boolean; notes: string | null; composition: unknown;
  };
  /** Coût matière unitaire hors emballages (base de la part matière). */
  materialCost: number | null;
  packagingCost: number | null;
  showComposition: boolean;
  showChannels: boolean;
  showGamme: boolean;
};

const parse = (s: string) => { const t = s.trim().replace(/\s/g, "").replace(",", "."); if (!t) return null; const x = Number(t); return isFinite(x) && x >= 0 ? x : NaN; };
const fmt = (x: number | null | undefined) => (x == null || !isFinite(x) ? "" : String(round2(x)).replace(".", ","));
const GAMME_TXT: Record<string, string> = { SOUS: "sous la cible", CIBLE: "dans la cible", TOLERE: "toléré", HORS: "hors maximum", NA: "" };

/** Prix & marges par canal : saisie HT ou TTC, recalcul immédiat (part matière, marge, coefficient, prix objectif). */
export function PricingForm({ action, r, materialCost, packagingCost, showComposition, showChannels, showGamme }: Props) {
  const defs = channelDefs(r.kind);
  const [vat, setVat] = useState(Number(r.vat_rate));
  const [gamme, setGamme] = useState<Gamme | null>(parseGamme(r.gamme));
  const [stored, setStored] = useState<Record<string, string>>(() => Object.fromEntries(defs.map((d) => [d.key, fmt(r[d.field])])));
  const [editing, setEditing] = useState<{ key: string; side: "HT" | "TTC"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  const target = targetRatio(gamme);
  const pack = packagingCost ?? 0;
  const publicTtc = parse(stored.BOUTIQUE ?? "");
  const rows = defs.map((d) => {
    const s = parse(stored[d.key] ?? "");
    const ht = s == null || isNaN(s) ? null : toHt(s, d.basis, vat);
    const ttc = ht == null ? null : ht * (1 + vat / 100);
    const m = materialCost != null && ht != null ? marginLine(materialCost, ht) : null;
    return { d, ht, ttc, m, invalid: s != null && isNaN(s) };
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
  const cell = (d: ChannelDef, side: "HT" | "TTC", value: number | null) => (editing && editing.key === d.key && editing.side === side ? editing.text : fmt(value));
  const touch = () => setDirty(true);
  /** Prix TTC de gamme appliqué à la boutique (physique et en ligne) et au distributeur. */
  const applyGammePrice = (g: Gamme) => {
    setEditing(null); setDirty(true);
    setStored((prev) => ({ ...prev, ...Object.fromEntries(defs.filter((d) => d.gammePriced).map((d) => [d.key, fmt(GAMMES[g].priceTtc)])) }));
  };
  const gammeOff = gamme != null && defs.some((d) => d.gammePriced && parse(stored[d.key] ?? "") !== GAMMES[gamme].priceTtc);

  return (
    <form action={action} onSubmit={() => setDirty(false)} className="grid gap-4">
      <input type="hidden" name="id" value={r.id} />
      {showChannels && <>
        {defs.map((d) => <input key={d.key} type="hidden" name={d.field} value={(stored[d.key] ?? "").replace(",", ".")} />)}
        <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-md bg-creme/60 px-3 py-2 text-sm">
          <span>Coût matière / u. <Tip>Ingrédients et préparations (N1, N2), pertes incluses, divisé par les unités vendables. Hors emballages. C&apos;est la base de la part matière.</Tip> <strong className="tabular-nums">{materialCost == null ? "—" : eur(materialCost, 4)}</strong></span>
          <span>Emballages / u. <Tip>Sachets, étiquettes… comptés à part : ils sont déduits dans la « marge après emballage ».</Tip> <strong className="tabular-nums">{packagingCost == null ? "—" : eur(packagingCost, 4)}</strong></span>
          <span>Objectif part matière <Tip>{gamme ? `Gamme ${GAMMES[gamme].label} : cible ${pct(GAMMES[gamme].min, 0)} à ${pct(GAMMES[gamme].target, 0)}, maximum ${pct(GAMMES[gamme].max, 0)}.` : `Sans gamme : objectif moyen MIAM ${pct(MATIERE_OBJECTIF_MOYEN, 0)}.`} Le « prix objectif » est le prix minimal pour l&apos;atteindre.</Tip> <strong>≤ {pct(target, 0)}</strong>{gamme ? ` (max ${pct(GAMMES[gamme].max, 0)})` : ""}</span>
          {gamme && <span>Prix de gamme <Tip>Prix TTC fixé par gamme pour la boutique (physique et en ligne) et les distributeurs : Classique 2,50 € · Gourmand 3,00 € · Signature 3,50 €. Les revendeurs gardent leur prix HT.</Tip> <strong>{eur(GAMMES[gamme].priceTtc)} TTC</strong>{gammeOff && <> · <button type="button" className="text-brun underline" onClick={() => applyGammePrice(gamme)}>appliquer à la boutique et au distributeur</button></>}</span>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr>
              <th className={th}>Canal</th>
              <th className={th + " text-right"}>Prix HT</th>
              <th className={th + " text-right"}>Prix TTC</th>
              <th className={th}>Part matière <Tip wide>Coût matière ÷ prix HT. Échelle : {MATIERE_SCALE.map((s) => `${s.label} ${s.hint}`).join(" · ")}.</Tip></th>
              <th className={th + " text-right"}>Marge brute matière <Tip>Prix HT − coût matière, par unité. Ce n&apos;est pas le bénéfice : emballages, salaires, charges, énergie, loyer et frais commerciaux restent à financer.</Tip></th>
              <th className={th + " text-right"}>Taux <Tip>Marge brute matière ÷ prix HT (= 100 % − part matière).</Tip></th>
              <th className={th + " text-right"}>Coef. <Tip>Prix HT ÷ coût matière. Coefficient 4 = part matière de 25 %.</Tip></th>
              <th className={th + " text-right"}>Après emballage <Tip>Marge brute matière − emballages / u.</Tip></th>
              <th className={th + " text-right"}>Prix objectif <Tip>Prix minimal pour une part matière ≤ objectif ({pct(target, 0)}), arrondi au centime supérieur. Le plancher indique le prix sous lequel on passe « À optimiser » (&gt; 30 %).</Tip></th>
            </tr></thead>
            <tbody>
              {rows.map(({ d, ht, ttc, m, invalid }) => {
                const obj = materialCost != null ? minStoredPrice(materialCost, target, d.basis, vat) : null;
                const floor = materialCost != null ? minStoredPrice(materialCost, 0.3, d.basis, vat) : null;
                const rm = d.reseller && ht != null ? resellerMargin(publicTtc != null && !isNaN(publicTtc) ? publicTtc : null, vat, ht) : null;
                const gs = gammeStatus(m?.ratio, gamme);
                return (
                  <tr key={d.key}>
                    <td className={td}>
                      <div className="font-medium">{d.label}</div>
                      <div className="text-xs text-brun-clair">Saisie de référence : {d.basis}{d.reseller ? " · TTC indicatif" : ""}</div>
                      {d.gammePriced && gamme && (() => {
                        const cur = parse(stored[d.key] ?? ""), gp = GAMMES[gamme].priceTtc;
                        return cur === gp ? <div className="text-xs text-green-700">✓ prix de gamme {GAMMES[gamme].label}</div>
                          : <div className="text-xs text-amber-700">Prix gamme : {eur(gp)} TTC <button type="button" className="underline" onClick={() => { touch(); setEditing(null); setStored({ ...stored, [d.key]: fmt(gp) }); }}>appliquer</button></div>;
                      })()}
                      {rm != null && <div className="text-xs text-brun-clair">Marge revendeur au prix boutique : {pct(rm, 0)} <Tip>(Prix boutique HT − prix revendeur HT) ÷ prix boutique HT : ce que gagne le revendeur s&apos;il revend au même prix que vous.</Tip></div>}
                    </td>
                    {(["HT", "TTC"] as const).map((side) => (
                      <td key={side} className={tdNum}>
                        <input aria-label={`${d.label} ${side}`} inputMode="decimal" value={cell(d, side, side === "HT" ? ht : ttc)} onFocus={() => setEditing({ key: d.key, side, text: fmt(side === "HT" ? ht : ttc) })} onBlur={() => setEditing(null)} onChange={(e) => setFrom(d, side, e.target.value)}
                          className={`${inputCls} w-24 text-right ${side === d.basis ? "font-semibold" : ""} ${invalid ? "border-red-400" : ""}`} placeholder="—" />
                      </td>
                    ))}
                    <td className={td}>{m ? <><MatiereBadge ratio={m.ratio} withPct />{gamme && gs !== "NA" && <div className={`text-xs ${gs === "HORS" ? "text-red-700" : gs === "TOLERE" ? "text-amber-700" : "text-green-700"}`}>Gamme : {GAMME_TXT[gs]}</div>}</> : "—"}</td>
                    <td className={tdNum}>{m ? eur(m.marginEur) : "—"}</td>
                    <td className={tdNum}>{m ? pct(m.marginRate) : "—"}</td>
                    <td className={tdNum}>{m?.coef != null ? `× ${nb(m.coef, 2)}` : "—"}</td>
                    <td className={tdNum}>{m ? eur(m.marginEur - pack) : "—"}</td>
                    <td className={tdNum}>
                      {obj == null || !isFinite(obj) ? "—" : (
                        <>
                          <span className="flex items-center justify-end gap-1.5"><span>{eur(obj)} {d.basis}</span><button type="button" className="text-xs text-brun underline" onClick={() => { touch(); setEditing(null); setStored({ ...stored, [d.key]: fmt(obj) }); }}>appliquer</button></span>
                          {floor != null && <div className="text-xs text-brun-clair">plancher 30 % : {eur(floor)}</div>}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-brun-clair">Saisissez le HT ou le TTC : l&apos;autre se calcule (TVA {nb(vat, 1)} %). En gras : la valeur enregistrée (TTC arrondi au centime pour la vente directe, HT pour les revendeurs).</p>
      </>}

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <F label="TVA"><select name="vat_rate" value={String(vat)} onChange={(e) => { touch(); setEditing(null); setVat(Number(e.target.value)); }} className={inputCls}><option value="5.5">5,5 %</option><option value="10">10 %</option><option value="20">20 %</option></select></F>
        {showGamme && <F label="Gamme (objectif matière)" className="sm:col-span-2"><select name="gamme" value={gamme ?? ""} onChange={(e) => { touch(); const g = parseGamme(e.target.value); setGamme(g); if (g) applyGammePrice(g); }} className={inputCls}><option value="">— Aucune (objectif 25 %) —</option>{(Object.keys(GAMMES) as Gamme[]).map((g) => <option key={g} value={g}>{GAMMES[g].label} · {eur(GAMMES[g].priceTtc)} TTC · cible {pct(GAMMES[g].min, 0)}–{pct(GAMMES[g].target, 0)}, max {pct(GAMMES[g].max, 0)}</option>)}</select></F>}
        <F label="Prévision boutique / jour"><input name="daily_shop_forecast" defaultValue={r.daily_shop_forecast} onChange={touch} inputMode="numeric" className={inputCls} /></F>
        <label className="flex items-end gap-1.5 pb-1.5 text-sm"><input type="checkbox" name="is_active" defaultChecked={r.is_active} onChange={touch} /> Actif</label>
        <F label="Notes" className="sm:col-span-3 lg:col-span-6"><textarea name="notes" rows={2} defaultValue={r.notes ?? ""} onChange={touch} className={inputCls} /></F>
        {showComposition && <F label="Composition libre (JSON : assortiment variable)" className="sm:col-span-3 lg:col-span-6"><textarea name="composition" rows={2} defaultValue={JSON.stringify(r.composition ?? {})} onChange={touch} className={inputCls + " font-mono text-xs"} /></F>}
      </div>
      <div className="flex items-center gap-3">
        <button className={btnCls}>Enregistrer prix et paramètres</button>
        {dirty && <><span className="text-xs font-medium text-amber-700">Modifications non enregistrées</span><button type="button" className={btnGhost} onClick={() => window.location.reload()}>Annuler</button></>}
      </div>
    </form>
  );
}
