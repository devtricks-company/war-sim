import { describe, expect, it } from "vitest";
import { COUNTRIES, COUNTRY_BY_ID, countryAt, GULF_EXAMPLE } from "../src/data";

describe("world map data", () => {
  it("has every country of Natural Earth's 1:50m map, with unique ids", () => {
    expect(COUNTRIES.length).toBe(241);
    expect(new Set(COUNTRIES.map((c) => c.id)).size).toBe(COUNTRIES.length);
  });

  it("knows every country of the example war, including small ones like Bahrain", () => {
    for (const id of [...GULF_EXAMPLE.A.countries, ...GULF_EXAMPLE.B.countries]) {
      expect(COUNTRY_BY_ID.get(id), id).toBeDefined();
    }
  });

  it.each([
    ["Tehran", 35.69, 51.39, "Iran"],
    ["Shiraz", 29.59, 52.58, "Iran"],
    ["Baghdad", 33.31, 44.36, "Iraq"],
    ["Sanaa", 15.37, 44.19, "Yemen"],
    ["Zahle (inland, the 1:50m coast is coarse at Beirut)", 33.85, 35.9, "Lebanon"],
    ["Riyadh", 24.71, 46.68, "Saudi Arabia"],
    ["Doha", 25.29, 51.53, "Qatar"],
    ["Bahrain island centre", 26.03, 50.55, "Bahrain"],
    ["Abu Dhabi", 24.45, 54.38, "UAE"],
    ["Muscat", 23.59, 58.41, "Oman"],
    ["Kuwait City", 29.37, 47.98, "Kuwait"],
    ["Amman", 31.95, 35.93, "Jordan"],
    ["Tel Aviv", 32.08, 34.78, "Israel"],
    ["Washington", 38.9, -77.04, "United States"],
    ["Simferopol", 44.95, 34.1, "Ukraine"],
    ["Sochi", 43.7, 39.8, "Russia"],
    ["Rovaniemi", 66.5, 25.73, "Finland"],
  ])("%s is in %s", (_, lat, lon, name) => {
    expect(countryAt(lat, lon)?.name).toBe(name);
  });

  it("the middle of the Persian Gulf is sea", () => {
    expect(countryAt(27.0, 51.5)).toBeUndefined();
  });
});
