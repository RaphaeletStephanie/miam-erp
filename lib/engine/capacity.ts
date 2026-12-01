/** Équations de capacité physique (goulots d'étranglement). */

/** Cycles pétrin = ⌈ poids total pâte (kg) ÷ capacité utile (kg) ⌉. */
export function kneadingCycles(totalDoughKg: number, capacityKg: number | null | undefined): number | null {
  if (!(totalDoughKg > 0)) return 0;
  if (!capacityKg || capacityKg <= 0) return null;
  return Math.ceil(totalDoughKg / capacityKg - 1e-9);
}

/** Fournées = ⌈ nb cookies ÷ (cookies/plaque × plaques/four) ⌉ ; temps = fournées × durée cycle. */
export function bakingPlan(cookies: number, cookiesPerTray: number | null | undefined, traysPerOven: number | null | undefined, cycleMinutes: number | null | undefined) {
  if (!(cookies > 0)) return { batches: 0, trays: 0, minutes: 0 };
  if (!cookiesPerTray || !traysPerOven) return null;
  const batches = Math.ceil(cookies / (cookiesPerTray * traysPerOven) - 1e-9);
  return { batches, trays: Math.ceil(cookies / cookiesPerTray - 1e-9), minutes: batches * (cycleMinutes ?? 0) };
}

/** Jauge atelier = min(capacité fiche, postes physiques disponibles). */
export function workshopCapacity(maxParticipants: number, availableStations: number | null | undefined): number {
  if (availableStations == null) return maxParticipants;
  return Math.max(0, Math.min(maxParticipants, availableStations));
}

/** Distributeurs / casiers : taux de remplissage et besoin de réassort. */
export function fillRate(stock: number, slots: number | null | undefined): number | null {
  if (!slots || slots <= 0) return null;
  return Math.max(0, stock) / slots;
}
export function restockNeed(stock: number, slots: number | null | undefined): number {
  if (!slots || slots <= 0) return 0;
  return Math.max(0, slots - Math.max(0, stock));
}

export type CapacityEquipment = { type: string; status: string; capacity_kg?: number | null; trays_per_oven?: number | null; cookies_per_tray?: number | null; cycle_minutes?: number | null; workstations?: number | null };

/** Capacité journalière en cookies (fours et pétrins non en maintenance) — null si non renseignée. */
export function dailyCookieCapacity(eqs: CapacityEquipment[], productionMinutesPerDay: number, cookieWeightG: number, includeProjects = true) {
  const usable = eqs.filter((e) => e.status === "ACTIF" || (includeProjects && e.status === "PROJET"));
  let oven: number | null = null;
  for (const e of usable.filter((x) => x.type === "FOUR")) {
    if (e.trays_per_oven && e.cookies_per_tray && e.cycle_minutes) {
      oven = (oven ?? 0) + e.trays_per_oven * e.cookies_per_tray * Math.floor(productionMinutesPerDay / e.cycle_minutes);
    }
  }
  let kneader: number | null = null;
  for (const e of usable.filter((x) => x.type === "PETRIN")) {
    if (e.capacity_kg && cookieWeightG > 0) {
      const cycles = Math.floor(productionMinutesPerDay / (e.cycle_minutes || 30));
      kneader = (kneader ?? 0) + Math.floor((e.capacity_kg * 1000 * cycles) / cookieWeightG);
    }
  }
  const values = [oven, kneader].filter((v): v is number => v != null);
  return { oven, kneader, daily: values.length ? Math.min(...values) : null, bottleneck: oven != null && kneader != null ? (oven <= kneader ? "FOUR" : "PETRIN") : oven != null ? "FOUR" : kneader != null ? "PETRIN" : null };
}
