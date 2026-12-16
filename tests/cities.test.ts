import { describe, expect, it } from "vitest";
import { CITIES } from "../src/data";

describe("cities", () => {
  it("loads the Natural Earth list, biggest first", () => {
    expect(CITIES.length).toBeGreaterThan(3000);
    for (let i = 1; i < CITIES.length; i++) expect(CITIES[i - 1]!.population).toBeGreaterThanOrEqual(CITIES[i]!.population);
  });
  it("has the theatre's main cities in the right places", () => {
    const find = (name: string) => CITIES.find((c) => c.name === name);
    expect(find("Tehran")).toMatchObject({ capital: 2, iso2: "IR" });
    expect(find("Riyadh")?.capital).toBe(2);
    const shiraz = find("Shiraz")!;
    expect(shiraz.lat).toBeCloseTo(29.6, 0);
    expect(shiraz.lon).toBeCloseTo(52.5, 0);
    for (const n of ["Kuwait City", "Doha", "Manama", "Abu Dhabi", "Sanaa", "Baghdad", "Beirut", "Amman", "Muscat"]) {
      expect(find(n)?.capital, n).toBe(2);
    }
  });
});
