import Link from "next/link";
import { Tabs } from "@/components/ui/kit";
import { label } from "@/lib/format";
import type { Tables } from "@/types/database";

export function BpTabs({ current, sid, scenarios }: { current: string; sid: string; scenarios: Tables<"bp_scenarios">[] }) {
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-1">
        {scenarios.map((s) => <Link key={s.id} href={`${current}?s=${s.id}`} className={`rounded-full border px-3 py-1 text-sm ${s.id === sid ? "border-brun bg-brun text-white" : "border-bord bg-white hover:bg-creme"}`}>{s.is_active ? "★ " : ""}{s.name} <span className="opacity-70">· {label(s.kind)}</span></Link>)}
      </div>
      <Tabs current={`${current}?s=${sid}`} items={[{ href: `/bp?s=${sid}`, label: "Hypothèses & scénarios" }, { href: `/bp/resultats?s=${sid}`, label: "États financiers" }]} />
    </>
  );
}
