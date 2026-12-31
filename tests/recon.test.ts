import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, cloudChance, countryAt, sideOf } from "../src/data";
import {
  RECON_RULES, airPicture, createGame, enemyTargets, isCloudy, isDaylight, knownDanger, knownEnemyBases, launch, missionAt,
  nextPasses, orderFlight, planFlight, requestPhoto, step, stillThere, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = (seed = 1) => createGame(seed, FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const SHIRAZ = { lat: 29.6, lon: 52.5 };
const SHIRAZ_AIR = { lat: 29.539, lon: 52.59 };
const H = 3600;

const groupsNear = (w: World, p: { lat: number; lon: number }, km: number) =>
  Object.values(w.intel.A.contacts).filter((c) => c.kind === "group" && distanceM(c, p) < km * 1000);

describe("what each side knows at the start", () => {
  it("knows where enemy bases built before the war are, but not what is in them, and nothing about hidden groups", () => {
    const w = game();
    const known = knownEnemyBases(w, "A", sides);
    expect(known.some((k) => k.baseId === "IRN:shiraz")).toBe(true);
    expect(known.every((k) => k.contact === null)).toBe(true);
    expect(Object.keys(w.intel.A.contacts)).toHaveLength(0);
    expect(Object.keys(w.intel.B.contacts)).toHaveLength(0);
  });
});

describe("hidden launchers and air defence", () => {
  it("hide on land in their own country, within the hide radius of their base", () => {
    const w = game();
    const groups = enemyTargets(w, "A", sides, 0).filter((t) => t.kind === "group");
    expect(groups.length).toBeGreaterThan(30);
    for (const g of groups) {
      const b = w.deployment.bases[g.baseId]!;
      const r = RECON_RULES.hideRadiusKm[g.cls!];
      expect(distanceM(g.pos, b)).toBeLessThanOrEqual(r * 1000 + 1);
      const here = countryAt(g.pos.lat, g.pos.lon);
      if (g.pos.lat !== b.lat || g.pos.lon !== b.lon) expect(here?.id).toBe(b.hostMapId);
    }
  });

  it("move to a new hiding place every few hours, the same way every time", () => {
    const a = enemyTargets(game(), "A", sides, 0).find((t) => t.id === "grp:IRN:srbm-south#0")!;
    const b = enemyTargets(game(), "A", sides, RECON_RULES.relocateH.launcher * H).find((t) => t.id === a.id)!;
    const again = enemyTargets(game(), "A", sides, 0).find((t) => t.id === a.id)!;
    expect(distanceM(a.pos, b.pos)).toBeGreaterThan(100);
    expect(again.pos).toEqual(a.pos);
  });
});

describe("weather and daylight", () => {
  it("is cloudy about as often as the weather data says", () => {
    let cloudy = 0, n = 0, expected = 0;
    for (let t = 0; t < 40 * 6 * H; t += 6 * H) {
      for (let lat = 25; lat < 38; lat += 1) {
        for (let lon = 44; lon < 62; lon += 1) {
          n++; expected += cloudChance(lat + 0.5);
          if (isCloudy({ seed: 7 }, lat + 0.5, lon + 0.5, t)) cloudy++;
        }
      }
    }
    expect(Math.abs(cloudy / n - expected / n)).toBeLessThan(0.04);
  });

  it("is dark at midnight and light at noon in Iran (clock is UTC+3)", () => {
    expect(isDaylight(0, 52.5)).toBe(false);
    expect(isDaylight(12 * H, 52.5)).toBe(true);
  });
});

describe("satellites", () => {
  it("optical satellites skip night passes; radar satellites do not", () => {
    const w = game();
    const optical = nextPasses(w, "USA:kh11", SHIRAZ, 8);
    expect(optical.some((p) => !p.daylight && !p.usable)).toBe(true);
    const radar = nextPasses(w, "ISR:ofek-r", SHIRAZ, 8);
    expect(radar.every((p) => p.usable)).toBe(true);
  });

  it("takes a photo of a base on a usable pass and reports what is there, or retries after cloud", () => {
    for (let seed = 1; seed <= 5; seed++) {
      let w = ok(requestPhoto(game(seed), "USA:kh11", SHIRAZ_AIR, sides));
      w = step(w, 3 * 24 * H, sides);
      const r = w.intel.A.requests[0]!;
      expect(r.state).toBe("done");
      const c = w.intel.A.contacts["base:IRN:shiraz"]!;
      expect(c.contents!.some((x) => x.equipment === "su-24mk")).toBe(true);
      expect(isDaylight(r.doneS!, SHIRAZ_AIR.lon)).toBe(true);
      expect(isCloudy({ seed }, SHIRAZ_AIR.lat, SHIRAZ_AIR.lon, r.doneS!)).toBe(false);
    }
    // Five wars of three days: near five seconds alone, more while the other tests run.
  }, 20_000);
});

describe("aircraft and drones", () => {
  it("a Global Hawk over Shiraz finds the launcher groups hiding around it", () => {
    let w = ok(orderFlight(game(), { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
    w = step(w, 6 * H, sides);
    const found = groupsNear(w, SHIRAZ, 60);
    expect(found.length).toBeGreaterThanOrEqual(5);
    expect(found.every((c) => c.level === "identified")).toBe(true);
    expect(w.intel.A.contacts["base:IRN:shiraz"]!.contents!.length).toBeGreaterThan(0);
  });

  it("a Rivet Joint over the Persian Gulf hears air defence radars from far away, roughly, and sees no launchers", () => {
    let w = ok(orderFlight(game(), { unit: "USA:rc135", count: 1, task: "recon", target: { lat: 28, lon: 50 }, loiterH: 4 }, sides));
    w = step(w, 6 * H, sides);
    // The troops at the front in Lebanon see the group opposite them without any aircraft.
    const cs = Object.values(w.intel.A.contacts).filter((c) => !c.by.startsWith("Troops of"));
    expect(cs.length).toBeGreaterThan(0);
    expect(cs.every((c) => c.cls === "air-defence" && c.level === "located" && c.errorKm === RECON_RULES.sigintErrorKm)).toBe(true);
    expect(w.missions["M1"]!.lost).toBeNull(); // stayed out of reach
  });

  it("a Reaper flying past the air defence near Bushehr is usually shot down, and the loss is explained", () => {
    let lost = 0;
    for (let seed = 1; seed <= 20; seed++) {
      let w = ok(orderFlight(game(seed), { unit: "USA:mq9", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
      const before = w.deployment.units["USA:mq9"]!.count;
      w = step(w, 20 * H, sides);
      const m = w.missions["M1"]!;
      if (!m.lost) continue;
      lost++;
      expect(m.lost.why).toMatch(/Shot down by 3rd Khordad.*Roll \d+: hit/);
      expect(missionAt(m, m.lost.s + 60).status).toBe("lost");
      expect(w.deployment.units["USA:mq9"]!.count).toBe(before - 1);
      expect(w.intel.B.log.some((l) => /shot down an enemy MQ-9A/.test(l.text))).toBe(true);
    }
    expect(lost).toBeGreaterThan(10);
    // Twenty wars of twenty hours: near five seconds alone, more while the other tests run.
  }, 20_000);

  it("a Global Hawk on a route clear of air defence comes back", () => {
    for (let seed = 1; seed <= 10; seed++) {
      let w = ok(orderFlight(game(seed), { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
      w = step(w, 12 * H, sides);
      expect(w.missions["M1"]!.lost).toBeNull();
    }
  });

  it("the planner warns about air defence the side knows of, and only that", () => {
    const plan = (w: World) => ok(planFlight(w, { unit: "USA:mq9", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides)).missions[0]!;
    const fresh = game();
    expect(knownDanger(fresh, "A", plan(fresh)).risk).toBe(0);
    let w = ok(orderFlight(fresh, { unit: "USA:rc135", count: 1, task: "recon", target: { lat: 28, lon: 50 }, loiterH: 4 }, sides));
    w = step(w, 6 * H, sides);
    const d = knownDanger(w, "A", plan(w));
    expect(d.risk).toBeGreaterThan(0.3);
    expect(d.threats).toContain("3rd Khordad");
  });
});

describe("old information", () => {
  it("the chance a group is still there falls with time, and a new look finds it gone", () => {
    let w = ok(orderFlight(game(), { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 12 }, sides));
    w = step(w, 3 * H, sides);
    const c = groupsNear(w, SHIRAZ, 60)[0]!;
    expect(stillThere(c, c.seenS)).toBe(1);
    expect(stillThere(c, c.seenS + 4 * H)).toBeCloseTo(0.5, 5);
    w = step(w, 10 * H, sides);
    expect(w.intel.A.log.some((l) => /has moved/.test(l.text))).toBe(true);
  });
});

describe("determinism", () => {
  it("one big step gives exactly the same intelligence as many small ones", () => {
    let start = ok(orderFlight(game(3), { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
    start = ok(orderFlight(start, { unit: "USA:mq9", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
    start = ok(requestPhoto(start, "ISR:ofek-r", { lat: 32.43, lon: 48.4 }, sides));
    const big = step(start, 10 * H, sides);
    let small = start;
    for (let i = 0; i < 10 * 60; i++) small = step(small, 60, sides);
    expect(small.intel).toEqual(big.intel);
    expect(small.missions).toEqual(big.missions);
  });
});

describe("air picture", () => {
  it("a flying radar sees enemy flights within its range, not beyond", () => {
    let w = ok(orderFlight(game(), { unit: "USA:e3", count: 1, task: "recon", target: { lat: 27.5, lon: 50.5 }, loiterH: 6 }, sides));
    // An Iranian flight near Bushehr (in range) and one near Hamadan (far out of range).
    const near = ok(planFlight(w, { unit: "IRN:f4-bushehr", count: 2, task: "patrol", target: { lat: 28.5, lon: 51 }, loiterH: 2 }, sides));
    w = launch(w, near);
    const far = ok(planFlight(w, { unit: "IRN:f4-hamadan", count: 2, task: "patrol", target: { lat: 35.5, lon: 48 }, loiterH: 1 }, sides));
    w = launch(w, far);
    w = step(w, 2.5 * H, sides);
    const seen = airPicture(w, "A", sides, w.timeS).map((a) => a.id);
    expect(seen).toContain(near.missions[0]!.id);
    expect(seen).not.toContain(far.missions[0]!.id);
  });
});

describe("the step 6 goal: find a target near Shiraz three ways", () => {
  it("satellite, spy plane and drone each find something near Shiraz", () => {
    const sat = step(ok(requestPhoto(game(), "USA:kh11", SHIRAZ_AIR, sides)), 2 * 24 * H, sides);
    expect(sat.intel.A.contacts["base:IRN:shiraz"]?.contents?.length).toBeGreaterThan(0);
    const plane = step(ok(orderFlight(game(), { unit: "USA:u2", count: 1, task: "recon", target: SHIRAZ, loiterH: 2 }, sides)), 6 * H, sides);
    expect(groupsNear(plane, SHIRAZ, 60).length).toBeGreaterThan(0);
    const drone = step(ok(orderFlight(game(), { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 2 }, sides)), 6 * H, sides);
    expect(groupsNear(drone, SHIRAZ, 60).length).toBeGreaterThan(0);
  });
});
