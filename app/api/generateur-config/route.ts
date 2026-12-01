// Configuration publique du générateur de recettes (public/generateur-recettes.html).
// URL + clé publishable uniquement (aucun secret) ; page protégée par proxy.ts comme le reste de l'outil.
export const dynamic = "force-dynamic";

export function GET() {
  const cfg = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY };
  return new Response(`window.MIAM_SB = ${JSON.stringify(cfg)};`, {
    headers: { "content-type": "application/javascript; charset=utf-8", "cache-control": "no-store" },
  });
}
