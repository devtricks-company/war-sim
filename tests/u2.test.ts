import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  HIGH_RULES, NETWORK_RULES, addRepair, bestSensor, closedFor, createGame, dodgeFactor, enemyTargets, filmReadyS, fittedOn, flightReach, flightSensor, heightKm, highFlightOf, highPhase, isCloudy, isDaylight,
  knownDanger, landingOf, launch, looksLive, orderFlight, orderUnitMove, pilotRestH, pilotsOf, planFlight, redirectFor, samReachKm, sensorWarning, step,
  type Contact, type FlightOrder, type Mission, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { reachLabel } from "../src/ui/missionView";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;
const U2 = "USA:u2";
const KHORRAMABAD = { lat: 33.43, lon: 48.3 };
const GULF = { lat: 26.5, lon: 53 };
const order = (o: Partial<FlightOrder> = {}): FlightOrder => ({ unit: U2, count: 1, task: "recon", target: KHORRAMABAD, loiterH: 4, ...o });
const planned = (w: World, o: Partial<FlightOrder> = {}): Mission => ok(planFlight(w, order(o), sides)).missions[0]!;
const flown = (w: World, o: Partial<FlightOrder> = {}): { w: World; id: string } => {
  const after = ok(orderFlight(w, order(o), sides));
  return { w: after, id: Object.keys(after.missions).find((id) => !w.missions[id])! };
};
const down = (m: Mission) => m.arriveS.at(-1)!;
const at = (m: Mission) => m.arriveS[m.targetIndex]!;
/** No air defence on the enemy's side, so that only the thing tested decides. */
const noSams = (w: World): World => ({
  ...w, deployment: { ...w.deployment, units: Object.fromEntries(Object.entries(w.deployment.units).map(([id, u]) => [id, u.cls === "air-defence" && sides(u.mapId) === "B" ? { ...u, count: 0 } : u])) },
});
const sam = (id: string) => {
  const e = EQUIPMENT_BY_ID.get(id);
  if (e?.kind !== "air-defence") throw new Error(id);
  const v = e.envelopes.find((x) => x.threat === "aircraft")!;
  return { rangeKm: v.rangeKm.value, maxAltKm: e.maxAltitudeKm!.value, pk: v.pk.value, name: e.name } as Parameters<typeof samReachKm>[0];
};

describe("the U-2 at the edge of space", () => {
  it("climbs above 21 km in an hour, sees from 15 km up, and comes down again", () => {
    const m = planned(game());
    const off = m.leaveS[0]!;
    expect(heightKm(m, off - 60)).toBe(0);
    expect(heightKm(m, off + 20 * 60)).toBeCloseTo(15, 1);
    expect(heightKm(m, off + H)).toBeCloseTo(21.34, 1);
    expect(heightKm(m, at(m))).toBeCloseTo(21.34, 1);
    expect(heightKm(m, down(m) - 600)!).toBeLessThan(10);
    expect(heightKm(m, down(m))).toBe(0);
    expect(["oxygen", "takeoff", "climb", "high", "descent", "landing", "ground"]).toEqual(
      [off - 60, off + 60, off + 1500, at(m), down(m) - 900, down(m) - 60, down(m) + 60].map((t) => highPhase(m, t)!.id));
  });

  it("is out of reach of air defence that cannot shoot that high, and only of that", () => {
    for (const id of ["tor-m1", "hawk"]) expect(samReachKm(sam(id), 21.3), id).toBe(0);
    for (const id of ["s-300pmu2", "bavar-373", "khordad-3"]) {
      expect(samReachKm(sam(id), 21.3), id).toBeGreaterThan(50);
      expect(samReachKm(sam(id), 21.3), id).toBeLessThan(sam(id).rangeKm);
    }
    // Other aircraft: as before.
    expect(samReachKm(sam("tor-m1"), null)).toBe(sam("tor-m1").rangeKm);
  });

  it("cannot dodge up there: a known S-300 is more dangerous to it than to an aircraft with the same signature, a known Tor not at all", () => {
    expect(dodgeFactor(21.3)).toBe(HIGH_RULES.noDodge);
    expect(dodgeFactor(5)).toBe(1);
    expect(dodgeFactor(null)).toBe(1);
    const w = game();
    const m = planned(w);
    const seen = (id: string, equipment: string): World => ({
      ...w, intel: { ...w.intel, A: { ...w.intel.A, contacts: { [id]: contact(id, KHORRAMABAD, { equipment, cls: "air-defence" }) } } },
    });
    expect(knownDanger(seen("x", "tor-m1"), "A", m).risk).toBe(0);
    // The same flight by an ordinary aircraft with the same radar signature, which can dodge.
    const other = [...EQUIPMENT_BY_ID.values()].find((e) => e.kind === "aircraft" && e.signature === "conventional" && !e.highFlight && !e.electronicWarfare && !e.wildWeasel)!;
    const s300 = seen("x", "s-300pmu2");
    expect(knownDanger(s300, "A", { ...m, equipment: other.id }).risk).toBeGreaterThan(0.3);
    expect(knownDanger(s300, "A", m).risk).toBeGreaterThan(knownDanger(s300, "A", { ...m, equipment: other.id }).risk);
  });

  it("breathes oxygen for an hour before take-off", () => {
    const w = game();
    const u2 = planned(w), p8 = ok(planFlight(w, order({ unit: Object.values(w.deployment.units).find((u) => u.equipment === "rq-4b" && u.count > 0)!.id }), sides)).missions[0]!;
    expect(u2.leaveS[0]!).toBeGreaterThanOrEqual(highFlightOf("u-2s")!.oxygenMin.value * 60);
    expect(u2.leaveS[0]!).toBeGreaterThan(p8.leaveS[0]!);
  });
});

