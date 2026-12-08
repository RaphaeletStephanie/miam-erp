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
      <aside className="no-print bg-cacao text-creme lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0 lg:overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-3 lg:block lg:px-5 lg:pb-5 lg:pt-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-creme/95 text-lg shadow-inner" aria-hidden>🍪</span>
            <span className="leading-tight">
              <span className="block font-display text-lg font-semibold tracking-tight text-white">M.I.A.M.</span>
              <span className="block text-xs text-creme/60">L&apos;Atelier des Saveurs</span>
            </span>
          </Link>
        </div>
        <nav aria-label="Modules" className="flex gap-1 overflow-x-auto px-2 pb-2 text-sm lg:block lg:space-y-4 lg:overflow-visible lg:px-4 lg:pb-8">
          {NAV.map((m) => (
            <div key={m.n} className="shrink-0">
              <div className="hidden px-2.5 pb-1 font-display text-[13px] font-semibold text-caramel lg:block"><span aria-hidden className="mr-1.5 opacity-80">{m.icon}</span>{m.label}</div>
              <ul className="flex gap-1 lg:block lg:space-y-0.5 lg:pl-2">
                {m.items.map((i) => {
                  const on = path === i.href;
                  return <li key={i.href}><Link href={i.href} aria-current={on ? "page" : undefined} className="nav-link">{i.label}</Link></li>;
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex flex-wrap items-center justify-end gap-2 border-b border-bord bg-creme/85 px-4 py-2.5 text-sm backdrop-blur lg:px-8">
          <span className="mr-auto text-xs text-brun-clair">Saisies enregistrées au nom de</span>
          <div role="group" aria-label="Bascule de profil" className="flex rounded-full border border-bord bg-white p-0.5">
            {profiles.map((p) => (
              <form key={p.id} action={switchProfile}>
                <input type="hidden" name="profile_id" value={p.id} />
                <input type="hidden" name="back" value={path} />
                <button title={label(p.specialty_profile)} aria-pressed={p.id === active.id} className={`rounded-full px-3.5 py-1 font-medium transition-colors ${p.id === active.id ? "bg-brun text-white shadow-sm" : "text-brun hover:bg-creme"}`}>
                  {p.specialty_profile === "LABO_PRODUCTION" ? "👩‍🍳" : "⭐"} {p.display_name}
                </button>
              </form>
            ))}
          </div>
          <form action={signOut}><button className="rounded-full px-3 py-1.5 text-xs text-brun-clair hover:bg-white hover:text-brun">Se déconnecter</button></form>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 lg:px-8 lg:py-6">{children}</main>
      </div>
    </div>
  );
}
