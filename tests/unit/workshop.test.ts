import { describe, expect, it } from "vitest";
import { workshopProfit, type WorkshopCostInput } from "@/lib/engine";

const gs: WorkshopCostInput = {
  pricing: "FORFAIT", price_ht: 180, max_participants: 30, duration_minutes: 90, prep_minutes: 30, staff_count: 2, labor_rate_ht: 20,
  oven_minutes: 15, oven_cost_per_hour_ht: 2, kit_extra_cost_ht: 0.5, session_cost_ht: 4, overhead_per_session_ht: 15,
};
const kit = { cogs: 1.2, materialCost: 1 };

describe("workshopProfit", () => {
  it("calcule à l'effectif maximum par défaut", () => {
    const r = workshopProfit(gs, kit);
    expect(r.participants).toBe(30);
    expect(r.revenue).toBe(180);
    expect(r.variable).toBeCloseTo(51, 6); // (1,20 + 0,50) × 30
    expect(r.energy).toBeCloseTo(0.5, 6);
    expect(r.directMargin).toBeCloseTo(124.5, 6);
    expect(r.hours).toBeCloseTo(4, 6); // (90 + 30) min × 2 animateurs
    expect(r.labor).toBeCloseTo(80, 6);
    expect(r.net).toBeCloseTo(29.5, 6);
    expect(r.materialRatio).toBeCloseTo(30 / 180, 6);
    expect(r.costPerParticipant).toBeCloseTo(150.5 / 30, 6);
    expect(r.earnedPerHour).toBeCloseTo((124.5 - 15) / 4, 6);
    expect(r.breakEvenPriceHt).toBeCloseTo(150.5, 6);
    expect(r.missing).toEqual([]);
  });
  it("forfait : un groupe plus petit garde le CA et économise kits et consommables", () => {
    const r = workshopProfit(gs, kit, 12);
    expect(r.revenue).toBe(180);
    expect(r.net - workshopProfit(gs, kit).net).toBeCloseTo(18 * 1.7, 6);
    expect(r.savingPerAbsent).toBeCloseTo(1.7, 6);
  });
  it("par personne : CA = prix × effectif ; seuil = prix par personne", () => {
    const r = workshopProfit({ ...gs, pricing: "PAR_PERSONNE", price_ht: 29.17, max_participants: 10 }, kit);
    expect(r.revenue).toBeCloseTo(291.7, 6);
    expect(r.breakEvenPriceHt).toBeCloseTo(r.fullCost / 10, 6);
  });
  it("signale les données manquantes", () => {
    const r = workshopProfit({ ...gs, labor_rate_ht: 0, oven_cost_per_hour_ht: 0, overhead_per_session_ht: 0 }, null);
    expect(r.missing).toHaveLength(4);
    expect(r.materialRatio).toBeNull();
  });
});
