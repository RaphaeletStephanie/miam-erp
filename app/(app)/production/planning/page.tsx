import Link from "next/link";
import { getCtx } from "@/lib/session";
import { dailyCookieCapacity, normalizeSettings } from "@/lib/engine";
import { nb } from "@/lib/format";
import { PageHeader, Card, Badge, Empty, btnGhost, th, td, tdNum } from "@/components/ui/kit";

export default async function Page() {
  const { supabase } = await getCtx();
  const from = new Date(); from.setHours(0, 0, 0, 0);
  const to = new Date(from.getTime() + 14 * 86400000);
  const [sR, eR, scR] = await Promise.all([
    supabase.from("workshop_sessions").select("*, workshops(name, audience_type, oven_minutes), workshop_bookings(seats)").gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).neq("status", "ANNULEE").order("starts_at"),
    supabase.from("equipments").select("*"),
    supabase.from("bp_scenarios").select("settings").eq("is_active", true).maybeSingle(),
  ]);
  const sessions = sR.data ?? [], eqs = eR.data ?? [];
  const settings = normalizeSettings(scR.data?.settings as never);
  const eqName = new Map(eqs.map((e) => [e.id, e]));
  const days = Array.from({ length: 14 }, (_, i) => new Date(from.getTime() + i * 86400000));
  return (
    <>
      <PageHeader title="Planning croisé" subtitle="Ateliers B2C / B2G : postes et four verrouillés — capacité de production restante (14 jours)."><Link href="/production" className={btnGhost}>← Production</Link></PageHeader>
      <Card>
        <div className="overflow-x-auto"><table className="w-full">
          <thead><tr><th className={th}>Jour</th><th className={th}>Ateliers (créneaux verrouillés)</th><th className={th + " text-right"}>Four bloqué</th><th className={th + " text-right"}>Capacité cookies restante</th></tr></thead>
          <tbody>
            {days.map((d) => {
              const key = d.toDateString();
              const ss = sessions.filter((s) => new Date(s.starts_at).toDateString() === key);
              const lockedOvenIds = new Set(ss.flatMap((s) => s.locked_equipment_ids).filter((id) => eqName.get(id)?.type === "FOUR"));
              const blockedMin = ss.reduce((a, s) => a + ((s.workshops as { oven_minutes: number } | null)?.oven_minutes ?? 0), 0);
              const freeEqs = eqs.filter((e) => !(e.type === "FOUR" && lockedOvenIds.has(e.id) && blockedMin >= settings.production_minutes_per_day));
              const cap = dailyCookieCapacity(freeEqs, Math.max(0, settings.production_minutes_per_day - (lockedOvenIds.size ? blockedMin : 0)), settings.cookie_weight_g);
              const closed = d.getDay() === 0;
              return (
                <tr key={key} className={closed ? "opacity-50" : ""}>
                  <td className={td + " whitespace-nowrap font-medium"}>{d.toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit" })}</td>
                  <td className={td}>{ss.length === 0 ? <span className="text-xs text-brun-clair">{closed ? "Fermé" : "—"}</span> : ss.map((s) => {
                    const w = s.workshops as { name: string; audience_type: string } | null;
                    const seats = (s.workshop_bookings ?? []).reduce((a, b) => a + b.seats, 0);
                    return <div key={s.id} className="mb-1 text-sm"><Badge tone={w?.audience_type === "B2G" ? "brun" : "green"}>{w?.audience_type}</Badge> {new Date(s.starts_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}–{new Date(s.ends_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })} {w?.name} · {seats}/{s.capacity} · 🔒 {s.locked_equipment_ids.map((id) => eqName.get(id)?.name).filter(Boolean).join(", ") || "aucun équipement"}</div>;
                  })}</td>
                  <td className={tdNum}>{blockedMin ? `${blockedMin} min` : "—"}</td>
                  <td className={tdNum}>{closed ? "—" : cap.daily == null ? <span className="text-xs text-amber-700">à renseigner</span> : nb(cap.daily, 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        {sessions.length === 0 && <div className="mt-3"><Empty>Aucun atelier planifié sur 14 jours.</Empty></div>}
      </Card>
    </>
  );
}
