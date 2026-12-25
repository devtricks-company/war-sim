import { describe, expect, it } from "vitest";
import { EQUIPMENT, EQUIPMENT_BY_ID, FORCES, FORCES_BY_MAP_ID, GULF_EXAMPLE, countryAt } from "../src/data";
import { TODAY } from "../src/data/countries/sources";

/** ISO alpha-3 to the map's ISO numeric id, for the countries that host bases. */
const NUMERIC: Record<string, string> = {
  USA: "840", ISR: "376", ARE: "784", QAT: "634", BHR: "048", OMN: "512", KWT: "414", SAU: "682",
  JOR: "400", IRN: "364", YEM: "887", IRQ: "368", LBN: "422", CYP: "196", IOT: "086",
  GBR: "826", DEU: "276", ITA: "380", ESP: "724", JPN: "392", KOR: "410",
};

describe("equipment catalogue", () => {
  it("has 60-140 entries with unique ids", () => {
    expect(EQUIPMENT.length).toBeGreaterThanOrEqual(60);
    expect(EQUIPMENT.length).toBeLessThanOrEqual(140);
    expect(EQUIPMENT_BY_ID.size).toBe(EQUIPMENT.length);
  });
  it("gives every entry at least one source", () => {
    for (const e of EQUIPMENT) expect(e.sources.length, e.id).toBeGreaterThan(0);
  });
});

describe("country forces", () => {
  it("covers every country of the example war", () => {
    for (const id of [...GULF_EXAMPLE.A.countries, ...GULF_EXAMPLE.B.countries]) {
      expect(FORCES_BY_MAP_ID.has(id), id).toBe(true);
    }
    expect(FORCES.length).toBe(13);
  });

  for (const c of FORCES) {
    describe(c.name, () => {
      const bases = new Set(c.bases.map((b) => b.id));
      it("uses only catalogue equipment", () => {
        for (const u of c.units) expect(EQUIPMENT_BY_ID.has(u.equipment), `${c.id} unit ${u.id}: ${u.equipment}`).toBe(true);
        for (const s of c.stocks) expect(EQUIPMENT_BY_ID.has(s.equipment), `${c.id} stock ${s.equipment}`).toBe(true);
      });
      it("puts every unit at one of its bases", () => {
        for (const u of c.units) expect(bases.has(u.base), `${c.id} unit ${u.id} at ${u.base}`).toBe(true);
      });
      it("has unique base and unit ids", () => {
        expect(bases.size).toBe(c.bases.length);
        expect(new Set(c.units.map((u) => u.id)).size).toBe(c.units.length);
      });
      it("places bases inside the country, or in the host country when one is named", () => {
        for (const b of c.bases) {
          const owner = b.host ? NUMERIC[b.host] : c.mapId;
          expect(owner, `${c.id} ${b.id} host ${b.host}`).toBeDefined();
          const at = countryAt(b.lat, b.lon)?.id;
          // Coastal bases can fall just outside the 1:50m coastline, and ships are at sea.
          if (at !== undefined) expect(at, `${c.id} base ${b.id}`).toBe(owner);
        }
      });
      it("dates the forces to today, ten months into the war, and is waiting for approval or approved", () => {
        expect(c.asOf).toBe(TODAY);
        expect(c.approved === null || /^\d{4}-\d{2}-\d{2}$/.test(c.approved)).toBe(true);
      });
      it("gives every count a source", () => {
        for (const u of c.units) expect(u.count.source.length, u.id).toBeGreaterThan(0);
        for (const b of c.bases) expect(b.source.length, b.id).toBeGreaterThan(0);
      });
    });
  }
});

import { sheetTotals } from "../src/data";
describe("capability sheet totals", () => {
  it("adds up Iran's missiles after ten months of war: medium-range near the published 1,500-2,500 left, plus thousands of short-range", () => {
    const iran = FORCES_BY_MAP_ID.get("364")!;
    const medium = ["ghadr", "emad", "shahab-3", "kheibar-shekan", "sejjil", "fattah-1", "khorramshahr"];
    const mrbm = iran.stocks.filter((s) => medium.includes(s.equipment));
    const lo = mrbm.reduce((a, s) => a + s.count.range![0], 0);
    const hi = mrbm.reduce((a, s) => a + s.count.range![1], 0);
    expect(lo).toBeGreaterThan(1000);
    expect(hi).toBeLessThanOrEqual(2500);
    const t = sheetTotals(iran);
    expect(t.missiles.lo).toBeGreaterThan(4000);
    expect(t.missiles.lo).toBeLessThanOrEqual(t.missiles.mid);
    expect(t.missiles.mid).toBeLessThanOrEqual(t.missiles.hi);
  });
  it("counts Israel's combat aircraft from the 2026 inventory", () => {
    const t = sheetTotals(FORCES_BY_MAP_ID.get("376")!);
    expect(t.combatAircraft.mid).toBe(48 + 25 + 87 + 98 + 124);
  });
});
