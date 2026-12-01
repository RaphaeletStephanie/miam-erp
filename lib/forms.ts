import { redirect } from "next/navigation";

/** Lecture typée d'un FormData. */
export const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
};
export const reqStr = (f: FormData, k: string, label = k) => {
  const v = str(f, k);
  if (!v) throw new UserError(`Champ obligatoire : ${label}`);
  return v;
};
export const num = (f: FormData, k: string) => {
  const v = str(f, k);
  if (v == null) return null;
  const n = Number(v.replace(",", ".").replace(/\s/g, ""));
  if (!isFinite(n)) throw new UserError(`Nombre invalide : ${k}`);
  return n;
};
export const reqNum = (f: FormData, k: string, label = k) => {
  const v = num(f, k);
  if (v == null) throw new UserError(`Champ obligatoire : ${label}`);
  return v;
};
export const int = (f: FormData, k: string) => {
  const v = num(f, k);
  return v == null ? null : Math.round(v);
};
export const bool = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";
export const list = (f: FormData, k: string) => f.getAll(k).filter((v): v is string => typeof v === "string" && v !== "");

export class UserError extends Error {}

/** Exécute une action et redirige avec un message (succès ou erreur) — pas d'état client. */
export async function act(path: string, fn: () => Promise<string | void>): Promise<never> {
  let msg: string | void;
  try {
    msg = await fn();
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    redirect(`${path}${path.includes("?") ? "&" : "?"}err=${encodeURIComponent(m)}`);
  }
  redirect(`${path}${path.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg || "Enregistré")}`);
}

/** Lève une erreur lisible depuis une réponse Supabase. */
export function check<T>(res: { data: T; error: { message: string } | null }, what = "Opération"): T {
  if (res.error) throw new UserError(`${what} impossible : ${res.error.message}`);
  return res.data;
}
