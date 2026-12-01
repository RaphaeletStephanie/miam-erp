// Exemple officiel Supabase (examples/auth/nextjs, commit fa9594b).
import { type NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'
import { missingSupabaseEnv } from '@/lib/supabase/config'

export async function proxy(request: NextRequest) {
  const missing = missingSupabaseEnv()
  if (missing.length) {
    return new NextResponse(`Configuration manquante sur cet environnement : ${missing.join(', ')}. Ajoutez ces réglages dans Vercel (Settings → Environment Variables) puis redéployez.`, { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } })
  }
  return await updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - generateur-recettes.html (générateur autonome, connexion propre)
     * Feel free to modify this pattern to include more paths.
     */
        '/((?!_next/static|_next/image|favicon.ico|generateur-recettes\\.html|engine/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
