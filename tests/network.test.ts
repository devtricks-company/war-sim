import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, networkLines, sideOf } from "../src/data";
import {
  NETWORK_RULES, createGame, defend, distanceM, enemyTargets, launch, orderPackage, planLaunch, sameNetwork, singleAttack, strikeTick,
  suggestPackage, targetFromBase, targetFromContact, warningRadar, type Contact, type Mission, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const arrive = (m: Mission) => m.arriveS[m.targetIndex]!;
const RADAR_PLANES = /^(e-3|e-2d|globaleye|g550-eitam)$/;
const noRadarPlanes = (w: World): World => ({
  ...w, deployment: { ...w.deployment, units: Object.fromEntries(Object.entries(w.deployment.units).map(([id, u]) => [id, RADAR_PLANES.test(u.equipment) ? { ...u, count: 0 } : u])) },
});

/** Missiles from a launcher unit at a base, aimed like the computer aims them. */
function salvo(w: World, unit: string, weapon: string, count: number, baseId: string): { w: World; m: Mission } {
  const b = w.deployment.bases[baseId]!;
  const m0 = ok(planLaunch(w, { unit, weapon, count, target: { lat: b.lat, lon: b.lon } }, sides)).missions[0]!;
  const m = { ...m0, aim: { targetId: `base:${baseId}`, name: b.name, pos: { lat: b.lat, lon: b.lon }, weapon, weapons: count } };
  return { w: launch(w, { missions: [m], warnings: [], why: "" }), m };
}

describe("who shares a live picture", () => {
  it("every country says which network it joins, how, and where that is published", () => {
    for (const c of FORCES) {
      expect(c.network.how.length, c.id).toBeGreaterThan(20);
      expect(c.network.source, c.id).toMatch(/^https:\/\//);
      expect(networkLines(c, FORCES).length, c.id).toBe(4);
    }
    for (const c of ["ISR", "ARE", "QAT", "BHR", "KWT", "SAU", "JOR"]) expect(sameNetwork("USA", c), c).toBe(true);
    // Oman keeps apart, and Iran's partners fight with their own sensors.
    for (const c of ["OMN", "YEM", "IRQ", "LBN"]) expect(sameNetwork(c, c === "OMN" ? "USA" : "IRN"), c).toBe(false);
    expect(sameNetwork("IRN", "USA")).toBe(false);
  });

  it("early warning reaches every country of the network, and no one outside it", () => {
    const w = createGame(1, FORCES);
    expect(warningRadar(w, "KWT")).toBe("AN/TPY-2"); // a US radar warns Kuwait's Patriots
    expect(warningRadar(w, "OMN")).toBeNull();
    expect(warningRadar(w, "IRN")).toBeNull();
  });
});

describe("air defence against low flyers", () => {
  it("batteries without a radar plane see cruise missiles only about 40 km out, and say so", () => {
    let blind = 0;
    for (let seed = 1; seed <= 6; seed++) {
      let w = createGame(seed, FORCES);
      w = ok(orderPackage(w, "A", suggestPackage(w, "A", sides, () => true, [targetFromBase(w, "A", "IRN:bushehr")!]), sides));
      const m = Object.values(w.missions).find((x) => x.aim?.weapon === "tomahawk")!;
      const r = defend(w, m, arrive(m), sides, new Map());
      for (const g of r.intercepts.groups) expect(distanceM(g.from, m.aim!.pos) / 1000).toBeLessThanOrEqual(NETWORK_RULES.lowSeenKm.ground + 0.01);
      if (r.lines.some((l) => /^Could not see them: .*no radar plane of (its|their) network watched here\.$/.test(l))) blind++;
    }
    expect(blind).toBeGreaterThan(0);
  });

  it("a radar plane of the network lets batteries far from the target fire on its track", () => {
    const far = (w: World) => {
      const { w: w1, m } = salvo(w, "IRN:cruise", "paveh", 8, "USA:prince-sultan");
      const r = defend(w1, m, arrive(m), sides, new Map());
      return { r, far: r.intercepts.groups.filter((g) => g.layer !== "fighter" && distanceM(g.from, m.aim!.pos) / 1000 > NETWORK_RULES.lowSeenKm.ground) };
    };
    const seen = far(createGame(1, FORCES));
    expect(seen.far.length).toBeGreaterThan(0);
    expect(seen.r.lines.some((l) => /fired on the .*'s track over the network\)/.test(l))).toBe(true);
    const blind = far(noRadarPlanes(createGame(1, FORCES)));
    expect(blind.far).toEqual([]);
    expect(blind.r.lines.some((l) => /^Could not see them:/.test(l))).toBe(true);
  });

  it("ballistic missiles are not low flyers: far batteries still fire at them", () => {
    const { w, m } = salvo(noRadarPlanes(createGame(1, FORCES)), "IRN:mrbm-west", "ghadr", 6, "USA:prince-sultan");
    const r = defend(w, m, arrive(m), sides, new Map());
    expect(r.lines.some((l) => /^Could not see them/.test(l))).toBe(false);
  });
});

describe("weapons sent a new place in flight", () => {
  /** Tomahawks at a launcher group that moves before they arrive; a drone of `who` saw it at its new place 15 min before. */
  function strike(seed: number, who: string) {
    const w0 = createGame(seed, FORCES);
    const ship = Object.values(w0.deployment.units).find((u) => u.country === "USA" && EQUIPMENT_BY_ID.get(u.equipment)?.kind === "ship" && u.count > 0
      && planLaunch(w0, { unit: u.id, weapon: "tomahawk", count: 1, target: { lat: 34.3, lon: 47.2 } }, sides).ok)!;
    for (const g of enemyTargets(w0, "A", sides, 0).filter((x) => x.kind === "group" && x.cls === "launcher" && !x.decoy)) {
      const c: Contact = { id: g.id, kind: "group", country: g.country, name: g.name, equipment: g.equipment, count: g.count, lat: g.pos.lat, lon: g.pos.lon, errorKm: 0.2,
        firstS: 0, seenS: 0, by: "RQ-4B Global Hawk", byCountry: "USA", level: "identified", contents: null, goneS: null, cls: "launcher", struck: null, destroyedS: null };
      let w: World = { ...w0, intel: { ...w0.intel, A: { ...w0.intel.A, contacts: { [g.id]: c } } } };
      const o = orderPackage(w, "A", singleAttack(targetFromContact(c), ship, "tomahawk", 8), sides);
      if (!o.ok) continue;
      w = o.value;
      const m = Object.values(w.missions).find((x) => x.aim?.targetId === g.id)!;
      const t = arrive(m);
      const now = enemyTargets(w, "A", sides, t).find((x) => x.id === g.id)!;
      const km = distanceM(now.pos, g.pos) / 1000;
      if (km < 2 || km > NETWORK_RULES.redirectKm || enemyTargets(w, "A", sides, t - 900).find((x) => x.id === g.id)!.pos.lat !== now.pos.lat) continue;
      const seen: Contact = { ...c, lat: now.pos.lat, lon: now.pos.lon, seenS: t - 900, by: "MQ-9A Reaper", byCountry: who };
      w = { ...w, intel: { ...w.intel, A: { ...w.intel.A, contacts: { [g.id]: seen } } } };
      const tick = Math.ceil(t / 300) * 300;
      return strikeTick(w, tick, sides).missions[m.id]!.result!;
    }
    return null;
  }

  it("a US drone's sighting sends Tomahawks to the group's new place; an outsider's does not", () => {
    let checked = 0;
    for (let seed = 1; seed <= 8 && checked < 2; seed++) {
      const sent = strike(seed, "USA");
      const outside = strike(seed, "OMN");
      if (!sent || !outside || /none got through/.test(sent) || /none got through/.test(outside)) continue;
      checked++;
      expect(sent).toMatch(/The group had moved \d+ km; MQ-9A Reaper saw it there at .*, and the new place was sent over the Tomahawk Block IV\/V's satellite data link\./);
      expect(sent).not.toMatch(/Missed because the group was/);
      expect(outside).not.toMatch(/new place was sent/);
      expect(outside).toMatch(/Missed because the group was \d+ km from where it was believed to be/);
    }
    expect(checked).toBeGreaterThan(0);
  });
});
