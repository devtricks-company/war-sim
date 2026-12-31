import { describe, expect, it } from "vitest";
import { AIR_LOADS, AIR_MISSILES, AIR_MISSILE_BY_ID, EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, airLoadsFor, sideOf } from "../src/data";
import {
  ARMED_RULES, CAP_RULES, CAP_TARGETS, STRIKE_RULES, applyOrder, areaFlights, canScramble, capAreas, capLeft, capOf, createGame, depotAt, engageList, engageText, flightReach, gearChoices, gearFor, gearOf,
  launch, missionAt, orderCap, orderFlight, orderPackage, patrolsUp, planFlight, planLaunch, planPatrolStrike, replay, step, strikeLeft, strikeLoad, strikeLoads, suggestPackage, targetFromBase, targetFromPoint,
  type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { capRings } from "../src/ui/capView";
import { missionRoutes } from "../src/ui/missionView";
import { gearOrder, useUi } from "../src/ui/store";

// Jay, 31 Dec 2026: "I select the weapon for the patrol. The patrol can hit the target that I select."

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const no = (o: { ok: true } | { ok: false; reason: string }): string => { expect(o.ok).toBe(false); return o.ok ? "" : o.reason; };
const H = 3600;
const TARGET = "IRN:kermanshah";
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const missions = (w: World) => Object.values(w.missions);
const unitOf = (w: World, equipment: string, side: "A" | "B", more: (id: string) => boolean = () => true) =>
  Object.values(w.deployment.units).find((u) => u.equipment === equipment && sides(u.mapId) === side && u.count >= 4 && more(u.id))!;

describe("the list of air-to-air missiles", () => {
  it("has a source, a date and a sensible range and chance for every missile", () => {
    expect(AIR_MISSILES.length).toBeGreaterThanOrEqual(10);
    expect(new Set(AIR_MISSILES.map((m) => m.id)).size).toBe(AIR_MISSILES.length);
    for (const m of AIR_MISSILES) {
      expect(m.rangeKm.value, m.id).toBeGreaterThan(10);
      expect(m.rangeKm.value, m.id).toBeLessThanOrEqual(400);
      expect(m.rangeKm.source, m.id).toMatch(/^https:\/\//);
      expect(m.rangeKm.sourceDate, m.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      // Nobody publishes how often they hit: a game value, marked as one.
      expect(m.chance.estimate, m.id).toBe(true);
      expect(m.chance.value, m.id).toBeGreaterThan(0.1);
      expect(m.chance.value, m.id).toBeLessThanOrEqual(0.6);
    }
  });

  it("gives the same chance to every missile with the same kind of seeker, whoever makes it", () => {
    const by = new Map<string, Set<number>>();
    for (const m of AIR_MISSILES) by.set(m.seeker, new Set([...(by.get(m.seeker) ?? []), m.chance.value]));
    for (const [seeker, values] of by) expect(values.size, seeker).toBe(1);
  });

  it("names only fighters of the catalogue and missiles of the list, each once for a fighter", () => {
    for (const [aircraft, loads] of Object.entries(AIR_LOADS)) {
      expect(canScramble(EQUIPMENT_BY_ID.get(aircraft)), aircraft).toBe(true);
      expect(loads.length, aircraft).toBeGreaterThan(0);
      expect(new Set(loads.map((l) => l.weapon)).size, aircraft).toBe(loads.length);
      for (const l of loads) {
        expect(AIR_MISSILE_BY_ID.has(l.weapon), `${aircraft} ${l.weapon}`).toBe(true);
        expect(l.perAircraft.value, `${aircraft} ${l.weapon}`).toBeGreaterThanOrEqual(2);
        expect(l.perAircraft.value, `${aircraft} ${l.weapon}`).toBeLessThanOrEqual(8);
      }
    }
  });
});

describe("the missiles of a fighter", () => {
  it("are its usual ones when nobody chooses, and those chosen when it carries them", () => {
    const usual = gearFor("f-22a");
    expect(usual).toMatchObject({ id: "aim-120d", per: 6, seeker: "radar", chance: 0.4 });
    // 60% of the middle of the published range, 130 to 160 km.
    expect(usual.reachKm).toBe(Math.round(145 * CAP_RULES.rangeShare));
    expect(gearFor("f-22a", "aim-9x")).toMatchObject({ id: "aim-9x", per: 2, seeker: "infrared", chance: 0.5 });
    // One it does not carry: its usual one.
    expect(gearFor("f-22a", "pl-15").id).toBe("aim-120d");
    expect(gearChoices("f-22a").map((g) => g.id)).toEqual(["aim-120d", "aim-9x"]);
  });

  it("are the average ones of the game for a type without a list", () => {
    const type = [...EQUIPMENT_BY_ID.values()].find((e) => canScramble(e) && !airLoadsFor(e.id).length)!;
    expect(gearFor(type.id)).toMatchObject({ id: null, per: CAP_RULES.missiles, reachKm: CAP_RULES.reachKm, chance: CAP_RULES.chance });
    expect(gearChoices(type.id)).toEqual([]);
  });

  it("go along with a patrol that is ordered with them, and are counted", () => {
    const w0 = game(), u = unitOf(w0, "f-15e", "A");
    const order = { unit: u.id, count: 2, task: "patrol" as const, target: { lat: 27, lon: 51 }, loiterH: 1 };
    const usual = ok(planFlight(w0, order, sides)).missions[0]!;
    expect(usual.airWeapon).toBeUndefined();
    expect(gearOf(usual).id).toBe("aim-120c");
    const w = ok(orderFlight(w0, { ...order, airWeapon: "aim-9x", engage: ["aircraft", "drone"] }, sides));
    const m = missions(w).find((x) => x.unit === u.id)!;
    expect(m.airWeapon).toBe("aim-9x");
    expect(m.engage).toEqual(["aircraft", "drone"]);
    expect(capLeft(w, m)).toBe(2 * gearFor("f-15e", "aim-9x").per);
    // Its ring on the map is that of the missile it carries.
    const up = step(w, m.arriveS[m.targetIndex]! + 60, sides);
    expect(flightReach(up, up.missions[m.id]!, up.timeS).find((r) => r.air)?.rangeKm).toBe(gearFor("f-15e", "aim-9x").reachKm);
  });

  it("are refused with the reason when the type does not carry them, or when it is to go for nothing", () => {
    const w = game(), u = unitOf(w, "f-15e", "A");
    const order = { unit: u.id, count: 2, task: "patrol" as const, target: { lat: 27, lon: 51 }, loiterH: 1 };
    expect(no(planFlight(w, { ...order, airWeapon: "pl-15" }, sides))).toMatch(/does not carry PL-15/);
    expect(no(planFlight(w, { ...order, engage: [] }, sides))).toMatch(/at least one kind of target/);
    // All three kinds is the same as no choice.
    expect(ok(planFlight(w, { ...order, engage: [...CAP_TARGETS] }, sides)).missions[0]!.engage).toBeUndefined();
    expect(engageList(["cruise", "aircraft"])).toEqual(["aircraft", "cruise"]);
    expect(engageText(["aircraft", "drone"])).toBe("aircraft and drones");
  });
});

/** Iran keeps two fighters over Kermanshah and two over Hamadan, with these choices; two hours later they are there. */
function guarded(seed: number, more: Partial<Parameters<typeof orderCap>[2]> = {}): World {
  let w = game(seed);
  for (const [base, name] of [["IRN:hamadan", "Hamadan"], [TARGET, "Kermanshah"]]) w = ok(orderCap(w, "B", { base: base!, name: name!, fighters: 2, ...more }, sides));
  return step(w, 2 * H, sides);
}
/** Side A strikes the base at Kermanshah without escorts. */
function strike(w: World): World {
  const pkg = suggestPackage(w, "A", sides, () => true, [targetFromBase(w, "A", TARGET)!]);
  return ok(orderPackage(w, "A", { ...pkg, elements: pkg.elements.filter((e) => e.role !== "escort").map((e) => (e.role === "strike" ? { ...e, count: 4 } : e)) }, sides));
}

describe("a standing patrol with a missile and targets of your choice", () => {
  it("fires the missile that was chosen, from within its reach, and says so", () => {
    let fights = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = step(strike(guarded(seed)), 4 * H, sides);
      for (const f of capOf(w).fights) {
        const g = gearOf(w.missions[f.cap]!);
        fights++;
        expect(distanceM(f.from, f.pos)).toBeLessThanOrEqual(g.reachKm * 1000 + 1);
        expect(f.lines.some((l) => l.startsWith(`Chance against`) && l.includes(`${Math.round(g.chance * 100)}% per missile`))).toBe(true);
        if (g.id) { expect(f.weapon).toBe(g.name); expect(f.lines.some((l) => l.includes(`The patrol carried ${g.name} missiles`))).toBe(true); }
      }
    }
    expect(fights).toBeGreaterThan(0);
  });

  it("with a heat-seeking missile comes close, and the radar signature of its target does not count", () => {
    let fights = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const before = guarded(seed, { weapon: "r-73" });
      // Fighters that carry it were sent first.
      const up = capAreas(before, "B").flatMap((a) => areaFlights(before, a.id));
      expect(up.some((m) => m.airWeapon === "r-73")).toBe(true);
      const w = step(strike(before), 4 * H, sides);
      for (const f of capOf(w).fights) {
        if (gearOf(w.missions[f.cap]!).id !== "r-73") continue;
        fights++;
        expect(distanceM(f.from, f.pos)).toBeLessThanOrEqual(gearFor("mig-29", "r-73").reachKm * 1000 + 1);
        expect(f.lines.some((l) => /^Chance against .*: 50% per missile \(it homes on heat/.test(l))).toBe(true);
      }
    }
    expect(fights).toBeGreaterThan(0);
  });

  it("told to leave aircraft alone does not go for an attack", () => {
    let met = 0, left = 0;
    for (let seed = 1; seed <= 3; seed++) {
      met += capOf(step(strike(guarded(seed)), 4 * H, sides)).fights.length;
      const w = step(strike(guarded(seed, { engage: ["drone", "cruise"] })), 4 * H, sides);
      left += capOf(w).fights.length + missions(w).filter((m) => m.cap?.chase).length;
      expect(capAreas(w, "B").every((a) => a.engage?.join() === "drone,cruise")).toBe(true);
    }
    expect(met).toBeGreaterThan(0);
    expect(left).toBe(0);
  });

  it("told to leave drones alone does not fire at them", () => {
    const shots = (more: Partial<Parameters<typeof orderCap>[2]>) => {
      let n = 0;
      for (let seed = 1; seed <= 4; seed++) {
        let w = ok(orderCap(game(seed), "A", { base: "KWT:ali-al-salem", name: "Ali Al Salem", fighters: 4, ...more }, sides));
        w = step(w, 2 * H, sides);
        const drones = Object.values(w.deployment.units).find((u) => u.country === "IRN" && u.equipment === "shahed-136")!;
        const at = w.deployment.bases["KWT:ali-al-salem"]!;
        const m = ok(planLaunch(w, { unit: drones.id, weapon: "shahed-136", count: 20, target: { lat: at.lat, lon: at.lon } }, sides)).missions[0]!;
        w = launch(w, { missions: [{ ...m, aim: { targetId: `base:${at.id}`, name: at.name, pos: { lat: at.lat, lon: at.lon }, weapon: "shahed-136", weapons: 20 } }], warnings: [], why: "" });
        w = step(w, 12 * H, sides);
        // Fighters already in the air are counted under "fighter:unit@flight".
        n += missions(w).flatMap((x) => x.intercepts?.groups ?? []).filter((g) => g.key.includes("@")).length;
      }
      return n;
    };
    expect(shots({})).toBeGreaterThan(0);
    expect(shots({ engage: ["aircraft", "cruise"] })).toBe(0);
  });

  it("changes its missile and its targets when ordered again, and refuses what makes no sense", () => {
    let w = ok(orderCap(game(), "B", { base: TARGET, name: "Kermanshah", fighters: 2 }, sides));
    const again = orderCap(w, "B", { base: TARGET, name: "Kermanshah", fighters: 2, weapon: "r-73", engage: ["aircraft"] }, sides);
    w = ok(again);
    expect(again.ok && again.why).toMatch(/From the next flight on, the patrol over Kermanshah takes R-73 \/ R-74 missiles .* and goes for aircraft\./);
    expect(capAreas(w, "B")[0]).toMatchObject({ fighters: 2, weapon: "r-73", engage: ["aircraft"] });
    // Back to the usual: nothing is stored.
    w = ok(orderCap(w, "B", { base: TARGET, name: "Kermanshah", fighters: 2 }, sides));
    expect(capAreas(w, "B")[0]!.weapon).toBeUndefined();
    expect(capAreas(w, "B")[0]!.engage).toBeUndefined();
    expect(no(orderCap(w, "B", { base: TARGET, name: "Kermanshah", fighters: 2 }, sides))).toMatch(/already a patrol/);
    expect(no(orderCap(w, "B", { base: "IRN:hamadan", name: "Hamadan", fighters: 2, weapon: "no-such" }, sides))).toMatch(/no air-to-air missile/);
    expect(no(orderCap(w, "B", { base: "IRN:hamadan", name: "Hamadan", fighters: 2, engage: [] }, sides))).toMatch(/at least one kind of target/);
    // A squadron takes only what its own type carries.
    const typhoons = Object.values(w.deployment.units).find((u) => u.equipment === "typhoon" && u.country === "QAT")!;
    const squad = (weapon: string) => orderCap(w, "A", { at: { lat: 27, lon: 51 }, name: "a point", fighters: Math.min(CAP_RULES.squadron, typhoons.count), squadron: { unit: typhoons.id, radiusKm: 200 }, weapon }, sides);
    expect(no(squad("pl-15"))).toMatch(/Eurofighter Typhoon does not carry the PL-15/);
    const sent = ok(squad("meteor"));
    expect(areaFlights(sent, capAreas(sent, "A")[0]!.id).every((m) => m.airWeapon === "meteor")).toBe(true);
  });
});

describe("a patrol that also carries a bomb or a missile", () => {
  const far = { lat: 26, lon: 51 };
  /** F-15Es on patrol with JASSM-ER, in the air over their point. */
  function armed(seed = 1, target = far, strike = "jassm-er"): { w: World; id: string; unit: string } {
    const w0 = game(seed);
    const u = unitOf(w0, "f-15e", "A", (id) => depotAt(w0, w0.deployment.units[id]!.base, w0.deployment.units[id]!.country, strike) >= 8);
    const w1 = ok(orderFlight(w0, { unit: u.id, count: 2, task: "patrol", target, loiterH: 3, strike }, sides));
    const m = missions(w1).find((x) => x.unit === u.id && x.kind === "flight")!;
    return { w: step(w1, m.arriveS[m.targetIndex]! + 600 - w1.timeS, sides), id: m.id, unit: u.id };
  }
  const stock = (w: World, unit: string, weapon = "jassm-er") => { const u = w.deployment.units[unit]!; return depotAt(w, u.base, u.country, weapon); };

  it("takes one of the strike weapons of its type along, and the store of its base keeps them until they are let go", () => {
    expect(strikeLoads("f-15e").map((l) => l.weapon)).toContain("jassm-er");
    // Decoys are no weapon for a patrol.
    expect(strikeLoads("f-16").map((l) => l.weapon)).not.toContain("mald");
    const { w, id, unit } = armed();
    const m = w.missions[id]!;
    expect(m.strike).toBe("jassm-er");
    expect(strikeLoad(m)).toMatchObject({ weapon: "jassm-er", per: 2 });
    expect(strikeLeft(w, m)).toBe(4);
    expect(stock(w, unit)).toBe(stock(game(), unit));
    // Its ring on the map shows how far the weapon flies.
    expect(flightReach(w, m, w.timeS).some((r) => r.equipment === "jassm-er")).toBe(true);
    const u = w.deployment.units[unit]!;
    expect(no(planFlight(game(), { unit: u.id, count: 2, task: "patrol", target: far, strike: "kd-88" }, sides))).toMatch(/does not carry/);
  });

  it("near enough to the target you pick, lets its weapons go at once and stays on patrol", () => {
    const { w, id, unit } = armed(1, { lat: 29.5, lon: 48.5 });
    const target = targetFromBase(w, "A", TARGET)!;
    const m = w.missions[id]!;
    expect(distanceM(missionAt(m, w.timeS).position, target.pos) / 1000).toBeLessThan(strikeLoad(m)!.releaseKm);
    const plan = ok(planPatrolStrike(w, { mission: id, target, weapons: 2 }, sides));
    expect(plan).toMatchObject({ missions: [], weapons: 2, fireS: w.timeS });
    const after = ok(applyOrder(w, { t: w.timeS, kind: "patrolStrike", o: { mission: id, target, weapons: 2 } }, sides));
    const shot = missions(after).find((x) => x.firedBy === id)!;
    expect(shot).toMatchObject({ kind: "missile", equipment: "jassm-er", count: 2, aim: { targetId: target.id, weapons: 2 } });
    expect(shot.arriveS[1]).toBe(plan.hitS);
    expect(stock(after, unit)).toBe(stock(w, unit) - 2);
    expect(strikeLeft(after, after.missions[id]!)).toBe(2);
    // It stays where it is.
    expect(after.missions[id]!.waypoints).toEqual(m.waypoints);
    expect(after.missions[id]!.attack).toBeUndefined();
    // The missiles arrive and are rolled like those of any strike.
    const end = step(after, shot.arriveS[1]! - after.timeS + 300, sides);
    expect(end.missions[shot.id]!.result).toBeTruthy();
    expect(end.intel.A.log.some((l) => l.text.includes(`(${id}) on patrol let go 2 × ${EQUIPMENT_BY_ID.get("jassm-er")!.name}`))).toBe(true);
  });

  it("too far away, flies to where they reach, lets them go there, and comes back to its place", () => {
    const { w, id } = armed();
    const target = targetFromBase(w, "A", TARGET)!;
    const m = w.missions[id]!, place = m.waypoints[m.targetIndex]!, load = strikeLoad(m)!;
    expect(distanceM(missionAt(m, w.timeS).position, target.pos) / 1000).toBeGreaterThan(load.releaseKm);
    const plan = ok(planPatrolStrike(w, { mission: id, target }, sides));
    expect(plan.weapons).toBe(4);
    expect(plan.fireS).toBeGreaterThan(w.timeS);
    const sent = ok(applyOrder(w, { t: w.timeS, kind: "patrolStrike", o: { mission: id, target } }, sides));
    const on = sent.missions[id]!;
    expect(on.attack).toMatchObject({ targetId: target.id, weapons: 4, back: { at: place } });
    // The place it fires from is within reach of the target.
    expect(distanceM(on.attack!.from, target.pos) / 1000).toBeLessThanOrEqual(load.releaseKm);
    expect(distanceM(on.attack!.from, target.pos) / 1000).toBeGreaterThan(load.releaseKm * ARMED_RULES.closeShare - 2);
    // On its way to attack, it is not sent after enemy aircraft.
    expect(patrolsUp(sent, "A", sent.timeS).some((c) => c.m.id === id)).toBe(false);
    expect(patrolsUp(w, "A", w.timeS).some((c) => c.m.id === id)).toBe(true);
    const fired = step(sent, plan.fireS - sent.timeS + 300, sides);
    const shot = missions(fired).find((x) => x.firedBy === id)!;
    expect(shot).toMatchObject({ equipment: "jassm-er", count: 4 });
    expect(shot.leaveS[0]).toBeGreaterThanOrEqual(plan.fireS);
    expect(shot.leaveS[0]).toBeLessThanOrEqual(plan.fireS + 300);
    const back = fired.missions[id]!;
    expect(back.attack).toBeUndefined();
    expect(strikeLeft(fired, back)).toBe(0);
    // Back to its place, or home when the fuel does not allow that.
    const there = back.waypoints[back.targetIndex]!;
    expect(distanceM(there, place) < 1000 || missionAt(back, fired.timeS).status === "returning").toBe(true);
    expect(missionAt(back, fired.timeS + 24 * H).status).toBe("landed");
    const end = step(fired, shot.arriveS[1]! - fired.timeS + 300, sides);
    expect(end.missions[shot.id]!.result).toBeTruthy();
  });

  it("drops bombs from close by, and they count as bombs: rolled once for working, when they land", () => {
    let dropped = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const { w, id } = armed(seed, { lat: 30, lon: 48.3 }, "gbu-31");
      const target = targetFromBase(w, "A", TARGET)!;
      const load = strikeLoad(w.missions[id]!)!;
      expect(load.releaseKm).toBeLessThan(STRIKE_RULES.standoffKm);
      const plan = ok(planPatrolStrike(w, { mission: id, target, weapons: 4 }, sides));
      const sent = ok(applyOrder(w, { t: w.timeS, kind: "patrolStrike", o: { mission: id, target, weapons: 4 } }, sides));
      const fired = step(sent, plan.fireS - sent.timeS + 300, sides);
      const shot = missions(fired).find((x) => x.firedBy === id);
      // Shot down on its way in: no bombs.
      if (!shot) { expect(fired.missions[id]!.lost).toBeTruthy(); continue; }
      dropped++;
      expect(shot.bomb).toBe(true);
      expect(distanceM(shot.waypoints[0]!, target.pos) / 1000).toBeLessThanOrEqual(load.releaseKm + 1);
      const end = step(fired, shot.arriveS[1]! - fired.timeS + 300, sides).missions[shot.id]!;
      expect(end.result).toMatch(/of guided bombs work/);
      // No second roll on the way, as a missile has.
      expect(end.intercepts?.failed ?? []).toEqual([]);
      expect((end.defence ?? []).some((l) => /failed in flight/.test(l))).toBe(false);
    }
    expect(dropped).toBeGreaterThan(0);
    // A missile that flies far by itself is no bomb.
    const far2 = armed(1, { lat: 29.5, lon: 48.5 });
    const after = ok(applyOrder(far2.w, { t: far2.w.timeS, kind: "patrolStrike", o: { mission: far2.id, target: targetFromBase(far2.w, "A", TARGET)! } }, sides));
    expect(missions(after).find((x) => x.firedBy === far2.id)!.bomb).toBeUndefined();
  });

  it("is refused with the reason: before the war, with nothing to drop, on its way home, at the wrong kind of target", () => {
    const { w, id } = armed();
    const target = targetFromBase(w, "A", TARGET)!;
    expect(no(planPatrolStrike({ ...w, beganS: null }, { mission: id, target }, sides))).toMatch(/The war has not begun/);
    const plain = ok(orderFlight(game(), { unit: w.missions[id]!.unit, count: 2, task: "patrol", target: far, loiterH: 1 }, sides));
    const other = missions(plain).find((x) => x.kind === "flight")!;
    expect(no(planPatrolStrike(plain, { mission: other.id, target }, sides))).toMatch(/has not taken off|carries no bombs/);
    expect(no(planPatrolStrike(step(plain, 2 * H, sides), { mission: other.id, target }, sides))).toMatch(/carries no bombs or missiles/);
    const home = step(w, w.missions[id]!.leaveS[w.missions[id]!.targetIndex]! - w.timeS + 600, sides);
    expect(no(planPatrolStrike(home, { mission: id, target }, sides))).toMatch(/on its way home|landed/);
    // Missiles made for radars are not for a point on the ground.
    const f16 = Object.values(w.deployment.units).find((u) => u.equipment === "f-16cj" && sides(u.mapId) === "A" && depotAt(w, u.base, u.country, "agm-88") >= 2);
    if (f16) {
      const w1 = ok(orderFlight(game(), { unit: f16.id, count: 2, task: "patrol", target: far, loiterH: 2, strike: "agm-88" }, sides));
      const m = missions(w1).find((x) => x.unit === f16.id && x.kind === "flight")!;
      const up = step(w1, m.arriveS[m.targetIndex]! + 300, sides);
      expect(no(planPatrolStrike(up, { mission: m.id, target: targetFromPoint({ lat: 30, lon: 50 }) }, sides))).toMatch(/not made for this kind of target/);
    }
  });

  it("played again from its orders is the same war, and the world stays plain data", () => {
    const w0 = game();
    const u = unitOf(w0, "f-15e", "A", (id) => depotAt(w0, w0.deployment.units[id]!.base, w0.deployment.units[id]!.country, "jassm-er") >= 8);
    const first: Order = { t: 0, kind: "flight", o: { unit: u.id, count: 2, task: "patrol", target: far, loiterH: 3, strike: "jassm-er", airWeapon: "aim-9x", engage: ["aircraft"] } };
    let w = ok(applyOrder(w0, first, sides));
    const m = missions(w).find((x) => x.unit === u.id && x.kind === "flight")!;
    const at = Math.ceil((m.arriveS[m.targetIndex]! + 600) / 300) * 300;
    w = step(w, at, sides);
    const second: Order = { t: at, kind: "patrolStrike", o: { mission: m.id, target: targetFromBase(w, "A", TARGET)! } };
    w = step(ok(applyOrder(w, second, sides)), 4 * H, sides);
    expect(missions(w).some((x) => x.firedBy === m.id)).toBe(true);
    expect(JSON.stringify(replay(w0, [first, second], at + 4 * H, sides))).toBe(JSON.stringify(w));
    expect(JSON.parse(JSON.stringify(w))).toEqual(w);
  });
});

describe("on the screen", () => {
  const s = () => useUi.getState();

  it("a patrol you plan takes the missile, the targets and the strike weapon you choose", () => {
    s().startWar("gulf-1"); s().beginWar();
    s().startDraft("USA:f15e-salti", "flight");
    s().editDraft({ task: "patrol", count: 2, loiterH: 3 });
    s().editDraftTarget({ lat: 29.5, lon: 48.5 });
    s().editDraft({ airWeapon: "aim-9x", engage: ["aircraft", "drone"], carry: "jassm-er" });
    expect(ok(s().draft!.plan!).missions[0]).toMatchObject({ airWeapon: "aim-9x", engage: ["aircraft", "drone"], strike: "jassm-er" });
    s().launchDraft();
    const m = Object.values(s().world.missions).find((x) => x.unit === "USA:f15e-salti" && x.kind === "flight")!;
    expect(m).toMatchObject({ airWeapon: "aim-9x", engage: ["aircraft", "drone"], strike: "jassm-er" });
    // The order is kept, so that the war can be played again from its orders.
    expect(s().war!.orders.at(-1)).toMatchObject({ kind: "flight", o: { airWeapon: "aim-9x", engage: ["aircraft", "drone"], strike: "jassm-er" } });

    // Not yet in the air: no attack.
    s().startAttack(m.id);
    expect(s().draft).toBeNull();
    s().advanceTime(Math.ceil((m.arriveS[m.targetIndex]! + 600) / 300) * 300);

    // In the air: the button, a click on an enemy base, Attack.
    s().startAttack(m.id);
    expect(s().draft).toMatchObject({ mode: "attack", mission: m.id });
    expect(s().tool).toBe("target");
    expect(s().playing).toBe(false);
    s().selectBase("IRN:kermanshah");
    const d = s().draft!;
    expect(d.strikeTarget).toMatchObject({ id: "base:IRN:kermanshah" });
    expect(ok(d.attack!).weapons).toBe(4);
    // The path of the weapons is drawn while you decide.
    expect(missionRoutes(s()).some((r) => r.id === "draft-weapons")).toBe(true);
    s().editDraft({ weapons: 2 });
    expect(ok(s().draft!.attack!).weapons).toBe(2);
    s().launchDraft();
    expect(s().draft).toBeNull();
    expect(Object.values(s().world.missions).find((x) => x.firedBy === m.id)).toMatchObject({ equipment: "jassm-er", count: 2, aim: { targetId: "base:IRN:kermanshah" } });
    expect(s().war!.orders.at(-1)).toMatchObject({ kind: "patrolStrike", o: { mission: m.id, weapons: 2 } });
    expect(strikeLeft(s().world, s().world.missions[m.id]!)).toBe(2);
  });

  it("a standing patrol is added with the missile and the targets you chose, and both can be changed", () => {
    s().startWar("gulf-1"); s().beginWar();
    expect(s().patrolGear).toEqual({ weapon: null, engage: [...CAP_TARGETS] });
    // No choice: nothing is stored, so the order is the same as before.
    expect(gearOrder(s().patrolGear)).toEqual({});
    s().setPatrolGear({ weapon: "meteor", engage: ["aircraft", "cruise"] });
    expect(gearOrder(s().patrolGear)).toEqual({ weapon: "meteor", engage: ["aircraft", "cruise"] });
    // For a squadron of a type that does not carry it: its usual missile.
    expect(gearOrder(s().patrolGear, "f-15e")).toEqual({ engage: ["aircraft", "cruise"] });
    const base = "KWT:ali-al-salem";
    s().addCap({ base, name: "Ali Al Salem", fighters: 2, ...gearOrder(s().patrolGear) });
    const a = capAreas(s().world, "A").find((x) => x.base === base)!;
    expect(a).toMatchObject({ weapon: "meteor", engage: ["aircraft", "cruise"] });
    // Fighters that carry it were sent, with it.
    const up = areaFlights(s().world, a.id);
    expect(up.length).toBeGreaterThan(0);
    expect(up.every((m) => m.airWeapon === "meteor" && gearOf(m).id === "meteor")).toBe(true);
    s().advanceTime(Math.ceil((up[0]!.arriveS[up[0]!.targetIndex]! + 300) / 300) * 300);
    // Its ring on the map is as wide as its missiles reach.
    expect(capRings(s()).some((r) => r.radiusM === gearFor(up[0]!.equipment, "meteor").reachKm * 1000)).toBe(true);
    s().addCap({ base, name: "Ali Al Salem", fighters: 2 });
    expect(capAreas(s().world, "A").find((x) => x.base === base)!.weapon).toBeUndefined();
    s().setPatrolGear({ weapon: null, engage: [...CAP_TARGETS] });
  });
});
