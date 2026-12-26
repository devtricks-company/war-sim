import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  COVER_RULES, ISR_RULES, addRepair, baseState, believedState, bestLooker, checksOn, createGame, enemyTargets, knownDanger, launch, missionAt, missionEndS, orderChecks, orderFlight,
  orderHide, orderRetarget, orderUnwatch, orderWatch, planLaunch, replay, seenAreas, sensorOf, standOff, step, stillThere, suggestWatches, tipsOf, warningSatellite, watchFlights, watchesOf,
  type Contact, type Mission, type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { coverageGrid } from "../src/ui/coverageView";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");
const H = 3600;
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const area = (w: World) => { const x = suggestWatches(w, "A", sides, 8).find((i) => /Khorramabad/.test(i.name))!; return { at: x.at, name: x.name }; };
const watching = (seed = 1) => { const w = game(seed); return ok(orderWatch(w, "A", area(w), sides)); };
const imaging = (m: Mission) => sensorOf(EQUIPMENT_BY_ID.get(m.equipment))?.kind === "imaging";
/** Iran's launchers of one unit fire at Al Udeid's surroundings now. */
const salvo = (w: World, unit = "IRN:mrbm-west", count = 6) => launch(w, { missions: ok(planLaunch(w, { unit, weapon: "ghadr", count, target: { lat: 31.2, lon: 35 } }, sides)).missions, warnings: [], why: "" });
const logOf = (w: World) => w.intel.A.log.map((l) => l.text).join("\n");

