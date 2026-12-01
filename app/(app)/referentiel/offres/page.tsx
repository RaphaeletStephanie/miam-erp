import Link from "next/link";
import { getCtx } from "@/lib/session";
import { loadCatalog } from "@/lib/data/catalog";
import { resellerPriceHt, materialRatio, feu, htFromTtc, finishedUnitsIn } from "@/lib/engine";
import { eur, pct, label } from "@/lib/format";
import { PageHeader, Flash, Card, FeuBadge, Allergens, Empty, th, td, tdNum, type SP } from "@/components/ui/kit";
import { RefTabs } from "../tabs";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await getCtx();
  const [cat, spRes] = await Promise.all([loadCatalog(supabase), supabase.from("sales_points").select("*").eq("type", "REVENDEUR").eq("is_active", true).order("name")]);
  const formulas = cat.recipes.filter((r) => r.kind === "ABONNEMENT");
  const products = cat.recipes.filter((r) => (r.kind === "PRODUIT_FINI" || r.kind === "COFFRET") && r.is_active);
  const resellers = spRes.data ?? [];
  return (
    <>
      <PageHeader title="Référentiel" subtitle="Formules d'abonnements goûters et grilles tarifaires par canal." />
      <RefTabs current="/referentiel/offres" />
      <Flash sp={sp} />
      <Card title="6 formules d'abonnements goûters" className="mb-4">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className={th}>Formule</th><th className={th}>Gamme</th><th className={th + " text-right"}>Prix TTC</th><th className={th + " text-right"}>Prix HT</th><th className={th + " text-right"}>COGS pack</th><th className={th + " text-right"}>Cookies</th><th className={th + " text-right"}>Ratio</th><th className={th}>Feu</th><th className={th}>Allergènes</th></tr></thead>
            <tbody>
              {formulas.map((f) => {
                const fx = f.feux.find((x) => x.channel === "ABONNEMENT");
                return (
                  <tr key={f.id}>
                    <td className={td}><Link className="font-medium text-brun underline" href={`/referentiel/recettes/${f.id}`}>{f.name}</Link></td>
                    <td className={td}>{String((f.composition as Record<string, unknown>)?.gamme ?? "—")}</td>
                    <td className={tdNum}>{eur(f.price_ttc)}</td>
                    <td className={tdNum}>{f.price_ttc == null ? "—" : eur(htFromTtc(f.price_ttc, f.vat_rate))}</td>
                    <td className={tdNum}>{f.cogs == null ? <span className="text-xs text-amber-700">composition à définir</span> : eur(f.cogs)}</td>
                    <td className={tdNum}>{f.cogs == null ? "—" : finishedUnitsIn(cat.bom, f.id)}</td>
                    <td className={tdNum}>{pct(fx?.ratio ?? null)}</td>
                    <td className={td}><FeuBadge feu={fx?.feu ?? "NA"} /></td>
                    <td className={td}><Allergens list={f.allergens} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-brun-clair">Hypothèse de calcul : le prix d&apos;une formule s&apos;entend par remise (box). MRR = prix HT × remises/mois (hebdo = 4,33). À confirmer.</p>
      </Card>
      <Card title="Grille tarifaire par canal (prix HT, feu)" className="mb-4">
        {products.length === 0 ? <Empty>Aucun produit fini / coffret actif.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className={th}>Produit</th><th className={th + " text-right"}>COGS</th>{["BOUTIQUE", "DISTRIBUTEUR", "REVENDEUR_VITRINE", "REVENDEUR_GROSSISTE"].map((c) => <th key={c} className={th + " text-right"}>{label(c)}</th>)}</tr></thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className={td}><Link className="text-brun underline" href={`/referentiel/recettes/${p.id}`}>{p.name}</Link></td>
                    <td className={tdNum}>{eur(p.cogs)}</td>
                    {["BOUTIQUE", "DISTRIBUTEUR", "REVENDEUR_VITRINE", "REVENDEUR_GROSSISTE"].map((c) => {
                      const f = p.feux.find((x) => x.channel === c);
                      return <td key={c} className={tdNum}>{f ? <span className="inline-flex items-center gap-1">{eur(f.priceHt)} <FeuBadge feu={f.feu} title={pct(f.ratio)} /></span> : "—"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title="Feu par revendeur (remise appliquée)">
        {resellers.length === 0 || products.length === 0 ? <Empty>Ajoutez des revendeurs (Ventes › Revendeurs) et des produits.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className={th}>Produit</th>{resellers.map((s) => <th key={s.id} className={th + " text-right"}>{s.name}<div className="font-normal normal-case">{label(s.pricing_mode)} −{s.discount_pct} %</div></th>)}</tr></thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td className={td}>{p.name}</td>
                    {resellers.map((s) => {
                      const price = resellerPriceHt(p, s.pricing_mode, s.discount_pct);
                      const ratio = p.cogs == null ? null : materialRatio(p.cogs, price);
                      return <td key={s.id} className={tdNum}>{price == null ? "—" : <span className="inline-flex items-center gap-1">{eur(price)} <FeuBadge feu={feu(ratio, p.feu_green_max, p.feu_orange_max)} title={pct(ratio)} /></span>}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