function contact(id: string, p: { lat: number; lon: number }, more: Partial<Contact> = {}): Contact {
  return { id, kind: "group", country: "IRN", name: id, equipment: "shahab-3", count: 6, lat: p.lat, lon: p.lon, errorKm: 0.2, firstS: 0, seenS: 0, by: "RQ-4B Global Hawk", byCountry: "USA",
    level: "identified", contents: null, goneS: null, cls: "launcher", struck: null, destroyedS: null, ...more };
}

describe("its one pilot", () => {
  it("flies at most 12 hours, and the refusal says so", () => {
    const r = planFlight(game(), order({ loiterH: 11 }), sides);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/one pilot, who flies at most 12 h/);
  });

  it("rests longer after a longer flight, as the Air Force manual says", () => {
    const hi = highFlightOf("u-2s")!;
    expect([2, 2.5, 6.5, 6.6, 8.9, 9, 12].map((h) => pilotRestH(hi, h))).toEqual([13, 36, 36, 48, 48, 72, 72]);
  });

  it("a unit runs out of rested pilots, and has them back after their rest", () => {
    let w = noSams(game());
    const all = pilotsOf(w, U2)!;
    expect(all.ready).toBe(all.all);
    expect(all.all).toBe(w.deployment.units[U2]!.count * 3);
    const { w: first, id } = flown(w, { target: GULF, loiterH: 8 });
    expect(pilotsOf(first, U2)!.ready).toBe(all.all - 1);
    const back = down(first.missions[id]!) + 48 * H;
    expect(pilotsOf(first, U2, back - 60)!.ready).toBe(all.all - 1);
    expect(pilotsOf(first, U2, back + 72 * H)!.ready).toBe(all.all);
    // Flown day and night, the aircraft are free but nobody can fly them.
    let refused = "";
    for (let h = 0; h < 96 && !refused; h++) {
      for (;;) {
        const r = orderFlight(w, order({ target: GULF, loiterH: 9 }), sides);
        if (!r.ok) { if (/pilots/.test(r.reason)) refused = r.reason; break; }
        w = r.value;
      }
      w = step(w, H, sides);
    }
    expect(refused).toMatch(/None of the \d+ U-2S Dragon Lady pilots are rested.*The next one can fly at/);
  });
});