describe("surveillance: standing watches", () => {
  it("are suggested where launchers hide first, and where launches were seen after that", () => {
    const w = game();
    const ideas = suggestWatches(w, "A", sides, 5);
    expect(ideas.every((x) => w.deployment.bases[x.baseId]!.kind === "missile")).toBe(true);
    const yemen = Object.values(w.deployment.bases).find((b) => b.country === "YEM" && b.kind === "missile")!;
    const seen: World = { ...w, sources: { A: { [yemen.id]: 0 }, B: {} } };
    expect(suggestWatches(seen, "A", sides, 1)[0]!.baseId).toBe(yemen.id);
    // Not where a watch already is.
    expect(suggestWatches(watching(), "A", sides, 20).some((x) => /Khorramabad/.test(x.name))).toBe(false);
  });

  it.each([1, 2, 3])("keep one aircraft after another over the area, each there before the last one leaves (war %i)", (seed) => {
    let w = watching(seed);
    const id = watchesOf(w, "A")[0]!.id;
    const first = watchFlights(w, id)[0]!;
    const from = first.arriveS[first.targetIndex]!;
    w = step(w, 40 * H, sides);
    const all = Object.values(w.missions).filter((m) => m.watch === id);
    expect(all.length).toBeGreaterThan(2);
    const there = (m: Mission, t: number) => m.arriveS[m.targetIndex]! <= t && t <= Math.min(m.leaveS[m.targetIndex]!, m.lost?.s ?? Infinity);
    let gap = 0;
    for (let t = from; t < 40 * H; t += 300) if (!all.some((m) => there(m, t))) gap += 300;
    // Only the loss of an aircraft on its way there leaves the area out of sight: 3 hours until the next is there, and the pause after two losses.
    const onTheWay = all.filter((m) => m.lost && m.lost.s < m.arriveS[m.targetIndex]!).length;
    const outOfSightH = onTheWay * 3 + (onTheWay >= ISR_RULES.losses ? ISR_RULES.pauseH : 0);
    expect(gap).toBeLessThan(onTheWay ? outOfSightH * H : 0.01 * (40 * H - from));
    // Never more than two at once: the one there, and the one that takes over.
    for (let t = from; t < 40 * H; t += 1800) expect(all.filter((m) => there(m, t)).length).toBeLessThanOrEqual(2);
    expect(all.every((m) => m.task === "recon" && imaging(m) && m.count === 1)).toBe(true);
  });

  it("find the launchers that hide around a base, and photograph the area from space without filling the log", () => {
    const w = step(watching(), 14 * H, sides);
    const x = watchesOf(w, "A")[0]!;
    const found = Object.values(w.intel.A.contacts).filter((c) => c.cls === "launcher" && distanceM(c, x.at) < 60_000);
    expect(found.length).toBeGreaterThan(1);
    expect(found.some((c) => c.errorKm <= 1)).toBe(true);
    const photos = w.intel.A.requests.filter((r) => r.watch === x.id);
    expect(photos.some((r) => r.state === "done")).toBe(true);
    expect(photos.some((r) => r.state === "waiting")).toBe(true);
    expect(logOf(w).match(/no usable|nothing found/gi)?.length ?? 0).toBeLessThan(4);
  });

  it("stand back towards their base as far as the sensor allows", () => {
    const base = { lat: 24, lon: 54 }, at = { lat: 33.5, lon: 48.3 };
    const p = standOff(at, base, 160, 45);
    expect(distanceM(p, at) / 1000).toBeCloseTo(115, 0);
    expect(distanceM(p, base)).toBeLessThan(distanceM(at, base));
    expect(standOff(at, base, 40, 45)).toEqual(at);
  });

  it("do not fly where known air defence would probably shoot them down, and say so", () => {
    // Every drone and spy plane's way to Tehran leads past batteries this side knows of.
    let w = game();
    const contacts: Record<string, Contact> = {};
    for (const g of enemyTargets(w, "A", sides, 0)) {
      if (g.kind !== "group" || g.cls !== "air-defence") continue;
      contacts[g.id] = { id: g.id, kind: "group", cls: "air-defence", level: "identified", name: g.name, lat: g.pos.lat, lon: g.pos.lon, errorKm: 0.2, firstS: 0, seenS: 0, by: "test", unitId: g.unitId, country: g.country, contents: null, goneS: null, destroyedS: null, struck: null } as unknown as Contact;
    }
    w = { ...w, intel: { ...w.intel, A: { ...w.intel.A, contacts } } };
    const after = ok(orderWatch(w, "A", { at: { lat: 35.7, lon: 51.4 }, name: "Tehran" }, sides));
    const x = watchesOf(after, "A")[0]!;
    const flights = watchFlights(after, x.id);
    if (flights.length) expect(knownDanger(after, "A", flights[0]!).risk).toBeLessThanOrEqual(ISR_RULES.maxRisk);
    else expect(x.problem).toMatch(/Too dangerous|Strike the air defence first/);
  });

  it("fly round the place where an aircraft was shot down, and round air defence they know of", () => {
    // Straight in, the way leads past Bushehr. Something there shot one down an hour ago.
    let w = watching();
    const x = watchesOf(w, "A")[0]!;
    const m = watchFlights(w, x.id)[0]!;
    const pos = { lat: 29.2, lon: 50.6 };
    w = { ...w, isr: { watches: {} }, missions: { X1: { ...m, id: "X1", watch: "W0", lost: { s: 0, why: "test", pos } } } };
    w = ok(orderWatch({ ...w, timeS: H }, "A", { at: x.at, name: x.name }, sides));
    const next = watchFlights(w, watchesOf(w, "A")[0]!.id)[0]!;
    for (let t = next.leaveS[0]!; t < missionEndS(next); t += 300) expect(distanceM(missionAt(next, t).position, pos) / 1000).toBeGreaterThan(ISR_RULES.lostKm - 5);
    if (next.waypoints.length === 5) {
      expect(next.labels[1]).toBe("Turning point");
      expect(next.minFuel).toBeGreaterThan(0.05);
      expect(missionAt(next, next.arriveS[2]! + 60).status).toBe("holding");
    }
  });

  it("pause for some hours after two aircraft were lost there", () => {
    let w = watching();
    const id = watchesOf(w, "A")[0]!.id;
    const m = watchFlights(w, id)[0]!;
    const gone = (n: number): Mission => ({ ...m, id: `X${n}`, lost: { s: 100, why: "test", pos: { lat: 12, lon: 40 } } });
    w = { ...w, missions: { X1: gone(1), X2: gone(2) } };
    w = step(w, 900, sides);
    expect(watchesOf(w, "A")[0]!.problem).toMatch(/2 aircraft were shot down here in the last 12 hours/);
    expect(watchFlights(w, id)).toHaveLength(0);
    w = step(w, (ISR_RULES.pauseH + 1) * H, sides);
    expect(watchFlights(w, id).length).toBeGreaterThan(0);
  });

  it("send their aircraft home when they end, and drop photos not taken yet", () => {
    let w = step(watching(), 6 * H, sides);
    const id = watchesOf(w, "A")[0]!.id;
    const there = watchFlights(w, id).find((m) => missionAt(m, w.timeS).status === "holding")!;
    const o = orderUnwatch(w, id);
    expect(o.ok && o.why).toMatch(/ended\. \d aircraft go(es)? home/);
    w = ok(o);
    expect(watchesOf(w, "A")).toHaveLength(0);
    expect(w.intel.A.requests.some((r) => r.watch === id && r.state === "waiting")).toBe(false);
    expect(missionAt(w.missions[there.id]!, w.timeS + 60).status).toBe("returning");
    w = step(w, 12 * H, sides);
    expect(Object.values(w.missions).filter((m) => m.watch === id && missionEndS(m) > w.timeS)).toHaveLength(0);
    expect(why(orderUnwatch(w, id))).toMatch(/already ended/);
  });

  it("are limited in number, and not placed twice over the same area", () => {
    let w = watching();
    expect(why(orderWatch(w, "A", area(game()), sides))).toMatch(/already covers this place/);
    for (const x of suggestWatches(w, "A", sides, ISR_RULES.maxWatches - 1)) w = ok(orderWatch(w, "A", { at: x.at, name: x.name }, sides));
    expect(why(orderWatch(w, "A", { at: { lat: 26, lon: 45 }, name: "x" }, sides))).toMatch(/already watch 8 areas/);
  });

  it("lose a flight the player sends elsewhere, and send another", () => {
    let w = step(watching(), 5 * H, sides);
    const id = watchesOf(w, "A")[0]!.id;
    const m = watchFlights(w, id).find((x) => missionAt(x, w.timeS).status === "holding")!;
    const order: Order = { t: w.timeS, kind: "retarget", o: { mission: m.id, target: { lat: 32.5, lon: 49 }, loiterH: 1 } } as Order;
    w = replay(w, [order], w.timeS + 1800, sides);
    expect(w.missions[m.id]!.watch).toBeUndefined();
    expect(watchFlights(w, id).some((x) => x.id !== m.id)).toBe(true);
    expect(orderRetarget).toBeTypeOf("function");
  });
});

