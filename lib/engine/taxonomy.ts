/** Type et format de gâteau (colonnes recipes.cake_type / recipes.cake_format, migration 008). */
export const CAKE_TYPES: [string, string][] = [
  ["COOKIE", "Cookie"], ["SABLE", "Sablé"], ["CAKE", "Cake"], ["BROWNIE", "Brownie"], ["BLONDIE", "Blondie"],
  ["TUILE", "Tuile"], ["CRACKERS", "Crackers"], ["BROOKIE", "Brookie"], ["BISCUIT", "Biscuit"], ["MADELEINE", "Madeleine"],
];
export const CAKE_FORMATS: [string, string][] = [["MINI", "Mini"], ["NORMAL", "Normal"], ["XL", "XL"]];
export const NON_CLASSE = "NC";

const TYPE_LABEL = new Map(CAKE_TYPES);
const FORMAT_LABEL = new Map(CAKE_FORMATS);
export const cakeTypeLabel = (c: string | null | undefined) => (c ? TYPE_LABEL.get(c) ?? c : "Non classé");
export const cakeFormatLabel = (c: string | null | undefined) => (c ? FORMAT_LABEL.get(c) ?? c : "Non classé");

/** Valeur saisie → code valide ou null (vide / inconnu). */
export const parseCakeType = (v: string | null | undefined) => (v && TYPE_LABEL.has(v) ? v : null);
export const parseCakeFormat = (v: string | null | undefined) => (v && FORMAT_LABEL.has(v) ? v : null);

export type CakeSortKey = "name" | "type" | "format" | "cogs";
type Row = { name: string; cake_type: string | null; cake_format: string | null; cogs: number | null };

/** Filtre (code, NON_CLASSE ou vide = tous) puis tri ; les non classés et COGS vides en dernier. */
export function filterSortCakes<T extends Row>(rows: T[], o: { type?: string | null; format?: string | null; sort?: string | null; dir?: string | null }): T[] {
  const match = (val: string | null, f?: string | null) => !f || (f === NON_CLASSE ? val == null : val === f);
  const typeRank = new Map(CAKE_TYPES.map(([k], i) => [k, i]));
  const fmtRank = new Map(CAKE_FORMATS.map(([k], i) => [k, i]));
  const sort = (["name", "type", "format", "cogs"] as const).includes(o.sort as CakeSortKey) ? (o.sort as CakeSortKey) : "name";
  const sign = o.dir === "desc" ? -1 : 1;
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "fr");
  const nullsLast = (x: number | null, y: number | null) => (x == null && y == null ? 0 : x == null ? 1 : y == null ? -1 : sign * (x - y));
  const key = (r: T): number | null =>
    sort === "type" ? (r.cake_type == null ? null : typeRank.get(r.cake_type) ?? 99)
      : sort === "format" ? (r.cake_format == null ? null : fmtRank.get(r.cake_format) ?? 99)
        : sort === "cogs" ? r.cogs : null;
  return rows
    .filter((r) => match(r.cake_type, o.type) && match(r.cake_format, o.format))
    .sort((a, b) => (sort === "name" ? sign * byName(a, b) : nullsLast(key(a), key(b)) || byName(a, b)));
}
