export type DdmUnit = "JOURS" | "SEMAINES" | "MOIS";
const DAYS: Record<DdmUnit, number> = { JOURS: 1, SEMAINES: 7, MOIS: 30 };

/** Convertit une DDM saisie (valeur + unité) en jours (mois = 30 j). */
export function ddmToDays(value: number | null, unit: DdmUnit | null): number | null {
  if (value == null || unit == null || !(value > 0)) return null;
  return Math.round(value * DAYS[unit]);
}
