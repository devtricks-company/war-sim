import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, REGIONS, isControlled, sideOf } from "../src/data";
import {
  CAP_RULES, applyOrder, areaFlights, capAreas, capLeft, capOf, createGame, flightsOf, gearOf, isCap, launch, missionAt, orderCap, orderFlight, orderPackage, orderUncap, planLaunch, replay, step,
  squadronChoices, stations, suggestCaps, suggestPackage, targetFromBase, type Mission, type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { Wardrobe } from "../src/render/model3d/film/cut";
import { filmOf } from "../src/render/model3d/film/films";
import { capRings, drawFight } from "../src/ui/capView";
import { engagementsOf } from "../src/ui/engagements";
import { useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;
const TARGET = "IRN:kermanshah";
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const missions = (w: World) => Object.values(w.missions);
const kills = (w: World) => capOf(w).fights.reduce((n, f) => n + f.downed.reduce((k, d) => k + d.count, 0), 0);

/** Iran keeps two fighters over Kermanshah and two over Hamadan; two hours later they are there. */
function guarded(seed = 1, bases = [["IRN:hamadan", "Hamadan"], [TARGET, "Kermanshah"]]): World {
  let w = game(seed);
  for (const [base, name] of bases) w = ok(orderCap(w, "B", { base: base!, name: name!, fighters: 2 }, sides));
  return step(w, 2 * H, sides);
}
/** Side A strikes the base at Kermanshah, with or without its escorts. */
function strike(w: World, escorts = true): World {
  const pkg = suggestPackage(w, "A", sides, () => true, [targetFromBase(w, "A", TARGET)!]);
  // More aircraft than are needed, so that some are left after a fight.
  const elements = pkg.elements.filter((e) => escorts || e.role !== "escort").map((e) => (e.role === "strike" ? { ...e, count: 4 } : e));
  return ok(orderPackage(w, "A", { ...pkg, elements }, sides));
}

describe("an attack while fighters are on patrol", () => {
  it("is met by the nearest patrol, by itself", () => {
    let w = strike(guarded());
    let sent: Mission | undefined;
    for (let i = 0; i < 80 && !sent; i++) { w = step(w, 300, sides); sent = missions(w).find((m) => m.cap?.chase); }
    const x = sent!.cap!.chase!;
    // Of the patrols in the air, no other could have been there sooner.
    const at = (m: Mission) => missionAt(m, w.timeS).position;
    const others = missions(w).filter((m) => m.side === "B" && isCap(m) && m.id !== sent!.id && ["outbound", "holding"].includes(missionAt(m, w.timeS).status));
    for (const m of others) expect(distanceM(at(m), x.pos)).toBeGreaterThanOrEqual(distanceM(at(sent!), x.pos) * 0.9);
    expect(w.missions[x.target]!.op).toBeTruthy();
    expect(w.intel.B.log.some((l) => /on patrol \(M\d+\), the nearest, turn to meet/.test(l.text))).toBe(true);
    const end = step(w, 4 * H, sides), f = capOf(end).fights[0]!;
    expect(f.cap).toBe(sent!.id);
    expect(f.s).toBe(x.atS);
    expect(distanceM(f.from, f.pos)).toBeLessThanOrEqual(CAP_RULES.reachKm * 1000 + 1);
    // Both sides hear of it.
    expect(end.intel.A.log.some((l) => /enemy .* fighters on patrol attacked it/.test(l.text))).toBe(true);
    expect(f.lines.some((l) => /^Chance against .*: 40% per missile × /.test(l))).toBe(true);
  });

  it("loses aircraft with the weapons they carry, and the numbers add up", () => {
    let seen = 0, weapons = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const before = strike(guarded(seed), false), w = step(before, 4 * H, sides);
      for (const f of capOf(w).fights) {
        expect(f.back).toBe(0); // nobody to fire back
        expect(f.fired).toBeLessThanOrEqual(2 * CAP_RULES.perFight);
        for (const d of f.downed) {
          seen += d.count;
          const m = w.missions[d.mission]!, was = before.missions[d.mission]!;
          expect(m.lost ? m.lost.why : m.downed!.at(-1)!.why).toMatch(/Shot down by .* fighters on patrol/);
          if (!m.lost && was.aim && f.s < was.arriveS[was.targetIndex]!) { weapons++; expect(m.aim!.weapons).toBeLessThan(was.aim.weapons); }
        }
      }
      const all = missions(w).reduce((n, m) => n + (m.downed ?? []).filter((d) => /fighters on patrol/.test(d.why)).length + (m.lost && /fighters on patrol/.test(m.lost.why) ? m.count : 0), 0);
      expect(all).toBe(kills(w));
    }
    expect(seen).toBeGreaterThan(3);
    expect(weapons).toBeGreaterThan(0);
  });

  it("is protected by its escorts: they keep the patrol busy and fire back", () => {
    let back = 0, lost = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = step(strike(guarded(seed)), 4 * H, sides);
      for (const f of capOf(w).fights) { back += f.back; lost += f.lost; }
      const first = capOf(w).fights[0]!;
      if (first.met.length > 1 && first.back) expect(first.lines.join(" ")).toMatch(/The escorts kept/);
    }
    expect(back).toBeGreaterThan(0);
    expect(lost).toBeGreaterThan(0);
  });

  it("is not met before the war begins", () => {
    const w0 = guarded();
    const w = step({ ...strike(w0), beganS: null }, 3 * H, sides);
    expect(capOf(w).fights).toHaveLength(0);
    expect(missions(w).some((m) => m.cap?.chase)).toBe(false);
  });
});