describe("its sensors: one is fitted for each flight", () => {
  it("radar, camera and film reach 180, 120 and 59 km; without a choice it takes the radar", () => {
    const w = game();
    expect(fittedOn(planned(w))?.id).toBe("radar");
    expect((["radar", "camera", "film"] as const).map((sensor) => flightSensor(planned(w, { sensor }))!.rangeKm)).toEqual([180, 120, 59]);
    expect(looksLive(planned(w, { sensor: "camera" }))).toBe(true);
    expect(looksLive(planned(w, { sensor: "film" }))).toBe(false);
  });

  it("the plan warns of cloud and night, and the game picks the camera only when the sky stays clear", () => {
    let clear = 0, cloudy = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = game(seed);
      const m = planned(w, { sensor: "camera" });
      const p = m.waypoints[m.targetIndex]!;
      let cloud = false;
      for (let t = at(m); t < m.leaveS[m.targetIndex]!; t += H / 2) cloud ||= isCloudy(w.seed, p.lat, p.lon, t);
      expect(sensorWarning(w, m) !== null, `seed ${seed}`).toBe(cloud);
      expect(bestSensor(w, m), `seed ${seed}`).toBe(cloud ? "radar" : "camera");
      if (cloud) { cloudy++; expect(sensorWarning(w, m)).toMatch(/cloud over the point/); } else clear++;
    }
    expect(clear).toBeGreaterThan(0);
    expect(cloudy).toBeGreaterThan(0);
    // The game starts at midnight: a film flight now photographs a dark country.
    const w = game();
    const night = planned(w, { sensor: "film", loiterH: 0.5 });
    if (!isDaylight(at(night), KHORRAMABAD.lon)) expect(sensorWarning(w, night)).toMatch(/It will see nothing there; take the radar/);
  });

  it("radar sees through cloud where the camera sees nothing", () => {
    let checked = 0;
    for (let seed = 1; seed <= 20 && checked < 3; seed++) {
      const w = noSams(game(seed));
      if (!/whole time/.test(sensorWarning(w, planned(w, { sensor: "camera", loiterH: 2 })) ?? "")) continue;
      const base = "IRN:khorramabad";
      const target = w.deployment.bases[base] ?? KHORRAMABAD;
      const seenWith = (sensor: "radar" | "camera") => {
        const f = flown(w, { sensor, loiterH: 2, target });
        const after = step(f.w, at(f.w.missions[f.id]!) + 2 * H, sides);
        return Object.values(after.intel.A.contacts).filter((c) => distanceM(c, target) < 40_000 && isCloudy(w.seed, c.lat, c.lon, c.seenS) && /U-2S.*\((radar|camera)\)/.test(c.by)).length;
      };
      expect(seenWith("camera"), `seed ${seed}`).toBe(0);
      expect(seenWith("radar"), `seed ${seed}`).toBeGreaterThan(0);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  /** A film flight by day over Khorramabad, and the world when it has landed. */
  function filmFlight(seed: number) {
    let w = step(noSams(game(seed)), 6 * H, sides);
    const f = flown(w, { sensor: "film", loiterH: 4 });
    const m = f.w.missions[f.id]!;
    w = step(f.w, down(m) + 60 - f.w.timeS, sides);
    return { w, id: f.id };
  }

  it("film shows nothing until 12 hours after landing, and then what was there when it was photographed", () => {
    let found = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const { w, id } = filmFlight(seed);
      const m = w.missions[id]!;
      const mine = (x: World) => Object.values(x.intel.A.contacts).filter((c) => /film/.test(c.by));
      expect(mine(w)).toHaveLength(0);
      expect(w.intel.A.log.some((l) => /film/.test(l.text) && /developed/.test(l.text))).toBe(false);
      const ready = filmReadyS(m)!;
      expect(ready - down(m)).toBe(12 * H);
      const after = step(w, ready - w.timeS + 600, sides);
      expect(after.intel.A.log.some((l) => /The film of U-2S Dragon Lady .* is developed/.test(l.text)), `seed ${seed}`).toBe(true);
      expect(after.missions[id]!.film).toBeUndefined();
      expect(after.missions[id]!.filmDone).toBeGreaterThanOrEqual(ready);
      for (const c of mine(after)) {
        expect(c.seenS).toBeGreaterThanOrEqual(m.leaveS[0]!);
        expect(c.seenS).toBeLessThanOrEqual(down(m));
      }
      found += mine(after).length;
    }
    expect(found).toBeGreaterThan(0);
  });

  it("film that is shot down with its aircraft is never developed", () => {
    const { w, id } = filmFlight(1);
    const m = w.missions[id]!;
    const lost = { ...m, lost: { s: at(m) + H, why: "Shot down." } };
    expect(filmReadyS(lost as Mission)).toBeNull();
    const after = step({ ...w, missions: { ...w.missions, [id]: lost as Mission } }, 14 * H, sides);
    expect(after.intel.A.log.some((l) => /film/.test(l.text) && /developed/.test(l.text))).toBe(false);
  });

  it("its receivers hear radars far outside its camera's reach, on every flight", () => {
    let far = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const f = flown(game(seed), { target: { lat: 28.2, lon: 49.9 }, sensor: "film", loiterH: 4 });
      const w = step(f.w, 8 * H, sides);
      far += w.intel.A.log.filter((l) => l.text.includes(`(${f.id}) heard a`)).length;
    }
    expect(far).toBeGreaterThan(0);
  });
});

