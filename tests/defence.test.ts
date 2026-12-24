import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  DEFENCE_RULES, EW_RULES, OPPONENT_RULES, createGame, defend, fireWave, jamFactor, launch, missionAt, orderFlight, orderPackage, planLaunch, step, suggestPackage,
  targetFromBase, type Mission, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const all = () => true;
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;
const game = (seed = 1, ai: ("A" | "B")[] = []): World => ({ ...createGame(seed, FORCES), ai });

/** Fires missiles from a launcher unit at a base, aimed like the computer aims them. */
function salvo(w: World, unit: string, weapon: string, count: number, baseId: string): { w: World; m: Mission } {
  const b = w.deployment.bases[baseId]!;
  const m0 = ok(planLaunch(w, { unit, weapon, count, target: { lat: b.lat, lon: b.lon } }, sides)).missions[0]!;
  const m = { ...m0, aim: { targetId: `base:${baseId}`, name: b.name, pos: { lat: b.lat, lon: b.lon }, weapon, weapons: count } };
  return { w: launch(w, { missions: [m], warnings: [], why: "" }), m };
}
const arrive = (m: Mission) => m.arriveS[m.targetIndex]!;

describe("air defence against missiles and drones", () => {
  it("shoots down part of a salvo, uses up rounds and stock, and explains every step", () => {
    const { w, m } = salvo(game(), "IRN:mrbm-west", "ghadr", 10, "ISR:nevatim");
    const before = w.stocks.ISR!["arrow-3"]!;
    const r = defend(w, m, arrive(m), sides, new Map());
    expect(r.through).toBeLessThan(10);
    expect(r.world.stocks.ISR!["arrow-3"]!).toBeLessThan(before);
    expect(r.lines[0]).toMatch(/10 × Ghadr-1 arriving at Nevatim/);
    expect(r.lines.some((l) => /Arrow 3 .*shots?, \d+ destroyed \(90% game chance to destroy each threat it fires at/.test(l))).toBe(true);
    expect(r.lines.at(-1)).toBe(`${r.through} of 10 got through.`);
  });

  it("Patriot, THAAD and all US and Israeli air defence destroy about 90% of the threats they fire at", () => {
    const rate = (unit: string, weapon: string, baseId: string, perThreat: number, systems = "THAAD|Patriot PAC-3 MSE") => {
      let shots = 0, kills = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const { w, m } = salvo(game(seed), unit, weapon, 4, baseId);
        for (const l of defend(w, m, arrive(m), sides, new Map()).lines) {
          const x = new RegExp(`^(${systems}) .*: (\\d+) shots?, (\\d+) destroyed \\(90% game chance to destroy each threat it fires at`).exec(l);
          if (x) { shots += Number(x[2]); kills += Number(x[3]); }
        }
      }
      expect(shots).toBeGreaterThan(20);
      return kills / (shots / perThreat);
    };
    const ballistic = rate("IRN:mrbm-west", "ghadr", "USA:prince-sultan", DEFENCE_RULES.shotsPerThreat.ballistic);
    expect(ballistic).toBeGreaterThan(0.8);
    expect(ballistic).toBeLessThanOrEqual(1);
    const drones = rate("IRN:drones", "shahed-136", "USA:al-udeid", DEFENCE_RULES.shotsPerThreat.drone);
    expect(drones).toBeGreaterThan(0.8);
    expect(drones).toBeLessThanOrEqual(1);
    const israel = rate("IRN:mrbm-west", "ghadr", "ISR:nevatim", DEFENCE_RULES.shotsPerThreat.ballistic, "Arrow 3|Arrow 2|David's Sling");
    expect(israel).toBeGreaterThan(0.8);
    expect(israel).toBeLessThanOrEqual(1);
    expect(DEFENCE_RULES.systemSuccess).toMatchObject({ thaad: 0.9, "patriot-pac3": 0.9, "patriot-pac2": 0.9 });
    expect(DEFENCE_RULES.countrySuccess).toMatchObject({ USA: 0.9, ISR: 0.9 });
  });

  it("lets more through when too many arrive at once", () => {
    let saturated = 0;
    const share = (n: number) => {
      let through = 0, fired = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const { w, m } = salvo(game(seed), "IRN:srbm-west", "zolfaghar", n, "KWT:ali-al-salem");
        const r = defend(w, m, arrive(m), sides, new Map());
        through += r.through;
        fired += n;
        if (r.lines.some((l) => /already engaging as many threats as they can at once/.test(l))) saturated++;
      }
      return through / fired;
    };
    const few = share(4);
    expect(saturated).toBe(0);
    // Kuwait's Patriots hit 90% of what they fire at, so the gap is smaller than with the general chances.
    expect(share(60)).toBeGreaterThan(few + 0.05);
    expect(saturated).toBeGreaterThan(0);
  });

  it("has fewer rounds ready for a second wave soon after the first", () => {
    // Bahrain has few Patriot rounds left after ten months of war.
    const first = salvo(game(), "IRN:srbm-south", "zolfaghar", 20, "BHR:isa");
    const r1 = defend(first.w, first.m, arrive(first.m), sides, new Map());
    const second = salvo(r1.world, "IRN:srbm-south", "zolfaghar", 20, "BHR:isa");
    const r2 = defend(second.w, second.m, arrive(first.m) + 600, sides, new Map());
    expect(r2.through).toBeGreaterThan(r1.through);
    expect(r2.lines.some((l) => /Out of ready rounds or stock/.test(l))).toBe(true);
  });

  it("gets through untouched where nothing covers the target", () => {
    const w = game();
    const { m } = salvo(w, "IRN:mrbm-west", "ghadr", 5, "ISR:nevatim");
    const far = { ...m, side: "A" as const, aim: { ...m.aim!, pos: { lat: 32.5, lon: 60.5 } } }; // eastern Iran, defended by nothing of side B's there
    const r = defend(w, far, arrive(m), sides, new Map());
    expect(r.lines.some((l) => /No air defence|got through/.test(l))).toBe(true);
  });

  it("halves surface-to-air fire at aircraft when your jamming aircraft is near", () => {
    const w = ok(orderFlight(game(), { unit: "USA:cvw-roosevelt-ea18", count: 2, task: "patrol", target: { lat: 25.5, lon: 58 }, loiterH: 2 }, sides));
    const ea = Object.values(w.missions)[0]!;
    const t = ea.arriveS[ea.targetIndex]! + 600;
    const pos = missionAt(ea, t).position;
    const friend = { ...ea, id: "X" } as Mission;
    expect(jamFactor(w, friend, pos, t)).toBe(EW_RULES.vsAircraft);
    expect(jamFactor(w, friend, { lat: 35, lon: 51 }, t)).toBe(1);
  });
});