describe("a patrol", () => {
  it("counts its missiles, and flies back to its place or home after the fight", () => {
    let went = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = step(strike(guarded(seed), false), 4 * H, sides);
      for (const id of new Set(capOf(w).fights.map((f) => f.cap))) {
        const m = w.missions[id]!, fired = capOf(w).fights.filter((f) => f.cap === id).reduce((n, f) => n + f.fired, 0);
        expect(fired).toBeLessThanOrEqual(2 * CAP_RULES.missiles);
        if (m.lost) continue;
        went++;
        expect(m.cap!.chase).toBeUndefined();
        expect(missionAt(m, w.timeS + 24 * H).status).toBe("landed");
      }
    }
    expect(went).toBeGreaterThan(0);
  });

  it("carries the missiles of its type for each fighter when it takes off", () => {
    const w = guarded(), m = areaFlights(w, capAreas(w, "B")[0]!.id)[0]!;
    expect(capLeft(w, m)).toBe(m.count * gearOf(m).per);
  });

  it("ordered once, with a flight, does the same without a standing order", () => {
    let w = ok(orderFlight(game(), { unit: "IRN:f4-hamadan", count: 2, task: "patrol", target: { lat: 34.3, lon: 47.2 }, loiterH: 1 }, sides));
    expect(isCap(missions(w)[0]!)).toBe(true);
    let fights = 0;
    for (let seed = 1; seed <= 3 && !fights; seed++) {
      w = ok(orderFlight(game(seed), { unit: "IRN:f4-hamadan", count: 2, task: "patrol", target: { lat: 34.3, lon: 47.2 }, loiterH: 1 }, sides));
      fights = capOf(step(strike(w, false), 5 * H, sides)).fights.length;
    }
    expect(fights).toBeGreaterThan(0);
  });

  it("belongs to you: with a new point from you it leaves its standing patrol", () => {
    const w = guarded(), m = missions(w).find((x) => x.cap?.area && missionAt(x, w.timeS).status === "holding")!;
    const r = ok(applyOrder(w, { t: w.timeS, kind: "retarget", o: { mission: m.id, target: { lat: 33.5, lon: 49 }, loiterH: 0.5 } }, sides));
    expect(r.missions[m.id]!.cap).toBeUndefined();
  });
});

