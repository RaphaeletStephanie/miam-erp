import { getCtx } from "@/lib/session";
import { loadBp } from "@/lib/data/bp";
import { runBusinessPlan, bpToMarkdown, bpToCsv } from "@/lib/engine";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const { supabase } = await getCtx();
  const bp = await loadBp(supabase, url.searchParams.get("s"));
  if (!bp) return new Response("Scénario introuvable", { status: 404 });
  const result = runBusinessPlan(bp.input);
  const slug = bp.scenario.name.normalize("NFD").replace(/[^\w]+/g, "_");
  if (url.searchParams.get("format") === "json") {
    const body = JSON.stringify({ scenario: bp.scenario, hypotheses: bp.input, warnings: bp.warnings, resultats: result, genere_le: new Date().toISOString() }, null, 2);
    return new Response(body, { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="BP_${slug}.json"` } });
  }
  if (url.searchParams.get("format") === "csv") {
    return new Response(bpToCsv(bp.scenario.name, bp.input, result), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="BP_${slug}.csv"` } });
  }
  return new Response(bpToMarkdown(bp.scenario.name, bp.input, result), { headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="BP_${slug}.md"` } });
}