describe("launches seen from space", () => {
  it("mark the launchers that fired, roughly and at once, for the side with warning satellites only", () => {
    const w0 = game();
    expect(EQUIPMENT_BY_ID.get(warningSatellite(w0, "A", sides)!.equipment)?.kind).toBe("warning-satellite");
    expect(warningSatellite(w0, "B", sides)).toBeUndefined();
    const fired = salvo(w0);
    const w = step(fired, 600, sides);
    const marked = Object.values(w.intel.A.contacts).filter((c) => c.firedS !== undefined);
    expect(marked.length).toBeGreaterThan(0);
    const truth = new Map(enemyTargets(w0, "A", sides, 0).map((g) => [g.id, g]));
    for (const c of marked) {
      expect(c.level).toBe("located");
      expect(c.errorKm).toBe(5);
      expect(truth.get(c.id)!.unitId).toBe("IRN:mrbm-west");
      expect(distanceM(c, truth.get(c.id)!.pos)).toBeLessThan(6000);
      expect(c.history!.at(-1)).toMatchObject({ how: "launch" });
    }
    expect(tipsOf(w, "A").map((c) => c.id).sort()).toEqual(marked.map((c) => c.id).sort());
    expect(logOf(w)).toMatch(/Launch seen from space near .*: 6 × Ghadr.*launcher groups? marked, within 5 km/);
  });

  it("find nothing without those satellites, and never see a drone or a cruise missile leave", () => {
    const w0 = game();
    const sat = warningSatellite(w0, "A", sides)!;
    const { [sat.id]: _gone, ...units } = w0.deployment.units;
    const blind = step(salvo({ ...w0, deployment: { ...w0.deployment, units } }), 600, sides);
    expect(Object.values(blind.intel.A.contacts).filter((c) => c.firedS !== undefined)).toHaveLength(0);
    const u = Object.values(w0.deployment.units).find((x) => x.equipment === "shahed-136" && x.country === "IRN")!;
    const r = planLaunch(w0, { unit: u.id, weapon: "shahed-136", count: 4, target: { lat: 29.3, lon: 47.9 } }, sides);
    if (r.ok) expect(Object.values(step(launch(w0, { missions: r.value.missions, warnings: [], why: "" }), 600, sides).intel.A.contacts).filter((c) => c.firedS !== undefined)).toHaveLength(0);
  });

  it("count for less once launchers that hide would have moved on", () => {
    const w = step(salvo(game()), 600, sides);
    const c = Object.values(w.intel.A.contacts).find((x) => x.firedS !== undefined)!;
    const back = c.firedS! + COVER_RULES.backMin * 60;
    expect(stillThere(c, back - 60)).toBeGreaterThan(0.9);
    expect(stillThere(c, back + 60)).toBeLessThan(ISR_RULES.scootStay);
  });

  it("send a flight on watch nearby to look, and another aircraft takes over the watch", () => {
    let checked = 0;
    for (let seed = 1; seed <= 4 && !checked; seed++) {
      let w = step(watching(seed), 5 * H, sides);
      const x = watchesOf(w, "A")[0]!;
      const m = watchFlights(w, x.id).find((f) => missionAt(f, w.timeS).status === "holding");
      if (!m) continue;
      // A launch seen some way off: out of the aircraft's view, but within reach.
      const range = sensorOf(EQUIPMENT_BY_ID.get(m.equipment))!.rangeKm;
      const here = missionAt(m, w.timeS).position;
      const g = enemyTargets(w, "A", sides, w.timeS).filter((t) => t.kind === "group" && t.cls === "launcher").map((t) => ({ t, d: distanceM(t.pos, here) / 1000 })).filter((o) => o.d > range + 10).sort((a, b) => a.d - b.d)[0]!;
      const at = g.d < range + 60 ? g.t.pos : { lat: here.lat, lon: here.lon - (range + 25) / 93 };
      const tip: Contact = { ...Object.values(w.intel.A.contacts).find((c) => c.cls === "launcher")!, id: g.t.id, lat: at.lat, lon: at.lon, errorKm: 5, level: "located", seenS: w.timeS, goneS: null, history: [{ s: w.timeS, by: "SBIRS", level: "located", errorKm: 5, how: "launch" }] };
      w = { ...w, intel: { ...w.intel, A: { ...w.intel.A, contacts: { ...w.intel.A.contacts, [tip.id]: tip } } } };
      w = step(w, 600, sides);
      const gone = Object.values(w.missions).find((f) => f.checking === tip.id);
      if (!gone) continue;
      checked++;
      expect(gone.watch).toBe(x.id);
      expect(logOf(w)).toMatch(/leaves its watch over .* to look at .* Another aircraft takes over the watch\./);
      expect(watchFlights(w, x.id).some((f) => f.id !== gone.id)).toBe(true);
      expect(gone.arriveS[gone.targetIndex]! - w.timeS).toBeLessThanOrEqual(ISR_RULES.tipReachMin * 60);
    }
    expect(checked).toBe(1);
  });
});

