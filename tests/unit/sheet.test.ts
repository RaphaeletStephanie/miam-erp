import { describe, expect, it } from "vitest";
import { ddmToDays } from "@/lib/engine";

describe("Fiche recette", () => {
  it("DDM convertie en jours", () => {
    expect(ddmToDays(10, "JOURS")).toBe(10);
    expect(ddmToDays(2, "SEMAINES")).toBe(14);
    expect(ddmToDays(3, "MOIS")).toBe(90);
    expect(ddmToDays(null, "MOIS")).toBeNull();
    expect(ddmToDays(5, null)).toBeNull();
  });
});