describe("its rings on the map", () => {
  it("one for the sensor on board and one for its receivers", () => {
    const f = flown(game(), { sensor: "camera" });
    const m = f.w.missions[f.id]!;
    expect(flightReach(f.w, m, at(m) + 60).map(reachLabel)).toEqual(["Listening 280 km", "Camera 120 km"]);
  });
});

describe("its data link", () => {
  /** An F-15E strike on a launcher group that moved `km` km north; with or without a U-2 overhead. */
  function moved(km: number, o: { relay: boolean; equipment?: string; cut?: boolean }) {
    const w0 = noSams(game());
    const u2 = planned(w0, { target: { lat: 31.6, lon: 48.3 }, loiterH: 6 });
    const aim = KHORRAMABAD;
    const t = at(u2) + 2 * H;
    const strike = { ...u2, id: "S1", task: "strike", equipment: o.equipment ?? "f-15e", country: "USA", orderedS: 0, aim: { targetId: "g", name: "launchers", pos: aim, weapon: "gbu-31", weapons: 4 } } as Mission;
    let w = o.relay ? launch(w0, { missions: [u2], warnings: [], why: "" }) : w0;
    if (o.cut) {
      let r = w.repairs?.["USA:caoc"];
      for (let i = 0; i < 6; i++) r = addRepair(r, "Command buildings", 1, t - H, false);
      w = { ...w, repairs: { ...w.repairs, "USA:caoc": r! } };
    }
    const c = contact("g", { lat: aim.lat + km / 111.2, lon: aim.lon }, { seenS: t - 1800, byCountry: o.cut ? "ISR" : "USA" });
    return redirectFor({ ...w, timeS: t }, strike, c, t);
  }

  it("sends strike aircraft to a target that moved up to 80 km, instead of 40, over the link each type has", () => {
    expect(moved(30, { relay: false })?.how).toBe("to the aircraft over Link 16");
    expect(moved(60, { relay: false })).toBeNull();
    expect(moved(60, { relay: true })?.how).toMatch(/to the F-15E.* over Link 16, relayed by the U-2S Dragon Lady/);
    expect(moved(60, { relay: true, equipment: "f-35a" })?.how).toMatch(/over MADL/);
    expect(moved(60, { relay: true, equipment: "f-22a" })?.how).toMatch(/over IFDL/);
    expect(moved(HIGH_RULES.relayRedirectKm + 5, { relay: true })).toBeNull();
    expect(HIGH_RULES.relayRedirectKm).toBeGreaterThan(NETWORK_RULES.redirectKm);
  });

  it("keeps partners sharing when the command post is hit", () => {
    expect(moved(30, { relay: false, cut: true })).toBeNull();
    expect(moved(30, { relay: true, cut: true })?.how).toMatch(/relayed by the U-2S/);
  });
});

