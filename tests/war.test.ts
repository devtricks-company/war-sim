import { describe, expect, it } from "vitest";
import { GULF_CAMPAIGN as C, FORCES, sideOf } from "../src/data";
import {
  applyOrder, createGame, replay, step, stillThere, suggestPackage, targetFromBase, targetFromContact, warStatus,
  type Order, type SideOf, type World,
} from "../src/sim";
import { decodeWar, encodeWar, startWorld } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(C.setup, id);
const H = 3600;

/** A simple player: drones over the missile bases every 6 hours, strikes on fresh finds, a missile base every 12 hours. */
function play(seed: number, hours: number, stepH = 3): { w: World; orders: Order[]; start: World } {
  const start: World = { ...createGame(seed, FORCES), ai: ["IRN", "IRQ", "LBN", "YEM"] };
  let w = start;
  const orders: Order[] = [];
  const give = (o: Order) => { const r = applyOrder(w, o, sides); if (r.ok) { w = r.value; orders.push(o); } };
  const spots = [{ lat: 29.6, lon: 52.5 }, { lat: 34.3, lon: 47.2 }, { lat: 33.5, lon: 48.4 }, { lat: 38.1, lon: 46.3 }];
  const bases = ["IRN:kermanshah", "IRN:khorramabad", "IRN:shiraz-missile", "IRN:tabriz-missile"];
  for (let h = 0; h < hours; h += stepH) {
    if (warStatus(w, C, sides, 0).outcome !== "playing") break;
    if (h % 6 === 0) spots.forEach((p) => give({ t: w.timeS, kind: "flight", o: { unit: "USA:rq4", count: 1, task: "recon", target: p, loiterH: 4 } }));
    const fresh = Object.values(w.intel.A.contacts)
      .filter((c) => c.kind === "group" && c.cls === "launcher" && c.goneS === null && c.errorKm < 1 && stillThere(c, w.timeS) > 0.85 && !c.struck).slice(0, 3);
    const tgts = fresh.map((c) => targetFromContact(c));
    if (h % 12 === 0) tgts.push(targetFromBase(w, "A", bases[(h / 12) % 4]!)!);
    if (tgts.length) give({ t: w.timeS, kind: "package", side: "A", pkg: suggestPackage(w, "A", sides, () => true, tgts) });
    w = step(w, stepH * H, sides);
  }
  return { w, orders, start };
}

describe("the war's goals", () => {
  it("start at nothing, with three days on the clock", () => {
    const st = warStatus(startWorld(C), C, sides, 0);
    expect(st.outcome).toBe("playing");
    expect(st.leftS).toBe(C.lengthH * H);
    expect(st.goals.every((g) => g.progress === 0)).toBe(true);
  });

  it("are lost when time runs out", () => {
    const w = { ...startWorld(C), timeS: C.lengthH * H };
    const st = warStatus(w, C, sides, 0);
    expect(st.outcome).toBe("defeat");
    expect(st.reason).toMatch(/Time ran out/);
  });

  it("are lost at once when a limit is broken", () => {
    const w0 = startWorld(C);
    const mine = Object.values(w0.deployment.bases).filter((b) => sides(w0.deployment.countries[b.country]!.mapId) === "A").slice(0, 7);
    const w = { ...w0, damage: Object.fromEntries(mine.map((b) => [b.id, 0.6])) };
    const st = warStatus(w, C, sides, 0);
    expect(st.outcome).toBe("defeat");
    expect(st.reason).toMatch(/Limit broken/);
  });

  it("are won at once when every goal is met", () => {
    const w0 = startWorld(C);
    const damage = { "IRN:kermanshah": 1, "IRN:khorramabad": 0.5, "IRN:shiraz-missile": 0.8 };
    const losses = { "grp:IRN:srbm-west#0": 50, "grp:IRN:srbm-west#1": 40 };
    const st = warStatus({ ...w0, damage, losses }, C, sides, 0);
    expect(st.outcome).toBe("victory");
    expect(st.score).toBeGreaterThan(80);
  });

  it("can be won by a simple player who finds and strikes launchers", () => {
    const wins = [3, 4].filter((seed) => warStatus(play(seed, C.lengthH).w, C, sides, 0).outcome === "victory");
    expect(wins.length).toBeGreaterThan(0);
  });
});

describe("replaying a war from its orders", () => {
  it("gives exactly the same war, whatever steps the clock took while it was played", () => {
    const { w, orders, start } = play(3, 24, 3);
    const again = replay(start, orders, w.timeS, sides);
    expect(again.damage).toEqual(w.damage);
    expect(again.losses).toEqual(w.losses);
    expect(again.stocks).toEqual(w.stocks);
    expect(Object.keys(again.missions)).toEqual(Object.keys(w.missions));
    expect(Object.values(again.missions).map((m) => m.result)).toEqual(Object.values(w.missions).map((m) => m.result));
  });

  it("calls back about every game hour, for the replay's time slider", () => {
    const { w, orders, start } = play(3, 6, 3);
    const times: number[] = [];
    replay(start, orders, w.timeS, sides, (x) => times.push(x.timeS));
    expect(times[0]).toBe(H);
    expect(times.at(-1)).toBe(w.timeS);
    expect(times.length).toBe(6);
  });

  it("fits in a link and comes back the same", () => {
    const { orders } = play(3, 12, 3);
    const code = encodeWar({ v: 1, e: "0.6.0", c: C.id, o: orders, end: 12 * H });
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeWar(code)).toEqual({ v: 1, e: "0.6.0", c: C.id, o: orders, end: 12 * H });
    expect(decodeWar("not a war")).toBeNull();
  });
});