describe("standing patrols", () => {
  it("keep fighters over a place day and night: the next are there before the last leave", () => {
    const w = step(ok(orderCap(game(), "A", { base: "QAT:al-udeid" in game().deployment.bases ? "QAT:al-udeid" : suggestCaps(game(), "A", sides, 1)[0]!.base, name: "Al Udeid", fighters: 2 }, sides)), 24 * H, sides);
    const id = capAreas(w, "A")[0]!.id, all = missions(w).filter((m) => m.cap?.area === id);
    const from = Math.min(...all.map((m) => m.arriveS[m.targetIndex]!));
    expect(from).toBeLessThan(3 * H);
    for (let t = from; t < 24 * H; t += 600) expect(all.some((m) => m.arriveS[m.targetIndex]! <= t && t <= m.leaveS[m.targetIndex]!), `hour ${t / H}`).toBe(true);
    expect(capAreas(w, "A")[0]!.problem).toBeNull();
  });

  it("change size when ordered again, and send the fighters home when ended", () => {
    let w = guarded(1, [[TARGET, "Kermanshah"]]);
    w = ok(orderCap(w, "B", { base: TARGET, name: "Kermanshah", fighters: 4 }, sides));
    expect(capAreas(w, "B").map((a) => a.fighters)).toEqual([4]);
    const id = capAreas(w, "B")[0]!.id, flights = areaFlights(w, id);
    w = ok(orderUncap(w, id));
    expect(capAreas(w, "B")).toHaveLength(0);
    for (const m of flights) expect(w.missions[m.id]!.cancelled || missionAt(w.missions[m.id]!, w.timeS + 2 * H).status !== "holding").toBeTruthy();
  });

  it("are refused where they make no sense, with the reason", () => {
    const w = game();
    const no = (o: Parameters<typeof orderCap>[2]) => { const r = orderCap(w, "A", o, sides); expect(r.ok).toBe(false); return r.ok ? "" : r.reason; };
    expect(no({ base: TARGET, name: "x", fighters: 2 })).toBeTruthy();
    expect(no({ at: { lat: 26, lon: 52 }, name: "x", fighters: 3 })).toBeTruthy();
    expect(no({ name: "x", fighters: 2 })).toBeTruthy();
  });

  it("are suggested for your bases nearest the enemy's air bases", () => {
    const ideas = suggestCaps(game(), "A", sides, 5);
    expect(ideas.length).toBe(5);
    expect(new Set(ideas.map((x) => x.base)).size).toBe(5);
    expect(ideas.every((x) => sides(game().deployment.countries[game().deployment.bases[x.base]!.country]!.mapId) === "A")).toBe(true);
  });
});

