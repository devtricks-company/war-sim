import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  createGame, missionAt, orderFlight, orderLaunch, orderRetarget, planRetarget, replay, retargetable, step,
  type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = (seed = 1) => createGame(seed, FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const refused = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason!);
const H = 3600;
const SHIRAZ = { lat: 29.6, lon: 52.5 };
const GULF = { lat: 27.0, lon: 52.0 };
const BANDAR_ABBAS = { lat: 27.22, lon: 56.38 };
const TEHRAN = { lat: 35.69, lon: 51.31 };

/** A Global Hawk sent to watch Shiraz, and the world `afterS` seconds after it takes off. */
function hawk(afterS: number): { w: World; id: string } {
  let w = ok(orderFlight(game(), { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
  const m = w.missions["M1"]!;
  w = step(w, m.leaveS[0]! + afterS - w.timeS, sides);
  return { w, id: "M1" };
}

describe("new orders for a flight in the air", () => {
  it("turns a Global Hawk on its way to Shiraz towards a new point, from where it is now", () => {
    const { w, id } = hawk(H);
    const before = w.missions[id]!;
    const was = missionAt(before, w.timeS);
    expect(was.status).toBe("outbound");
    const after = ok(orderRetarget(w, { mission: id, target: GULF, loiterH: 3 }));
    const m = after.missions[id]!;
    // Same flight, same aircraft, and it is exactly where it was.
    expect(m.id).toBe(id);
    expect(m.count).toBe(before.count);
    expect(m.orderedS).toBe(before.orderedS);
    const is = missionAt(m, w.timeS);
    expect(distanceM(is.position, was.position)).toBeLessThan(500);
    expect(is.fuel!).toBeCloseTo(was.fuel!, 5);
    // The route ahead: the new point, three hours over it, then home. Shiraz is no longer on it.
    expect(m.labels.slice(-3)).toEqual(["New orders", "Watch point", before.labels.at(-1)]);
    expect(m.waypoints[m.targetIndex]).toEqual(GULF);
    expect(m.leaveS[m.targetIndex]! - m.arriveS[m.targetIndex]!).toBe(3 * H);
    expect(m.waypoints.slice(m.targetIndex - 1).some((p) => distanceM(p, SHIRAZ) < 1000)).toBe(false);
    expect(m.waypoints.at(-1)).toEqual(before.waypoints.at(-1));
    expect(m.freeS).toBe(m.arriveS.at(-1)! + 2 * H);
    expect(m.why).toMatch(/New orders at Day 1.*km to the new point, 3 h over it.*Fuel left on landing/);
    // It gets there and watches, then lands.
    const later = step(after, m.arriveS[m.targetIndex]! + 600 - after.timeS, sides);
    const there = missionAt(later.missions[id]!, later.timeS);
    expect(there.status).toBe("holding");
    expect(distanceM(there.position, GULF)).toBeLessThan(1000);
    const done = step(later, m.arriveS.at(-1)! + 60 - later.timeS, sides);
    expect(missionAt(done.missions[id]!, done.timeS).status).toBe("landed");
  });

  it("moves a flight already watching Shiraz to a new point; the old point stays in its log", () => {
    let { w } = hawk(0);
    const m0 = w.missions["M1"]!;
    w = step(w, m0.arriveS[1]! + H - w.timeS, sides);
    expect(missionAt(w.missions["M1"]!, w.timeS).status).toBe("holding");
    const m = ok(orderRetarget(w, { mission: "M1", target: GULF })).missions["M1"]!;
    expect(m.labels[1]).toBe("Earlier watch point");
    expect(m.leaveS[1]).toBe(w.timeS);
    expect(m.targetIndex).toBe(2);
    // Without hours given, it keeps the watch time of the first orders.
    expect(m.leaveS[2]! - m.arriveS[2]!).toBe(4 * H);
  });

  it("changes the point of a flight still getting ready, keeping its take-off time", () => {
    const w = ok(orderFlight(game(), { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
    const m0 = w.missions["M1"]!;
    const m = ok(orderRetarget(w, { mission: "M1", target: GULF, loiterH: 2 })).missions["M1"]!;
    expect(m.leaveS[0]).toBe(m0.leaveS[0]);
    expect(m.waypoints).toHaveLength(3);
    expect(m.labels).toEqual([m0.labels[0], "Watch point", m0.labels[2]]);
  });

  it("can be given new orders again and again", () => {
    let { w } = hawk(H);
    w = ok(orderRetarget(w, { mission: "M1", target: GULF, loiterH: 2 }));
    w = step(w, H, sides);
    w = ok(orderRetarget(w, { mission: "M1", target: SHIRAZ, loiterH: 1 }));
    const m = w.missions["M1"]!;
    expect(m.labels.filter((l) => l === "New orders" || l === "Earlier watch point")).toHaveLength(2);
    expect(m.waypoints[m.targetIndex]).toEqual(SHIRAZ);
    expect(m.arriveS.every((x, i) => i === 0 || x >= m.leaveS[i - 1]!)).toBe(true);
  });

  it("refuses a point too far for the fuel left, and says how long it could stay", () => {
    const w0 = ok(orderFlight(game(), { unit: "USA:f35-dhafra", count: 2, task: "patrol", target: BANDAR_ABBAS, loiterH: 1 }, sides));
    const m0 = w0.missions["M1"]!;
    const w = step(w0, m0.arriveS[1]! + 1800 - w0.timeS, sides);
    expect(refused(planRetarget(w, { mission: "M1", target: TEHRAN }))).toMatch(/Too far for the fuel left: it has \d+% now/);
    expect(refused(planRetarget(w, { mission: "M1", target: { lat: 26.6, lon: 56.0 }, loiterH: 12 }))).toMatch(/can stay about .* there and still get home/);
    expect(planRetarget(w, { mission: "M1", target: { lat: 26.6, lon: 56.0 }, loiterH: 0.5 }).ok).toBe(true);
  });

  it("refuses missiles, tankers, cargo and strike-package flights, and flights that have landed", () => {
    const w1 = ok(orderLaunch(game(), { unit: "IRN:mrbm-west", weapon: "emad", count: 2, target: { lat: 31.21, lon: 35.01 } }, sides));
    expect(refused(retargetable(w1, "M1"))).toMatch(/missile cannot change target/);
    const w2 = ok(orderFlight(game(), { unit: "USA:f15e-salti", count: 4, task: "strike", target: TEHRAN }, sides));
    expect(w2.missions["M2"]!.kind).toBe("tanker");
    expect(refused(retargetable(w2, "M2"))).toMatch(/Tankers/);
    const pkg: World = { ...w2, missions: { ...w2.missions, M1: { ...w2.missions["M1"]!, op: "OP1" } } };
    expect(refused(retargetable(pkg, "M1"))).toMatch(/strike package/);
    const cargo: World = { ...w2, missions: { ...w2.missions, M1: { ...w2.missions["M1"]!, task: "cargo" } } };
    expect(refused(retargetable(cargo, "M1"))).toMatch(/Cargo flights/);
    const { w } = hawk(0);
    const landed = step(w, w.missions["M1"]!.arriveS.at(-1)! + 60 - w.timeS, sides);
    expect(refused(retargetable(landed, "M1"))).toMatch(/already landed/);
  });

  it("meets its tanker again on the way home when it needs to, and the tanker waits longer", () => {
    // F-15Es from Jordan on a long patrol near Tehran need a tanker both ways.
    let w = ok(orderFlight(game(), { unit: "USA:f15e-salti", count: 4, task: "patrol", target: TEHRAN, loiterH: 1 }, sides));
    const m0 = w.missions["M1"]!, tk0 = w.missions["M2"]!;
    expect(m0.refuelAt).toEqual([1, 3]);
    w = step(w, m0.arriveS[2]! + 600 - w.timeS, sides); // over the patrol point, refuelled on the way out
    const NEW = { lat: 34.3, lon: 47.1 }; // Kermanshah, nearer the tanker
    const after = ok(orderRetarget(w, { mission: "M1", target: NEW, loiterH: 0.5 }));
    const m = after.missions["M1"]!, tk = after.missions["M2"]!;
    expect(m.labels.slice(-3)).toEqual(["Patrol point", "Tanker", m0.labels.at(-1)]);
    expect(m.refuelAt).toEqual([1, m.waypoints.length - 2]);
    expect(m.tanker).toBe("M2");
    expect(m.minFuel!).toBeGreaterThanOrEqual(0.1 - 1e-9);
    expect(m.why).toMatch(/Refuels from its tanker on the way back/);
    // The tanker is still on station when the fighters pass.
    const tRefuel = m.arriveS[m.waypoints.length - 2]!;
    expect((tk ?? tk0).leaveS[1]!).toBeGreaterThanOrEqual(tRefuel);
  });

  it("keeps a tanker on station longer for a longer watch", () => {
    const w = ok(orderFlight(game(), { unit: "USA:f15e-salti", count: 4, task: "patrol", target: TEHRAN, loiterH: 1 }, sides));
    const tk0 = w.missions["M2"]!;
    const HAMADAN = { lat: 34.8, lon: 48.5 };
    const after = ok(orderRetarget(w, { mission: "M1", target: HAMADAN, loiterH: 2 }));
    const m = after.missions["M1"]!, tk = after.missions["M2"]!;
    expect(m.labels.slice(1, 4)).toEqual(["Tanker", "Patrol point", "Tanker"]);
    expect(m.refuelAt).toEqual([1, 3]);
    expect(tk.leaveS[1]!).toBeGreaterThan(tk0.leaveS[1]!);
    expect(tk.leaveS[1]!).toBeGreaterThanOrEqual(m.arriveS[3]!);
    expect(tk.freeS - tk0.freeS).toBe(tk.leaveS[1]! - tk0.leaveS[1]!);
    expect(tk.why).toMatch(/Waits longer for Patrol M1/);
    // A watch the tanker cannot wait for is refused.
    expect(refused(planRetarget(w, { mission: "M1", target: { lat: 33.6, lon: 42.5 }, loiterH: 12 }))).toMatch(/tanker cannot stay on station|Too far/);
  });

  it("sends the tanker home when the flight no longer needs it", () => {
    const w = ok(orderFlight(game(), { unit: "USA:f15e-salti", count: 4, task: "patrol", target: TEHRAN, loiterH: 1 }, sides));
    const near = { lat: 32.0, lon: 37.5 }; // close to the base in Jordan
    const after = ok(orderRetarget(w, { mission: "M1", target: near, loiterH: 1 }));
    const m = after.missions["M1"]!, tk = after.missions["M2"]!;
    expect(m.refuelAt).toEqual([]);
    expect(m.tanker).toBeNull();
    expect(m.why).toMatch(/tanker is no longer needed/);
    expect(tk.freeS).toBe(w.timeS); // it had not taken off yet
    expect(missionAt(tk, w.timeS).status).toBe("landed");
  });

  describe("as long as the fuel lasts (fit), as the screen orders it", () => {
    const KERMANSHAH = { lat: 34.35, lon: 47.16 };
    /** Jay's flight of 31 Dec 2026: four F-16s from Jordan over Baghdad, refuelled on the way, the tanker still waiting. */
    function overBaghdad(): World {
      const w = ok(orderFlight(game(), { unit: "USA:f16-salti", count: 4, task: "patrol", target: { lat: 33.92, lon: 44.43 }, loiterH: 2 }, sides));
      const m = w.missions["M1"]!;
      expect(m.refuelAt).toEqual([1, 3]);
      return step(w, Math.round(m.arriveS[2]!) + 480 - w.timeS, sides);
    }

    it("a stay that is too long becomes the longest possible one, with fuel from the tanker there and back", () => {
      const w = overBaghdad(), o = { mission: "M1", target: KERMANSHAH, loiterH: 2 };
      expect(refused(planRetarget(w, o))).toMatch(/Too far for the fuel left, even with its tanker/);
      const p = ok(planRetarget(w, { ...o, fit: true })), m = p.missions[0]!;
      const stay = m.leaveS[m.targetIndex]! - m.arriveS[m.targetIndex]!;
      expect(stay).toBeGreaterThanOrEqual(0.75 * H);
      expect(stay).toBeLessThan(2 * H);
      expect(p.warnings[0]).toMatch(/^It can stay \d+ min there, not 2 h: /);
      expect(m.labels.slice(-4)).toEqual(["Tanker", "Patrol point", "Tanker", m.labels[0]]);
      expect(m.why).toMatch(/on the way out and back/);
      expect(m.minFuel!).toBeGreaterThanOrEqual(0.1 - 1e-9);
      // Five minutes more would not work.
      expect(planRetarget(w, { ...o, loiterH: stay / H + 5 / 60, fit: true }).ok && ok(planRetarget(w, { ...o, loiterH: stay / H + 5 / 60, fit: true })).warnings.length).toBe(1);
      // The tanker is there both times, and all of them get home.
      const after = ok(orderRetarget(w, { ...o, fit: true })), tk = after.missions["M2"]!;
      for (const i of m.refuelAt) { expect(tk.arriveS[1]!).toBeLessThanOrEqual(m.arriveS[i]!); expect(tk.leaveS[1]!).toBeGreaterThanOrEqual(m.arriveS[i]!); }
    });

    it("a stay that fits is kept, and a flight without a tanker stays shorter too", () => {
      const w = overBaghdad(), short = ok(planRetarget(w, { mission: "M1", target: KERMANSHAH, loiterH: 0.5, fit: true }));
      expect(short.warnings).toEqual([]);
      expect(short.missions[0]!.leaveS[short.missions[0]!.targetIndex]! - short.missions[0]!.arriveS[short.missions[0]!.targetIndex]!).toBe(0.5 * H);
      const plain = ok(orderFlight(game(), { unit: "USA:f16-salti", count: 4, task: "patrol", target: { lat: 32.3, lon: 38 }, loiterH: 1 }, sides));
      const x = step(plain, Math.round(plain.missions["M1"]!.arriveS[1]!) + 300 - plain.timeS, sides);
      const p = ok(planRetarget(x, { mission: "M1", target: { lat: 32.6, lon: 38.8 }, loiterH: 4, fit: true }));
      expect(p.missions[0]!.tanker).toBeNull();
      expect(p.warnings[0]).toMatch(/not 4 h: longer needs more fuel than it has\.$/);
    });

    it("too far says how far it can go from its tanker", () => {
      expect(refused(planRetarget(overBaghdad(), { mission: "M1", target: TEHRAN, loiterH: 2, fit: true }))).toMatch(/Too far from its tanker: with a full tank .* about \d+ km from the tanker and back, and the new point is \d+ km from it/);
    });

    it("on the screen the flight goes, and leaves the standing patrol it flew for, as in a replay", () => {
      const s = () => useUi.getState();
      s().startWar("gulf-1"); s().beginWar();
      s().addCap({ at: { lat: 27, lon: 51 }, name: "a point", fighters: 2 });
      const m = Object.values(s().world.missions).find((x) => x.cap?.area)!;
      s().startRetarget(m.id); s().clickEarth({ lat: 26.8, lon: 51.4 }, null);
      expect(s().draft!.plan!.ok).toBe(true);
      s().launchDraft();
      expect(s().draft).toBeNull();
      expect(s().world.missions[m.id]!.cap).toBeUndefined();
      const last = s().war!.orders.at(-1)!;
      expect(last).toMatchObject({ kind: "retarget", o: { mission: m.id, fit: true } });
    });
  });

  it("replays a war with new orders the same way", () => {
    const w = game();
    const orders: Order[] = [
      { t: 0, kind: "flight", o: { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 } },
      { t: 3 * H, kind: "retarget", o: { mission: "M1", target: GULF, loiterH: 2 } },
    ];
    const a = replay(w, orders, 20 * H, sides);
    const b = replay(w, orders, 20 * H, sides);
    const m = a.missions["M1"]!;
    expect(m.waypoints[m.targetIndex]).toEqual(GULF);
    expect(JSON.stringify(a.missions)).toBe(JSON.stringify(b.missions));
    expect(JSON.stringify(a.intel)).toBe(JSON.stringify(b.intel));
  });
});
