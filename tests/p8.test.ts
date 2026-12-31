import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, airAsw, countryAt, loadsFor, sideOf } from "../src/data";
import {
  HUNT_RULES, ISR_RULES, MISSION_RULES, antiShipLeft, antiShipLoad, attackOptions, bestLooker, createGame, depotAt, ferryNeed, flightReach, fuelRangeKm, heightKm, missionAt, opponentTick, orderFlight,
  orderPackage, orderRetarget, orderShipSail, orderWatch, planFlight, planPackage, replay, samReachKm, seaPatrolOf, seaPhase, sensorOf, singleAttack, step, suggestPackage, targetFromBase, watchFlights, watchLimitH,
  watchesOf, weaponChoices, weaponsFor, type FlightOrder, type Mission, type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { capabilities, keyFact } from "../src/ui/baseView";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;
const until = (w: World, t: number): World => step(w, t - w.timeS, sides);
const P8 = "USA:p8-psab";
const HOME = "USA:prince-sultan";
/** Over the Arabian Sea off Oman. */
const OFF_OMAN = { lat: 24.0, lon: 60.5 };
/** Where Iran's frigate goes: about 250 km from there. */
const OUT_AT_SEA = { lat: 24.8, lon: 58.2 };
const KHORRAMABAD = { lat: 33.43, lon: 48.3 };
const order = (o: Partial<FlightOrder> = {}): FlightOrder => ({ unit: P8, count: 1, task: "patrol", target: OFF_OMAN, loiterH: 6, ...o });
const flown = (w: World, o: Partial<FlightOrder> = {}): { w: World; id: string } => {
  const after = ok(orderFlight(w, order(o), sides));
  return { w: after, id: Object.keys(after.missions).find((id) => !w.missions[id])! };
};
const at = (m: Mission) => m.arriveS[m.targetIndex]!;
const off = (m: Mission) => m.leaveS[m.targetIndex]!;
const frigate = (w: World) => Object.values(w.deployment.units).find((u) => u.equipment === "moudge")!;
/** Iran's frigate out at sea, on its own. */
const sailed = (seed = 1, to = OUT_AT_SEA): World => { const w = game(seed); return ok(orderShipSail(w, frigate(w).id, to, sides)); };
const shots = (w: World, id: string) => Object.values(w.missions).filter((m) => m.firedBy === id).sort((a, b) => a.leaveS[0]! - b.leaveS[0]!);
const stored = (w: World) => depotAt(w, HOME, "USA", "harpoon");

describe("the P-8A Poseidon", () => {
  it("has the figures Jay gave, with its sensors and its Harpoons in the catalogue", () => {
    const e = EQUIPMENT_BY_ID.get("p-8a");
    if (e?.kind !== "aircraft") throw new Error("not an aircraft");
    const sp = e.seaPatrol!;
    expect([sp.size.lengthM.value, sp.size.wingspanM.value, sp.size.tallM.value, sp.size.emptyKg.value, sp.size.takeoffKg.value]).toEqual([39.47, 37.64, 12.83, 62730, 85820]);
    expect([e.maxSpeedKmh.value, e.cruiseSpeedKmh.value, e.combatRadiusKm.value, e.ferryRangeKm!.value, sp.heightKm.value, sp.crew!.value, sp.size.thrustKn.value]).toEqual([907, 815, 2222, 7501, 12.5, 9, 121]);
    expect(e.airRefuel).toBe(true);
    expect(sensorOf(e)).toEqual({ kind: "imaging", rangeKm: 100 });
    expect(antiShipLoad("p-8a")).toEqual({ weapon: "harpoon", per: 4, rangeKm: 124 });
    expect(loadsFor("p-8a").map((l) => l.weapon)).toEqual(["harpoon"]);
    // What it has against submarines is used since step 14 (tests/submarines.test.ts).
    for (const x of ["129 sonobuoys", "Mk 54 torpedoes"]) expect(sp.kit.find((k) => k.name === x)!.does).toMatch(/submarines/);
    expect(airAsw("p-8a")).toMatchObject({ buoys: { value: 129 }, torpedoes: { value: 5 }, torpedo: "mk-54" });
    expect(keyFact(e)).toMatch(/Sea patrol · finds ships within 463 km/);
    expect(antiShipLoad("mq-4c")).toBeNull();
    expect(antiShipLoad("f-16")).toBeNull();
  });

  it("stays four hours over a point 2,222 km away without a tanker, as published", () => {
    const e = EQUIPMENT_BY_ID.get("p-8a")!;
    expect(fuelRangeKm(e)).toBe(7501);
    // From Diego Garcia straight south over the open sea.
    const w = game(), b = w.deployment.bases["USA:diego-garcia"]!;
    const target = { lat: b.lat - 2222 / 111.2, lon: b.lon };
    const plan = (o: Partial<FlightOrder>) => ok(planFlight(w, order({ unit: "USA:p8-diego", target, ...o }), sides)).missions;
    expect(plan({ loiterH: 4 })).toHaveLength(1);
    expect(plan({ loiterH: 4 })[0]!.minFuel).toBeGreaterThan(MISSION_RULES.fuelReserve);
    // Longer, or low down, it takes fuel from a tanker.
    expect(plan({ loiterH: 7 }).some((m) => m.kind === "tanker")).toBe(true);
    expect(plan({ loiterH: 6, low: true, task: "recon" }).some((m) => m.kind === "tanker")).toBe(true);
    // One crew: ten hours over the point at most.
    expect(watchLimitH("p-8a")).toBe(10);
    const near = plan({ target: { lat: b.lat - 3, lon: b.lon }, loiterH: 30 })[0]!;
    expect((off(near) - at(near)) / H).toBe(10);
    // On its way to another base it lands to refuel and takes no tankers along.
    const jax = Object.values(w.deployment.units).find((u) => u.id === "USA:p8-jax")!;
    expect(ferryNeed(jax, 8_300_000)).toMatchObject({ rangeM: 7_501_000, stops: 1, airRefuel: false, tankers: 0 });
  });

  it("works at 12.5 km, above Tor, and goes down to 1 km for a close look", () => {
    const w = game();
    const m = ok(planFlight(w, order({ task: "recon", low: true, loiterH: 3 }), sides)).missions[0]!;
    expect(heightKm(m, at(m) + H)).toBeCloseTo(1, 5);
    expect(heightKm(m, at(m) - H)).toBeCloseTo(12.5, 5);
    const tor = EQUIPMENT_BY_ID.get("tor-m1");
    if (tor?.kind !== "air-defence") throw new Error("tor");
    const v = tor.envelopes.find((x) => x.threat === "aircraft")!;
    const sam = { rangeKm: v.rangeKm.value, maxAltKm: tor.maxAltitudeKm.value, pk: v.pk.value, name: tor.name } as Parameters<typeof samReachKm>[0];
    expect(samReachKm(sam, 12.5)).toBe(0);
    expect(samReachKm(sam, 1)).toBeGreaterThan(0);
    expect(seaPhase(m, m.leaveS[0]! - 60)).toMatch(/crew plans the flight/);
  });

  it("on armed patrol finds a warship, goes after it, tells what it is, and sinks it by itself", () => {
    let out = 0;
    for (const seed of [1, 2, 3, 4]) {
      const x = flown(sailed(seed));
      expect(antiShipLeft(x.w, x.w.missions[x.id]!)).toBe(4);
      const before = stored(x.w), total = x.w.stocks.USA!.harpoon!;
      const w = until(x.w, 20 * H);
      const m = w.missions[x.id]!, s = shots(w, x.id);
      expect(s.length, `war ${seed}`).toBeGreaterThan(0);
      expect(w.intel.A.log.some((l) => l.text.includes(`(${x.id}) is going after`))).toBe(true);
      for (const [i, shot] of s.entries()) {
        expect(shot.count).toBeLessThanOrEqual(HUNT_RULES.perShip);
        expect(distanceM(shot.waypoints[0]!, shot.waypoints[1]!) / 1000).toBeLessThanOrEqual(124);
        expect(shot.result).toBeTruthy();
        // It waits to see what the last ones hit, and never fires at a ship that is gone.
        if (i > 0) expect(shot.leaveS[0]!).toBeGreaterThan(s[i - 1]!.arriveS[1]!);
        expect(shot.result).not.toMatch(/already destroyed or gone/);
      }
      const fired = s.reduce((n, y) => n + y.count, 0);
      expect(fired).toBeLessThanOrEqual(4);
      expect(antiShipLeft(w, m)).toBe(4 - fired);
      expect([before - stored(w), total - w.stocks.USA!.harpoon!]).toEqual([fired, fired]);
      expect(m.lost).toBeNull();
      // Off the enemy's coast all the way.
      for (let t = m.leaveS[0]!; t < m.arriveS.at(-1)!; t += 300) {
        const p = missionAt(m, t).position;
        expect(sides(countryAt(p.lat, p.lon)?.id ?? "")).not.toBe("B");
      }
      expect(missionAt(m, w.timeS).status).toBe("landed");
      if (frigate(w).count === 0) out++;
    }
    expect(out).toBeGreaterThanOrEqual(3);
  });

  it("fires only at warships it is sure of: not on a search flight, not at small boats, not without missiles", () => {
    const w0 = sailed(1);
    // A search tells what the ships are and leaves them alone.
    const search = flown(w0, { task: "recon", target: { lat: 24.0, lon: 59.4 } });
    const seen = until(search.w, 12 * H);
    expect(Object.values(seen.intel.A.contacts).some((c) => c.contents?.some((u) => u.equipment === "moudge") && seen.deployment.bases[c.id.slice(5)]?.atSea)).toBe(true);
    expect(shots(seen, search.id)).toHaveLength(0);
    expect(antiShipLeft(search.w, search.w.missions[search.id]!)).toBe(0);
    // An empty store: it flies and finds, and has nothing to fire.
    const none = { ...w0, depots: { ...w0.depots, [HOME]: { ...w0.depots[HOME], USA: { ...w0.depots[HOME]!.USA, harpoon: 0 } } } };
    const empty = flown(none);
    expect(shots(until(empty.w, 12 * H), empty.id)).toHaveLength(0);
    // Marks on the radar that nobody has told apart yet are not fired at.
    const x = flown(w0);
    for (let w = x.w; w.timeS < 12 * H;) {
      const before = w;
      w = until(w, w.timeS + 300);
      const news = shots(w, x.id).filter((s) => !before.missions[s.id]);
      for (const s of news) expect(w.intel.A.contacts[s.aim!.targetId]!.level).toBe("identified");
    }
  });

  it("leaves its patrol only for ships near it, and takes new orders", () => {
    const far = flown(sailed(1), { target: { lat: 18.5, lon: 60.5 } });
    const w = until(far.w, 14 * H), m = w.missions[far.id]!;
    expect(shots(w, far.id)).toHaveLength(0);
    expect(distanceM(m.waypoints[m.targetIndex]!, { lat: 18.5, lon: 60.5 })).toBeLessThan(1000);
    // Sent to another point, it takes the order like every patrol.
    const x = flown(game(1));
    const there = until(x.w, 4 * H);
    const moved = ok(orderRetarget(there, { mission: x.id, target: { lat: 22, lon: 61 }, loiterH: 2 })).missions[x.id]!;
    expect(moved.waypoints[moved.targetIndex]).toEqual({ lat: 22, lon: 61 });
  });

  it("attacks ships that were found, with Harpoons, and nothing on land", () => {
    const found = flown(sailed(2), { task: "recon", target: { lat: 24.0, lon: 59.4 }, loiterH: 9 });
    const w = until(found.w, 11.5 * H);
    const c = Object.values(w.intel.A.contacts).find((y) => y.kind === "base" && w.deployment.bases[y.id.slice(5)]?.atSea && y.contents?.some((u) => u.equipment === "moudge"))!;
    const ship = targetFromBase(w, "A", c.id.slice(5))!;
    const port = targetFromBase(w, "A", "IRN:jask")!;
    const u = w.deployment.units[P8]!;
    expect(weaponChoices(w, u, ship)).toEqual([{ id: "harpoon", per: 4, stock: stored(w) }]);
    expect(weaponChoices(w, u, port)).toEqual([]);
    expect(attackOptions(w, "A", sides, (y) => y.id === P8, ship)[0]).toMatchObject({ weapon: "harpoon", role: "strike", per: 4 });
    expect(attackOptions(w, "A", sides, (y) => y.id === P8, port)).toEqual([]);
    const pkg = suggestPackage(w, "A", sides, (y) => y.equipment === "p-8a", [ship]);
    expect(pkg.elements.some((e) => e.weapon === "harpoon")).toBe(true);
    const plan = ok(planPackage(w, "A", singleAttack(ship, u, "harpoon", 1), sides));
    const plane = plan.missions.find((m) => m.kind === "flight")!, missile = plan.missions.find((m) => m.kind === "missile")!;
    // Let go 80% of its range away: the aircraft never comes near the ships.
    expect(distanceM(plane.waypoints[plane.targetIndex]!, ship.pos) / 1000).toBeCloseTo(99, 0);
    expect(missile).toMatchObject({ equipment: "harpoon", count: 4 });
    const after = until(ok(orderPackage(w, "A", singleAttack(ship, u, "harpoon", 1), sides)), missile.arriveS[1]! + 600);
    expect(Object.values(after.missions).find((m) => m.equipment === "harpoon" && m.kind === "missile")!.result).toMatch(/AGM-84 Harpoon/);
    expect(stored(after)).toBe(stored(w) - 4);
    // Ships of the same country do not get the version for aircraft.
    const ddg = Object.values(w.deployment.units).find((y) => y.equipment === "arleigh-burke" && y.country === "USA")!;
    expect(weaponsFor(w, ddg.id).some((x) => x.id === "harpoon")).toBe(false);
  });

  it("keeps watches at sea, but is not sent over enemy land on its own", () => {
    const w0 = game();
    const w = ok(orderWatch(w0, "A", { at: { lat: 24.3, lon: 59.5 }, name: "the sea" }, sides));
    const id = watchesOf(w, "A")[0]!.id;
    expect(watchFlights(w, id)[0]).toMatchObject({ equipment: "p-8a", task: "recon" });
    const later = until(w, 40 * H);
    const all = Object.values(later.missions).filter((m) => m.watch === id);
    expect(all.length).toBeGreaterThan(2);
    let gap = 0;
    for (let t = at(watchFlights(w, id)[0]!); t < 40 * H; t += 300) if (!all.some((m) => at(m) <= t && t <= off(m))) gap += 300;
    expect(gap).toBeLessThanOrEqual(2 * ISR_RULES.everyMin * 60);
    const land = ok(orderWatch(w0, "A", { at: KHORRAMABAD, name: "land" }, sides));
    expect(seaPatrolOf(watchFlights(land, watchesOf(land, "A")[0]!.id)[0]!.equipment)).toBeUndefined();
    const only = { ...w0, deployment: { ...w0.deployment, units: Object.fromEntries(Object.entries(w0.deployment.units).filter(([, u]) => u.equipment === "p-8a" || sides(u.mapId) !== "A")) } };
    expect(typeof bestLooker(only, "A", KHORRAMABAD, sides)).toBe("string");
    expect(typeof bestLooker(only, "A", OFF_OMAN, sides)).toBe("object");
  });

  it("flies armed patrols for the computer too", () => {
    const start: World = { ...createGame(1, FORCES), ai: ["USA"] };
    const units = Object.fromEntries(Object.entries(start.deployment.units).filter(([, u]) => u.equipment !== "mq-4c"));
    let w: World = { ...start, deployment: { ...start.deployment, units } };
    for (let t = 0; t <= 2 * H; t += 300) w = opponentTick({ ...w, timeS: t }, t, sides);
    const flights = Object.values(w.missions).filter((m) => m.equipment === "p-8a");
    expect(flights).toHaveLength(1);
    expect(flights[0]).toMatchObject({ task: "patrol", country: "USA" });
  });

  it("shows the reach of its radar and its missiles, and what its base can do", () => {
    const x = flown(game());
    const w = until(x.w, 5 * H), m = w.missions[x.id]!;
    const reach = flightReach(w, m, w.timeS);
    expect(reach.find((r) => r.kind === "weapon")).toMatchObject({ equipment: "harpoon", rangeKm: 124 });
    expect(reach.find((r) => r.fitted === "Ships")!.rangeKm).toBe(463);
    const cap = capabilities(w, [w.deployment.bases[HOME]!]);
    expect(cap.find((c) => c.id === "sink")!.text).toMatch(/AGM-84 Harpoon here, against ships at sea up to 2,346 km away/);
    expect(cap.find((c) => c.id === "sea")!.text).toMatch(/463 km around the aircraft, for up to 10 hours/);
    expect(cap.find((c) => c.id === "strike")?.by ?? "").not.toMatch(/P-8A/);
  });

  it("gives the same war in one step or many, and when its orders are replayed", () => {
    const orders: Order[] = [
      { t: 0, kind: "sailShip", unit: frigate(game()).id, to: OUT_AT_SEA },
      { t: 0, kind: "flight", o: order() },
    ];
    const first = ok(orderFlight(sailed(3), order(), sides));
    const one = until(first, 14 * H);
    let many = first;
    for (const t of [1, 3.3, 4.51, 5, 5.17, 6, 9, 14]) many = until(many, t * H);
    expect(JSON.stringify(many)).toBe(JSON.stringify(one));
    expect(Object.values(one.missions).some((m) => m.equipment === "harpoon")).toBe(true);
    expect(JSON.stringify(replay(game(3), orders, 14 * H, sides).missions)).toBe(JSON.stringify(one.missions));
  });
});