describe("a squadron sent to a region", () => {
  const at = { lat: 27, lon: 51 };
  const typhoons = (w: World) => Object.values(w.deployment.units).find((u) => u.equipment === "typhoon" && u.country === "QAT")!;
  const order = (w: World, more: Partial<Parameters<typeof orderCap>[2]> & { turns?: boolean; radiusKm?: number } = {}) => {
    const { turns, radiusKm = 200, ...rest } = more;
    return orderCap(w, "A", { at, name: "a point", fighters: Math.min(CAP_RULES.squadron, typhoons(w).count), squadron: { unit: typhoons(w).id, radiusKm, ...(turns ? { turns } : {}) }, ...rest }, sides);
  };
  const there = (w: World, id: string, t = w.timeS) => areaFlights(w, id, t).filter((m) => missionAt(m, t).status === "holding");
  const count = (ms: readonly Mission[]) => ms.reduce((n, m) => n + m.count, 0);

  it("goes with all its aircraft, there at the same time and spread over the region", () => {
    const w = ok(order(game())), id = capAreas(w, "A")[0]!.id, all = areaFlights(w, id);
    expect(count(all)).toBe(typhoons(w).count);
    expect(all.every((m) => m.unit === typhoons(w).id && isCap(m))).toBe(true);
    expect(new Set(all.map((m) => Math.round(m.arriveS[m.targetIndex]! / 60))).size).toBe(1);
    const posts = all.map((m) => m.waypoints[m.targetIndex]!);
    for (const p of posts) expect(distanceM(p, at)).toBeLessThanOrEqual(200_000);
    for (const [i, p] of posts.entries()) for (const q of posts.slice(i + 1)) expect(distanceM(p, q)).toBeGreaterThan(50_000);
    expect(count(there(w, id, all[0]!.arriveS[all[0]!.targetIndex]! + 60))).toBe(typhoons(w).count);
  });

  it("flies home together, rests, and comes again until it is stopped", () => {
    let w = ok(order(game()));
    const id = capAreas(w, "A")[0]!.id;
    let waves = 0, before = 0;
    for (let i = 0; i < 60; i++) { w = step(w, 1800, sides); const n = count(there(w, id)); if (n && !before) waves++; before = n; expect(capAreas(w, "A")[0]!.problem).toBeNull(); }
    expect(waves).toBeGreaterThanOrEqual(2);
    // In the last wave again everybody who is left.
    const all = missions(w).filter((m) => m.cap?.area === id), last = Math.max(...all.map((m) => m.orderedS));
    expect(count(all.filter((m) => m.orderedS === last))).toBe(typhoons(w).count);
    w = ok(orderUncap(w, id));
    const n = missions(step(w, 24 * H, sides)).length;
    expect(n).toBe(missions(w).length);
  });

  it("in turns keeps one flight there, always of the same squadron", () => {
    const w = step(ok(order(game(), { turns: true })), 12 * H, sides), id = capAreas(w, "A")[0]!.id;
    const all = missions(w).filter((m) => m.cap?.area === id);
    expect(all.length).toBeGreaterThan(2);
    expect(all.every((m) => m.unit === typhoons(w).id && m.count <= CAP_RULES.flight)).toBe(true);
    const from = Math.min(...all.map((m) => m.arriveS[m.targetIndex]!));
    for (let t = from; t < 12 * H; t += 600) expect(all.some((m) => m.arriveS[m.targetIndex]! <= t && t <= m.leaveS[m.targetIndex]!), `hour ${t / H}`).toBe(true);
  });

  it("meets an attack like any patrol: the nearest flights go, the others stay", () => {
    let w = strike(game(), false);
    const arrive = Math.min(...missions(w).filter((m) => m.op).map((m) => m.arriveS[m.targetIndex]!));
    // Sent so that it is there when the attack comes.
    w = step(w, Math.max(0, Math.floor((arrive - 1.6 * H) / 300) * 300), sides);
    w = ok(orderCap(w, "B", { base: TARGET, name: "Kermanshah", fighters: 12, squadron: { unit: "IRN:f4-hamadan", radiusKm: 100 } }, sides));
    const id = capAreas(w, "B")[0]!.id, planes = count(areaFlights(w, id));
    expect(planes).toBeGreaterThan(2 * CAP_RULES.flight);
    let gone: Mission[] = [], stayed: Mission[] = [];
    for (let i = 0; i < 30 && !gone.length; i++) { w = step(w, 300, sides); const f = areaFlights(w, id); gone = f.filter((m) => m.cap!.chase); stayed = f.filter((m) => !m.cap!.chase); }
    expect(gone.length).toBeGreaterThan(0);
    expect(stayed.length).toBeGreaterThan(0);
    w = step(w, 2 * H, sides);
    expect(capOf(w).fights.some((f) => w.missions[f.cap]!.cap!.area === id)).toBe(true);
  });

  it("flies in flights of four, and nobody alone", () => {
    expect(flightsOf(24)).toEqual([4, 4, 4, 4, 4, 4]);
    expect(flightsOf(18)).toEqual([4, 4, 4, 4, 2]);
    expect(flightsOf(17)).toEqual([4, 4, 4, 5]);
    expect(flightsOf(2)).toEqual([2]);
    expect(stations(at, 200, 1)).toEqual([at]);
    expect(stations(at, 200, 6)).toHaveLength(6);
  });

  it("is refused with the reason: too far, the enemy's, twice the same, a wrong size", () => {
    const w = game(), no = (r: ReturnType<typeof orderCap>) => { expect(r.ok).toBe(false); return r.ok ? "" : r.reason; };
    expect(no(order(w, { at: { lat: -40, lon: 170 } }))).toMatch(/Too far/);
    expect(no(order(w, { squadron: { unit: "IRN:f4-hamadan", radiusKm: 200 } }))).toMatch(/does not take your orders/);
    const tanker = Object.values(w.deployment.units).find((u) => u.equipment === "kc-135r" && u.country === "USA")!;
    expect(no(order(w, { squadron: { unit: tanker.id, radiusKm: 200 } }))).toMatch(/no fighters/);
    expect(no(order(w, { radiusKm: 150 }))).toMatch(/km wide/);
    expect(no(order(w, { fighters: 40 }))).toMatch(/Send 2 to 24/);
    expect(no(order(ok(order(w))))).toMatch(/already patrols/);
    // Another patrol over the same place is no problem.
    expect(orderCap(ok(order(w)), "A", { at, name: "a point", fighters: 2 }, sides).ok).toBe(true);
  });

  it("the list of squadrons tells what the order then does", () => {
    const w = game(), list = squadronChoices(w, "A", { at, name: "a point", radiusKm: 200, turns: false }, sides);
    expect(list[0]!.why).toBeNull();
    const x = list.find((r) => r.unit.id === typhoons(w).id)!, done = ok(order(w)), flights = areaFlights(done, capAreas(done, "A")[0]!.id);
    expect(x.go).toBe(count(flights));
    expect(x.atS).toBe(Math.max(...flights.map((m) => m.arriveS[m.targetIndex]!)));
    expect(list.findIndex((r) => r.why)).toBeGreaterThan(list.filter((r) => !r.why).length - 1);
  });

  it("played again from its orders is the same", () => {
    const w0 = game(), o = { at, name: "a point", fighters: 24, squadron: { unit: typhoons(w0).id, radiusKm: 200 } };
    const w = step(ok(orderCap(w0, "A", o, sides)), 8 * H, sides);
    expect(JSON.stringify(replay(w0, [{ t: 0, kind: "cap", side: "A", o }], 8 * H, sides))).toBe(JSON.stringify(w));
  });
});