describe("the computer answers strikes", () => {
  function struck(seed = 1): World {
    let w = game(seed, ["B"]);
    const pkg = suggestPackage(w, "A", sides, all, [targetFromBase(w, "A", "IRN:kermanshah")!]);
    w = ok(orderPackage(w, "A", pkg, sides));
    return step(w, 8 * H, sides);
  }

  it("fires a wave at military bases and ships after being struck, never at cities", () => {
    const w = struck();
    expect(w.waves.B.n).toBeGreaterThanOrEqual(1);
    const wave = Object.values(w.missions).filter((m) => m.side === "B" && m.op === "Wave 1");
    expect(wave.length).toBeGreaterThan(0);
    for (const m of wave) {
      expect(m.aim!.targetId).toMatch(/^base:/);
      const b = w.deployment.bases[m.aim!.targetId.slice(5)]!;
      expect(b.atSea || OPPONENT_RULES.targetKinds.includes(b.kind)).toBe(true);
    }
    const struckAt = w.intel.B.log.find((l) => / was struck/.test(l.text))!.s;
    expect(w.waves.B.lastS! - struckAt).toBeGreaterThanOrEqual(OPPONENT_RULES.answerDelayH * H);
    expect(w.intel.A.log.some((l) => /^Incoming wave 1:/.test(l.text))).toBe(true);
  });

  it("does nothing when nobody struck it, or when you play that side", () => {
    expect(step(game(1, ["B"]), 24 * H, sides).waves.B.n).toBe(0);
    let w = game(1, []);
    w = ok(orderPackage(w, "A", suggestPackage(w, "A", sides, all, [targetFromBase(w, "A", "IRN:kermanshah")!]), sides));
    expect(step(w, 12 * H, sides).waves.B.n).toBe(0);
  });

  it("every arrived salvo says what the air defence did", () => {
    const w = step(struck(), 12 * H, sides);
    const arrived = Object.values(w.missions).filter((m) => m.kind === "missile" && m.result);
    expect(arrived.length).toBeGreaterThan(0);
    for (const m of arrived) {
      expect(m.defence!.at(-1)).toMatch(/of \d+ got through\.$/);
      expect(m.result).toMatch(/Air defence: \d+ fired/);
    }
  });

  it("waits between waves", () => {
    const w = step(struck(), 24 * H, sides);
    const waves = Object.values(w.missions).filter((m) => m.side === "B" && m.op).map((m) => ({ op: m.op!, s: m.orderedS }));
    const firstOf = new Map<string, number>();
    for (const x of waves) firstOf.set(x.op, Math.min(firstOf.get(x.op) ?? Infinity, x.s));
    const times = [...firstOf.values()].sort((a, b) => a - b);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThanOrEqual(OPPONENT_RULES.waveGapH * H);
  });

  it("gives the same war in one big step as in many small ones", () => {
    let start = game(3, ["B"]);
    start = ok(orderPackage(start, "A", suggestPackage(start, "A", sides, all, [targetFromBase(start, "A", "IRN:kermanshah")!]), sides));
    const big = step(start, 20 * H, sides);
    let small = start;
    for (let i = 0; i < 40; i++) small = step(small, H / 2, sides);
    expect(small.damage).toEqual(big.damage);
    expect(small.stocks).toEqual(big.stocks);
    expect(Object.values(small.missions).map((m) => m.result)).toEqual(Object.values(big.missions).map((m) => m.result));
  });

  it("can be told to fire a wave directly", () => {
    const w = fireWave(game(1, ["B"]), "B", sides, 0);
    expect(w.waves.B.n).toBe(1);
  });
});

describe("strike flights over enemy air defence", () => {
  it("sometimes lose an aircraft on the way, and say why", () => {
    let downed = 0;
    for (let seed = 1; seed <= 10; seed++) {
      let w = game(seed);
      w = ok(orderPackage(w, "A", suggestPackage(w, "A", sides, all, [targetFromBase(w, "A", "IRN:bushehr")!]), sides));
      w = step(w, 10 * H, sides);
      for (const m of Object.values(w.missions)) for (const d of m.downed ?? []) { downed++; expect(d.why).toMatch(/Shot down by .* Roll \d+: hit/); }
      for (const m of Object.values(w.missions)) if (m.lost && m.op) { downed++; expect(m.lost.why).toMatch(/Shot down by/); }
    }
    expect(downed).toBeGreaterThan(0);
  });
});
