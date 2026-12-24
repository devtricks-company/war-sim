import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  activeMissions, busyCount, createGame, missionAt, orderFlight, orderLaunch, orderSail, orderUnitMove, planFlight, step,
  type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = () => createGame(1, FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const refused = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason!);
const BANDAR_ABBAS = { lat: 27.22, lon: 56.38 }, TEHRAN = { lat: 35.69, lon: 51.31 }, NEVATIM = { lat: 31.21, lon: 35.01 };

describe("flights", () => {
  it("flies a short strike without a tanker and lands with fuel to spare", () => {
    const plan = ok(planFlight(game(), { unit: "USA:f35-dhafra", count: 4, task: "strike", target: BANDAR_ABBAS }, sides));
    expect(plan.missions).toHaveLength(1);
    const m = plan.missions[0]!;
    expect(m.minFuel!).toBeGreaterThan(0.1);
    const hours = (m.arriveS.at(-1)! - m.leaveS[0]!) / 3600;
    expect(hours).toBeGreaterThan(0.5);
    expect(hours).toBeLessThan(1.5);
  });

  it("adds a tanker for a long strike, and the tanker is there before the fighters", () => {
    const plan = ok(planFlight(game(), { unit: "USA:f15e-salti", count: 8, task: "strike", target: TEHRAN }, sides));
    expect(plan.missions).toHaveLength(2);
    const [strike, tanker] = plan.missions as [typeof plan.missions[0], typeof plan.missions[0]];
    expect(strike.refuelAt).toEqual([1, 3]);
    expect(tanker.kind).toBe("tanker");
    expect(tanker.count).toBe(2); // one tanker per four fighters
    expect(tanker.arriveS[1]!).toBeLessThan(strike.arriveS[1]!); // on station first
    expect(tanker.leaveS[1]!).toBeGreaterThan(strike.arriveS[3]!); // still there on the way back
    expect(strike.minFuel!).toBeGreaterThanOrEqual(0.09);
  });

  it("refuses a strike too far even with a tanker", () => {
    expect(refused(planFlight(game(), { unit: "ISR:f16-ramon", count: 4, task: "strike", target: { lat: 36.3, lon: 59.6 } }, sides))).toMatch(/Too far/);
  });

  it("keeps aircraft busy until they land and turn around, then frees them", () => {
    let w: World = ok(orderFlight(game(), { unit: "USA:f35-dhafra", count: 4, task: "strike", target: BANDAR_ABBAS }, sides));
    expect(busyCount(w, "USA:f35-dhafra")).toBe(4);
    expect(refused(orderUnitMove(w, "USA:f35-dhafra", "ARE:al-minhad", sides))).toMatch(/away on missions/);
    const m = Object.values(w.missions)[0]!;
    w = step(w, m.freeS - w.timeS);
    expect(busyCount(w, "USA:f35-dhafra")).toBe(0);
  });

  it("refuses more aircraft than are ready", () => {
    const w = ok(orderFlight(game(), { unit: "USA:f16-salti", count: 16, task: "patrol", target: { lat: 33, lon: 38 }, loiterH: 1 }, sides));
    expect(refused(planFlight(w, { unit: "USA:f16-salti", count: 4, task: "patrol", target: { lat: 33, lon: 38 } }, sides))).toMatch(/2 of 18 ready/);
  });

  it("moves along its route and reports fuel going down", () => {
    const w = ok(orderFlight(game(), { unit: "USA:f35-dhafra", count: 2, task: "patrol", target: BANDAR_ABBAS, loiterH: 1 }, sides));
    const m = Object.values(w.missions)[0]!;
    const before = missionAt(m, m.leaveS[0]! - 60);
    const mid = missionAt(m, (m.leaveS[0]! + m.arriveS[1]!) / 2);
    const over = missionAt(m, m.arriveS[1]! + 600);
    const home = missionAt(m, m.arriveS[2]! + 1);
    expect(before.status).toBe("preparing");
    expect(mid.status).toBe("outbound");
    expect(over.status).toBe("holding");
    expect(home.status).toBe("landed");
    expect(over.fuel!).toBeLessThan(mid.fuel!);
    expect(home.fuel!).toBeLessThan(over.fuel!);
  });

  it("will not sail a carrier group while its aircraft are flying", () => {
    const w = ok(orderFlight(game(), { unit: "USA:cvw-roosevelt-f18", count: 4, task: "patrol", target: { lat: 24, lon: 60 }, loiterH: 1 }, sides));
    expect(refused(orderSail(w, "USA:roosevelt-csg", { lat: 20, lon: 63 }, sides))).toMatch(/in the air/);
  });
});

