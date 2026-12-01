/**
 * Correspondance approchée texte libre → référentiel (écran de reprise des recettes).
 * Coefficient de Dice sur bigrammes, normalisé (minuscules, sans accents/ponctuation) : fonction
 * pure, sans dépendance, testée et réutilisée par l'écran de reprise.
 */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function bigrams(s: string): string[] {
  const n = normalize(s);
  if (n.length < 2) return n ? [n] : [];
  const out: string[] = [];
  for (let i = 0; i < n.length - 1; i++) out.push(n.slice(i, i + 2));
  return out;
}

/** Similarité 0..1 (coefficient de Dice sur bigrammes) entre deux libellés. */
export function similarity(a: string, b: string): number {
  const ba = bigrams(a), bb = bigrams(b);
  if (ba.length === 0 || bb.length === 0) return ba.length === bb.length ? 1 : 0;
  const counts = new Map<string, number>();
  for (const g of ba) counts.set(g, (counts.get(g) ?? 0) + 1);
  let common = 0;
  for (const g of bb) {
    const c = counts.get(g) ?? 0;
    if (c > 0) { common++; counts.set(g, c - 1); }
  }
  return (2 * common) / (ba.length + bb.length);
}

export type MatchCandidate = { id: string; name: string };
export type Match = { id: string; name: string; score: number } | null;

/** Meilleure correspondance parmi les candidats (ou aucune si le texte est vide). */
export function bestMatch(label: string, candidates: MatchCandidate[]): Match {
  if (!label.trim() || candidates.length === 0) return null;
  let best: Match = null;
  for (const c of candidates) {
    const score = similarity(label, c.name);
    if (!best || score > best.score) best = { id: c.id, name: c.name, score };
  }
  return best;
}