describe("take-off and landing", () => {
  it("bases with a U-2 ground team are on the map, and the unit starts at one", () => {
    const w = game();
    const hi = highFlightOf("u-2s")!;
    expect(hi.groundTeamAt).toContain(w.deployment.units[U2]!.base);
    expect(hi.groundTeamAt.filter((id) => w.deployment.bases[id]).length).toBeGreaterThan(1);
  });

  it("at another base it waits until its crew, chase car and fuel have followed", () => {
    const w = game();
    const to = Object.values(w.deployment.bases).find((b) => b.kind === "air" && !highFlightOf("u-2s")!.groundTeamAt.includes(b.id) && orderUnitMove(w, U2, b.id, sides).ok)!;
    const r = orderUnitMove(w, U2, to.id, sides);
    expect(r.ok && r.why).toMatch(/no ground team for it/);
    const moved = ok(r);
    const there = moved.groundTeams![to.id]!;
    const arrived = step(moved, moved.deployment.units[U2]!.move!.arriveS - w.timeS + 300, sides);
    const u = Object.values(arrived.deployment.units).find((x) => x.equipment === "u-2s" && x.base === to.id && !x.move)!;
    const target = { lat: to.lat + 3, lon: to.lon };
    expect(ok(planFlight(arrived, order({ unit: u.id, target, loiterH: 1 }), sides)).missions[0]!.leaveS[0]!).toBeGreaterThanOrEqual(there);
  });

  it("now and then it lands hard and needs a day of repairs; a long flight and a broken runway make it likelier", () => {
    let hard = 0, n = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const w = game(seed);
      const m = planned(w, { target: GULF, loiterH: 2 });
      const l = landingOf(w, m)!;
      expect(l).toEqual(landingOf(w, m));
      expect(l.chance).toBeCloseTo(isCloudy(w.seed, m.waypoints.at(-1)!.lat, m.waypoints.at(-1)!.lon, down(m)) ? 0.06 : 0.03);
      n++;
      if (l.hard) hard++;
    }
    expect(hard).toBeGreaterThan(0);
    expect(hard / n).toBeLessThan(0.1);
    const w = game();
    const long = planned(w, { target: GULF, loiterH: 9 });
    expect(landingOf(w, long)!.chance).toBeGreaterThanOrEqual(0.06);
    expect(landingOf(w, long)!.why).toMatch(/after \d+\.\d h in the air/);
    let r = w.repairs?.[w.deployment.units[U2]!.base];
    for (let i = 0; i < 12; i++) r = addRepair(r, "Runway and taxiways", 1, down(long) - 60, false);
    const holed: World = { ...w, repairs: { ...w.repairs, [w.deployment.units[U2]!.base]: r! } };
    expect(closedFor(holed, w.deployment.units[U2]!.base, "aircraft", down(long))).not.toBeNull();
    expect(landingOf(holed, long)!.why).toMatch(/on a damaged runway/);
    // An ordinary aircraft has no such landings.
    expect(landingOf(w, { ...long, equipment: "rq-4b" })).toBeNull();
  });

  it("a hard landing keeps the aircraft on the ground and is told to its side only", () => {
    for (let seed = 1; seed <= 120; seed++) {
      const w = noSams(game(seed));
      const f = flown(w, { target: GULF, loiterH: 1 });
      const m = f.w.missions[f.id]!;
      if (!landingOf(f.w, m)!.hard) continue;
      const after = step(f.w, down(m) + 600, sides);
      expect(after.missions[f.id]!.landing?.hard).toBe(true);
      expect(after.missions[f.id]!.freeS - down(m)).toBeGreaterThanOrEqual(HIGH_RULES.hardLandingH * H);
      expect(after.intel.A.log.some((l) => /landing/i.test(l.text) && /U-2S/.test(l.text))).toBe(true);
      expect(after.intel.B.log.some((l) => /U-2S/.test(l.text) && /landing/i.test(l.text))).toBe(false);
      return;
    }
    throw new Error("no hard landing in 120 wars");
  });
});

describe("the same orders give the same war", () => {
  it("also with a sensor chosen", () => {
    const run = (sensor: "radar" | "film") => {
      const f = flown(game(5), { sensor, loiterH: 6 });
      return JSON.stringify(step(f.w, 30 * H, sides).intel.A);
    };
    expect(run("film")).toBe(run("film"));
    expect(run("film")).not.toBe(run("radar"));
  });

  it("enemy targets do not depend on what the U-2 carries", () => {
    const a = flown(game(2), { sensor: "radar" }).w, b = flown(game(2), { sensor: "camera" }).w;
    expect(enemyTargets(a, "A", sides, 5 * H).map((x) => x.pos)).toEqual(enemyTargets(b, "A", sides, 5 * H).map((x) => x.pos));
  });
});
