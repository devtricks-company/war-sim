import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_BY_ID, EMPTY_SETUP, EQUIPMENT, EQUIPMENT_BY_ID, FORCES, FORCES_BY_ISO, REGIONS, airAsw, playbookLines, regionOf, shallowAt, shipAsw, shipToShip, sideOf,
} from "../src/data";
import {
  ASW_RULES, SUB_RULES, SURFACE_RULES, airPicture, buoysLeft, createGame, doubtKm, enemyTargets, groupReachKm, isTorpedo, orderFlight, orderShips, orderSub, portFor,
  replay, seaState, shipArms, shipsOrders, snorkels, soundFactor, step, subContacts, subName, subState, subStatus, submarineOf, subsOrders, torpedoesLeft, torpedoLoad,
  type DBase, type DUnit, type LatLon, type Mission, type Order, type Side, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { baseMarkers } from "../src/ui/deployView";
import { intelRings, subMarkers } from "../src/ui/intelView";
import { seaNews, useUi } from "../src/ui/store";

const H = 3600;
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");

// A piece of deep, empty ocean east of Taiwan with only the ships that a test puts there. Side A is the coalition.
const SETUP = CAMPAIGN_BY_ID.get("taiwan-1")!.setup;
const sides: SideOf = (id) => sideOf(SETUP, id);
const EMPTY = { ...createGame(1, regionOf({ region: "taiwan" }).forces), region: "taiwan", ai: [] } as World;
const HERE: LatLon = { lat: 21.5, lon: 125.5 };
const north = (km: number, p: LatLon = HERE): LatLon => ({ lat: p.lat + km / 111.2, lon: p.lon });
interface Group { at: LatLon; ships: Record<string, string>; country: string; port?: boolean }
function ocean(groups: Record<string, Group>, seed = 1): World {
  const bases: Record<string, DBase> = {}, units: Record<string, DUnit> = {};
  for (const [name, g] of Object.entries(groups)) {
    const id = `${g.country}:${name}`, mapId = EMPTY.deployment.countries[g.country]!.mapId;
    bases[id] = {
      id, country: g.country, hostMapId: mapId, name, lat: g.at.lat, lon: g.at.lon, kind: "naval", atSea: !g.port, built: false, readyAtS: 0,
      capacity: { aircraft: 0, launchers: 0, airDefence: 0, ships: 12 }, move: null,
    };
    for (const [unit, equipment] of Object.entries(g.ships)) units[unit] = { id: unit, country: g.country, mapId, name: unit, equipment, count: 1, cls: "ship", base: id, move: null };
  }
  return { ...EMPTY, seed, deployment: { ...EMPTY.deployment, bases, units } };
}
const run = (w: World, h: number): World => step(w, h * H, sides);
const unit = (w: World, id: string): DUnit => w.deployment.units[id]!;
const place = (w: World, id: string): LatLon => { const b = w.deployment.bases[unit(w, id).base]!; return { lat: b.lat, lon: b.lon }; };
const torpedoes = (w: World): Mission[] => Object.values(w.missions).filter((m) => isTorpedo(m));
const news = (w: World, side: Side): string => w.intel[side].log.map((l) => l.text).join("\n");
/** The first seed in which something happens, so that a test does not depend on one roll. */
function first(make: (seed: number) => World, is: (w: World) => boolean, most = 40): World {
  for (let seed = 1; seed <= most; seed++) { const w = make(seed); if (is(w)) return w; }
  throw new Error("not in any seed");
}
/** Both groups see each other, and nobody has fired yet. */
const met = (make: (seed: number) => World, side: Side, id: string): World =>
  first((s) => run(ok(orderShips(ok(orderShips(make(s), { base: "USA:ours", act: "hold" }, sides)), { base: "CHN:theirs", act: "hold" }, sides)), 1), (x) => !!x.intel[side].contacts[id]);
/** A Chinese submarine 40 km from two American destroyers. */
const duel = (seed = 1, sub = "yuan"): World => ocean({ hunters: { at: HERE, country: "USA", ships: { "Destroyer 1": "arleigh-burke", "Destroyer 2": "arleigh-burke" } }, deep: { at: north(40), country: "CHN", ships: { Sub: sub } } }, seed);

describe("submarines in the data", () => {
  it("gives every submarine torpedoes, a noise level and a drive, with sources", () => {
    const subs = EQUIPMENT.flatMap((e) => (e.kind === "ship" && e.submarine ? [{ e, s: e.submarine }] : []));
    expect(subs.length).toBeGreaterThanOrEqual(20);
    for (const { e, s } of subs) {
      const t = EQUIPMENT_BY_ID.get(s.torpedo);
      expect(t?.kind, e.id).toBe("torpedo");
      expect(s.torpedoes.value, e.id).toBeGreaterThan(0);
      expect(s.torpedoes.value, e.id).toBeGreaterThanOrEqual(s.tubes.value > 6 ? 6 : s.tubes.value > 0 ? 1 : 0);
      for (const v of [s.torpedoes, s.tubes, s.quietKn, s.depthM]) expect(v.source, e.id).toMatch(/^https?:/);
      expect(s.quietKn.value, e.id).toBeLessThan(e.maxSpeedKn.value);
    }
  });

  it("puts a submarine at sea in a group of its own, over water, and marks the place as a game position", () => {
    const seen = new Set<string>();
    for (const c of [...FORCES, ...REGIONS.flatMap((r) => r.forces)]) {
      for (const u of c.units) {
        const e = EQUIPMENT_BY_ID.get(u.equipment);
        if (e?.kind !== "ship" || !e.submarine) continue;
        const b = c.bases.find((x) => x.id === u.base)!;
        if (!b.atSea) { expect(b.kind, u.id).toBe("naval"); continue; }
        seen.add(`${c.id}:${u.id}`);
        expect(c.units.filter((x) => x.base === b.id), `${c.id}:${b.id}`).toHaveLength(1);
        expect(u.count.value, u.id).toBe(1);
        expect(b.note, b.id).toMatch(/[Gg]ame position/);
      }
    }
    expect(seen.size).toBeGreaterThan(10);
  });

  it("tells the player what each country's submarines do", () => {
    expect(playbookLines(FORCES_BY_ISO.get("IRN")!.playbook, (id) => id).join(" ")).toMatch(/submarine/i);
  });

  it("knows shallow seas, where sonar hears only half as far", () => {
    expect(shallowAt(26.5, 52)).toBeTruthy(); // the Persian Gulf
    expect(shallowAt(55.5, 19)).toBeTruthy(); // the Baltic Sea
    expect(shallowAt(HERE.lat, HERE.lon)).toBeFalsy();
    expect(soundFactor({ lat: 26.5, lon: 52 })).toBe(0.5);
    expect(soundFactor(HERE)).toBe(1);
  });

  it("gives the P-8A its sonobuoys and torpedoes, and warships their sonar", () => {
    expect(airAsw("p-8a")!.buoys.value).toBeGreaterThan(100);
    expect(EQUIPMENT_BY_ID.get(airAsw("p-8a")!.torpedo)?.kind).toBe("torpedo");
    expect(shipAsw("arleigh-burke")?.helicopters).toBeTruthy();
    expect(shipAsw("nimitz")?.sonar.kind).toBe("none"); // its helicopters search, its escorts listen
    expect(shipToShip("nimitz")).toBeUndefined();
    expect(shipArms(duel(), unit(duel(), "Destroyer 1"))).toMatchObject({ weapon: "harpoon-ship", deck: true });
  });
});

describe("what submarines do", () => {
  it("hears ships first, creeps closer, fires two torpedoes at one ship and gets away", () => {
    const w = first((s) => run(duel(s), 12), (x) => torpedoes(x).some((m) => m.side === "B" && m.report?.hits));
    const m = torpedoes(w).find((x) => x.side === "B" && x.report?.hits)!;
    expect(m.count).toBe(SUB_RULES.salvo);
    expect(m.why).toMatch(/crept to within \d+ km .* air defence cannot stop them/);
    expect(m.result).toMatch(/\d hits?, .*(sunk|damaged)\. \(55% per torpedo: the ship listens/);
    expect(m.defence).toBeNull();
    const st = subState(w, unit(w, "Sub"));
    expect(st.torpedoes).toBeLessThanOrEqual(torpedoLoad(unit(w, "Sub")) - 2);
    const log = st.log.map((l) => l.text).join("\n");
    expect(log).toMatch(/Goes after /);
    expect(log).toMatch(/Fired 2 × Yu-6 torpedo/);
    expect(log).toMatch(/Gets away/);
    expect(news(w, "B")).toMatch(/hears ships with its sonar/);
    expect(news(w, "A")).toMatch(/was hit by .*torpedo.* A submarine is near/);
  });

  it("puts a destroyer out of action with one torpedo", () => {
    const w = first((s) => run(duel(s), 12), (x) => torpedoes(x).some((m) => m.report?.hits === 1));
    const m = torpedoes(w).find((x) => x.report?.hits === 1)!;
    expect(m.report!.destroyed).toHaveLength(1);
    expect(unit(w, m.report!.destroyed[0]!.unit).count).toBe(0);
  });

  it("only listens when told to hold", () => {
    for (const seed of [1, 2, 3]) {
      const w = run(ok(orderSub(duel(seed), { unit: "Sub", act: "hold" }, sides)), 12);
      expect(torpedoes(w).filter((m) => m.side === "B")).toHaveLength(0);
      expect(distanceM(place(w, "Sub"), north(40))).toBeLessThan(60_000); // it may have had to get away from hunters
      expect(Object.values(w.intel.B.contacts).some((c) => c.kind === "base")).toBe(true);
    }
  });

  it("sails where it is told, stops, and goes home for more torpedoes", () => {
    const w0 = ocean({ deep: { at: HERE, country: "CHN", ships: { Sub: "type-093" } }, port: { at: { lat: 18.22, lon: 109.7 }, country: "CHN", ships: {}, port: true } });
    const to = north(-100);
    const w1 = ok(orderSub(w0, { unit: "Sub", act: "sail", to }, sides));
    expect(subStatus(w1, unit(w1, "Sub"))).toMatch(/On the way to its station/);
    const w2 = run(w1, 3);
    const gone = distanceM(HERE, place(ok(orderSub(w2, { unit: "Sub", act: "stop" }, sides)), "Sub")) / 1000;
    expect(gone).toBeCloseTo(3 * submarineOf(unit(w1, "Sub"))!.quietKn.value * 1.852, -1);
    const there = run(w1, 24);
    expect(distanceM(place(there, "Sub"), to)).toBeLessThan(2000);
    expect(subState(there, unit(there, "Sub")).phase).toBe("post");
    // Home: a unit of the port again, with all its torpedoes after a day there.
    const port = portFor(there, unit(there, "Sub"), sides)!;
    expect(port.base.id).toBe("CHN:port");
    const spent = { ...there, sea: { ...seaState(there), subs: { Sub: { ...subState(there, unit(there, "Sub")), torpedoes: 2 } } } };
    const home = run(ok(orderSub(spent, { unit: "Sub", act: "home" }, sides)), Math.ceil(port.km / 20) + 30);
    expect(unit(home, "Sub").base).toBe("CHN:port");
    expect(subState(home, unit(home, "Sub")).torpedoes).toBe(torpedoLoad(unit(home, "Sub")));
  });

  it("goes home by itself once its torpedoes are gone", () => {
    const w0 = ocean({ deep: { at: HERE, country: "CHN", ships: { Sub: "song" } }, port: { at: { lat: 18.22, lon: 109.7 }, country: "CHN", ships: {}, port: true } });
    const w = run({ ...w0, sea: { ...seaState(w0), subs: { Sub: { ...subState(w0, unit(w0, "Sub")), torpedoes: 0 } } } }, 1);
    expect(subState(w, unit(w, "Sub")).phase).toBe("home");
    expect(news(w, "B")).toMatch(/has no torpedoes left and goes home to port/);
  });

  it("refuses orders that make no sense, and says why", () => {
    const w = duel();
    expect(why(orderSub(w, { unit: "Destroyer 1", act: "hold" }, sides))).toMatch(/not a submarine/);
    expect(why(orderSub(w, { unit: "Sub", act: "sail", to: { lat: 23.7, lon: 121 } }, sides))).toMatch(/on land/);
    expect(why(orderSub(w, { unit: "Sub", act: "home" }, sides))).toMatch(/no port to go to/);
    const sunk = { ...w, deployment: { ...w.deployment, units: { ...w.deployment.units, Sub: { ...unit(w, "Sub"), count: 0 } } } };
    expect(why(orderSub(sunk, { unit: "Sub", act: "attack" }, sides))).toMatch(/is sunk/);
  });

  it("needs air once a day with a diesel, every four days with an air-independent drive, and never with a reactor", () => {
    const share = (sub: string) => { const w = duel(1, sub); let up = 0; for (let t = 0; t < 96 * H; t += 300) if (snorkels(w, unit(w, "Sub"), t)) up += 300; return up / H; };
    expect(share("kilo-636")).toBeCloseTo(6, 0);
    expect(share("yuan")).toBeCloseTo(1.5, 0);
    expect(share("type-093")).toBe(0);
  });
});

describe("hunting submarines", () => {
  /** A patrol aircraft over the place of a submarine. */
  const patrol = (seed: number, sub = "song", task: "patrol" | "recon" = "patrol"): World => {
    const w = ocean({ deep: { at: HERE, country: "CHN", ships: { Sub: sub } }, field: { at: { lat: 24.3, lon: 124.2 }, country: "USA", ships: {}, port: true } }, seed);
    const field = { ...w.deployment.bases["USA:field"]!, kind: "air" as const, capacity: { aircraft: 40, launchers: 0, airDefence: 0, ships: 0 } };
    const p8: DUnit = { id: "P-8", country: "USA", mapId: field.hostMapId, name: "P-8", equipment: "p-8a", count: 4, cls: "aircraft", base: field.id, move: null };
    const world = { ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, [field.id]: field }, units: { ...w.deployment.units, "P-8": p8 } } };
    return run(ok(orderFlight(world, { unit: "P-8", count: 1, task, target: north(8), loiterH: 5 }, sides)), 9);
  };
  const flight = (w: World) => Object.values(w.missions).find((m) => m.equipment === "p-8a")!;

  it("finds one with sonobuoys and sinks it with light torpedoes, and says how", () => {
    const w = first((s) => patrol(s), (x) => unit(x, "Sub").count === 0);
    expect(news(w, "A")).toMatch(/Sonobuoys of P-8A Poseidon \(M\d+\): something under water, placed to within 2 km\. It may be a submarine\./);
    const m = torpedoes(w).find((x) => x.report?.destroyed.length)!;
    expect(m.why).toMatch(/placed a submarine to within .* dropped 2 × Mk 54 light torpedo/);
    expect(m.result).toMatch(/hit\. A Type 039 Song-class submarine was sunk\. \(25% per torpedo\.\)/);
    expect(torpedoesLeft(w, flight(w))).toBe(Math.round(airAsw("p-8a")!.torpedoes.value) - torpedoes(w).reduce((n, x) => n + x.count, 0));
    expect(news(w, "B")).toMatch(/Sub was sunk by a Mk 54/);
    const c = Object.values(seaState(w).contacts.A)[0]!;
    expect(subName(c)).toBe("Sunk submarine");
  });

  it("uses up its sonobuoys while it searches, and a search flight without torpedoes only finds", () => {
    const w = first((s) => patrol(s, "song", "recon"), (x) => Object.keys(seaState(x).contacts.A).length > 0);
    const m = flight(w), a = airAsw("p-8a")!;
    expect(buoysLeft(m, m.arriveS[m.targetIndex]!)).toBe(a.buoys.value);
    expect(buoysLeft(m, m.leaveS[m.targetIndex]!)).toBe(a.buoys.value - Math.floor((m.leaveS[m.targetIndex]! - m.arriveS[m.targetIndex]!) / 300));
    expect(torpedoesLeft(w, m)).toBe(0);
    expect(torpedoes(w)).toHaveLength(0);
  });

  it("hears a noisy submarine far more often than a very quiet one", () => {
    const heard = (sub: string) => { let n = 0; for (let s = 1; s <= 24; s++) if (Object.keys(seaState(patrol(s, sub, "recon")).contacts.A).length) n++; return n; };
    const noisy = heard("type-093"), quiet = heard("yuan");
    expect(noisy).toBeGreaterThan(quiet);
    expect(noisy).toBeGreaterThan(16);
    expect(quiet).toBeGreaterThan(2);
  });

  it("never shows a submarine to radars or satellites, and never says which one it is", () => {
    const w = first((s) => run(duel(s), 8), (x) => subContacts(x, "A").length > 0);
    expect(enemyTargets(w, "A", sides, w.timeS).some((x) => x.baseId === "CHN:deep")).toBe(false);
    expect(Object.keys(w.intel.A.contacts).some((id) => id.includes("deep"))).toBe(false);
    expect(news(w, "A")).not.toMatch(/Sub\b|deep|Yuan/);
    const c = subContacts(w, "A")[0]!;
    expect(subName(c)).toMatch(/^(Possible s|S)ubmarine$/);
    expect(doubtKm(c, c.seenS)).toBe(c.errorKm);
    expect(doubtKm(c, c.seenS + 2 * H)).toBeCloseTo(c.errorKm + 2 * ASW_RULES.growKmh);
    // The mark is somewhere within its circle, not at the true place.
    expect(distanceM(c, place(w, "Sub"))).toBeGreaterThan(0);
  });

  it("drops a mark that nobody has heard for hours", () => {
    const w0 = first((s) => run(duel(s), 8), (x) => subContacts(x, "A").length > 0);
    const far = { ...w0, deployment: { ...w0.deployment, units: { Sub: unit(w0, "Sub") } } };
    expect(subContacts(run(far, ASW_RULES.dropH + 1), "A")).toHaveLength(0);
  });

  it("does not let radar or air defence see torpedoes", () => {
    let seen = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let w = duel(seed);
      for (let i = 0; i < 60; i++) {
        w = run(w, 1 / 6);
        const under = torpedoes(w).filter((m) => m.side === "B" && m.arriveS[1]! > w.timeS).map((m) => m.id);
        if (!under.length) continue;
        seen++;
        const air = new Set(airPicture(w, "A", sides, w.timeS).map((x) => x.id));
        for (const id of under) expect(air.has(id)).toBe(false);
      }
      for (const m of torpedoes(w)) expect(m.defence).toBeNull();
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe("warships against warships", () => {
  const sea = (km: number, seed = 1): World => ocean({
    ours: { at: HERE, country: "USA", ships: { "Destroyer 1": "arleigh-burke" } },
    theirs: { at: north(km), country: "CHN", ships: { "Frigate 1": "type-054a", "Frigate 2": "type-054a" } },
  }, seed);
  const salvos = (w: World, side: Side) => Object.values(w.missions).filter((m) => m.side === side && m.kind === "missile" && !isTorpedo(m) && /by itself/.test(m.why));

  it("fires missiles at enemy ships that it tracks and can reach, and counts what is left", () => {
    const w = first((s) => run(sea(60, s), 3), (x) => salvos(x, "B").length > 0);
    const m = salvos(w, "B")[0]!;
    expect(m.equipment).toBe("yj-83");
    expect(m.count).toBeLessThanOrEqual(SURFACE_RULES.each);
    expect(m.result ?? "").toMatch(/YJ-83/);
    expect(m.defence).not.toBeNull(); // missiles through the air can be shot down
    const u = unit(w, m.unit);
    expect(shipArms(w, u)!.left).toBe(shipArms(w, u)!.full - salvos(w, "B").filter((x) => x.unit === u.id).reduce((n, x) => n + x.count, 0));
  });

  it("does not fire by itself when told to hold", () => {
    for (const seed of [1, 2, 3, 4]) {
      const w = run(ok(orderShips(sea(60, seed), { base: "CHN:theirs", act: "hold" }, sides)), 3);
      expect(salvos(w, "B")).toHaveLength(0);
    }
  });

  it("goes after ships it knows until its missiles reach them", () => {
    const w0 = met((s) => ocean({ ours: { at: HERE, country: "USA", ships: { "Destroyer 1": "arleigh-burke" } }, theirs: { at: north(80), country: "CHN", ships: { "Frigate 1": "type-054a" } } }, s), "A", "base:CHN:theirs");
    // The Chinese ship has sailed on in the meantime.
    const c = w0.intel.A.contacts["base:CHN:theirs"]!;
    const away = { ...w0.deployment.bases["CHN:theirs"]!, ...north(400) };
    const w1: World = { ...w0, missions: {}, deployment: { ...w0.deployment, bases: { ...w0.deployment.bases, "CHN:theirs": away } }, intel: { ...w0.intel, A: { ...w0.intel.A, contacts: { [c.id]: { ...c, ...north(400), seenS: w0.timeS } } } } };
    const r = orderShips(w1, { base: "USA:ours", act: "chase", target: c.id }, sides);
    expect(r.ok ? r.why : r.reason).toMatch(/goes after .*Its missiles reach \d+ km/);
    const w2 = ok(r);
    expect(w2.deployment.bases["USA:ours"]!.move).not.toBeNull();
    const w3 = run(w2, 4);
    expect(distanceM(w3.deployment.bases["USA:ours"]!.move ? intermediateOf(w3, "USA:ours") : w3.deployment.bases["USA:ours"]!, HERE)).toBeGreaterThan(100_000);
    // Nobody sees them any more: it gives up after some hours.
    const w4 = run(w2, SURFACE_RULES.lostH + 1);
    expect(seaState(w4).chases["USA:ours"]).toBeUndefined();
    expect(news(w4, "A")).toMatch(/nobody has seen .* for 6 hours/);
    const stopped = ok(orderShips(w2, { base: "USA:ours", act: "stop" }, sides));
    expect(stopped.deployment.bases["USA:ours"]!.move).toBeNull();
  });
  const intermediateOf = (w: World, id: string): LatLon => { const s = ok(orderShips(w, { base: id, act: "stop" }, sides)); return s.deployment.bases[id]!; };

  it("cannot go after ships without missiles against ships", () => {
    const w = ocean({ ours: { at: HERE, country: "USA", ships: { Carrier: "nimitz" } }, theirs: { at: north(60), country: "CHN", ships: { "Frigate 1": "type-054a" } } });
    expect(groupReachKm(w, "USA:ours")).toBe(0);
    const seen = first((s) => run({ ...w, seed: s }, 1), (x) => !!x.intel.A.contacts["base:CHN:theirs"]);
    expect(why(orderShips(seen, { base: "USA:ours", act: "chase", target: "base:CHN:theirs" }, sides))).toMatch(/no missiles against ships/);
    expect(why(orderShips(seen, { base: "USA:ours", act: "chase", target: "base:CHN:nothing" }, sides))).toMatch(/does not know where/);
  });
});

describe("the computer at sea", () => {
  const china = regionOf({ region: "taiwan" }).forces.find((c) => c.id === "CHN")!.playbook!;
  const duelists = (): World => ocean({
    ours: { at: north(300), country: "USA", ships: { "Destroyer 1": "arleigh-burke" } },
    theirs: { at: HERE, country: "CHN", ships: { "Frigate 1": "type-054a", "Frigate 2": "type-054a" } },
    deep: { at: north(-100), country: "CHN", ships: { Sub: "yuan" } },
  });

  it("holds the fire of its ships and submarines until its war has begun", () => {
    const answers = { ...china, posture: "answer" as const, submarines: { answerH: 1, gapH: 12, most: 2 } };
    const w = subsOrders(shipsOrders(duelists(), "CHN", "B", answers, sides, H), "CHN", "B", answers, sides, H);
    expect(seaState(w).holdFire["CHN:theirs"]).toBe(true);
    expect(subState(w, unit(w, "Sub")).mode).toBe("hold");
    const attacks = { ...answers, posture: "attack" as const };
    const w2 = subsOrders(shipsOrders(w, "CHN", "B", attacks, sides, 2 * H), "CHN", "B", attacks, sides, 2 * H);
    expect(seaState(w2).holdFire["CHN:theirs"]).toBeUndefined();
    expect(subState(w2, unit(w2, "Sub")).mode).toBe("attack");
  });

  it("goes after ships it has seen, but not after more ships than it has", () => {
    const attacks = { ...china, posture: "attack" as const };
    const known = (ships: number): World => {
      const w = met((s) => { const d = { ...duelists(), seed: s }; return { ...d, deployment: { ...d.deployment, bases: { ...d.deployment.bases, "USA:ours": { ...d.deployment.bases["USA:ours"]!, ...north(80) } } } }; }, "B", "base:USA:ours");
      const c = { ...w.intel.B.contacts["base:USA:ours"]!, ...north(300), seenS: w.timeS, level: "identified" as const, contents: [{ equipment: "arleigh-burke", count: ships }] };
      return { ...w, intel: { ...w.intel, B: { ...w.intel.B, contacts: { [c.id]: c as typeof w.intel.B.contacts[string] } } } };
    };
    const w = known(1);
    expect(seaState(shipsOrders(w, "CHN", "B", attacks, sides, w.timeS)).chases["CHN:theirs"]?.target).toBe("base:USA:ours");
    const more = known(5);
    expect(seaState(shipsOrders(more, "CHN", "B", attacks, sides, more.timeS)).chases["CHN:theirs"]).toBeUndefined();
  });

  it("does the same thing twice from the same seed, and a replay with orders gives the same war", () => {
    expect(JSON.stringify(run(duel(5), 10))).toBe(JSON.stringify(run(duel(5), 10)));
    const orders: Order[] = [
      { t: 0, kind: "sub", o: { unit: "Sub", act: "hold" } },
      { t: 2 * H, kind: "ships", o: { base: "USA:hunters", act: "hold" } },
      { t: 3 * H, kind: "sub", o: { unit: "Sub", act: "attack" } },
    ];
    let w = duel(5);
    for (const [i, o] of orders.entries()) {
      w = ok(o.kind === "sub" ? orderSub(w, o.o, sides) : orderShips(w, (o as Extract<Order, { kind: "ships" }>).o, sides));
      w = step(w, (orders[i + 1]?.t ?? 10 * H) - w.timeS, sides);
    }
    expect(JSON.stringify(replay(duel(5), orders, 10 * H, sides))).toBe(JSON.stringify(w));
    expect(torpedoes(w).every((m) => m.side === "A" || m.leaveS[0]! >= 3 * H)).toBe(true);
  });
});

describe("the sea on the screen", () => {
  it("picks the news that matters most", () => {
    expect(seaNews(["Something else.", "Destroyer 1 was hit by a torpedo and sank. A submarine is near."])).toEqual({ text: "Destroyer 1 was hit by a torpedo and sank. A submarine is near.", good: false });
    expect(seaNews(["2 × Mk 54 light torpedo at a submarine: hit. A Song-class submarine was sunk. (25% per torpedo.)"])?.good).toBe(true);
    expect(seaNews(["A satellite passed."])).toBeNull();
  });

  it("draws your own submarines, and of the enemy's only the marks of what was heard", () => {
    const w = first((s) => run(duel(s), 8), (x) => subContacts(x, "A").length > 0);
    const c = subContacts(w, "A")[0]!;
    const s = { ...useUi.getState(), world: w, setup: SETUP, war: null, mySide: "A" as const } as ReturnType<typeof useUi.getState>;
    const own = baseMarkers(w.deployment, SETUP, null, w.intel.A.contacts);
    expect(own.some((m) => m.id === "USA:hunters")).toBe(true);
    expect(own.some((m) => m.id === "CHN:deep")).toBe(false);
    const marks = subMarkers(s);
    expect(marks.map((m) => m.id)).toEqual([`contact:${c.id}`]);
    expect([marks[0]!.lat, marks[0]!.lon]).toEqual([c.lat, c.lon]);
    expect(JSON.stringify({ ...marks[0], svg: "" })).not.toMatch(/Sub"|deep|[Yy]uan/);
    expect(marks[0]!.svg).toBe(subMarkers({ ...s, world: first((x) => run(duel(x, "type-093"), 8), (x) => subContacts(x, "A").length > 0) })[0]!.svg);
    const ring = intelRings(s).find((r) => r.kind === "error" && r.center.lat === c.lat)!;
    expect(ring.radiusM).toBeCloseTo(Math.max(1, doubtKm(c, w.timeS)) * 1000);
  });

  it("keeps the submarines of countries on no side off the map of free play", () => {
    expect(baseMarkers(duel().deployment, EMPTY_SETUP, null, {})).toEqual([]);
  });
});
