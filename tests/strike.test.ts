import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, LOADOUTS, sideOf } from "../src/data";
import {
  STRIKE_RULES, aimPointsFor, createGame, enemyTargets, neutralOver, orderFlight, orderPackage, planPackage, step, suggestPackage,
  targetFromBase, targetFromContact, type Package, type SideOf, type StrikeTarget, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const all = () => true;
const game = (seed = 1) => createGame(seed, FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const SHIRAZ = { lat: 29.6, lon: 52.5 };
const H = 3600;

/** A world where a Global Hawk has looked around Shiraz for a few hours. */
function scouted(seed = 1): World {
  const w = ok(orderFlight(game(seed), { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
  return step(w, 6 * H, sides);
}
const launcherNearShiraz = (w: World) =>
  Object.values(w.intel.A.contacts).find((c) => c.kind === "group" && c.cls === "launcher" && c.goneS === null && distanceM(c, SHIRAZ) < 60_000)!;

describe("weapon loads", () => {
  it("name real aircraft and weapons, with sources", () => {
    for (const [plane, loads] of Object.entries(LOADOUTS)) {
      expect(EQUIPMENT_BY_ID.get(plane)?.kind).toBe("aircraft");
      for (const l of loads) {
        expect(EQUIPMENT_BY_ID.get(l.weapon)?.kind).toBe("missile");
        expect(l.perAircraft.value).toBeGreaterThan(0);
        expect(l.perAircraft.source.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("the suggested package", () => {
  it("brings enough weapons for every aim point, all on target at one time", () => {
    const w = scouted();
    const targets = [targetFromContact(launcherNearShiraz(w)), targetFromBase(w, "A", "IRN:kermanshah")!];
    const pkg = suggestPackage(w, "A", sides, all, targets);
    const plan = ok(planPackage(w, "A", pkg, sides));
    targets.forEach((t, ti) => {
      const els = plan.elements.filter((e) => pkg.elements.find((x) => x.id === e.id)!.target === ti);
      expect(els.reduce((n, e) => n + e.weapons, 0)).toBeGreaterThanOrEqual(aimPointsFor(t));
    });
    for (const m of plan.missions) {
      if (!m.aim || m.aim.released) continue; // weapons that fly on from a release point arrive for the aircraft
      expect(Math.abs(m.arriveS[m.targetIndex]! - plan.tot)).toBeLessThanOrEqual(120);
    }
  });

  it("moves every arrival when the time on target is moved", () => {
    const w = scouted();
    const pkg = suggestPackage(w, "A", sides, all, [targetFromBase(w, "A", "IRN:kermanshah")!]);
    const first = ok(planPackage(w, "A", pkg, sides));
    const later = ok(planPackage(w, "A", { ...pkg, tot: first.tot + 2 * H }, sides));
    expect(later.tot).toBe(first.tot + 2 * H);
    for (const m of later.missions.filter((x) => x.aim && !x.aim.released)) {
      expect(Math.abs(m.arriveS[m.targetIndex]! - later.tot)).toBeLessThanOrEqual(120);
    }
  });
});

describe("done when: three bases and a carrier against two regions", () => {
  it("plans and launches two operations, and the weapons land with results both sides hear about", () => {
    const w = scouted();
    // Op 1: launchers near Shiraz (south Iran), straight away. Groups move every few hours, so the test
    // picks one that (in truth) is still in place when the weapons arrive.
    const pick = Object.values(w.intel.A.contacts)
      .filter((c) => c.kind === "group" && c.cls === "launcher" && c.goneS === null && distanceM(c, SHIRAZ) < 60_000)
      .map((c) => { const pkg = suggestPackage(w, "A", sides, all, [targetFromContact(c)]); return { c, pkg, plan: ok(planPackage(w, "A", pkg, sides)) }; })
      .find(({ c, plan }) => { const t = enemyTargets(w, "A", sides, plan.tot).find((x) => x.id === c.id); return !!t && distanceM(t.pos, c) < 1000; })!;
    expect(pick).toBeDefined();
    const { c: group, pkg: op1, plan: plan1 } = pick;
    let after = ok(orderPackage(w, "A", op1, sides));
    // Op 2: Kermanshah (west Iran) and Bushehr (south coast), with a carrier flight added by hand.
    const targets: StrikeTarget[] = [targetFromBase(after, "A", "IRN:kermanshah")!, targetFromBase(after, "A", "IRN:bushehr")!];
    expect(distanceM(targets[0]!.pos, targets[1]!.pos)).toBeGreaterThan(500_000);
    const sugg = suggestPackage(after, "A", sides, all, targets);
    const op2: Package = { ...sugg, elements: [...sugg.elements, { id: "E99", target: 1, role: "strike", unit: "USA:cvw-roosevelt-f18", count: 4, weapon: "gbu-31", site: null }] };
    const plan2 = ok(planPackage(after, "A", op2, sides));
    const before = after.stocks.USA!["gbu-31"]!;
    after = ok(orderPackage(after, "A", op2, sides));
    expect(after.stocks.USA!["gbu-31"]!).toBeLessThanOrEqual(before - 16);

    const flights = [...plan1.missions, ...plan2.missions].filter((m) => m.role && m.kind === "flight");
    const bases = new Set(flights.map((m) => w.deployment.units[m.unit]!.base));
    expect([...bases].filter((b) => !w.deployment.bases[b]!.atSea).length).toBeGreaterThanOrEqual(3);
    expect([...bases].some((b) => w.deployment.bases[b]!.atSea)).toBe(true);

    after = step(after, Math.max(plan1.tot, plan2.tot) - after.timeS + 600, sides);
    expect(after.losses[group.id] ?? 0).toBeGreaterThan(0);
    expect(after.intel.A.contacts[group.id]!.struck).toMatch(/destroyed/);
    expect(after.damage["IRN:kermanshah"] ?? 0).toBeGreaterThan(0);
    expect(after.damage["IRN:bushehr"] ?? 0).toBeGreaterThan(0);
    expect(after.intel.B.log.some((l) => /was struck/.test(l.text))).toBe(true);
  });

  it("warns when the time on target is so late that a launcher group has probably moved", () => {
    const w = scouted();
    const group = launcherNearShiraz(w);
    const pkg = suggestPackage(w, "A", sides, all, [targetFromContact(group)]);
    const plan = ok(planPackage(w, "A", { ...pkg, tot: w.timeS + 7 * H }, sides));
    expect(plan.warnings.some((x) => /chance it is still there/.test(x))).toBe(true);
  });
});

describe("hitting what is really there", () => {
  it("misses a group that is not where it was believed to be, and says how far off it was", () => {
    const w = scouted();
    const c = launcherNearShiraz(w);
    const wrong = { ...targetFromContact(c), pos: { lat: c.lat + 0.2, lon: c.lon } };
    const pkg = suggestPackage(w, "A", sides, all, [wrong]);
    const plan = ok(planPackage(w, "A", pkg, sides));
    let after = ok(orderPackage(w, "A", pkg, sides));
    after = step(after, plan.tot - after.timeS + 600, sides);
    expect(after.losses[c.id] ?? 0).toBe(0);
    const results = Object.values(after.missions).map((m) => m.result).filter(Boolean);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => /km from where it was believed/.test(r!))).toBe(true);
  });

  it("gives the same result in one big step as in many small ones", () => {
    const w = scouted();
    const pkg = suggestPackage(w, "A", sides, all, [targetFromContact(launcherNearShiraz(w)), targetFromBase(w, "A", "IRN:kermanshah")!]);
    const start = ok(orderPackage(w, "A", pkg, sides));
    const big = step(start, 8 * H, sides);
    let small = start;
    for (let i = 0; i < 16; i++) small = step(small, H / 2, sides);
    expect(small.losses).toEqual(big.losses);
    expect(small.damage).toEqual(big.damage);
    expect(Object.values(small.missions).map((m) => m.result)).toEqual(Object.values(big.missions).map((m) => m.result));
  });
});

describe("warnings before launch", () => {
  it("warns when a route crosses neutral airspace", () => {
    // Israel to Tabriz in north-west Iran passes over Syria (760) and Turkey (792), not in this war.
    expect(neutralOver([{ lat: 31.2, lon: 35.0 }, { lat: 38.1, lon: 46.3 }], sides)).toContain("760");
    const w = game();
    const pkg: Package = {
      targets: [targetFromBase(w, "A", "IRN:tabriz")!],
      elements: [{ id: "E1", target: 0, role: "strike", unit: "ISR:f35i", count: 4, weapon: "gbu-31", site: null }],
      tot: null,
    };
    const plan = ok(planPackage(w, "A", pkg, sides));
    expect(plan.warnings.some((x) => /neutral airspace: .*Syria/.test(x))).toBe(true);
  });

  it("warns about known air defence on the way", () => {
    let w = ok(orderFlight(game(), { unit: "USA:rc135", count: 1, task: "recon", target: { lat: 28, lon: 50 }, loiterH: 4 }, sides));
    w = step(w, 6 * H, sides);
    const sam = Object.values(w.intel.A.contacts).find((c) => c.cls === "air-defence")!;
    expect(sam).toBeDefined();
    const pkg = suggestPackage(w, "A", sides, all, [targetFromBase(w, "A", "IRN:bushehr")!]);
    const plan = ok(planPackage(w, "A", pkg, sides));
    expect(plan.warnings.some((x) => /known air defence/.test(x))).toBe(true);
    expect(pkg.elements.some((e) => e.role === "sead")).toBe(true);
  });

  it("warns that a radar-only fix will mostly miss", () => {
    let w = ok(orderFlight(game(), { unit: "USA:rc135", count: 1, task: "recon", target: { lat: 28, lon: 50 }, loiterH: 4 }, sides));
    w = step(w, 6 * H, sides);
    const sam = Object.values(w.intel.A.contacts).find((c) => c.cls === "air-defence")!;
    const plan = ok(planPackage(w, "A", suggestPackage(w, "A", sides, all, [targetFromContact(sam)]), sides));
    expect(plan.warnings.some((x) => /known only within/.test(x))).toBe(true);
    expect(STRIKE_RULES.hitKm).toBeLessThan(sam.errorKm);
  });
});
