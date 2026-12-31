import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, countryAt, sideOf } from "../src/data";
import {
  ISR_RULES, MISSION_RULES, SEA_RULES, createGame, dodgeOf, enemyTargets, flightReach, heightKm, highEnough, isDaylight, isLow, knownDanger, laserOn, launch, opponentTick, orderFlight,
  orderRetarget, orderShipSail, orderUnitMove, orderWatch, overSea, planFlight, planHome, redirectFor, replay, samReachKm, seaPatrolOf, seaPhase, seaSpots, seenShipsName, sensorOf, shipHorizonKm, shipReachKm, step, suggestSeaWatch,
  watchFlights, watchLimitH, watchesOf, type FlightOrder, type Mission, type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM, intermediate } from "../src/sim/detmath";
import { baseMarkers } from "../src/ui/deployView";
import { reachLabel } from "../src/ui/missionView";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");
const H = 3600;
const until = (w: World, t: number): World => step(w, t - w.timeS, sides);
const TRITON = "USA:triton";
const FRIGATE = "IRN:moudge";
/** Over the Gulf of Oman, out of reach of what stands on the coast. */
const OMAN_SEA = { lat: 24.3, lon: 59.5 };
/** Where the frigate goes: about 140 km from there. */
const OUT_AT_SEA = { lat: 24.8, lon: 58.2 };
const KHORRAMABAD = { lat: 33.43, lon: 48.3 };
const order = (o: Partial<FlightOrder> = {}): FlightOrder => ({ unit: TRITON, count: 1, task: "recon", target: OMAN_SEA, loiterH: 8, ...o });
const planned = (w: World, o: Partial<FlightOrder> = {}): Mission => ok(planFlight(w, order(o), sides)).missions[0]!;
const flown = (w: World, o: Partial<FlightOrder> = {}): { w: World; id: string } => {
  const after = ok(orderFlight(w, order(o), sides));
  return { w: after, id: Object.keys(after.missions).find((id) => !w.missions[id])! };
};
const at = (m: Mission) => m.arriveS[m.targetIndex]!;
const off = (m: Mission) => m.leaveS[m.targetIndex]!;
/** No air defence on the enemy's side, so that only the thing tested decides. */
const noSams = (w: World): World => ({
  ...w, deployment: { ...w.deployment, units: Object.fromEntries(Object.entries(w.deployment.units).map(([id, u]) => [id, u.cls === "air-defence" && sides(u.mapId) === "B" ? { ...u, count: 0 } : u])) },
});
/** Iran's frigate out at sea, on its own. */
const sailed = (seed = 1, to = OUT_AT_SEA): World => {
  const w = noSams(game(seed));
  const u = w.deployment.units[FRIGATE] ?? Object.values(w.deployment.units).find((x) => x.equipment === "moudge")!;
  const withShip = { ...w, deployment: { ...w.deployment, units: { ...w.deployment.units, [u.id]: { ...u, count: Math.max(1, u.count) } } } };
  return quietSea(ok(orderShipSail(withShip, u.id, to, sides)));
};
/** The ships and submarines of the coalition hold their fire and stay out of it, so that only the Triton decides what is known. */
const quietSea = (w: World): World => {
  const units = Object.fromEntries(Object.entries(w.deployment.units).filter(([, u]) => sides(u.mapId) !== "A" || !(u.cls === "ship" && w.deployment.bases[u.base]?.atSea)));
  return { ...w, deployment: { ...w.deployment, units } };
};
const shipContact = (w: World) => Object.values(w.intel.A.contacts).find((c) => c.kind === "base" && w.deployment.bases[c.id.slice(5)]?.atSea);
const sam = (id: string) => {
  const e = EQUIPMENT_BY_ID.get(id);
  if (e?.kind !== "air-defence") throw new Error(id);
  const v = e.envelopes.find((x) => x.threat === "aircraft")!;
  return { rangeKm: v.rangeKm.value, maxAltKm: e.maxAltitudeKm!.value, pk: v.pk.value, name: e.name } as Parameters<typeof samReachKm>[0];
};