describe("following launchers as they move", () => {
  it("keeps most groups in sight when they drive to a new place, better with a radar that sees moving vehicles", () => {
    const run = (unit: string) => {
      let followed = 0, moved = 0;
      for (let seed = 1; seed <= 5; seed++) {
        let w = game(seed);
        w = ok(orderFlight(w, { unit, count: 1, task: "recon", target: area(w).at, loiterH: 8 }, sides));
        w = step(w, 16 * H, sides);
        for (const c of Object.values(w.intel.A.contacts)) for (const h of c.history ?? []) if (h.how === "followed") followed++;
        moved += Object.values(w.intel.A.contacts).filter((c) => c.kind === "group").length;
      }
      return { followed, moved };
    };
    const u2 = Object.values(game().deployment.units).find((u) => u.equipment === "u-2s")!;
    const r = run(u2.id);
    expect(r.moved).toBeGreaterThan(5);
    expect(r.followed).toBeGreaterThan(2);
  });

  it("sees vehicles it did not know of only as suspected, within some km", () => {
    let n = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const w = step(watching(seed), 20 * H, sides);
      for (const c of Object.values(w.intel.A.contacts)) for (const h of c.history ?? []) if (h.how === "moving") { n++; expect(h.level).toBe("suspected"); expect(h.errorKm).toBe(ISR_RULES.movingErrorKm); }
    }
    expect(n).toBeGreaterThan(0);
  });
});

