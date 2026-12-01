import Link from "next/link";
import { headers } from "next/headers";
import { NAV } from "@/lib/nav";
import { getCtx } from "@/lib/session";
import { signOut, switchProfile } from "@/app/connexion/actions";
import { label } from "@/lib/format";

export default async function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { profiles, active } = await getCtx();
  const path = (await headers()).get("x-pathname") ?? "/";
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <aside className="no-print border-b border-bord bg-white lg:w-60 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-4 py-3 lg:block">
          <Link href="/" className="text-lg font-semibold text-brun">🍪 M.I.A.M.</Link>
          <p className="hidden text-xs text-brun-clair lg:block">L&apos;Atelier des Saveurs</p>
        </div>
        <nav aria-label="Modules" className="flex gap-1 overflow-x-auto px-2 pb-2 text-sm lg:block lg:space-y-3 lg:overflow-visible lg:px-3">
          {NAV.map((m) => (
            <div key={m.n} className="shrink-0">
              <div className="px-2 text-xs font-semibold uppercase tracking-wide text-brun-clair"><span aria-hidden>{m.icon}</span> {m.n}. {m.label}</div>
              <ul className="flex gap-1 lg:mt-1 lg:block lg:space-y-0.5">
                {m.items.map((i) => {
                  const on = path === i.href;
                  return <li key={i.href}><Link href={i.href} className={`block whitespace-nowrap rounded-md px-2 py-1 ${on ? "bg-brun text-white" : "hover:bg-creme"}`}>{i.label}</Link></li>;
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex flex-wrap items-center justify-end gap-2 border-b border-bord bg-white px-4 py-2 text-sm">
          <span className="mr-auto text-xs text-brun-clair">Profil actif : traçabilité des saisies</span>
          <div role="group" aria-label="Bascule de profil" className="flex overflow-hidden rounded-full border border-bord">
            {profiles.map((p) => (
              <form key={p.id} action={switchProfile}>
                <input type="hidden" name="profile_id" value={p.id} />
                <input type="hidden" name="back" value={path} />
                <button title={label(p.specialty_profile)} className={`px-4 py-1.5 font-medium ${p.id === active.id ? "bg-brun text-white" : "bg-white text-brun hover:bg-creme"}`}>
                  {p.specialty_profile === "LABO_PRODUCTION" ? "👩‍🍳" : "⭐"} {p.display_name}
                </button>
              </form>
            ))}
          </div>
          <form action={signOut}><button className="rounded-md border border-bord px-3 py-1.5 text-xs hover:bg-creme">Déconnexion</button></form>
        </header>
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
