/** Réglages Supabase obligatoires ; liste ceux qui manquent (diagnostic lisible au lieu d'une erreur 500 muette). */
export function missingSupabaseEnv(): string[] {
  const m: string[] = [];
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) m.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) m.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  return m;
}
