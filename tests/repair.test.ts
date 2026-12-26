import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  REPAIR_RULES, SORTIE_RULES, MISSION_RULES, SUPPLY_RULES, addRepair, baseState, believedState, cellsLeft, closedFor, createGame, deliveriesOn, groundTime, inPort, isTired,
  nextDelivery, orderFlight, orderPackage, orderRepair, orderUnitMove, planLaunch, repairSize, shipCells, singleAttack, sortiesIn24h, step, supplyRows, targetFromBase,
  type Mission, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");
const H = 3600;
const RUNWAY = "Runway and taxiways", TUNNELS = "Tunnels and missile stores", FUEL = "Fuel store";
const game = (seed = 1): World => createGame(seed, FORCES);
/** A base with this many ordinary hits' work on some of its parts. */
const hurt = (w: World, base: string, parts: Record<string, number>): World => {
  let r = w.repairs?.[base];
  for (const [p, n] of Object.entries(parts)) r = addRepair(r, p, n, w.timeS, false);
  return { ...w, repairs: { ...w.repairs, [base]: r! } };
};
const UDEID = "USA:al-udeid";
const eagles = (w: World) => Object.values(w.deployment.units).find((u) => u.base === UDEID && u.equipment === "f-15e")!;

describe("repairs", () => {
  it("one hit on the runway slows a base down, several close it until all but one hit's work is done", () => {
    const one = hurt(game(), UDEID, { [RUNWAY]: 1 });
    expect(baseState(one, UDEID)).toMatchObject({ closedUntilS: null, slowStart: true, slowTurn: false, doneS: 4 * H });
    const three = hurt(game(), UDEID, { [RUNWAY]: 3 });
    expect(baseState(three, UDEID)).toMatchObject({ closedUntilS: 8 * H, doneS: 12 * H });
    // Never more than four hits' work.
    expect(baseState(hurt(game(), UDEID, { [RUNWAY]: 40 }), UDEID).doneS).toBe(REPAIR_RULES.maxHits * 4 * H);
    expect(closedFor(three, UDEID, "aircraft")).toBe(8 * H);
    expect(closedFor(three, UDEID, "launcher")).toBeNull(); // a runway stops aircraft only
    expect(closedFor(three, UDEID, "aircraft", 8 * H)).toBeNull();
    expect(baseState(three, UDEID, 12 * H)).toMatchObject({ parts: [], doneS: null, slowStart: false });
  });

  it("small warheads give less work than large ones", () => {
    expect(repairSize("shahed-136")).toBeLessThan(0.4);
    expect(repairSize("gbu-31")).toBeGreaterThan(0.9);
    expect(repairSize("gbu-31")).toBeLessThanOrEqual(REPAIR_RULES.maxPerHit);
  });

  it("no aircraft take off from a closed base, and the reason says until when", () => {
    const w = hurt(game(), UDEID, { [RUNWAY]: 3 });
    const u = eagles(w);
    const o = { unit: u.id, count: 2, task: "patrol" as const, target: { lat: 27, lon: 51 }, loiterH: 1 };
    expect(why(orderFlight(w, o, sides))).toMatch(/closed until about Day 1, 08:00.*runway is damaged/);
    expect(why(orderUnitMove(w, u.id, "USA:prince-sultan", sides, 2))).toMatch(/closed until/);
    expect(why(orderFlight({ ...w, timeS: 9 * H, deployment: { ...w.deployment, timeS: 9 * H } }, o, sides))).toBe("");
  });

  it("blocked tunnels keep a missile base's launchers from firing", () => {
    const o = { unit: "IRN:mrbm-west", weapon: "ghadr", count: 4, target: { lat: 31.2, lon: 35 } };
    const w = game();
    expect(planLaunch(w, o, sides).ok).toBe(true);
    const base = w.deployment.units[o.unit]!.base;
    expect(why(planLaunch(hurt(w, base, { [TUNNELS]: 3 }), o, sides))).toMatch(/tunnels are blocked/);
  });

  it("the base repaired first is ready in half the time, and changing one's mind loses nothing", () => {
    const w = hurt(hurt(game(), UDEID, { [RUNWAY]: 4 }), "USA:prince-sultan", { [RUNWAY]: 4 });
    const first = ok(orderRepair(w, { country: "USA", base: UDEID }));
    expect(baseState(first, UDEID)).toMatchObject({ closedUntilS: 6 * H, doneS: 8 * H, first: true });
    expect(baseState(first, "USA:prince-sultan").doneS).toBe(16 * H);
    const back = ok(orderRepair(first, { country: "USA", base: null }));
    expect(baseState(back, UDEID)).toMatchObject({ closedUntilS: 12 * H, doneS: 16 * H, first: false });
    // One base for each country, its own, and only one with something to repair.
    const other = ok(orderRepair(first, { country: "USA", base: "USA:prince-sultan" }));
    expect(baseState(other, UDEID).doneS).toBe(16 * H);
    expect(baseState(other, "USA:prince-sultan").doneS).toBe(8 * H);
    expect(why(orderRepair(w, { country: "ISR", base: UDEID }))).toMatch(/not one of its bases/);
    expect(why(orderRepair(game(), { country: "USA", base: UDEID }))).toMatch(/nothing to repair/);
  });

  it("strikes make the damage, and the attacker works out the same from its own crews' reports", () => {
    let closed = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const w = game(seed);
      const t = targetFromBase(w, "A", "IRN:bushehr")!;
      let after = ok(orderPackage(w, "A", singleAttack(t, w.deployment.units["USA:f15e-udeid"]!, "gbu-31", 12), sides));
      const at = Math.max(...Object.values(after.missions).filter((m) => m.aim).map((m) => m.arriveS[m.targetIndex]!));
      after = step(after, at + 600, sides);
      const truth = baseState(after, "IRN:bushehr"), belief = believedState(after, "A", "IRN:bushehr");
      const hits = Object.values(after.missions).flatMap((m) => m.report?.parts ?? []).filter((p) => REPAIR_RULES.parts[p.name]);
      expect(truth.parts.map((p) => p.name).sort()).toEqual([...new Set(hits.map((p) => p.name))].sort());
      expect(belief).toEqual(truth); // Iran does not repair it first, so the guess is right
      // Iran does choose it: the attacker does not know, and expects it to take longer.
      if (truth.parts.length) {
        const faster = ok(orderRepair(after, { country: "IRN", base: "IRN:bushehr" }));
        expect(baseState(faster, "IRN:bushehr").doneS!).toBeLessThan(truth.doneS!);
        expect(believedState(faster, "A", "IRN:bushehr")).toEqual(belief);
      }
      if (truth.closedUntilS) closed++;
    }
    expect(closed).toBeGreaterThan(0);
  });

  it("a radar that was knocked out comes back after its repair time", () => {
    const w = game();
    const u = Object.values(w.deployment.units).find((x) => x.cls === "air-defence" && x.country === "IRN" && x.count > 1)!;
    const down: World = {
      ...w, outOfAction: [{ unit: u.id, count: 1, backS: 2 * H, group: null }],
      deployment: { ...w.deployment, units: { ...w.deployment.units, [u.id]: { ...u, count: u.count - 1 } } },
    };
    expect(step(down, 1.9 * H, sides).deployment.units[u.id]!.count).toBe(u.count - 1);
    const back = step(down, 2.1 * H, sides);
    expect(back.deployment.units[u.id]!.count).toBe(u.count);
    expect(back.intel.B.log.some((l) => /repaired/.test(l.text))).toBe(true);
  });
});

