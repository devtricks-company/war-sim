import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  EW_RULES, createGame, defend, enemyTargets, harmsLeft, jammerOver, jammers, launch, missionAt, orderFlight, planFlight, planLaunch, step, weaponStock,
  type Mission, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const GROWLERS = "USA:cvw-bush-ea18";
/** Off Bushehr, within reach of the 3rd Khordad batteries around it. */
const OFF_BUSHEHR = { lat: 28.45, lon: 50.55 };

/** A Growler flight holding over a point; returns the world and the time it is there. */
function growlerOver(w: World, target: { lat: number; lon: number }, count = 2, loiterH = 1): { w: World; ea: Mission; t: number } {
  const w2 = ok(orderFlight(w, { unit: GROWLERS, count, task: "recon", target, loiterH }, sides));
  const ea = Object.values(w2.missions).find((m) => m.unit === GROWLERS)!;
  return { w: w2, ea, t: ea.arriveS[ea.targetIndex]! + 600 };
}

/** Tomahawks from a blockade destroyer at a point, as a salvo aimed at a hidden group. */
function tomahawks(w: World, aimId: string, pos: { lat: number; lon: number }, count = 8): { w: World; m: Mission } {
  const m0 = ok(planLaunch(w, { unit: "USA:ddg-blockade.1", weapon: "tomahawk", count, target: pos }, sides)).missions[0]!;
  const m = { ...m0, aim: { targetId: aimId, name: "test target", pos, weapon: "tomahawk", weapons: count } };
  return { w: launch(w, { missions: [m], warnings: [], why: "" }), m };
}