describe("drones and cruise missiles", () => {
  it("are fired at by a patrol that is already near them", () => {
    let met = 0;
    for (let seed = 1; seed <= 4 && !met; seed++) {
      let w = ok(orderCap(game(seed), "A", { base: "KWT:ali-al-salem", name: "Ali Al Salem", fighters: 4 }, sides));
      w = step(w, 2 * H, sides);
      const drones = Object.values(w.deployment.units).find((u) => u.country === "IRN" && u.equipment === "shahed-136")!;
      const at = w.deployment.bases["KWT:ali-al-salem"]!;
      const m = ok(planLaunch(w, { unit: drones.id, weapon: "shahed-136", count: 20, target: { lat: at.lat, lon: at.lon } }, sides)).missions[0]!;
      w = launch(w, { missions: [{ ...m, aim: { targetId: `base:${at.id}`, name: at.name, pos: { lat: at.lat, lon: at.lon }, weapon: "shahed-136", weapons: 20 } }], warnings: [], why: "" });
      w = step(w, 12 * H, sides);
      met = missions(w).flatMap((m) => m.intercepts?.groups ?? []).filter((g) => g.key.includes("@")).length;
    }
    expect(met).toBeGreaterThan(0);
  });
});

describe("the same everywhere", () => {
  it("a war played again from its orders is the same war", () => {
    const w0 = game();
    let w = ok(orderCap(w0, "B", { base: TARGET, name: "Kermanshah", fighters: 2 }, sides));
    const id = capAreas(w, "B")[0]!.id;
    w = step(w, 6 * H, sides);
    w = step(ok(orderUncap(w, id)), 2 * H, sides);
    const orders: Order[] = [{ t: 0, kind: "cap", side: "B", o: { base: TARGET, name: "Kermanshah", fighters: 2 } }, { t: 6 * H, kind: "uncap", id }];
    expect(JSON.stringify(replay(w0, orders, 8 * H, sides))).toBe(JSON.stringify(w));
  });

  it("computer-run countries keep patrols, as their playbook says", () => {
    for (const r of REGIONS) {
      if (!r.campaigns.length) continue;
      const some = r.forces.filter((f) => f.playbook.patrols);
      expect(some.length, r.id).toBeGreaterThan(1);
      for (const f of some) expect(CAP_RULES.sizes).toContain(f.playbook.patrols!.fighters);
    }
    const w = step({ ...createGame(1, FORCES), ai: Object.keys(createGame(1, FORCES).deployment.countries).sort() }, 4 * H, sides);
    expect(capAreas(w, "B").some((a) => a.by === "IRN")).toBe(true);
    expect(capAreas(w, "A").every((a) => a.by)).toBe(true);
  });
});

