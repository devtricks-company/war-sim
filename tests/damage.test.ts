import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  BASE_PARTS, STRIKE_RULES, aircraftLost, attackOptions, createGame, depotAt, groundLosses, orderPackage, singleAttack, step, targetFromBase,
  type Mission, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const all = () => true;
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;

/** Fires one unit's weapons at a base and runs the clock until they have landed. */
function strike(seed: number, side: "A" | "B", baseId: string, pick: (w: World) => { unit: string; weapon: string; count: number }): { before: World; after: World; m: Mission } {
  const before = createGame(seed, FORCES);
  const t = targetFromBase(before, side, baseId)!;
  const p = pick(before);
  let w = ok(orderPackage(before, side, singleAttack(t, before.deployment.units[p.unit]!, p.weapon, p.count), sides));
  const last = Math.max(...Object.values(w.missions).map((m) => m.arriveS[m.targetIndex]!));
  w = step(w, last + 600 - w.timeS, sides);
  const m = Object.values(w.missions).find((x) => x.report && !x.parent)!;
  return { before, after: w, m };
}

describe("the damage report", () => {
  it("says where each hit on an air base landed and what it destroyed, and the numbers add up", () => {
    let aircraft = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { before, after, m } = strike(seed, "A", "IRN:bushehr", () => ({ unit: "USA:f15e-udeid", weapon: "gbu-31", count: 12 }));
      const r = m.report!;
      expect(r.baseId).toBe("IRN:bushehr");
      expect(r.parts.reduce((n, p) => n + p.hits, 0)).toBe(r.hits);
      const names = new Set(BASE_PARTS["air"]!.map(([n]) => n));
      expect(r.parts.every((p) => names.has(p.name))).toBe(true);
      expect(r.shareAfter!).toBeGreaterThan(r.shareBefore!);
      // Every aircraft reported destroyed is gone from its unit, and nothing else changed.
      for (const d of r.destroyed) {
        expect(d.what).toBe("aircraft");
        expect(before.deployment.units[d.unit]!.count - after.deployment.units[d.unit]!.count).toBe(d.count);
        aircraft += d.count;
      }
      expect(groundLosses(after, "B")).toBe(r.destroyed.reduce((n, d) => n + d.count, 0));
      expect(aircraftLost(after, "B")).toBeGreaterThanOrEqual(groundLosses(after, "B"));
      expect(m.result).toContain("% of the base's aim points now hit");
    }
    expect(aircraft).toBeGreaterThan(0);
  });

  it("reports ships hit and put out of action when a group at sea is struck", () => {
    let hit = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const { after, m } = strike(seed, "B", "USA:blockade-ddg", (w) => {
        const o = attackOptions(w, "B", sides, all, targetFromBase(w, "B", "USA:blockade-ddg")!).find((x) => x.kind === "launcher" && x.stock >= 24)!;
        return { unit: o.unit.id, weapon: o.weapon, count: 24 };
      });
      const r = m.report!;
      expect(r.parts.every((p) => p.name === "Ships")).toBe(true);
      for (const d of r.damaged) {
        expect(after.shipHits?.[d.unit]).toBe(d.hits);
        expect(d.hits).toBeLessThan(d.outAt);
        expect(after.deployment.units[d.unit]!.count).toBe(1);
      }
      for (const d of r.destroyed) {
        expect(d.what).toBe("ship");
        expect(after.deployment.units[d.unit]!.count).toBe(0);
        expect(after.shipHits?.[d.unit]).toBeGreaterThanOrEqual(STRIKE_RULES.shipHitsOut);
      }
      hit += r.damaged.length + r.destroyed.length;
    }
    expect(hit).toBeGreaterThan(0);
  });

  it("destroys part of a base's weapons store when the store is hit, and says how many", () => {
    let lost = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const { before, after, m } = strike(seed, "B", "USA:al-udeid", (w) => {
        const o = attackOptions(w, "B", sides, all, targetFromBase(w, "B", "USA:al-udeid")!).find((x) => x.kind === "launcher" && x.stock >= 30)!;
        return { unit: o.unit.id, weapon: o.weapon, count: 30 };
      });
      for (const s of m.report!.stores) {
        expect(depotAt(before, "USA:al-udeid", s.country, s.weapon) - depotAt(after, "USA:al-udeid", s.country, s.weapon)).toBe(s.count);
        expect((before.stocks[s.country]?.[s.weapon] ?? 0) - (after.stocks[s.country]?.[s.weapon] ?? 0)).toBe(s.count);
        lost += s.count;
      }
    }
    expect(lost).toBeGreaterThan(0);
  });

  it("names the destroyed launchers when a launcher group is struck", async () => {
    const { orderFlight, stillThere, targetFromContact } = await import("../src/sim");
    let w = ok(orderFlight(createGame(1, FORCES), { unit: "USA:rq4", count: 1, task: "recon", target: { lat: 29.6, lon: 52.5 }, loiterH: 4 }, sides));
    w = step(w, 6 * H, sides);
    const c = Object.values(w.intel.A.contacts).find((x) => x.kind === "group" && x.cls === "launcher" && x.errorKm < 1 && stillThere(x, w.timeS) > 0.8)!;
    const t = targetFromContact(c);
    const o = attackOptions(w, "A", sides, all, t).find((x) => x.kind === "aircraft")!;
    w = ok(orderPackage(w, "A", singleAttack(t, o.unit, o.weapon, 4), sides));
    w = step(w, 4 * H, sides);
    const m = Object.values(w.missions).find((x) => x.report && x.report.targetId === c.id)!;
    for (const d of m.report!.destroyed) expect(d.what).toBe("launcher");
    expect(m.report!.hits).toBeGreaterThanOrEqual(m.report!.destroyed.reduce((n, d) => n + d.count, 0));
  });
});