describe("the EA-18G Growler", () => {
  it("carries its electronic warfare kit in the catalogue", () => {
    const e = EQUIPMENT_BY_ID.get("ea-18g");
    expect(e?.kind).toBe("aircraft");
    if (e?.kind !== "aircraft") return;
    expect(e.electronicWarfare?.jamKm.value).toBeGreaterThan(0);
    expect(e.electronicWarfare?.kit.some((k) => /ALQ-218/.test(k))).toBe(true);
    expect(e.electronicWarfare?.kit.some((k) => /ALQ-227/.test(k))).toBe(true);
    expect(e.sensorRangeKm?.value).toBeGreaterThan(0);
  });

  it("listens: fixes enemy radars more closely than a Rivet Joint, and says how far they reach", () => {
    let found = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const { w } = growlerOver(game(seed), { lat: 27.2, lon: 52.5 }, 1, 2);
      const w2 = step(w, 6 * H, sides);
      const radars = Object.values(w2.intel.A.contacts).filter((c) => c.cls === "air-defence" && c.by === "EA-18G Growler");
      found += radars.length;
      for (const c of radars) expect(c.errorKm).toBeLessThanOrEqual(2);
      if (radars.length) expect(w2.intel.A.log.some((l) => /EA-18G Growler .* heard a .* radar .*It can fire at aircraft up to \d+ km away/.test(l.text))).toBe(true);
    }
    expect(found).toBeGreaterThan(0);
  });

  it("jams only while it is in the air, within its jamming range", () => {
    const { w, ea, t } = growlerOver(game(), { lat: 25.5, lon: 58 });
    expect(jammers(w, "A", ea.leaveS[0]! - 60)).toHaveLength(0);
    expect(jammers(w, "A", t)).toHaveLength(1);
    const here = missionAt(ea, t).position;
    expect(jammerOver(w, "A", here, t)?.mission.id).toBe(ea.id);
    expect(jammerOver(w, "A", { lat: 35, lon: 51 }, t)).toBeNull();
  });

  it("jams the enemy's air defence against your missiles: lower chance, half the channels, false targets, no fighters", () => {
    let withJam = 0, without = 0, wasted = 0, fighterLinesJammed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const base = game(seed);
      const site = enemyTargets(base, "A", sides, 0).find((x) => x.id === "grp:IRN:khordad#5")!;
      const g = growlerOver(base, OFF_BUSHEHR);
      const plain = tomahawks(base, site.id, site.pos);
      const jammed = tomahawks(g.w, site.id, site.pos);
      const r0 = defend(plain.w, plain.m, g.t, sides, new Map());
      const r1 = defend(jammed.w, jammed.m, g.t, sides, new Map());
      without += r0.through;
      withJam += r1.through;
      expect(r1.lines.some((l) => /EA-18G Growler .* jammed the air defence here/.test(l))).toBe(true);
      const w = /(\d+) interceptors? wasted on false targets/.exec(r1.lines.join(" "));
      if (w) wasted += Number(w[1]);
      fighterLinesJammed += r1.lines.filter((l) => /^\d+ × .* from /.test(l)).length;
    }
    expect(withJam).toBeGreaterThan(without);
    expect(wasted).toBeGreaterThan(0);
    expect(fighterLinesJammed).toBe(0);
  });

  it("hits back: fires HARMs at a battery that tracks your aircraft, which switches its radar off", () => {
    let fired = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const g = growlerOver(game(seed), OFF_BUSHEHR, 2);
      const carried = harmsLeft(g.w, g.ea);
      expect(carried).toBe(4);
      const u = g.w.deployment.units[GROWLERS]!;
      const depot0 = weaponStock(g.w, u, "agm-88");
      const stock0 = g.w.stocks.USA!["agm-88"]!;
      const w = step(g.w, g.t + H - g.w.timeS, sides);
      const harms = Object.values(w.missions).filter((m) => m.firedBy === g.ea.id);
      if (!harms.length) continue;
      fired++;
      const n = harms.reduce((s, m) => s + m.count, 0);
      for (const m of harms) {
        expect(m.kind).toBe("missile");
        expect(m.equipment).toBe("agm-88");
        expect(m.count).toBe(EW_RULES.harmPair);
        expect(m.role).toBe("sead");
        expect(m.result).not.toBeNull(); // they arrived and their result is in Results
        expect(w.quiet?.[m.aim!.targetId]).toBe(m.leaveS[0]! + EW_RULES.quietH * H);
      }
      expect(harmsLeft(w, w.missions[g.ea.id]!)).toBe(Math.max(0, 2 * w.missions[g.ea.id]!.count - n));
      expect(w.stocks.USA!["agm-88"]).toBe(stock0 - n);
      expect(weaponStock(w, u, "agm-88")).toBe(depot0 - n);
      expect(w.intel.A.log.some((l) => /EA-18G Growler .* fired 2 × AGM-88 HARM \/ AARGM at the .* radar near .* which was tracking your aircraft/.test(l.text))).toBe(true);
      expect(w.intel.B.log.some((l) => /switched its radar off/.test(l.text))).toBe(true);
    }
    expect(fired).toBeGreaterThan(2);
  });

  it("a battery with its radar off neither fires nor can be heard until it switches back on", () => {
    const w0 = game();
    const id = "grp:IRN:khordad#5";
    const w = { ...w0, quiet: { [id]: 2 * H } };
    const off = enemyTargets(w, "A", sides, H).find((x) => x.id === id)!;
    expect(off.emits).toBe(false);
    expect(off.sam).toBeNull();
    const on = enemyTargets(w, "A", sides, 2 * H).find((x) => x.id === id)!;
    expect(on.emits).toBe(true);
    expect(on.sam).not.toBeNull();
  });

  it("does not fire HARMs it does not have: none at a base with an empty store", () => {
    const g = growlerOver(game(3), OFF_BUSHEHR, 2);
    const u = g.w.deployment.units[GROWLERS]!;
    const empty: World = { ...g.w, depots: { ...g.w.depots, [u.base]: { ...g.w.depots[u.base], USA: { ...g.w.depots[u.base]?.USA, "agm-88": 0 } } } };
    const w = step(empty, g.t + H - empty.timeS, sides);
    expect(Object.values(w.missions).some((m) => m.firedBy === g.ea.id)).toBe(false);
  });

  it("gives the same war in one big step as in many small ones", () => {
    const g = growlerOver(game(2), OFF_BUSHEHR, 2);
    const end = g.t + 2 * H;
    const big = step(g.w, end - g.w.timeS, sides);
    let small = g.w;
    while (small.timeS < end) small = step(small, Math.min(1800, end - small.timeS), sides);
    expect(Object.keys(small.missions)).toEqual(Object.keys(big.missions));
    expect(small.quiet).toEqual(big.quiet);
    expect(small.stocks.USA!["agm-88"]).toBe(big.stocks.USA!["agm-88"]);
  });

  it("can still be planned like before", () => {
    const p = planFlight(game(), { unit: GROWLERS, count: 2, task: "recon", target: OFF_BUSHEHR, loiterH: 2 }, sides);
    expect(p.ok).toBe(true);
  });
});