describe("the MQ-4C Triton", () => {
  it("has the published figures, no weapons, and its sensors in the catalogue", () => {
    const e = EQUIPMENT_BY_ID.get("mq-4c");
    if (e?.kind !== "drone") throw new Error("not a drone");
    const sp = e.seaPatrol!;
    expect(e.role).toBe("isr");
    expect(e.warheadKg).toBeUndefined();
    expect([sp.size.wingspanM.value, sp.size.lengthM.value, sp.size.tallM.value, sp.size.emptyKg.value, sp.size.takeoffKg.value]).toEqual([39.9, 14.5, 4.7, 6781, 14628]);
    expect(e.rangeKm.range).toEqual([13705, 15186]);
    expect(e.enduranceH?.range).toEqual([24, 30]);
    expect(sensorOf(e)?.kind).toBe("imaging");
    expect(e.listening!.rangeKm.value).toBeGreaterThan(200);
    // What it searches in a day, a band as wide as its radar reaches: the 4 million square nautical miles of its maker.
    const nmi2 = (2 * sp.radar.shipKm.value * e.cruiseSpeedKmh.value * 24) / 3.43;
    expect(nmi2 / 1e6).toBeGreaterThan(3.6);
    expect(nmi2 / 1e6).toBeLessThan(4.2);
  });

  it("works at 16 km, out of reach of Tor but not of long-ranged air defence", () => {
    const w = game();
    const m = planned(w);
    expect(heightKm(m, m.leaveS[0]! - 60)).toBe(0);
    expect(heightKm(m, at(m))).toBeCloseTo(16, 0);
    expect(heightKm(m, m.arriveS.at(-1)!)).toBe(0);
    expect(samReachKm(sam("tor-m1"), 16)).toBe(0);
    expect(samReachKm(sam("tor-m1"), 3)).toBeGreaterThan(0);
    for (const id of ["hawk"]) expect(samReachKm(sam(id), 16), id).toBeLessThan(sam(id).rangeKm);
    for (const id of ["s-300pmu2", "bavar-373", "khordad-3"]) expect(samReachKm(sam(id), 16), id).toBeGreaterThan(50);
    // It works on the way up too, and is not as helpless there as the U-2 near its stall.
    expect(highEnough(m, m.leaveS[0]! + 600)).toBe(true);
    expect(dodgeOf(m, 16)).toBe(1);
  });

  it("flies round enemy countries on its way when it can", () => {
    const w = game();
    const m = planned(w);
    expect(m.labels).toEqual([expect.any(String), "Turning point", "Watch point", "Turning point", expect.any(String)]);
    expect(m.why).toMatch(/round enemy countries/);
    const enemyLand = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) =>
      Array.from({ length: 200 }, (_, i) => intermediate(a, b, i / 200)).filter((p) => sides(countryAt(p.lat, p.lon)?.id ?? "") === "B").length;
    expect(enemyLand(m.waypoints[0]!, OMAN_SEA)).toBeGreaterThan(0); // straight there it would cross some
    expect(enemyLand(m.waypoints[0]!, m.waypoints[1]!) + enemyLand(m.waypoints[1]!, m.waypoints[2]!)).toBe(0);
    // Not longer than it has to be, and straight where nothing is in the way.
    expect(distanceM(m.waypoints[0]!, m.waypoints[1]!) + distanceM(m.waypoints[1]!, OMAN_SEA)).toBeLessThan(1.15 * distanceM(m.waypoints[0]!, OMAN_SEA));
    expect(planned(w, { target: { lat: 34, lon: 25 } }).labels).toHaveLength(3);
  });

  it("stays over a point for up to 24 hours, and says when the fuel does not allow it", () => {
    const w = game();
    expect(watchLimitH("mq-4c")).toBe(24);
    expect(watchLimitH("rq-4b")).toBe(MISSION_RULES.maxLoiterH);
    const m = planned(w, { target: { lat: 36.5, lon: 17 }, loiterH: 40 });
    expect((off(m) - at(m)) / H).toBe(24);
    expect(why(planFlight(w, order({ loiterH: 24 }), sides))).toMatch(/can stay up about 27 h; this needs 40 h/);
    // Low down it burns more: less fuel left at home.
    const left = (low: boolean) => planned(w, { loiterH: 6, low }).fuel!.at(-1)!;
    expect(left(true)).toBeLessThan(left(false) - 0.05);
  });

  it("finds ships at sea at night and through cloud, tracks them, and tells what they are when near", () => {
    let found = 0, named = 0;
    for (const seed of [1, 2, 3, 4]) {
      const x = flown(until(sailed(seed), 8 * H), { loiterH: 9 }); // there in the evening
      const m = x.w.missions[x.id]!;
      let w = until(x.w, at(m) + 7 * H);
      const c = shipContact(w)!;
      expect(c, `war ${seed}`).toBeDefined();
      found++;
      if (c.level === "identified") { named++; expect(c.contents!.some((u) => u.equipment === "moudge")).toBe(true); }
      // Still tracked an hour later, close to where the ship really is.
      // It is dark there, and in some of these wars cloudy: the radar does not care.
      const later = at(m) + 8 * H;
      expect(isDaylight(later, OUT_AT_SEA.lon)).toBe(false);
      w = until(w, later);
      const now = shipContact(w)!;
      const real = enemyTargets(w, "A", sides, later).find((t) => t.id === now.id)!;
      expect(later - now.seenS).toBeLessThanOrEqual(600);
      expect(distanceM(now, real.pos) / 1000).toBeLessThan(5);
      expect(now.by).toBe("MQ-4C Triton");
    }
    expect(found).toBe(4);
    expect(named).toBe(4);
  });

  it("knows ships far away only as ships without an AIS signal, and the screen does not tell more", () => {
    // It has sailed far out into the ocean before a Triton comes within 400 km: beyond its radar picture and its receivers.
    const x = flown(until(sailed(1, { lat: 19, lon: 63.5 }), 40 * H), { target: { lat: 21.8, lon: 61.3 }, loiterH: 6 });
    const w = until(x.w, at(x.w.missions[x.id]!) + 3 * H);
    const c = shipContact(w)!;
    expect(c.by).toBe("MQ-4C Triton");
    expect(c.level).toBe("suspected");
    expect(c.name).toBe("Ships without an AIS signal");
    const base = w.deployment.bases[c.id.slice(5)]!;
    expect(seenShipsName(base.name, c)).toBe("Ships without an AIS signal");
    const marker = baseMarkers(w.deployment, { ...GULF_EXAMPLE, control: { mode: "A" } }, null, w.intel.A.contacts).find((b) => b.id === base.id)!;
    expect(marker.name).toMatch(/^Ships without an AIS signal/);
    expect(w.intel.A.log.map((l) => l.text).join("\n")).toMatch(/found ships at sea on its radar, \d\d\d km away\. They send no AIS signal/);
  });

  it("without a Triton, nobody sees such ships far from the coast", () => {
    const w = until(sailed(1, { lat: 19, lon: 63.5 }), 49 * H);
    // The coast watch saw it leave, and lost it long ago.
    expect(shipContact(w)?.by ?? "Coast watch").toBe("Coast watch");
    expect(w.timeS - (shipContact(w)?.seenS ?? 0)).toBeGreaterThan(20 * H);
  });

  it("sees less far over the sea when it goes down, because the horizon is nearer", () => {
    expect(shipHorizonKm(16)).toBeGreaterThan(500);
    expect(shipHorizonKm(3)).toBeLessThan(260);
    const m = planned(game(), { loiterH: 6, low: true });
    const mid = at(m) + 3 * H;
    expect(isLow(m, mid)).toBe(true);
    expect(isLow(m, at(m) - 60)).toBe(false);
    expect(heightKm(m, mid)).toBe(3);
    expect(heightKm(m, at(m) - 2 * H)).toBeCloseTo(16, 0);
    expect(heightKm(m, at(m) - 600)!).toBeGreaterThan(3);
    expect(heightKm(m, off(m) + 2 * H)).toBeCloseTo(16, 0);
    expect(shipReachKm(m, mid)).toBeCloseTo(shipHorizonKm(3), 6);
    expect(shipReachKm(m, at(m) - 2 * H)).toBe(500);
    expect(seaPhase(m, mid)).toMatch(/Low over its point/);
    expect(seaPhase(m, at(m) - 600)).toMatch(/Going down for a close look/);
    expect(seaPhase(m, off(m) + 600)).toBe("Climbing.");
    const labels = (t: number) => flightReach(launch(game(), { missions: [m], warnings: [], why: "" }), m, t).map(reachLabel);
    expect(labels(mid)).toEqual(expect.arrayContaining(["Land 100 km", "Listening 300 km", "Camera 30 km"]));
    expect(labels(at(m) - 2 * H)).toEqual(expect.arrayContaining(["Ships 500 km"]));
    expect(labels(at(m) - 2 * H).some((l) => l.startsWith("Camera"))).toBe(false);
  });

  it("finds more hidden groups from low down, and dummies do not fool it there", () => {
    const over = (seed: number, low: boolean) => {
      const x = flown(noSams(game(seed)), { target: KHORRAMABAD, loiterH: 4, low });
      const w = until(x.w, at(x.w.missions[x.id]!) + 900);
      return Object.values(w.intel.A.contacts).filter((c) => c.kind === "group" && c.cls === "launcher" && c.level === "identified" && distanceM(c, KHORRAMABAD) < 30_000 && c.by.startsWith("MQ-4C")).length;
    };
    const total = (low: boolean) => [1, 2, 3, 4, 5, 6].reduce((n, s) => n + over(s, low), 0);
    expect(total(true)).toBeGreaterThan(total(false));
    expect(SEA_RULES.lowDummy).toBeGreaterThan(0.9);
  });

  it("runs a much higher risk low down, near air defence that cannot reach it high up", () => {
    const w0 = game();
    const site = enemyTargets(w0, "A", sides, 0).find((t) => t.sam && t.sam.maxAltKm < 12 && t.kind === "group")!;
    // Only that battery stands, and the side knows it.
    const units = Object.fromEntries(Object.entries(w0.deployment.units).map(([id, u]) => [id, u.cls === "air-defence" && sides(u.mapId) === "B" && id !== site.unitId ? { ...u, count: 0 } : u]));
    const contact = { id: site.id, kind: "group" as const, country: site.country, name: "Tor", equipment: site.equipment, count: 1, lat: site.pos.lat, lon: site.pos.lon, errorKm: 0.2, firstS: 0, seenS: 0, by: "test", level: "identified" as const, contents: null, goneS: null, cls: "air-defence" as const, struck: null, destroyedS: null };
    const w = { ...w0, deployment: { ...w0.deployment, units }, intel: { ...w0.intel, A: { ...w0.intel.A, contacts: { [site.id]: contact } } } } as World;
    const risk = (low: boolean) => knownDanger(w, "A", planned(w, { target: site.pos, loiterH: 2, low })).risk;
    expect(risk(false)).toBe(0);
    expect(risk(true)).toBeGreaterThan(0.2);
  });

  it("measures the place of a driving launcher group by laser for bombers, only from low down and near", () => {
    const w0 = noSams(game());
    const g = enemyTargets(w0, "A", sides, 0).find((t) => t.kind === "group" && t.cls === "launcher" && !t.decoy)!;
    const x = flown(w0, { target: g.pos, loiterH: 4, low: true });
    const m = x.w.missions[x.id]!;
    const t = at(m) + H;
    const contact = { id: g.id, kind: "group" as const, country: g.country, name: g.name, equipment: g.equipment, count: g.count, lat: g.pos.lat, lon: g.pos.lon, errorKm: 0.2, firstS: 0, seenS: t, by: "MQ-4C Triton", level: "identified" as const, contents: null, goneS: null, cls: "launcher" as const, struck: null, destroyedS: null };
    const w = { ...x.w, timeS: t, intel: { ...x.w.intel, A: { ...x.w.intel.A, contacts: { [g.id]: contact } } } } as World;
    expect(laserOn(w, "USA", "A", g, t)?.id).toBe(m.id);
    expect(laserOn(w, "ISR", "A", g, t)?.id).toBe(m.id); // same network
    expect(laserOn(w, "USA", "A", g, at(m) - 2 * H)).toBeNull(); // still high up
    expect(laserOn(w, "USA", "A", { ...g, pos: { lat: g.pos.lat + 0.5, lon: g.pos.lon } }, t)).toBeNull(); // too far
    const high = { ...w, missions: { ...w.missions, [m.id]: { ...m, low: [] } } };
    expect(laserOn(high, "USA", "A", g, t)).toBeNull();
  });

  it("sends missiles the new place of ships that sailed on", () => {
    const x = flown(sailed(), { loiterH: 9 });
    const t = at(x.w.missions[x.id]!) + 6 * H;
    const w = until(x.w, t);
    const c = shipContact(w)!;
    const shot = { id: "T1", kind: "missile", side: "A", country: "USA", unit: "x", equipment: "tomahawk", orderedS: t - 2 * H, aim: { targetId: c.id, pos: { lat: c.lat + 0.2, lon: c.lon }, weapon: "tomahawk", weapons: 1, name: "" } } as unknown as Mission;
    const r = redirectFor(w, shot, c, t + 60)!;
    expect(r.by).toBe("MQ-4C Triton");
    expect(r.km).toBeGreaterThan(20);
    // Not when nobody saw them since the missile was fired.
    expect(redirectFor(w, { ...shot, orderedS: t + 30 }, c, t + 60)).toBeNull();
  });

  it("can be sent down, or back up, in flight, and climbs when it is called home", () => {
    const x = flown(noSams(game()), { loiterH: 6 });
    const m = x.w.missions[x.id]!;
    let w = until(x.w, at(m) + H);
    w = ok(orderRetarget(w, { mission: x.id, target: { lat: 24.6, lon: 59.2 }, loiterH: 3, low: true }));
    const down = w.missions[x.id]!;
    expect(isLow(down, at(down) + H)).toBe(true);
    w = until(w, at(down) + H);
    const home = ok(planHome(w, x.id, "Test."))[0]!;
    // Home the way it came, not over enemy country.
    expect(home.labels.slice(-2)[0]).toBe("Turning point");
    expect(isLow(home, w.timeS + 60)).toBe(false);
    expect(heightKm(home, w.timeS + 60)!).toBeGreaterThan(3);
    expect(heightKm(home, w.timeS + 2 * H)!).toBeCloseTo(16, 0);
    // Up again at once with new orders that do not say "low".
    const up = ok(orderRetarget(w, { mission: x.id, target: { lat: 24.3, lon: 59.5 }, loiterH: 2 })).missions[x.id]!;
    expect(isLow(up, at(up) + H)).toBe(false);
    expect(why(planFlight(w, order({ unit: "USA:rq4", low: true, loiterH: 2 }), sides))).toMatch(/does not go down/);
  });

  it("keeps a standing watch at sea, one after another, and leaves land to the others", () => {
    const w0 = game();
    const idea = suggestSeaWatch(w0, "A", sides)!;
    expect(overSea(idea.at)).toBe(true);
    expect(distanceM(idea.at, w0.deployment.bases[idea.baseId]!) / 1000).toBeCloseTo(SEA_RULES.offKm, -1);
    // From a base in the Persian Gulf, where they were stationed until May 2026.
    const near = until(ok(orderUnitMove(noSams(w0), TRITON, "USA:al-dhafra", sides)), 14 * H);
    expect(near.deployment.units[TRITON]!.move).toBeFalsy();
    let w = ok(orderWatch(near, "A", { at: OMAN_SEA, name: "the sea" }, sides));
    const id = watchesOf(w, "A")[0]!.id;
    const first = watchFlights(w, id)[0]!;
    expect(first.equipment).toBe("mq-4c");
    expect((off(first) - at(first)) / H).toBeGreaterThanOrEqual(16);
    // Land: never a Triton.
    const land = ok(orderWatch(w0, "A", { at: KHORRAMABAD, name: "land" }, sides));
    expect(watchFlights(land, watchesOf(land, "A")[0]!.id)[0]!.equipment).not.toBe("mq-4c");
    w = until(w, 70 * H);
    const all = Object.values(w.missions).filter((m) => m.watch === id);
    expect(all.length).toBeGreaterThan(1);
    expect(all.every((m) => m.equipment === "mq-4c")).toBe(true);
    let gap = 0;
    for (let t = at(first); t < 70 * H; t += 300) if (!all.some((m) => at(m) <= t && t <= off(m))) gap += 300;
    expect(gap).toBeLessThanOrEqual(ISR_RULES.everyMin * 60);
    // A country without such drones cannot watch the sea.
    const none = { ...w0, deployment: { ...w0.deployment, units: Object.fromEntries(Object.entries(w0.deployment.units).filter(([, u]) => !seaPatrolOf(u.equipment))) } };
    expect(suggestSeaWatch(none, "A", sides)).toBeNull();
    const r = orderWatch(none, "A", { at: OMAN_SEA, name: "the sea" }, sides);
    expect(r.ok && watchesOf(r.value, "A")[0]!.problem).toMatch(/no drones or aircraft that patrol the sea/);
  });

  it("is flown by the computer too, over the water off the enemy's naval bases", () => {
    let w: World = { ...createGame(1, FORCES), ai: ["USA"] };
    for (let t = 0; t <= 6 * H; t += 300) w = opponentTick({ ...w, timeS: t }, t, sides);
    // A Triton or a P-8A, whichever is there soonest and stays longest.
    const flights = Object.values(w.missions).filter((m) => seaPatrolOf(m.equipment) && m.country === "USA");
    expect(flights.length).toBeGreaterThan(0);
    expect(flights.length).toBeLessThan(3);
    for (const m of flights) {
      expect(m.low).toBeUndefined();
      expect(seaSpots(w, "A", sides).some((s) => distanceM(s.at, m.waypoints[m.targetIndex]!) < 1000)).toBe(true);
    }
  });

  it("gives the same war in one step or many, and when its orders are replayed", () => {
    const orders: Order[] = [
      { t: 0, kind: "flight", o: order({ loiterH: 6, low: true }) },
      { t: 0, kind: "watch", side: "A", o: { at: OMAN_SEA, name: "the sea" } } as Order,
    ];
    const start = game(3);
    const run = (marks: number[]) => { let w = ok(orderFlight(start, order({ loiterH: 6, low: true }), sides)); w = ok(orderWatch(w, "A", { at: OMAN_SEA, name: "the sea" }, sides)); for (const t of marks) w = until(w, t); return w; };
    const a = run([20 * H]), b = run(Array.from({ length: 40 }, (_, i) => (i + 1) * 0.5 * H));
    expect(JSON.stringify(a.missions)).toBe(JSON.stringify(b.missions));
    expect(JSON.stringify(a.intel)).toBe(JSON.stringify(b.intel));
    const again = replay(start, orders, 20 * H, sides);
    expect(JSON.stringify(again.missions)).toBe(JSON.stringify(a.missions));
  });
});
