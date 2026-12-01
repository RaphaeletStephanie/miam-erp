// Ajoute l'extension .js aux imports/exports relatifs des fichiers compilés par
// `tsc -p tsconfig.engine.json` (public/engine/*.js), requise pour un import ESM natif dans le
// navigateur. Le code source (lib/engine/*.ts) reste sans extension — Next.js/Turbopack ne
// résout pas "./x.js" vers "./x.ts" comme le fait tsc en mode `moduleResolution: bundler`.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = join(import.meta.dirname, "..", "public", "engine");
// `from "./constants"` (sans extension) -> `from "./constants.js"`. Laisse intactes les
// spécifications déjà munies d'une extension.
const pattern = /from\s+(["'])(\.\/[^"']+?)\1/g;

for (const file of readdirSync(dir)) {
  if (!file.endsWith(".js")) continue;
  const path = join(dir, file);
  const src = readFileSync(path, "utf8");
  const fixed = src.replace(pattern, (m, quote, spec) => (/\.[a-z]+$/i.test(spec) ? m : `from ${quote}${spec}.js${quote}`));
  if (fixed !== src) writeFileSync(path, fixed);
}
