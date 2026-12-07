import { describe, expect, it } from "vitest";
import { filterSortCakes, parseCakeType, parseCakeFormat, cakeTypeLabel, NON_CLASSE } from "@/lib/engine";

const rows = [
  { name: "Brownie XL", cake_type: "BROWNIE", cake_format: "XL", cogs: 0.9 },
  { name: "Cookie mini", cake_type: "COOKIE", cake_format: "MINI", cogs: 0.2 },
  { name: "Ancienne", cake_type: null, cake_format: null, cogs: null },
  { name: "Cookie", cake_type: "COOKIE", cake_format: "NORMAL", cogs: 0.5 },
];
const names = (r: typeof rows) => r.map((x) => x.name);

describe("Type / format de gâteau", () => {
  it("valide les saisies", () => {
    expect(parseCakeType("COOKIE")).toBe("COOKIE");
    expect(parseCakeType("")).toBeNull();
    expect(parseCakeType("PIZZA")).toBeNull();
    expect(parseCakeFormat("XL")).toBe("XL");
    expect(cakeTypeLabel(null)).toBe("Non classé");
    expect(cakeTypeLabel("SABLE")).toBe("Sablé");
  });
  it("filtre par type, format et non classé", () => {
    expect(names(filterSortCakes(rows, { type: "COOKIE" }))).toEqual(["Cookie", "Cookie mini"]);
    expect(names(filterSortCakes(rows, { type: "COOKIE", format: "MINI" }))).toEqual(["Cookie mini"]);
    expect(names(filterSortCakes(rows, { type: NON_CLASSE }))).toEqual(["Ancienne"]);
  });
  it("trie, non classés en dernier", () => {
    expect(names(filterSortCakes(rows, { sort: "type" }))).toEqual(["Cookie", "Cookie mini", "Brownie XL", "Ancienne"]);
    expect(names(filterSortCakes(rows, { sort: "format" }))).toEqual(["Cookie mini", "Cookie", "Brownie XL", "Ancienne"]);
    expect(names(filterSortCakes(rows, { sort: "cogs", dir: "desc" }))).toEqual(["Brownie XL", "Cookie", "Cookie mini", "Ancienne"]);
    expect(names(filterSortCakes(rows, { sort: "name", dir: "desc" }))).toEqual(["Cookie mini", "Cookie", "Brownie XL", "Ancienne"]);
  });
});