describe("how often aircraft fly", () => {
  const flight = (w: World, unit: string, id: string, count: number, off: number, down: number): Mission => ({
    ...Object.values(ok(orderPackage(w, "A", singleAttack(targetFromBase(w, "A", "IRN:bushehr")!, w.deployment.units["USA:f15e-udeid"]!, "gbu-31", 2), sides)).missions)[0]!,
    id, unit, count, leaveS: [off, off + 60, down], arriveS: [off, off + 60, down], freeS: down + 2 * H,
  });
  it("once a unit has flown about one sortie per aircraft in a day, every flight that lands rests longer", () => {
    const w = game();
    const u = eagles(w);
    const some: World = { ...w, missions: { M1: flight(w, u.id, "M1", Math.floor(u.count / 2), 0, 3 * H) } };
    expect(sortiesIn24h(some, u.id, 4 * H)).toBe(Math.floor(u.count / 2));
    expect(isTired(some, u.id, 4 * H)).toBe(false);
    expect(groundTime(some, u.id, 4 * H)).toEqual({ hours: MISSION_RULES.turnaroundH, why: null });
    const many: World = { ...some, missions: { ...some.missions, M2: flight(w, u.id, "M2", u.count, 1 * H, 4 * H) } };
    expect(isTired(many, u.id, 5 * H)).toBe(true);
    expect(groundTime(many, u.id, 5 * H).hours).toBe(SORTIE_RULES.restH);
    expect(isTired(many, u.id, 30 * H)).toBe(false); // a day later they are fresh
  });
  it("a damaged fuel store doubles the time between flights", () => {
    const w = hurt(game(), UDEID, { [FUEL]: 1 });
    expect(groundTime(w, eagles(w).id, 0).hours).toBe(MISSION_RULES.turnaroundH * REPAIR_RULES.slowTurnFactor);
  });
});