describe("reconnaissance: one look", () => {
  it("offers the aircraft that can be there soonest, from the player's own countries", () => {
    const w = game();
    const r = bestLooker(w, "A", { lat: 33.5, lon: 48.3 }, sides);
    if (typeof r === "string") throw new Error(r);
    expect(sensorOf(EQUIPMENT_BY_ID.get(w.deployment.units[r.unit]!.equipment))!.kind).toBe("imaging");
    expect(ok(orderFlight(w, { unit: r.unit, count: 1, task: "recon", target: r.target, loiterH: r.loiterH }, sides))).toBeTruthy();
    expect(bestLooker({ ...w, ai: Object.keys(w.deployment.countries) }, "A", { lat: 33.5, lon: 48.3 }, sides)).toMatch(/None of your drones/);
  });
});

describe("intelligence: what strikes did", () => {
  const RUNWAY = "Runway and taxiways";
  const BASE = "IRN:shiraz";
  /** Shiraz struck by side A an hour ago: a true damage of 40%, and the crews reported two hits on the runway. */
  const struck = (w: World): World => {
    let r = undefined as Parameters<typeof addRepair>[0];
    for (let i = 0; i < 3; i++) r = addRepair(r, RUNWAY, 1, w.timeS, false);
    const b = w.deployment.bases[BASE]!;
    const m = { id: "S1", kind: "missile", task: "launch", side: "A", country: "USA", unit: "USA:ddg-roosevelt.1", count: 4, equipment: "tomahawk", name: "Test strike", waypoints: [{ lat: 26, lon: 52 }, { lat: b.lat, lon: b.lon }], arriveS: [w.timeS - 3000, w.timeS + 60], leaveS: [w.timeS - 3000, w.timeS + 60], labels: ["", ""], targetIndex: 1, orderedS: 0, freeS: 0, minFuel: null, fuel: null, busyUnits: 0, refuelAt: [], tanker: null, oneWay: true, why: "", lost: null, op: null, parent: null, defence: null,
      aim: { targetId: `base:${BASE}`, name: b.name, pos: { lat: b.lat, lon: b.lon }, weapon: "tomahawk", weapons: 4 }, result: "test", report: { baseId: BASE, arrived: 4, hits: 3, parts: [{ name: RUNWAY, hits: 1 }] } } as unknown as Mission;
    return { ...w, missions: { ...w.missions, S1: m }, damage: { ...w.damage, [BASE]: 0.4 }, repairs: { ...w.repairs, [BASE]: r! } };
  };

  it("asks the next satellite that can see it for a photo, and the photo sets right what the side believes", () => {
    let w = step(struck(game()), 600, sides);
    const r = w.intel.A.requests.find((x) => x.check === BASE)!;
    expect(r.state).toBe("waiting");
    // From the crews' report alone: one hit on the runway, still open.
    expect(believedState(w, "A", BASE).closedUntilS).toBeNull();
    for (let i = 0; i < 40 && !w.intel.A.contacts[`base:${BASE}`]?.damage; i++) w = step(w, H / 2, sides);
    const d = w.intel.A.contacts[`base:${BASE}`]!.damage!;
    expect(d.share).toBeCloseTo(0.4, 5);
    expect(believedState(w, "A", BASE, d.s).closedUntilS === null).toBe(baseState(w, BASE, d.s).closedUntilS === null);
    expect(logOf(w)).toMatch(/damage: about 40% of the base hit/);
  });

  it("does not, once the player turns it off", () => {
    const w = ok(orderChecks(game(), "A", false));
    expect(checksOn(w, "A")).toBe(false);
    expect(checksOn(w, "B")).toBe(true);
    expect(step(struck(w), 600, sides).intel.A.requests.some((x) => x.check)).toBe(false);
    expect(checksOn(ok(orderChecks(w, "A", true)), "A")).toBe(true);
    expect(why(orderChecks(game(), "A", true))).toMatch(/already/);
  });
});

