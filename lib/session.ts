import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export type Profile = Tables<"profiles">;
export const PROFILE_COOKIE = "miam_profile";

/** Contexte de requête : client Supabase, profils co-gérants et profil actif (bascule 1-clic, sans déconnexion). */
export async function getCtx() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined)?.toLowerCase();
  if (!data?.claims?.sub) redirect("/connexion");
  const { data: profiles } = await supabase.from("profiles").select("*").order("display_name");
  const list = profiles ?? [];
  if (!list.length) redirect("/connexion?err=" + encodeURIComponent("Compte non autorisé : aucun profil co-gérant associé à cette adresse."));
  const jar = await cookies();
  const chosen = jar.get(PROFILE_COOKIE)?.value;
  const active = list.find((p) => p.id === chosen) ?? list.find((p) => p.email?.toLowerCase() === email) ?? list[0];
  return { supabase, profiles: list, active, email };
}