describe("supplies", () => {
  it("each country gets its deliveries every morning, whole missiles only, adding up to the yearly rate", () => {
    const day = (iso: string, id: string, n: number) => Array.from({ length: n }, (_, d) => deliveriesOn({}, iso, d).find((x) => x.equipment === id)?.count ?? 0).reduce((a, b) => a + b, 0);
    const kwt = FORCES.find((f) => f.id === "KWT")!.supply!.find((s) => s.equipment === "patriot-pac3")!.perDay.value;
    expect(Math.abs(day("KWT", "patriot-pac3", 100) - kwt * 100)).toBeLessThanOrEqual(1);
    const w = game();
    const before = w.stocks["IRN"]!["shahed-136"]!;
    const next = nextDelivery({}, "IRN", "shahed-136", 0)!;
    expect(next.s).toBe(SUPPLY_RULES.deliverAtH * H);
    const after = step(w, 7 * H, sides);
    expect(after.stocks["IRN"]!["shahed-136"]).toBe(before + next.count);
  });

  it("the list of stocks says how long they last at the present rate", () => {
    const w = game();
    const spent: World = { ...w, timeS: 12 * H, stocks: { ...w.stocks, KWT: { ...w.stocks["KWT"], "patriot-pac3": Math.floor(w.stocks["KWT"]!["patriot-pac3"]! / 4) } } };
    const r = supplyRows(spent, "KWT").find((x) => x.equipment === "patriot-pac3")!;
    expect(r.low).toBe(true);
    expect(r.daysLeft!).toBeLessThan(1);
    expect(supplyRows(w, "KWT").every((x) => !x.low)).toBe(true);
  });

  it("a ship carries a limited number of missiles and fills up only in a friendly port with working piers", () => {
    const w = game();
    const ship = Object.values(w.deployment.units).find((u) => u.cls === "ship" && u.country === "USA" && w.deployment.bases[u.base]!.kind === "naval" && !w.deployment.bases[u.base]!.atSea && u.count > 0 && shipCells(u) > 10)!;
    expect(ship).toBeDefined();
    const used: World = { ...w, cellsUsed: { [ship.id]: 10 } };
    expect(cellsLeft(used, ship)).toBe(shipCells(ship) - 10);
    expect(inPort(used, ship, sides)).toBe(true);
    expect(cellsLeft(step(used, 25 * H, sides), ship)).toBe(shipCells(ship));
    const broken = hurt(used, ship.base, { "Piers and ships in port": 4 });
    expect(inPort(broken, ship, sides)).toBe(false);
    expect(cellsLeft(step(broken, 20 * H, sides), ship)).toBe(shipCells(ship) - 10);
    const atSea = Object.values(w.deployment.units).find((u) => u.cls === "ship" && u.country === "USA" && w.deployment.bases[u.base]!.atSea && shipCells(u) > 10)!;
    expect(cellsLeft(step({ ...w, cellsUsed: { [atSea.id]: 10 } }, 25 * H, sides), atSea)).toBe(shipCells(atSea) - 10);
  });
});
