import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, networkLines, sideOf } from "../src/data";
import {
  NETWORK_RULES, addRepair, believedCut, createGame, cutUntil, defend, linkOf, linked, postOf, radarPlaneOver, distanceM, enemyTargets, launch, orderPackage, planLaunch, sameNetwork, singleAttack, strikeTick,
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
      expect(networkLines(c, FORCES).length, c.id).toBe(c.network.post ? 5 : 4);
    }
    for (const c of ["ISR", "ARE", "QAT", "BHR", "KWT", "SAU", "JOR"]) expect(sameNetwork({}, "USA", c), c).toBe(true);
    // Oman keeps apart, and Iran's partners fight with their own sensors.
    for (const c of ["OMN", "YEM", "IRQ", "LBN"]) expect(sameNetwork({}, c, c === "OMN" ? "USA" : "IRN"), c).toBe(false);
    expect(sameNetwork({}, "IRN", "USA")).toBe(false);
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

/** The world with `hits` ordinary hits on the command buildings of a base, `ago` seconds before `at`. */
function hitPost(w: World, baseId: string, hits: number, at: number, first = false): World {
  let r = w.repairs?.[baseId];
  for (let i = 0; i < hits; i++) r = addRepair(r, "Command buildings", 1, at, first);
  return { ...w, repairs: { ...w.repairs, [baseId]: r! }, ...(first ? { repairFirst: { ...w.repairFirst, [w.deployment.bases[baseId]!.country]: baseId } } : {}) };
}

describe("command posts", () => {
  it("each network names the command post it runs through, and the post is a base on the map", () => {
    const w = createGame(1, FORCES);
    for (const c of ["USA", "ISR", "ARE", "QAT", "BHR", "KWT", "SAU", "JOR"]) {
      const net = FORCES.find((x) => x.id === c)!.network;
      expect(net.post?.base, c).toBe("USA:caoc");
      expect(net.post?.ifCut, c).toBe("own");
    }
    expect(FORCES.find((x) => x.id === "IRN")!.network.post).toMatchObject({ base: "IRN:ad-hq", ifCut: "alone" });
    for (const c of ["OMN", "YEM", "IRQ", "LBN"]) expect(FORCES.find((x) => x.id === c)!.network.post, c).toBeNull();
    expect(w.deployment.bases["USA:caoc"]?.kind).toBe("command");
    expect(w.deployment.bases["IRN:ad-hq"]?.kind).toBe("command");
    expect(postOf({}, "USA:caoc")?.countries.length).toBe(8);
    expect(postOf({}, "IRN:ad-hq")).toMatchObject({ network: "Iran's air defence network", ifCut: "alone", countries: ["IRN"] });
    expect(postOf({}, "USA:al-udeid")).toBeNull();
  });

  it("two hits cut the network until one hit's work is left; repairing it first halves that", () => {
    const w = createGame(1, FORCES);
    const at = 3600;
    expect(cutUntil(hitPost(w, "IRN:ad-hq", 1, at), "IRN:ad-hq", at)).toBeNull();
    expect(cutUntil(hitPost(w, "IRN:ad-hq", 2, at), "IRN:ad-hq", at)).toBe(at + 12 * 3600);
    expect(cutUntil(hitPost(w, "IRN:ad-hq", 2, at), "IRN:ad-hq", at + 12 * 3600 + 60)).toBeNull();
    expect(cutUntil(hitPost(w, "IRN:ad-hq", 4, at), "IRN:ad-hq", at)).toBe(at + 36 * 3600);
    expect(cutUntil(hitPost(w, "IRN:ad-hq", 2, at, true), "IRN:ad-hq", at)).toBe(at + 6 * 3600);
  });

  it("with the coalition's centre cut, partners keep only their own picture; the US keeps its own", () => {
    const w0 = createGame(1, FORCES);
    const w = hitPost(w0, "USA:caoc", 3, 0);
    expect(linked(w0, 0, "KWT", "USA")).toBe(true);
    expect(linked(w, 0, "KWT", "USA")).toBe(false);
    expect(linked(w, 0, "USA", "USA")).toBe(true);
    expect(linkOf(w, "KWT", 0)).toMatchObject({ key: "KWT", alone: false, cut: { network: "US-led coalition network" } });
    expect(warningRadar(w0, "KWT", 0)).toBe("AN/TPY-2");
    expect(warningRadar(w, "KWT", 0)).toBeNull(); // Kuwait has no early-warning radar of its own
    expect(warningRadar(w, "USA", 0)).toBe("AN/TPY-2");
    const kuwait = w.deployment.bases["KWT:ali-al-salem"] ?? Object.values(w.deployment.bases).find((b) => b.country === "KWT")!;
    const open = () => true;
    expect(radarPlaneOver(w0, "KWT", kuwait, 0, open)).not.toBeNull();
    expect(radarPlaneOver(w, "KWT", kuwait, 0, open)).toBeNull();
    expect(radarPlaneOver(w, "USA", kuwait, 0, open)).not.toBeNull();
  });

  it("with Iran's centre cut, its batteries fight alone and take on half as many threats at once", () => {
    let more = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const w0 = createGame(seed, FORCES);
      const w = ok(orderPackage(w0, "A", suggestPackage(w0, "A", sides, () => true, [targetFromBase(w0, "A", "IRN:bushehr")!]), sides));
      const m = Object.values(w.missions).find((x) => x.aim?.weapon === "tomahawk")!;
      const big = { ...m, aim: { ...m.aim!, weapons: 40 } };
      const normal = defend(w, big, arrive(m), sides, new Map());
      const cut = defend(hitPost(w, "IRN:ad-hq", 2, arrive(m) - 600), big, arrive(m), sides, new Map());
      expect(linkOf(hitPost(w, "IRN:ad-hq", 2, 0), "IRN", 0).alone).toBe(true);
      expect(cut.lines).toContain("Iran's air defence network was cut: its command post, Khatam al-Anbiya air defence HQ (Tehran), had been hit and was being repaired.");
      if (cut.intercepts.groups.length) expect(cut.lines.some((l) => /fighting alone, 50% of its targets at once\)/.test(l))).toBe(true);
      more += cut.through - normal.through;
    }
    expect(more).toBeGreaterThan(0);
  });

  it("a strike that lands two hits on Iran's centre says the network is cut, and the attacker's estimate agrees", () => {
    let cut = 0;
    for (let seed = 1; seed <= 6 && !cut; seed++) {
      const w0 = createGame(seed, FORCES);
      const t = targetFromBase(w0, "A", "IRN:ad-hq");
      expect(t).toBeTruthy();
      const o = orderPackage(w0, "A", suggestPackage(w0, "A", sides, () => true, [t!]), sides);
      if (!o.ok) continue;
      let w = o.value;
      const ms = Object.values(w.missions).filter((x) => x.aim?.targetId === "base:IRN:ad-hq");
      const end = Math.max(...ms.map(arrive));
      for (let tick = 300; tick <= end + 300; tick += 300) w = strikeTick(w, tick, sides);
      const results = ms.map((m) => w.missions[m.id]!.result ?? "");
      if (cutUntil(w, "IRN:ad-hq", end + 300) === null) continue;
      cut++;
      expect(results.some((r) => /Iran's air defence network is cut until it is repaired: each battery now fights alone, with its own radar/.test(r))).toBe(true);
      expect(believedCut(w, "A", "IRN:ad-hq", end + 300)).not.toBeNull();
    }
    expect(cut).toBe(1);
  });
});
