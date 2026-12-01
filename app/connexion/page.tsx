import { signIn } from "./actions";
import { btnCls, inputCls, spGet, type SP } from "@/components/ui/kit";

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const err = spGet(await searchParams, "err");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form action={signIn} className="w-full max-w-sm space-y-4 rounded-2xl border border-bord bg-white p-6 shadow-sm">
        <div className="text-center">
          <div className="text-4xl">🍪</div>
          <h1 className="mt-1 text-xl font-semibold text-brun">M.I.A.M.</h1>
          <p className="text-sm text-brun-clair">L&apos;Atelier des Saveurs · espace co-gérants</p>
        </div>
        <label className="block text-sm">E-mail<input name="email" type="email" required autoComplete="email" className={inputCls + " mt-1"} /></label>
        <label className="block text-sm">Mot de passe<input name="password" type="password" required autoComplete="current-password" className={inputCls + " mt-1"} /></label>
        {err && <p role="alert" className="text-sm text-red-700">{err}</p>}
        <button className={btnCls + " w-full py-2"}>Se connecter</button>
      </form>
    </main>
  );
}
