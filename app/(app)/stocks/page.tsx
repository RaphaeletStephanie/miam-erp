import { getCtx } from "@/lib/session";
import { loadCatalog, loadStock } from "@/lib/data/catalog";
import { eur, label, nb, qtyUnit, dateTime, date, shiftDays } from "@/lib/format";
import { PageHeader, Flash, Card, F, Options, Empty, Badge, inputCls, btnCls, btnGhost, th, td, tdNum, spGet, type SP } from "@/components/ui/kit";
import { receive, transfer, inventory } from "./actions";
import { lossSummary, levelOf, PRODUCTION_LEVELS } from "@/lib/engine";
import { StockTabs } from "./tabs";

const ZONES: [string, string][] = ["RESERVE_SECHE", "FROID_CRU", "SURGELE", "VITRINE", "PREPARATION_ABONNEMENTS", "REASSORT_DISTRIBUTEURS", "EXPEDITION_B2B", "DISTRIBUTEUR_AUTO", "CASIER_AUTONOME"].map((z) => [z, label(z)]);

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const lot = spGet(sp, "lot");
  const { supabase, profiles } = await getCtx();
  const since = shiftDays(-30).toISOString();
  const [cat, stock, ptsR, mvR, mv30R] = await Promise.all([
    loadCatalog(supabase), loadStock(supabase),
    supabase.from("sales_points").select("id,name,type").in("type", ["DISTRIBUTEUR", "CASIER"]).order("name"),
    lot
      ? supabase.from("stock_movements").select("*").or(`lot_number.ilike.%${lot.replace(/[,()]/g, "")}%,batch_ref.ilike.%${lot.replace(/[,()]/g, "")}%`).order("created_at").limit(200)
      : supabase.from("stock_movements").select("*").order("created_at", { ascending: false }).limit(40),
    supabase.from("stock_movements").select("ingredient_id,recipe_id,quantity,reason").gte("created_at", since).limit(10000),
  ]);
  const pts = ptsR.data ?? [];
  const ptName = new Map(pts.map((p) => [p.id, p.name]));
  const who = new Map(profiles.map((p) => [p.id, p.display_name]));
  const name = (r: { recipe_id: string | null; ingredient_id: string | null }) => r.recipe_id ? cat.byId.get(r.recipe_id)?.name : cat.ingById.get(r.ingredient_id!)?.name;
  const fmtQ = (r: { recipe_id: string | null; ingredient_id: string | null }, q: number) => r.ingredient_id ? qtyUnit(q, cat.ingById.get(r.ingredient_id)?.purchase_unit ?? "KG") : `${nb(q, 1)} u.`;
  const value = (r: { recipe_id: string | null; ingredient_id: string | null; quantity: number }) => {
    if (r.recipe_id) return r.quantity * (cat.byId.get(r.recipe_id)?.cogs ?? 0);
    const i = cat.ingById.get(r.ingredient_id!);
    return i ? r.quantity * (i.purchase_unit === "PIECE" ? i.unit_cost_ht : i.unit_cost_ht / 1000) : 0;
  };
  const byZone = ZONES.map(([z, l]) => ({ z, l, rows: stock.rows.filter((r) => r.zone === z) })).filter((x) => x.rows.length);
  const ingTotals = stock.sum((r) => r.ingredient_id != null);
  const lows = cat.ingredients.filter((i) => i.min_stock > 0 && (ingTotals.get(i.id) ?? 0) < i.min_stock);
  const levelOfRow = (r: { ingredient_id: string | null; recipe_id: string | null }) => (r.ingredient_id ? "MP" : levelOf(cat.byId.get(r.recipe_id!)?.kind ?? ""));
  const losses = lossSummary((mv30R.data ?? []).map((m) => ({ ...m, quantity: Number(m.quantity) })))
    .filter((r) => r.losses > 0 || Math.abs(r.inventoryGap) > 1e-9 || r.consumed > 0)
    .sort((a, b) => ["MP", "N1", "N2", "N3", "OFFRE"].indexOf(levelOfRow({ ingredient_id: a.ingredientId, recipe_id: a.recipeId })) - ["MP", "N1", "N2", "N3", "OFFRE"].indexOf(levelOfRow({ ingredient_id: b.ingredientId, recipe_id: b.recipeId })) || (b.lossRate ?? 0) - (a.lossRate ?? 0));
  const fresh = stock.sum((r) => r.recipe_id != null && r.zone === "FROID_CRU");
  const frozenS = stock.sum((r) => r.recipe_id != null && r.zone === "SURGELE");
  const preps = cat.recipes.filter((r) => (r.kind === "PATON" || r.kind === "COMPOSANT") && ((fresh.get(r.id) ?? 0) !== 0 || (frozenS.get(r.id) ?? 0) !== 0));
  const finished = cat.recipes.filter((r) => r.kind !== "ABONNEMENT" && r.kind !== "KIT_ATELIER");
  return (
    <>
      <PageHeader title="Stocks multi-points" subtitle="Réserve sèche, froid, vitrine, préparations, distributeurs et casiers — flux tendu." />
      <StockTabs current="/stocks" />
      <Flash sp={sp} />
      {lows.length > 0 && <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900">Sous le stock mini : {lows.map((i) => i.name).join(", ")}</p>}
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card title="Réception flash (HACCP)">
          <form action={receive} className="grid grid-cols-2 gap-2">
            <F label="Article" className="col-span-2"><select name="ingredient_id" required className={inputCls}><Options empty="—" items={cat.ingredients.map((i) => [i.id, `${i.name} (${i.purchase_unit === "PIECE" ? "pc" : i.purchase_unit === "L" ? "ml" : "g"})`])} /></select></F>
            <F label="Quantité (g / ml / pc)"><input name="qty" required inputMode="decimal" className={inputCls} /></F>
            <F label="Zone"><select name="zone" className={inputCls}><Options items={[["RESERVE_SECHE", "Réserve sèche"], ["FROID_CRU", "Froid"], ["SURGELE", "Surgelé"]]} /></select></F>
            <F label="N° lot"><input name="lot_number" className={inputCls} /></F>
            <F label="DLC / DDM"><input type="date" name="expiry_date" className={inputCls} /></F>
            <F label="T° réception (°C)"><input name="temperature_c" inputMode="decimal" className={inputCls} /></F>
            <F label="Nouveau prix HT / unité"><input name="unit_cost_ht" inputMode="decimal" placeholder="inchangé" className={inputCls} /></F>
            <label className="col-span-2 flex items-center gap-1.5 text-xs"><input type="checkbox" name="non_compliant" /> Non conforme (refus / réserve)</label>
            <button className={btnCls + " col-span-2"}>Réceptionner</button>
          </form>
        </Card>
        <Card title="Transfert / réassort">
          <form action={transfer} className="grid grid-cols-2 gap-2">
            <F label="Produit" className="col-span-2"><select name="recipe_id" required className={inputCls}><Options empty="—" items={finished.map((r) => [r.id, r.name])} /></select></F>
            <F label="Quantité"><input name="qty" required inputMode="decimal" className={inputCls} /></F>
            <div />
            <F label="De"><select name="from" defaultValue="REASSORT_DISTRIBUTEURS" className={inputCls}><Options items={ZONES} /></select></F>
            <F label="Machine source"><select name="from_sales_point_id" className={inputCls}><Options empty="—" items={pts.map((p) => [p.id, p.name])} /></select></F>
            <F label="Vers"><select name="to" defaultValue="DISTRIBUTEUR_AUTO" className={inputCls}><Options items={ZONES} /></select></F>
            <F label="Machine / casier"><select name="to_sales_point_id" className={inputCls}><Options empty="—" items={pts.map((p) => [p.id, p.name])} /></select></F>
            <button className={btnCls + " col-span-2"}>Transférer</button>
          </form>
        </Card>
        <Card title="Inventaire (ajustement)">
          <form action={inventory} className="grid grid-cols-2 gap-2">
            <F label="Article" className="col-span-2"><select name="item" required className={inputCls}><option value="">—</option><optgroup label="Ingrédients">{cat.ingredients.map((i) => <option key={i.id} value={`I:${i.id}`}>{i.name}</option>)}</optgroup><optgroup label="Produits / pâtons">{finished.map((r) => <option key={r.id} value={`R:${r.id}`}>{r.name}</option>)}</optgroup></select></F>
            <F label="Zone"><select name="zone" className={inputCls}><Options items={ZONES} /></select></F>
            <F label="Machine"><select name="sales_point_id" className={inputCls}><Options empty="—" items={pts.map((p) => [p.id, p.name])} /></select></F>
            <F label="Quantité comptée" className="col-span-2"><input name="counted" required inputMode="decimal" className={inputCls} /></F>
            <button className={btnCls + " col-span-2"}>Ajuster</button>
          </form>
        </Card>
      </div>

      <Card title="Niveaux par zone" className="mb-4">
        {byZone.length === 0 ? <Empty>Aucun stock.</Empty> : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {byZone.map(({ z, l, rows }) => (
              <div key={z}>
                <h3 className="mb-1 text-sm font-semibold text-brun">{l} <span className="font-normal text-brun-clair">· {eur(rows.reduce((a, r) => a + value(r), 0))}</span></h3>
                <table className="w-full"><tbody>{rows.map((r, k) => <tr key={k}><td className={td}>{name(r)}{r.sales_point_id && <div className="text-xs text-brun-clair">{ptName.get(r.sales_point_id)}</div>}</td><td className={tdNum + (r.quantity < 0 ? " text-red-700" : "")}>{fmtQ(r, r.quantity)}</td></tr>)}</tbody></table>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Préparations N1 / N2 : frais et surgelé">
          {preps.length === 0 ? <Empty>Aucun pâton ni préparation en stock.</Empty> : (
            <table className="w-full">
              <thead><tr><th className={th}>Niveau</th><th className={th}>Préparation</th><th className={th + " text-right"}>Frais</th><th className={th + " text-right"}>Surgelé</th><th className={th + " text-right"}>Valeur</th></tr></thead>
              <tbody>{PRODUCTION_LEVELS.slice(0, 2).flatMap((l) => preps.filter((r) => r.kind === l.kind).map((r) => {
                const a = fresh.get(r.id) ?? 0, b = frozenS.get(r.id) ?? 0;
                return <tr key={r.id}><td className={td}>{l.short}</td><td className={td}>{r.name}</td><td className={tdNum}>{nb(a, 0)}</td><td className={tdNum}>{nb(b, 0)}</td><td className={tdNum}>{eur((a + b) * (r.cogs ?? 0))}</td></tr>;
              }))}</tbody>
            </table>
          )}
        </Card>
        <Card title="Consommations, pertes et écarts (30 jours)">
          {losses.length === 0 ? <Empty>Aucun mouvement sur 30 jours.</Empty> : (
            <div className="max-h-96 overflow-auto"><table className="w-full">
              <thead><tr><th className={th}>Niv.</th><th className={th}>Article</th><th className={th + " text-right"}>Consommé</th><th className={th + " text-right"}>Pertes</th><th className={th + " text-right"}>Taux</th><th className={th + " text-right"}>Écart inventaire</th></tr></thead>
              <tbody>{losses.map((r) => {
                const ref = { ingredient_id: r.ingredientId, recipe_id: r.recipeId };
                return <tr key={r.key}><td className={td}>{levelOfRow(ref)}</td><td className={td}>{name(ref)}</td><td className={tdNum}>{fmtQ(ref, r.consumed)}</td><td className={tdNum}>{r.losses ? fmtQ(ref, r.losses) : ""}</td><td className={tdNum + ((r.lossRate ?? 0) > 0.05 ? " text-red-700" : "")}>{r.lossRate ? `${(r.lossRate * 100).toFixed(1)} %` : ""}</td><td className={tdNum + (r.inventoryGap < 0 ? " text-red-700" : "")}>{Math.abs(r.inventoryGap) > 1e-9 ? fmtQ(ref, r.inventoryGap) : ""}</td></tr>;
              })}</tbody>
            </table></div>
          )}
          <p className="mt-2 text-xs text-brun-clair">Pertes = cuisson + fabrication + invendus jetés. Écart inventaire négatif = consommation réelle supérieure à la théorique.</p>
        </Card>
      </div>

      <Card title={lot ? `Traçabilité ascendante / descendante : « ${lot} »` : "Derniers mouvements"} actions={<form className="flex gap-1"><input name="lot" defaultValue={lot ?? ""} placeholder="N° lot / fournée" className={inputCls + " w-44"} /><button className={btnGhost}>Tracer</button></form>}>
        {(mvR.data ?? []).length === 0 ? <Empty>Aucun mouvement.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full">
            <thead><tr><th className={th}>Date</th><th className={th}>Article</th><th className={th}>Zone</th><th className={th}>Motif</th><th className={th + " text-right"}>Qté</th><th className={th}>Lot / fournée</th><th className={th}>Auteur</th></tr></thead>
            <tbody>{(mvR.data ?? []).map((m) => (
              <tr key={m.id}><td className={td + " whitespace-nowrap"}>{dateTime(m.created_at)}</td><td className={td}>{name(m)}</td><td className={td}>{label(m.zone)}{m.sales_point_id ? ` · ${ptName.get(m.sales_point_id) ?? ""}` : ""}</td><td className={td}><Badge tone={m.reason.startsWith("INVENDU") || m.reason === "PERTE_CUISSON" ? "red" : "gray"}>{label(m.reason)}</Badge></td><td className={tdNum}>{fmtQ(m, m.quantity)}</td><td className={td + " text-xs"}>{[m.lot_number, m.batch_ref].filter(Boolean).join(" · ")}{m.expiry_date ? ` · DLC ${date(m.expiry_date)}` : ""}</td><td className={td}>{m.created_by ? who.get(m.created_by) : "—"}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        <p className="mt-2 text-xs text-brun-clair">Astuce : saisissez un n° de lot fournisseur pour retrouver les pâtons/fournées qui l&apos;ont consommé (même référence de lot interne), puis la référence de fournée pour les sorties (ventes, BL, distributeurs).</p>
      </Card>
    </>
  );
}