describe("missile launches", () => {
  const both: SideOf = sides;
  it("fires Iranian missiles at Israel, taking them out of stock", () => {
    const g = game();
    const before = g.stocks["IRN"]!["emad"]!;
    const w = ok(orderLaunch(g, { unit: "IRN:mrbm-north", weapon: "emad", count: 10, target: NEVATIM }, both));
    expect(w.stocks["IRN"]!["emad"]).toBe(before - 10);
    const m = Object.values(w.missions)[0]!;
    const minutes = (m.arriveS[1]! - m.leaveS[0]!) / 60;
    expect(minutes).toBeGreaterThan(5);
    expect(minutes).toBeLessThan(30);
  });
  it("refuses a target out of range", () => {
    expect(refused(orderLaunch(game(), { unit: "IRN:srbm-west", weapon: "fateh-110", count: 4, target: NEVATIM }, both))).toMatch(/Out of range/);
  });
  it("fires Tomahawks from destroyers", () => {
    const w = ok(orderLaunch(game(), { unit: "USA:ddg-roosevelt.1", weapon: "tomahawk", count: 30, target: BANDAR_ABBAS }, both));
    const m = Object.values(w.missions)[0]!;
    expect((m.arriveS[1]! - m.leaveS[0]!) / 3600).toBeGreaterThan(0.5);
  });
  it("flies one-way drones slowly", () => {
    const w = ok(orderLaunch(game(), { unit: "IRN:drones", weapon: "shahed-136", count: 20, target: { lat: 26.27, lon: 50.15 } }, both));
    const m = Object.values(w.missions)[0]!;
    expect((m.arriveS[1]! - m.leaveS[0]!) / 3600).toBeGreaterThan(2);
  });
});

describe("many missions at once", () => {
  it("runs 50 missions for a day, the same way every time, and quickly", () => {
    const run = () => {
      let w = game();
      const flyers = ["USA:f35-dhafra", "USA:f15e-salti", "USA:f16-psab", "ISR:f35i", "ISR:f15i", "ISR:f16-ramon", "SAU:typhoon", "QAT:rafale", "ARE:f16", "USA:cvw-roosevelt-f18"];
      const targets = [BANDAR_ABBAS, TEHRAN, { lat: 32.6, lon: 51.7 }, { lat: 29.6, lon: 52.5 }, { lat: 34.3, lon: 47.1 }];
      let n = 0;
      for (let i = 0; n < 40 && i < 400; i++) {
        const r = orderFlight(w, { unit: flyers[i % flyers.length]!, count: 2, task: i % 3 ? "strike" : "patrol", target: targets[i % targets.length]!, loiterH: 1 }, sides);
        if (r.ok) { w = r.value; n++; }
      }
      const launchers = ["IRN:srbm-south", "IRN:mrbm-west", "IRN:mrbm-north", "IRN:drones", "YEM:ballistic"];
      for (let i = 0; n < 50 && i < 100; i++) {
        const unit = launchers[i % launchers.length]!;
        const weapon = { "IRN:srbm-south": "zolfaghar", "IRN:mrbm-west": "ghadr", "IRN:mrbm-north": "emad", "IRN:drones": "shahed-136", "YEM:ballistic": "burkan-3" }[unit]!;
        const r = orderLaunch(w, { unit, weapon, count: 2, target: { lat: 26.27, lon: 50.15 } }, sides);
        if (r.ok) { w = r.value; n++; }
      }
      const start = performance.now();
      const samples: string[] = [];
      for (let t = 0; t < 24 * 3600; t += 60) {
        w = step(w, 60);
        if (t % 3600 === 0) for (const m of activeMissions(w)) { const s = missionAt(m, w.timeS); samples.push(`${m.id}:${s.position.lat.toFixed(6)},${s.position.lon.toFixed(6)}`); }
        else for (const m of activeMissions(w)) missionAt(m, w.timeS);
      }
      return { n: Object.keys(w.missions).length, ms: performance.now() - start, samples };
    };
    const a = run(), b = run();
    expect(a.n).toBeGreaterThanOrEqual(50);
    expect(a.samples).toEqual(b.samples);
    // A day at one-minute steps: 1,440 steps with ~50 missions each. Must leave room for drawing.
    expect(a.ms / 1440).toBeLessThan(5);
  });
});