describe("on the screen", () => {
  it("a base of yours gets a patrol, its size changes, and it ends", () => {
    const s = () => useUi.getState();
    s().startWar("gulf-1"); s().beginWar();
    const base = suggestCaps(s().world, "A", (id) => sideOf(s().setup, id), 1)[0]!;
    expect(isControlled(s().setup, s().world.deployment.countries[s().world.deployment.bases[base.base]!.country]!.mapId)).toBe(true);
    s().addCap({ base: base.base, name: base.name, fighters: 2 });
    s().addCap({ base: base.base, name: base.name, fighters: 4 });
    const mine = capAreas(s().world, "A").filter((a) => !a.by);
    expect(mine.map((a) => a.fighters)).toEqual([4]);
    s().stopCap(mine[0]!.id);
    expect(capAreas(s().world, "A").filter((a) => !a.by)).toHaveLength(0);
    s().startCap();
    expect(s().tool).toBe("cap");
    s().clickEarth({ lat: 27, lon: 51 }, null);
    expect(capAreas(s().world, "A").filter((a) => !a.by)[0]!.base).toBeNull();
    expect(s().tool).toBe("select");
  });

  it("a squadron is planned on the map, sent, and stopped", () => {
    const s = () => useUi.getState();
    s().startWar("gulf-1"); s().beginWar();
    s().startSquad();
    expect(s().tool).toBe("squadron");
    expect(s().playing).toBe(false);
    s().clickEarth({ lat: 27, lon: 51 }, null);
    s().clickEarth({ lat: 26.5, lon: 51.5 }, null); // moved
    s().editSquad({ radiusKm: 200 });
    expect(capRings(s()).at(-1)).toMatchObject({ center: { lat: 26.5, lon: 51.5 }, radiusM: 200_000 });
    const d = s().squadDraft!, pick = squadronChoices(s().world, "A", { at: d.at!, name: d.name, radiusKm: d.radiusKm, turns: d.turns }, (id) => sideOf(s().setup, id))[0]!;
    s().sendSquad(pick.unit.id);
    expect(s().squadDraft).toBeNull();
    expect(s().tool).toBe("select");
    const a = capAreas(s().world, "A").find((x) => x.squadron)!;
    expect(s().capFocus).toBe(a.id);
    expect(a.squadron).toEqual({ unit: pick.unit.id, radiusKm: 200 });
    expect(areaFlights(s().world, a.id).reduce((n, m) => n + m.count, 0)).toBe(pick.go);
    s().stopCap(a.id);
    expect(capAreas(s().world, "A").filter((x) => x.squadron)).toHaveLength(0);
    s().startSquad(); s().cancelSquad();
    expect(s().tool).toBe("select");
    // From the planner of one flight: the same squadron and the same place.
    s().startDraft(pick.unit.id, "flight"); s().editDraft({ task: "patrol" }); s().clickEarth({ lat: 27, lon: 51 }, null);
    s().startSquad(pick.unit.id);
    expect(s().draft).toBeNull();
    expect(s().squadDraft).toMatchObject({ unit: pick.unit.id, at: { lat: 27, lon: 51 } });
    s().cancelSquad();
  });

  it("a fight shows the missiles of both sides, then is over", () => {
    const f = { id: "x", s: 0, side: "A" as const, cap: "M1", equipment: "f-16", raid: "r", pos: { lat: 27, lon: 51 }, from: { lat: 27, lon: 50.5 }, fired: 4, back: 2, downed: [{ mission: "M2", equipment: "su-24mk", count: 1 }], met: [], lost: 0, summary: "", lines: [] };
    const a = drawFight(f, 600)!;
    expect(a.drawing.trails).toHaveLength(6);
    expect(a.dots.length).toBeGreaterThan(0);
    const b = drawFight(f, 2100)!;
    expect(b.drawing.bursts.filter((x) => x.kind === "hit").length).toBeGreaterThan(0);
    expect(drawFight(f, 9000)).toBeNull();
  });

  it("shows a fight of your fighters in their own list, with a film, and in the news", () => {
    const s = () => useUi.getState();
    s().startWar("south-asia-3", { player: "B", control: { mode: "B" } }); s().beginWar();
    for (const x of ["PAK:mushaf", "PAK:minhas"]) s().addCap({ base: x, name: s().world.deployment.bases[x]!.name, fighters: 2 });
    const news: string[] = [];
    for (let i = 0; i < 72 && !capOf(s().world).fights.some((f) => f.side === "B"); i++) { s().advanceTime(300); news.push(s().notice?.text ?? ""); }
    const f = capOf(s().world).fights.find((x) => x.side === "B")!, m = s().world.missions[f.cap]!;
    expect(news.some((x) => /^Enemy aircraft are attacking\. .* on patrol turn to meet them at /.test(x))).toBe(true);
    expect(news.at(-1)).toMatch(/^Your 2 × .* on patrol met /);
    const e = engagementsOf({ ...s(), specId: m.equipment, specUnit: m.unit, specMission: null, specContact: null }).find((x) => x.id === `${f.id}:fight`)!;
    expect(e.result).toBe(f.summary);
    expect(filmOf(e.act, new Wardrobe())).toBeTruthy();
  });

  it("every fighter that can be sent on patrol can also defend a base", () => {
    for (const e of EQUIPMENT_BY_ID.values()) if (e.kind === "aircraft" && e.role === "fighter") expect(e.cruiseSpeedKmh.value).toBeGreaterThan(500);
  });
});