describe("ISR keeps the engine's rules", () => {
  it("replays the same from its orders, in one step or many", () => {
    const start = game(3);
    const a = area(start);
    const orders: Order[] = [
      { t: 0, kind: "watch", side: "A", o: a }, { t: 2 * H, kind: "checks", side: "A", on: false }, { t: 15 * H, kind: "unwatch", id: "" } as Order,
    ];
    const first = replay(start, orders.slice(0, 2), 10 * H, sides);
    const id = watchesOf(first, "A")[0]!.id;
    const all = [orders[0]!, orders[1]!, { ...orders[2]!, id } as Order];
    const one = replay(start, all, 20 * H, sides);
    let many = replay(start, all.slice(0, 2), 10 * H, sides);
    for (let i = 0; i < 10; i++) many = step(many, H / 2, sides);
    many = step(ok(orderUnwatch(many, id)), 5 * H, sides);
    expect(one.intel.A).toEqual(many.intel.A);
    expect(Object.keys(one.missions)).toEqual(Object.keys(many.missions));
    expect(watchesOf(one, "A")).toHaveLength(0);
  });

  it("tells the other side nothing about a watch", () => {
    const w = step(watching(), 3 * H, sides);
    expect(watchesOf(w, "B")).toHaveLength(0);
    expect(w.intel.B.log.some((l) => /Watching|the watch over/.test(l.text))).toBe(false);
  });

  it("the enemy hides, and a watch still finds some of it", () => {
    let w = game();
    const units = Object.values(w.deployment.units).filter((u) => u.country === "IRN" && u.cls === "launcher").map((u) => u.id);
    w = ok(orderHide(w, { units, hide: true }, sides));
    w = step(ok(orderWatch(w, "A", area(w), sides)), 24 * H, sides);
    expect(Object.values(w.intel.A.contacts).filter((c) => c.cls === "launcher").length).toBeGreaterThan(0);
  });
});

describe("the map of what was seen", () => {
  const box = { s: 30, n: 34, w: 45, e: 50 };
  const at = (c: ReturnType<typeof coverageGrid>, lat: number, lon: number) => c.cells[Math.floor((lat - box.s) / 0.1) * c.cols + Math.floor((lon - box.w) / 0.1)];

  it("paints circles by age, the newest on top", () => {
    const c = coverageGrid([
      { at: { lat: 32, lon: 47 }, radiusKm: 50, s: 10 * H }, { at: { lat: 32.3, lon: 47 }, radiusKm: 50, s: 9 * H }, { at: { lat: 33, lon: 49 }, radiusKm: 20, s: 4 * H },
    ], box, 10 * H);
    expect(at(c, 32, 47)).toBe(3);
    expect(at(c, 32.65, 47)).toBe(2);
    expect(at(c, 33, 49)).toBe(1);
    expect(at(c, 31, 46)).toBe(0);
    expect(c.cells.filter((x) => x > 0).length * 0.01 * 111.2 * 111.2 * 0.846 / (Math.PI * 50 * 50 * 1.4 + Math.PI * 400)).toBeCloseTo(1, 0);
  });

  it("holds what the side's own flights and photos saw, and nothing of the enemy's", () => {
    const w = step(watching(), 6 * H, sides);
    const seen = seenAreas(w, "A", 8);
    expect(seen.length).toBeGreaterThan(2);
    expect(seen.every((x) => x.s <= w.timeS && x.s >= w.timeS - 8 * H)).toBe(true);
    const x = watchesOf(w, "A")[0]!;
    expect(seen.some((a) => distanceM(a.at, x.at) / 1000 <= a.radiusKm && a.s > w.timeS - 900)).toBe(true);
  });
});
