import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, FORCES_BY_ISO, GULF_EXAMPLE, playbookLines, sideOf } from "../src/data";
import {
  BOAT_RULES, BOATS_SEEN, atSea, boatsState, createGame, damageSummary, helicoptersOf, isBoatGroup, isFlotilla, orderRaid, orderRaidHome, orderSail, orderShipSail, orderUnitMove,
  planRaid, orderPackage, raidArms, raidOf, raidProblem, raidTargets, raidTick, replay, roomUsed, step, suggestPackage, targetFromBase, weaponsFor,
  type Contact, type DUnit, type Order, type Raid, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { baseMarkers } from "../src/ui/deployView";
import { boatNews } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");
const H = 3600;
const JASK = "IRN:boats-jask", SWARM = "IRN:speed-jask", FRIGATE = "IRN:moudge";
const unit = (w: World, id: string): DUnit => w.deployment.units[id]!;
const armed = (w: World, id: string) => weaponsFor(w, id).map((x) => x.id);
const withCount = (w: World, id: string, count: number): World => ({ ...w, deployment: { ...w.deployment, units: { ...w.deployment.units, [id]: { ...unit(w, id), count } } } });
/** A world two hours old: by then Iran's coast watch has seen the American destroyers off its coast. */
const seen = (seed = 1): { w: World; target: string } => {
  const w = step(game(seed), 2 * H, sides);
  const c = raidTargets(w, "B").find((x) => /blockade/.test(x.name));
  if (!c) throw new Error("no ships seen");
  return { w, target: c.id };
};
const sent = (units: string[], seed = 1, change = (w: World) => w): World => { const s = seen(seed); return ok(orderRaid(change(s.w), "B", { units, target: s.target }, sides)); };
const raids = (w: World): Raid[] => Object.values(boatsState(w).raids);
const raid = (w: World, id: string): Raid => raids(w).find((r) => r.unit === id)!;
/** No warship and no helicopter on side A shoots at boats: what the boats do by themselves. */
const noGuards = (w: World): World => ({ ...w, boats: { ...boatsState(w), helicoptersS: Object.fromEntries(Object.values(w.deployment.units).filter((u) => u.cls === "ship").map((u) => [u.id, 1e9])) } });

describe("fast attack boats", () => {
  it("has the two boats, their weapons and their ports in the data, with sources", () => {
    for (const [id, weapon, per] of [["peykaap", "nasr-1", 2], ["seraj", "rocket-107", 11]] as const) {
      const e = EQUIPMENT_BY_ID.get(id);
      if (e?.kind !== "ship" || !e.boat || !e.antiShip) throw new Error(id);
      expect(e.role).toBe("fast-attack");
      expect([e.antiShip.weapon, e.antiShip.perShip.value]).toEqual([weapon, per]);
      expect(e.boat.fireKm.value).toBeLessThan((EQUIPMENT_BY_ID.get(weapon) as { rangeKm: { value: number } }).rangeKm.value);
      for (const k of [...e.boat.kit, ...e.boat.tactics]) expect(k.source).toMatch(/^https:/);
    }
    const iran = FORCES_BY_ISO.get("IRN")!;
    const boats = iran.units.filter((u) => ["peykaap", "seraj"].includes(u.equipment));
    expect(boats).toHaveLength(6);
    for (const u of boats) expect(iran.bases.find((b) => b.id === u.base)?.kind).toBe("naval");
    expect(playbookLines(iran.playbook, (id) => id).join(" ")).toMatch(/fast boats/);
    // No other country has them: nothing in the engine asks which country it is.
    expect(FORCES.filter((c) => c.id !== "IRN" && c.units.some((u) => ["peykaap", "seraj"].includes(u.equipment)))).toHaveLength(0);
  });

  it("keeps a flotilla together as one unit that takes one ship's place in port", () => {
    const w = game();
    const u = unit(w, SWARM);
    expect(u.count).toBe(20);
    expect(isFlotilla(u)).toBe(true);
    expect(isFlotilla(unit(w, FRIGATE))).toBe(false);
    expect(roomUsed(w.deployment, u.base).ships).toBe(2);
    expect(armed(w, JASK)).toEqual([]); // they fire from close by, on an attack, not from port
    expect(armed(w, FRIGATE)).toEqual(["noor"]);
  });

  it("does not let a flotilla sail to a point or live at sea", () => {
    const w = game();
    expect(why(orderShipSail(w, JASK, { lat: 25, lon: 58.5 }, sides))).toMatch(/attack/i);
    const group = Object.values(w.deployment.bases).find((b) => b.atSea && b.country === "USA")!;
    expect(orderUnitMove(w, JASK, group.id, sides).ok).toBe(false);
    expect(orderUnitMove(w, JASK, "IRN:bandar-lengeh", sides).ok).toBe(true); // to another port it can go
  });

  it("goes out, fires from close by, and comes back to rest", () => {
    let w = noGuards(sent([JASK]));
    const r0 = raid(w, JASK);
    expect(r0.phase).toBe("port");
    expect(r0.departS - r0.orderedS).toBeGreaterThanOrEqual(BOAT_RULES.prepH * H);
    expect(why(orderUnitMove(w, JASK, "IRN:bandar-lengeh", sides))).toMatch(/attack/);
    let fired: World | null = null, left: World | null = null;
    for (let i = 0; i < 180; i++) {
      w = step(w, 300, sides);
      const r = raid(w, JASK);
      if (!left && r.phase === "out") left = w;
      if (!fired && r.fired) fired = w;
      if (r.phase === "done") break;
    }
    // Out at sea it is a group of its own.
    const group = raid(left!, JASK).group!;
    expect(left!.deployment.bases[group]!.atSea).toBe(true);
    expect(isBoatGroup(left!.deployment, group)).toBe(true);
    const f = raid(fired!, JASK).fired!;
    expect(f).toMatchObject({ weapon: "nasr-1", count: 12 });
    const m = fired!.missions[f.mission]!;
    const e = EQUIPMENT_BY_ID.get("peykaap");
    expect(distanceM(m.waypoints[0]!, m.waypoints[1]!) / 1000).toBeLessThanOrEqual(e?.kind === "ship" ? e.boat!.fireKm.value : 0);
    // Back in port, the group is gone and the boats rest.
    const end = raid(w, JASK);
    expect(end.phase).toBe("done");
    expect(unit(w, JASK).base).toBe("IRN:jask");
    expect(baseMarkers(w.deployment, { ...GULF_EXAMPLE, control: { mode: "both" } }, null).some((b) => b.id === group)).toBe(false);
    expect(why(orderRaid(w, "B", { units: [JASK], target: r0.target }, sides))).toMatch(/ready again at/);
    // The salvo met the ships' air defence like any other, and it is in the results.
    expect(w.missions[f.mission]!.result).toMatch(/Air defence: 12 fired/);
    expect(w.stocks["IRN"]!["nasr-1"]).toBe(game().stocks["IRN"]!["nasr-1"]! - 12);
    // New missiles in port, and out again after the rest.
    w = step(w, boatsState(w).restS[JASK]! - w.timeS + H, sides);
    expect(raidProblem(w, unit(w, JASK))).toBeNull();
  });

  it("leaves at different times so that both flotillas fire together", () => {
    const { w, target } = seen();
    const p = ok(planRaid(w, "B", { units: [JASK, SWARM], target }, sides));
    expect(new Set(p.legs.map((x) => x.fireS)).size).toBe(1);
    expect(p.legs[0]!.departS).not.toBe(p.legs[1]!.departS);
    for (const x of p.legs) expect(x.departS).toBeGreaterThanOrEqual(w.timeS + BOAT_RULES.prepH * H - 1);
    expect(p.legs.map((x) => x.weapons)).toEqual([12, 220]);
  });

  it("refuses what is too far, already out, not a port, or not known", () => {
    const { w, target } = seen();
    expect(why(planRaid(w, "B", { units: ["IRN:boats-bushehr"], target }, sides))).toMatch(/Too far .* km by sea/);
    expect(why(planRaid(w, "B", { units: [], target }, sides))).toMatch(/at least one/);
    expect(why(planRaid(w, "B", { units: [JASK], target: "base:USA:nowhere" }, sides))).toMatch(/does not know/);
    expect(why(planRaid(w, "A", { units: [JASK], target }, sides))).toMatch(/does not know|not on your side/);
    const busy = ok(orderRaid(w, "B", { units: [JASK], target }, sides));
    expect(why(orderRaid(busy, "B", { units: [JASK], target }, sides))).toMatch(/already on an attack/);
    expect(raidArms(Object.values(w.deployment.units).find((u) => u.equipment === "arleigh-burke")!)).toBeNull();
    const old = { ...w, intel: { ...w.intel, B: { ...w.intel.B, contacts: { ...w.intel.B.contacts, [target]: { ...w.intel.B.contacts[target]!, seenS: w.timeS - 5 * H } } } } };
    expect(ok(planRaid(old, "B", { units: [JASK], target }, sides)).warnings.join()).toMatch(/last saw these ships/);
  });

  it("is met by helicopters and guns, which leave fewer boats, and says so to both sides", () => {
    let sunk = 0, broke = 0;
    for (let seed = 1; seed <= 3; seed++) {
      const w = step(sent([SWARM], seed), 9 * H, sides);
      const r = raid(w, SWARM);
      const n = r.sunk.reduce((a, x) => a + x.count, 0);
      sunk += n;
      expect(unit(w, SWARM).count).toBe(20 - n);
      if (r.phase !== "lost" && !r.fired) broke++;
      expect(r.sunk.some((x) => /helicopters/.test(x.by))).toBe(true);
      expect(w.intel.A.log.some((l) => /helicopters from .* sank \d+ boat/.test(l.text))).toBe(true);
      expect(w.intel.B.log.some((l) => /sunk by/.test(l.text))).toBe(true);
      // Never by the flotilla's own name on the other side.
      expect(w.intel.A.log.some((l) => /Jask|flotilla/i.test(l.text) && /boat/i.test(l.text))).toBe(false);
      expect(damageSummary(w, "A").destroyed.filter((x) => x.equipment === "seraj").reduce((a, x) => a + x.count, 0)).toBe(n);
    }
    expect(sunk).toBeGreaterThan(20);
    expect(broke).toBeLessThan(4);
  });

  it("shows the other side small boats, seen late and without their real name", () => {
    let w = sent([JASK]);
    let first: { c: Contact; km: number } | null = null;
    for (let i = 0; i < 120 && !first; i++) {
      w = step(w, 300, sides);
      const r = raid(w, JASK);
      const c = r.group ? w.intel.A.contacts[`base:${r.group}`] : undefined;
      if (c && c.goneS === null) {
        const ships = Object.values(w.deployment.bases).filter((b) => b.atSea && b.country === "USA");
        first = { c, km: Math.min(...ships.map((b) => distanceM(b, c) / 1000)) };
        expect(baseMarkers(w.deployment, GULF_EXAMPLE, null, w.intel.A.contacts).find((b) => b.id === r.group)?.name).toMatch(/^(Fast attack boats|Small boats)/);
      }
    }
    expect(first).not.toBeNull();
    expect(first!.c.name).toMatch(/^(Fast attack boats|Small boats without an AIS signal)$/);
    expect(first!.km).toBeLessThan(BOAT_RULES.helicopterSeesKm + 5);
    expect(JSON.stringify(first!.c.contents ?? [])).not.toMatch(/Jask/);
    // Nobody can plan a boat attack on boats.
    expect(raidTargets(w, "A").some((c) => c.name === BOATS_SEEN)).toBe(false);
  });

  it("takes boats off the other side's map when they are back in port", () => {
    let w = noGuards(sent([JASK]));
    for (let i = 0; i < 200 && raid(w, JASK).phase !== "done"; i++) w = step(w, 300, sides);
    const r = raid(w, JASK);
    const c = w.intel.A.contacts[`base:${r.group}`];
    if (c) {
      expect(c.goneS).not.toBeNull();
      expect(baseMarkers(w.deployment, GULF_EXAMPLE, null, w.intel.A.contacts).some((b) => b.id === r.group)).toBe(false);
    }
  });

  it("turns back when too few are left, and stops counting when all are sunk", () => {
    let w = sent([SWARM]);
    for (let i = 0; i < 100 && raid(w, SWARM).phase !== "out"; i++) w = step(w, 300, sides);
    const few = step(withCount(w, SWARM, 5), 600, sides); // 5 of 20: under the limit
    expect(raid(few, SWARM).phase).toMatch(/home|done/);
    expect(raid(few, SWARM).log.some((l) => /breaks off/.test(l.text))).toBe(true);
    const none = step(withCount(w, SWARM, 0), 600, sides);
    expect(raid(none, SWARM).phase).toBe("lost");
    expect(raidProblem(none, unit(none, SWARM))).toMatch(/lost/);
  });

  it("can be called back, also before it leaves", () => {
    const w0 = sent([JASK, SWARM]);
    const early = ok(orderRaidHome(w0, "B", { op: raids(w0)[0]!.op }));
    expect(raids(early).every((r) => r.phase === "done")).toBe(true);
    expect(raidProblem(early, unit(early, JASK))).toBeNull();
    let w = w0;
    for (let i = 0; i < 100 && !raids(w).every(atSea); i++) w = step(w, 300, sides);
    const back = ok(orderRaidHome(w, "B", { op: raids(w)[0]!.op }));
    expect(raids(back).every((r) => r.phase === "home")).toBe(true);
    expect(why(orderRaidHome(back, "B", { op: raids(w)[0]!.op }))).toMatch(/on its way home/);
    const home = step(back, 6 * H, sides);
    expect(raids(home).every((r) => r.phase === "done" || r.phase === "lost")).toBe(true);
    expect(raids(home).some((r) => r.fired)).toBe(false);
    expect(raidOf(home, JASK)).toBeUndefined();
  });

  it("sends the frigate out too, which fires from much farther away", () => {
    const w0 = sent([FRIGATE]);
    let w = w0;
    for (let i = 0; i < 300 && !raid(w, FRIGATE).fired; i++) w = step(w, 300, sides);
    const f = raid(w, FRIGATE).fired!;
    expect(f).toMatchObject({ weapon: "noor", count: 4 });
    const m = w.missions[f.mission]!;
    const km = distanceM(m.waypoints[0]!, m.waypoints[1]!) / 1000;
    expect(km).toBeGreaterThan(30);
    w = step(w, 30 * H, sides);
    expect(raid(w, FRIGATE).phase).toBe("done");
    expect(unit(w, FRIGATE).base).toBe(raid(w, FRIGATE).home);
  });

  it("counts rockets as many small, rare hits", () => {
    let hits = 0, arrived = 0, salvos = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const w = step(noGuards(sent([SWARM], seed)), 9 * H, sides);
      const f = raid(w, SWARM).fired;
      const m = f && w.missions[f.mission];
      if (!m?.report) continue;
      salvos++;
      expect(m.result).toMatch(/each hit counts as 0\.08/);
      hits += m.report.hits; arrived += Number(/(\d+) got through/.exec(m.result!)![1]);
    }
    expect(salvos).toBeGreaterThan(1);
    expect(hits / arrived).toBeGreaterThan(0.05);
    expect(hits / arrived).toBeLessThan(0.16);
  });

  it("gives warships helicopters against them, busy after each attack", () => {
    const w = game();
    const ship = (eq: string) => Object.values(w.deployment.units).find((u) => u.equipment === eq)!;
    expect(helicoptersOf(w, ship("arleigh-burke"))).toMatchObject({ count: 1, ready: 1, missiles: 4, busyUntilS: null });
    expect(helicoptersOf(w, ship("nimitz"))!.ready).toBe(4);
    expect(helicoptersOf(w, unit(w, JASK))).toBeNull();
    let v = sent([SWARM]);
    for (let i = 0; i < 120 && !raid(v, SWARM).sunk.length; i++) v = step(v, 300, sides);
    expect(Object.values(boatsState(v).helicoptersS).some((t) => t > v.timeS)).toBe(true);
  });

  it("tells the player the news that matters most", () => {
    const fresh = ["Boat attack 1: Speedboat swarm, Jask fired 220 × 107 mm Fadjr-1 rocket at X.", "Speedboat swarm, Jask: 3 boats sunk by the ships' guns. 5 left.", "Coast watch saw X."];
    expect(boatNews(fresh)).toBe(fresh[1]);
    expect(boatNews([fresh[0]!, fresh[2]!])).toBe(fresh[0]);
    expect(boatNews([fresh[2]!])).toBeNull();
    // What the game writes is what the notices look for.
    const w = step(sent([JASK, SWARM]), 6 * H, sides);
    expect(boatNews(w.intel.A.log.map((l) => l.text))).toMatch(/ saw (fast attack|small) boats /);
    expect(boatNews(w.intel.B.log.map((l) => l.text))).toMatch(/ sunk by | broke off/);
  });

  it("is used by the computer after it was struck, not before, and with pauses", () => {
    const iran = FORCES_BY_ISO.get("IRN")!;
    const { w } = seen();
    expect(raidTick(w, "IRN", "B", iran.playbook, sides, w.timeS)).toBe(w); // nobody struck it yet
    // An air strike, and time for it to arrive and for the coast watch to look again.
    const pkg = suggestPackage(w, "A", sides, () => true, [targetFromBase(w, "A", "IRN:bandar-abbas")!]);
    let v = ok(orderPackage(w, "A", pkg, sides));
    while (!Object.values(v.missions).some((m) => m.side === "A" && m.report?.baseId)) v = step(v, H, sides);
    expect(raidTick(v, "IRN", "B", iran.playbook, sides, v.timeS)).toBe(v); // not at once either
    v = step(v, 3 * H, sides);
    const hit = raidTick(v, "IRN", "B", iran.playbook, sides, v.timeS);
    const ops = new Set(raids(hit).map((r) => r.op));
    expect(ops.size).toBe(2); // the boats together, the frigate on its own
    expect(raids(hit).map((r) => r.unit).sort()).toEqual([JASK, FRIGATE, SWARM].sort());
    expect(raidTick({ ...hit, timeS: v.timeS + 600 }, "IRN", "B", iran.playbook, sides, v.timeS + 600).boats).toBe(hit.boats);
    // A country without boats in its playbook sends none.
    expect(raidTick(w, "YEM", "B", FORCES_BY_ISO.get("YEM")!.playbook, sides, w.timeS)).toBe(w);
  });

  it("replays from its orders, and does not depend on the size of the steps", () => {
    const { w, target } = seen(2);
    const o = { units: [JASK, SWARM], target };
    const list: Order[] = [{ t: w.timeS, kind: "raid", side: "B", o }];
    const live = ok(orderRaid(w, "B", o, sides));
    const end = w.timeS + 7 * H;
    const big = step(live, 7 * H, sides);
    let small = live;
    for (let i = 0; i < 28; i++) small = step(small, 900, sides);
    expect(small.boats).toEqual(big.boats);
    expect(small.deployment.units[SWARM]).toEqual(big.deployment.units[SWARM]);
    expect(replay(w, list, end, sides).boats).toEqual(big.boats);
    const home: Order = { t: w.timeS + H, kind: "raidHome", side: "B", o: { op: raids(live)[0]!.op } };
    const again = step(ok(orderRaidHome(step(live, H, sides), "B", home.o)), 6 * H, sides);
    expect(replay(w, [...list, home], end, sides).boats).toEqual(again.boats);
  });

  it("keeps the frigate's group from being ordered about by hand while it is on an attack", () => {
    let w = sent([FRIGATE]);
    for (let i = 0; i < 100 && raid(w, FRIGATE).phase === "port"; i++) w = step(w, 300, sides);
    expect(why(orderSail(w, raid(w, FRIGATE).group!, { lat: 25, lon: 58 }, sides))).toMatch(/attack/i);
  });
});
