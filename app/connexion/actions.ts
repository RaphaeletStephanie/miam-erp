"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { PROFILE_COOKIE } from "@/lib/session";

export async function signIn(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/connexion?err=" + encodeURIComponent("Connexion refusée : vérifiez l'e-mail et le mot de passe."));
  // Destination interne uniquement (ex. générateur de recettes)
  const next = String(form.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(PROFILE_COOKIE);
  redirect("/connexion");
}

/** Bascule 1-clic entre les 2 profils co-gérants (même session, aucune déconnexion). */
export async function switchProfile(form: FormData) {
  const id = String(form.get("profile_id") ?? "");
  const back = String(form.get("back") ?? "/");
  (await cookies()).set(PROFILE_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect(back.startsWith("/") ? back : "/");
}
