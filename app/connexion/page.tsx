import type { ReactNode } from "react";
import { signIn } from "./actions";
import { IconRain } from "./icon-rain";
import { btnCls, inputCls, spGet, type SP } from "@/components/ui/kit";

function Module({ icon, title, children }: { icon: string; title: string; children: ReactNode }) {
  return (
    <section className="relative flex flex-col overflow-hidden rounded-2xl border border-bord bg-white p-6 shadow-sm">
      <IconRain icon={icon} />
      <div className="relative z-10 flex flex-1 flex-col">
        <h2 className="mb-4 text-lg font-semibold text-brun">{title}</h2>
        {children}
      </div>
    </section>
  );
}

function LoginForm({ err, next }: { err?: string; next?: string }) {
  return (
    <form action={signIn} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <label className="block text-sm">E-mail<input name="email" type="email" required autoComplete="email" className={inputCls + " mt-1"} /></label>
      <label className="block text-sm">Mot de passe<input name="password" type="password" required autoComplete="current-password" className={inputCls + " mt-1"} /></label>
      {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
      <button className={btnCls + " w-full py-2"}>Se connecter</button>
    </form>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const err = spGet(await searchParams, "err");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6">
      <div className="text-center">
        <h1 className="text-xl font-semibold text-brun">M.I.A.M.</h1>
        <p className="text-sm text-brun-clair">L&apos;Atelier des Saveurs · espace co-gérants</p>
      </div>
      <div className="grid w-full max-w-5xl gap-6 md:grid-cols-3">
        <Module icon="⭐" title="Mon espace"><LoginForm err={err} /></Module>
        <Module icon="👩‍🍳" title="Espace Stéphanie"><LoginForm err={err} /></Module>
        <Module icon="✏️" title="Générateur recettes">
          <a href="/generateur-recettes.html" className={btnCls + " mt-auto block w-full py-2 text-center"}>
            Ouvrir le générateur
          </a>
        </Module>
      </div>
    </main>
  );
}
