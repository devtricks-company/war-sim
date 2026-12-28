import { describe, expect, it } from "vitest";
import {
  BALTIC, CAMPAIGN_BY_ID, EQUIPMENT, FORCES, GULF, SOUTH_ASIA, UKRAINE, WORLD, forceOf, regionOf, sectorLine, sideOf, type FrontSector,
} from "../src/data";
import {
  LAND_RULES, createGame, frontValue, groundFactor, groundLost, groundOf, landState, landTaken, lineAt, orderFront, orderPackage, orderUnitMove, outlook, paceOf, replay, sectorsOf,
  step, strengthOf, suggestPackage, targetFromBase, troopsAt, warStatus,
  type DUnit, type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { pointInPolygon } from "../src/shared/polygon";
import { frontAreas, sectorText } from "../src/ui/frontView";
import { useUi } from "../src/ui/store";

const PARTS = WORLD.parts!;
const H = 3600, KM = 1000;
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");

const C = CAMPAIGN_BY_ID.get("ukraine-3")!;
const sides: SideOf = (id) => sideOf(C.setup, id);
const START = { ...createGame(1, UKRAINE.forces), region: "ukraine", ai: [] } as World;
const A = "UKR:front-huliaipole", B = "RUS:front-huliaipole", SECTOR = "ua-zaporizhzhia";
const sector = (id: string): FrontSector => PARTS.flatMap((r) => r.fronts ?? []).find((s) => s.id === id)!;

/** The war in Ukraine with only these troops: number of vehicles by equipment, by base. Aircraft and all else are left out, so that it runs fast. */
function front(troops: Record<string, Record<string, number>>, seed = 1): World {
  const units: Record<string, DUnit> = {};
  for (const [base, list] of Object.entries(troops)) for (const [equipment, count] of Object.entries(list)) {
    const country = base.slice(0, 3), id = `${base}/${equipment}`;
    units[id] = { id, country, mapId: START.deployment.countries[country]!.mapId, name: id, equipment, count, cls: "ground", base, move: null };
  }
  return { ...START, seed, deployment: { ...START.deployment, units } };
}
const run = (w: World, h: number): World => step(w, h * H, sides);
const attack = (w: World, base: string): World => ok(orderFront(w, { base, act: "attack" }, sides));
const kmOf = (w: World, id = SECTOR): number => landState(w).km[id] ?? 0;
const count = (w: World, base: string): number => troopsAt(w.deployment, base).reduce((n, u) => n + u.count, 0);
const news = (w: World, side: "A" | "B"): string => w.intel[side].log.map((l) => l.text).join("\n");

describe("fronts in the data", () => {
  const fronts = PARTS.flatMap((r) => (r.fronts ?? []).map((s) => ({ r, s })));

  it("has a front in Ukraine, around the Baltic, between India and Pakistan and in southern Lebanon", () => {
    for (const r of [UKRAINE, BALTIC, SOUTH_ASIA, GULF]) expect(r.fronts?.length, r.id).toBeGreaterThan(0);
    expect(new Set(fronts.map((x) => x.s.id)).size).toBe(fronts.length);
  });

  it("puts both army groups near the line, each on its own side of it", () => {
    for (const { r, s } of fronts) {
      const line = sectorLine(s).map(([lat, lon]) => ({ lat, lon }));
      const at = s.groups.map((id) => { const [iso, base] = id.split(":") as [string, string]; const b = forceOf({ region: r.id }, iso)?.bases.find((x) => x.id === base); expect(b?.kind, id).toBe("front"); return b!; });
      for (const b of at) {
        const km = Math.min(...lineAt(s, 0.001).map((p) => distanceM(p, b))) / KM;
        expect(km, `${s.id} ${b.id}`).toBeLessThan(40);
        expect(line.length, s.id).toBeGreaterThan(1);
      }
      // The first group stands on the side the second one pushes towards.
      const ahead = (p: { lat: number; lon: number }) => p.lat * Math.cos((s.push * Math.PI) / 180) + p.lon * Math.cos((p.lat * Math.PI) / 180) * Math.sin((s.push * Math.PI) / 180);
      expect(ahead(at[0]!), s.id).toBeGreaterThan(ahead(at[1]!));
      expect(s.why.length, s.id).toBeGreaterThan(20);
    }
  });

  it("gives every type of vehicle, gun and team its figures and what its class rests on", () => {
    const ground = EQUIPMENT.flatMap((e) => (e.kind === "ground" ? [e] : []));
    expect(ground.length).toBeGreaterThanOrEqual(40);
    for (const e of ground) { expect(e.classWhy.length, e.id).toBeGreaterThan(10); expect(e.sources.length, e.id).toBeGreaterThan(0); }
    for (const role of ["tank", "vehicle", "artillery", "infantry"]) expect(ground.some((e) => e.role === role), role).toBe(true);
  });

  it("marks every number of troops as an estimate, with its source", () => {
    for (const r of PARTS) for (const f of r.forces) for (const u of f.units) if (EQUIPMENT.find((e) => e.id === u.equipment)?.kind === "ground") { expect(u.count.estimate, `${f.id} ${u.id}`).toBe(true); expect(u.count.source).toBeTruthy(); }
  });
});

describe("the line", () => {
  it("moves in the middle and stays where it joins the rest of the front", () => {
    const s = sector(SECTOR), before = lineAt(s, 0.001), after = lineAt(s, 10);
    expect(distanceM(before[0]!, after[0]!)).toBeLessThan(10);
    expect(distanceM(before.at(-1)!, after.at(-1)!)).toBeLessThan(10);
    const mid = after[Math.floor(after.length / 2)]!;
    const far = Math.min(...before.map((p) => distanceM(p, mid))) / KM;
    expect(far).toBeGreaterThan(5);
    expect(far).toBeLessThan(11);
  });

  it("knows the land that changed hands", () => {
    const s = sector(SECTOR);
    expect(landTaken(s, 0.2)).toBeNull();
    const ring = landTaken(s, 12)!;
    const mid = lineAt(s, 6), p = mid[Math.floor(mid.length / 2)]!;
    expect(pointInPolygon(p.lon, p.lat, [ring])).toBe(true);
    const back = lineAt(s, -6), q = back[Math.floor(back.length / 2)]!;
    expect(pointInPolygon(q.lon, q.lat, [ring])).toBe(false);
  });
});

describe("strength", () => {
  it("counts modern tanks for more than old ones, and infantry mostly in defence", () => {
    const one = (equipment: string) => strengthOf([{ equipment, count: 100 }]);
    expect(one("leopard-2").attack).toBeGreaterThan(one("t-72").attack);
    expect(one("javelin-team").defence).toBeGreaterThan(one("javelin-team").attack);
    expect(one("t-72").attack).toBeGreaterThan(one("btr-80").attack);
    expect(strengthOf([{ equipment: "su-34", count: 10 }]).vehicles).toBe(0);
  });

  it("lets the ground help the defender, less so once the line has moved away from the trenches", () => {
    const s = sector(SECTOR);
    expect(groundFactor(s, 0)).toBe(s.defence);
    expect(groundFactor(s, 30)).toBeCloseTo(1 + (s.defence - 1) / 2);
    expect(groundFactor(s, 8)).toBeLessThan(s.defence);
    expect(paceOf(s, 1)).toBe(0);
    expect(paceOf(s, 1.5)).toBeCloseTo(s.pace / 2);
    expect(paceOf(s, 9)).toBe(s.pace);
  });
});

describe("the fighting", () => {
  it("leaves the front where it is while nobody attacks, and nobody loses anything", () => {
    const w = run(front({ [A]: { "t-72": 100 }, [B]: { "t-90m": 400 } }), 12);
    expect(landState(w).last).toEqual({});
    expect(kmOf(w)).toBe(0);
    expect([count(w, A), count(w, B)]).toEqual([100, 400]);
  });

  it("moves the line when the attack is much stronger, moves both groups with it, and says why", () => {
    const start = front({ [A]: { "t-72": 100 }, [B]: { "t-90m": 400 } });
    const w = run(attack(start, B), 24);
    const pace = sector(SECTOR).pace;
    expect(kmOf(w)).toBeGreaterThan(pace * 0.7);
    expect(kmOf(w)).toBeLessThanOrEqual(pace + 0.01);
    for (const id of [A, B]) expect(distanceM(w.deployment.bases[id]!, start.deployment.bases[id]!) / KM, id).toBeCloseTo(kmOf(w), 0);
    expect(count(w, A)).toBeLessThan(100);
    expect(count(w, B)).toBeLessThan(400);
    const now = landState(w).last[SECTOR]!;
    expect(now.pushed).toBe(1);
    expect(now.why.join(" ")).toMatch(/attacks with a strength of \d+.*defends with \d+.*ground makes the defence.*luck.*the line moves/i);
    expect(news(w, "A")).toMatch(/the enemy has pushed the front back 5 km/);
    expect(news(w, "B")).toMatch(/your side has pushed the front forward 5 km/);
    expect(groundOf(w, "A", sides).find((x) => x.sector.s.id === SECTOR)!.km).toBeLessThan(0);
    expect(groundLost(w, "A", sides)[0]).toMatchObject({ equipment: "t-72" });
  });

  it("does not move the line when the attack is weaker, and the attacker loses more", () => {
    const w = run(attack(front({ [A]: { "t-72b3": 200 }, [B]: { "t-72b3": 300 } }), A), 48);
    expect(kmOf(w)).toBe(0);
    expect(200 - count(w, A)).toBeGreaterThan(300 - count(w, B));
  });

  it("lets nobody fight from trenches when both attack", () => {
    const both = run(attack(attack(front({ [A]: { "t-72b3": 200 }, [B]: { "t-72b3": 260 } }), A), B), 6);
    const alone = run(attack(front({ [A]: { "t-72b3": 200 }, [B]: { "t-72b3": 260 } }), B), 6);
    expect(kmOf(both)).toBeGreaterThan(kmOf(alone));
    expect(landState(both).last[SECTOR]!.why.join(" ")).toMatch(/Both sides attack/);
  });

  it("weakens a group whose supplies or command posts were hit", () => {
    const start = front({ [A]: { "t-72b3": 200 }, [B]: { "t-72b3": 400 } });
    const hit: World = { ...start, repairs: { [B]: { "Supply dumps": 40 * H, "Field command posts": 40 * H } } };
    const l = outlook(run(hit, 1), "B", sides).find((x) => x.mine.id === B)!;
    expect(l.ownShape).toBeCloseTo(LAND_RULES.noSupply * LAND_RULES.noCommand);
    expect(kmOf(run(attack(hit, B), 12))).toBeLessThan(kmOf(run(attack(start, B), 12)));
  });

  it("stops an attack when the group has nothing left", () => {
    const w = attack(front({ [A]: { "t-72b3": 200 }, [B]: { "t-72b3": 1 } }), B);
    const gone = { ...w, deployment: { ...w.deployment, units: Object.fromEntries(Object.entries(w.deployment.units).map(([id, u]) => [id, u.base === B ? { ...u, count: 0 } : u])) } };
    expect(why(orderFront(gone, { base: B, act: "attack" }, sides))).toMatch(/attacking already/);
    const later = run({ ...gone, land: { ...landState(gone), attack: { [A]: true, [B]: true } } }, 2);
    expect(landState(later).attack[B]).toBeUndefined();
    expect(news(later, "B")).toMatch(/has no troops left and stops its attack/);
  });

  it("does the same thing twice, and a replay with orders gives the same front", () => {
    const start = front({ [A]: { "t-72": 100, "fpv-team": 200 }, [B]: { "t-90m": 300, "msta-s": 60 } }, 7);
    const orders: Order[] = [{ t: 2 * H, kind: "front", o: { base: B, act: "attack" } }, { t: 20 * H, kind: "front", o: { base: B, act: "hold" } }];
    const one = replay(start, orders, 30 * H, sides), two = replay(start, orders, 30 * H, sides);
    expect(one.land).toEqual(two.land);
    let live = run(start, 2); live = run(attack(live, B), 18); live = run(ok(orderFront(live, { base: B, act: "hold" }, sides)), 10);
    expect(live.land).toEqual(one.land);
    expect(kmOf(one)).toBeGreaterThan(0);
  });
});

describe("orders at the front", () => {
  it("tells what an attack would do, and refuses what makes no sense", () => {
    const w = run(front({ [A]: { "t-72": 60 }, [B]: { "t-90m": 400 } }), 1);
    const r = orderFront(w, { base: B, act: "attack" }, sides);
    expect(r.ok && r.why).toMatch(/times as strong as the defence it knows of: about \d+ km a day/);
    const weak = orderFront(w, { base: A, act: "attack" }, sides);
    expect(weak.ok && weak.why).toMatch(/the line will not move, and it loses more than the enemy/);
    expect(why(orderFront(w, { base: A, act: "hold" }, sides))).toMatch(/holds its ground already/);
    expect(why(orderFront(w, { base: "UKR:front-lyman", act: "attack" }, sides))).toMatch(/no troops left/);
    expect(why(orderFront(w, { base: "UKR:neptune-coast", act: "attack" }, sides))).toMatch(/not an army group/);
    const peace: SideOf = (id) => (id === "804" ? "A" : undefined);
    expect(why(orderFront(w, { base: A, act: "attack" }, peace))).toMatch(/opposite .* is not in the war/);
    expect(sectorsOf(w, peace)).toEqual([]);
  });

  it("sends tanks from a base behind the front by road, but not to an air base", () => {
    const start = front({ "UKR:reserve-south": { "leopard-2": 60 } });
    const id = "UKR:reserve-south/leopard-2";
    const w = ok(orderUnitMove(start, id, A, sides));
    const m = w.deployment.units[id]!.move!;
    const km = distanceM(start.deployment.bases["UKR:reserve-south"]!, start.deployment.bases[A]!) / KM;
    expect((m.arriveS - m.departS) / H).toBeGreaterThan(km / 60);
    const there = step(w, m.arriveS + 600, sides);
    expect(count(there, A)).toBe(60);
    expect(why(orderUnitMove(start, id, "UKR:starokostiantyniv", sides))).toMatch(/not a place for tanks/);
  });

  it("holds the front of a side whose troops see the enemy opposite, without a drone", () => {
    const l = outlook(run(front({ [A]: { "t-72": 60 }, [B]: { "t-90m": 400 } }), 1), "A", sides).find((x) => x.mine.id === A)!;
    expect(l.enemy.vehicles).toBe(400);
    expect(l.threat).toBeGreaterThan(1);
    expect(l.attack).toBeLessThan(1);
  });
});

describe("bases the front passes", () => {
  /** An air base of side A right behind the line, with aircraft and launchers on it. */
  const near = (): World => {
    const w = front({ [A]: { "t-72": 40 }, [B]: { "t-90m": 500 } });
    const p = lineAt(sector(SECTOR), 4), mid = p[Math.floor(p.length / 2)]!;
    const from = START.deployment.bases["UKR:starokostiantyniv"]!;
    const field = { ...from, id: "UKR:field", name: "Field strip", lat: mid.lat, lon: mid.lon };
    const mig = Object.values(START.deployment.units).find((u) => u.country === "UKR" && u.cls === "aircraft")!;
    return { ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, [field.id]: field }, units: { ...w.deployment.units, jets: { ...mig, id: "jets", name: "Jets", count: 6, base: field.id } } } };
  };

  it("fall into enemy hands, and their aircraft fly out to another base", () => {
    const w = run(attack(near(), B), 40);
    expect(kmOf(w)).toBeGreaterThan(5);
    expect(w.deployment.bases["UKR:field"]!.fallen).toBe(true);
    expect(w.damage["UKR:field"]).toBe(1);
    expect(w.deployment.units["jets"]!.base).not.toBe("UKR:field");
    expect(news(w, "A")).toMatch(/Field strip is lost: the front has passed it[\s\S]*Jets flew out to|Jets flew out to[\s\S]*Field strip is lost/);
    expect(news(w, "B")).toMatch(/Your side has taken Field strip/);
    expect(why(orderUnitMove(w, "jets", "UKR:field", sides))).toMatch(/enemy's hands/);
  });

  it("come back when the line does", () => {
    const lost = run(attack(near(), B), 40);
    const freed = run({ ...lost, land: { ...landState(lost), attack: {}, km: { ...landState(lost).km, [SECTOR]: 0 } } }, 1);
    expect(freed.deployment.bases["UKR:field"]!.fallen).toBeUndefined();
    expect(news(freed, "A")).toMatch(/Field strip is in your side's hands again/);
  });
});

describe("strikes on an army group", () => {
  it("destroy vehicles, and the report says so", () => {
    let w = { ...START, ai: [] } as World;
    w = run(w, 3);
    const before = troopsAt(w.deployment, "RUS:front-kupiansk").reduce((n, u) => n + u.count, 0);
    const pkg = suggestPackage(w, "A", sides, () => true, [targetFromBase(w, "A", "RUS:front-kupiansk")!]);
    w = ok(orderPackage(w, "A", pkg, sides));
    w = run(w, 12);
    const now = troopsAt(w.deployment, "RUS:front-kupiansk").reduce((n, u) => n + u.count, 0);
    expect(now).toBeLessThan(before);
  });
});

describe("the computer at the front", () => {
  it("attacks where it is clearly stronger, and holds where it is not", () => {
    const strong: World = { ...front({ [A]: { "t-72": 40 }, [B]: { "t-90m": 400 }, "UKR:front-lyman": { "leopard-2": 300 }, "RUS:front-lyman": { "t-72b3": 100 } }), ai: ["RUS"] };
    const w = run(strong, 8);
    expect(landState(w).attack[B]).toBe(true);
    expect(landState(w).attack["RUS:front-lyman"]).toBeUndefined();
  });

  it("does the same in every war with a front, for three days, without a person", () => {
    for (const id of ["south-asia-3", "baltic-1"]) {
      const c = CAMPAIGN_BY_ID.get(id)!, so: SideOf = (x) => sideOf(c.setup, x);
      let w = { ...createGame(3, regionOf({ region: c.region }).forces), region: c.region } as World;
      w = { ...w, ai: Object.keys(w.deployment.countries).sort() };
      w = step(w, 12 * H, so);
      for (const x of sectorsOf(w, so)) expect(Math.abs(landState(w).km[x.s.id] ?? 0), x.s.id).toBeLessThanOrEqual(x.s.pace / 2 + 0.01);
    }
  });

  it("looks on an army group as a target worth more while it attacks", () => {
    const w = run(front({ [A]: { "t-72": 40 }, [B]: { "t-90m": 400 } }), 1);
    const quiet = frontValue(w, "A", B, sides).value, fighting = frontValue(run(attack(w, B), 2), "A", B, sides).value;
    expect(fighting).toBeGreaterThan(quiet);
  });
});

describe("goals on land", () => {
  const c = (goals: typeof C.goals) => ({ ...C, goals });
  it("counts how far the front has moved, for both sides", () => {
    const w = run(attack(front({ [A]: { "t-72": 60 }, [B]: { "t-90m": 400 } }), B), 30);
    const km = kmOf(w);
    const lost = warStatus(w, c([{ kind: "line", km: 5 }, { kind: "aircraft", max: 40 }]), sides, 0);
    expect(km).toBeGreaterThan(5);
    expect(lost.outcome).toBe("defeat");
    expect(lost.goals[0]!.text).toMatch(/push the front back more than 5 km/);
    expect(warStatus(w, c([{ kind: "push", km: 5, count: 1 }]), sides, 0).goals[0]!.met).toBe(false);
    const theirs = { ...c([{ kind: "push", km: 5, count: 1 }]), attacker: "B" as const, player: "B" as const };
    expect(warStatus(w, theirs, sides, 0).outcome).toBe("victory");
  });
});

describe("the screen", () => {
  const setup = { ...C.setup, control: { mode: "A" as const } };
  it("draws the front, the land taken and an arrow for each attack it knows of", () => {
    const start = front({ [A]: { "t-72": 60 }, [B]: { "t-90m": 400 } });
    const quiet = frontAreas(start, setup, sides);
    expect(quiet.length).toBe(UKRAINE.fronts!.length);
    expect(quiet.every((a) => a.taken === null && a.arrows.length === 0)).toBe(true);
    // The enemy's order is secret until its attack begins.
    const ordered = attack(start, B), at = UKRAINE.fronts!.findIndex((s) => s.id === SECTOR);
    expect(frontAreas(ordered, setup, sides)[at]!.arrows).toEqual([]);
    expect(frontAreas(ordered, { ...setup, control: { mode: "B" } }, sides)[at]!.arrows.length).toBe(1);
    const area = frontAreas(run(ordered, 24), setup, sides)[at]!;
    expect(area.taken).not.toBeNull();
    expect(area.label).toMatch(/moved \d/);
    expect(area.arrows.length).toBe(1);
    const l = outlook(run(ordered, 24), "A", sides).find((x) => x.mine.id === A)!;
    expect(sectorText(run(ordered, 24), l, "A")).toMatch(/The enemy attacks: you lose \d+ km a day/);
  });

  it("records the order of a player, so that a shared war plays the same", () => {
    const st = () => useUi.getState();
    st().startWar("ukraine-3", { player: "A", control: { mode: "A" } });
    st().beginWar();
    st().orderArmy({ base: "UKR:front-pokrovsk", act: "attack" });
    expect(landState(st().world).attack["UKR:front-pokrovsk"]).toBe(true);
    expect(st().war!.orders.at(-1)).toEqual({ t: 0, kind: "front", o: { base: "UKR:front-pokrovsk", act: "attack" } });
    st().orderArmy({ base: "RUS:front-pokrovsk", act: "attack" });
    expect(landState(st().world).attack["RUS:front-pokrovsk"]).toBeUndefined();
  });
});

it("leaves wars without a front as they are", () => {
  const w = step({ ...createGame(1, FORCES), ai: [] } as World, 3 * H, () => undefined);
  expect(w.land).toBeUndefined();
});
