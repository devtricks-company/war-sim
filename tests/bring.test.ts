import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import { arrivalsFor, createGame, orderUnitMove, replay, splitUnit, step, type Order, type SideOf } from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = () => createGame(1, FORCES);

describe("moving part of a unit", () => {
  it("splits a detachment off and leaves the rest", () => {
    const w = game();
    const before = w.deployment.units["USA:f15e-sj"]!.count;
    const s = splitUnit(w.deployment, "USA:f15e-sj", 6);
    if (!s.ok) throw new Error(s.reason);
    expect(s.value.id).toBe("USA:f15e-sj.d1");
    expect(s.value.deployment.units["USA:f15e-sj"]!.count).toBe(before - 6);
    expect(s.value.deployment.units["USA:f15e-sj.d1"]!.count).toBe(6);
  });
  it("sends 6 F-15Es from home to Prince Sultan and keeps the rest at home", () => {
    const w = game();
    const before = w.deployment.units["USA:f15e-sj"]!.count;
    const r = orderUnitMove(w, "USA:f15e-sj", "USA:prince-sultan", sides, 6);
    if (!r.ok) throw new Error(r.reason);
    const d = r.value.deployment;
    expect(d.units["USA:f15e-sj"]!.count).toBe(before - 6);
    expect(d.units["USA:f15e-sj"]!.move).toBeNull();
    expect(d.units["USA:f15e-sj.d1"]!.move?.to).toBe("USA:prince-sultan");
    const later = step(r.value, 30 * 3600, sides);
    expect(later.deployment.units["USA:f15e-sj.d1"]!.base).toBe("USA:prince-sultan");
  });
  it("replays a partial move the same way", () => {
    const w = game();
    const orders: Order[] = [{ t: 3600, kind: "move", unit: "USA:f15e-sj", base: "USA:prince-sultan", count: 6 }];
    const a = replay(w, orders, 20 * 3600, sides);
    const b = replay(w, orders, 20 * 3600, sides);
    expect(a.deployment.units["USA:f15e-sj.d1"]!.count).toBe(6);
    expect(JSON.stringify(a.deployment)).toBe(JSON.stringify(b.deployment));
  });
});

describe("bring forces here", () => {
  it("lists units that can come to Al Udeid, soonest first; what is over the room needs confirming", () => {
    const w = game();
    const list = arrivalsFor(w, "USA:al-udeid", sides, (u) => u.country === "USA");
    expect(list.length).toBeGreaterThan(5);
    // What fits comes first, soonest first; then what would go over the base's room.
    for (let i = 1; i < list.length; i++) {
      if (!!list[i]!.overRoom === !!list[i - 1]!.overRoom) expect(list[i]!.arriveS).toBeGreaterThanOrEqual(list[i - 1]!.arriveS);
      else expect(list[i]!.overRoom).toBeTruthy();
    }
    expect(list.some((a) => a.unit.id === "USA:f22-langley")).toBe(true);
    // Nothing that cannot be kept at an air base, and never a carrier.
    expect(list.some((a) => a.unit.cls === "ship")).toBe(false);
    for (const a of list) {
      const r = orderUnitMove(w, a.unit.id, "USA:al-udeid", sides, a.count);
      if (a.overRoom) expect(r).toMatchObject({ ok: false, reason: expect.stringContaining("Confirm to send them anyway") });
      else expect(r.ok, `${a.unit.id}: ${r.ok ? "" : r.reason}`).toBe(true);
      expect(orderUnitMove(w, a.unit.id, "USA:al-udeid", sides, a.count, true).ok).toBe(true);
    }
  });
});
