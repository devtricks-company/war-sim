import { beforeEach, describe, expect, it } from "vitest";
import { FORCES, GULF_CAMPAIGN, GULF_EXAMPLE, REGIONS, countryAt, isControlled, sideOf } from "../src/data";
import {
  CARGO_RULES, MAGAZINE_RULES, batteryLoad, createGame, defend, deliveredS, depotAt, holdersOf, isInterceptor, lowMagazines, magazinesAt, orderCancel, orderCargo, orderHaul, orderHaulBack,
  orderLaunch, orderUnitMove, planCargo, planHaul, quickestWay, replay, roadRoute, startPerBattery, step, unitsAt, upkeepTick, widen, type HaulOrder, type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM, intermediate } from "../src/sim/detmath";
import { useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");
const H = 3600;
const PAC3 = "patriot-pac3";
const game = (seed = 1): World => createGame(seed, FORCES);
const at = (w: World, base: string, country = "USA", weapon = PAC3) => depotAt(w, base, country, weapon);
/** All of one weapon of a country: in stores, on batteries on the move, on trucks and in the air. */
const total = (w: World, country: string, weapon: string): number =>
  Object.values(w.depots).reduce((n, b) => n + (b[country]?.[weapon] ?? 0), 0)
  + (w.hauls ?? []).filter((h) => h.weapon === weapon && h.country === country && !h.gift).reduce((n, h) => n + h.amount, 0)
  + Object.values(w.missions).filter((m) => m.cargo?.weapon === weapon && m.country === country && !m.cargo.gift && m.result === null && !m.cancelled).reduce((n, m) => n + m.cargo!.amount, 0);
const truck: HaulOrder = { country: "USA", from: "USA:arifjan", to: "USA:al-udeid", weapon: PAC3, amount: 40 };

describe("interceptors at each base", () => {
  it("are shared out over the batteries, in every region, and add up to the country's stock", () => {
    for (const r of REGIONS) {
      const w = createGame(1, r.forces, r.id);
      for (const [iso, stocks] of Object.entries(w.stocks)) for (const [weapon, n] of Object.entries(stocks)) {
        if (!isInterceptor(weapon)) continue;
        expect(total(w, iso, weapon), `${r.id} ${iso} ${weapon}`).toBe(n);
        // Every site with batteries gets some, if there are enough to go round.
        const holders = holdersOf(Object.values(w.deployment.units), iso, weapon);
        if (n >= holders.reduce((k, h) => k + h.count, 0)) for (const h of holders) expect(w.depots[h.store]?.[iso]?.[weapon] ?? 0, `${h.store} ${weapon}`).toBeGreaterThan(0);
      }
    }
  });

  it("a battery fires only what its own base has", () => {
    const w = game();
    const launch = (x: World) => { const r = ok(orderLaunch(x, { unit: "IRN:srbm-south", weapon: "zolfaghar", count: 20, target: x.deployment.bases["USA:al-udeid"]! }, sides)); return r; };
    const fired = launch(w);
    const m0 = Object.values(fired.missions).at(-1)!;
    const m = { ...m0, aim: { ...m0.aim!, targetId: "base:USA:al-udeid", name: "Al Udeid", pos: w.deployment.bases["USA:al-udeid"]!, weapon: "zolfaghar", weapons: 20, by: "" } };
    const used = (x: World) => at(x, "USA:al-udeid");
    // Qatar's own Patriots also cover Al Udeid: without them only the US batteries there can fire.
    const alone: World = { ...fired, depots: { ...fired.depots, "QAT:doha-ad": {} } };
    const r = defend(alone, m, m.arriveS.at(-1)!, sides, new Map());
    const shot = used(alone) - used(r.world);
    expect(shot).toBeGreaterThan(0);
    expect(alone.stocks.USA![PAC3]! - r.world.stocks.USA![PAC3]!).toBe(shot);
    expect(at(r.world, "USA:arifjan")).toBe(at(alone, "USA:arifjan"));
    const empty: World = { ...alone, depots: { ...alone.depots, "USA:al-udeid": { ...alone.depots["USA:al-udeid"], USA: { ...alone.depots["USA:al-udeid"]!.USA, [PAC3]: 0 } } } };
    const r2 = defend(empty, m, m.arriveS.at(-1)!, sides, new Map());
    expect(r2.through).toBeGreaterThan(r.through);
    expect(r2.lines.join(" ")).toMatch(/No interceptors left in the store: .*Patriot PAC-3 MSE near Al Udeid/);
    expect(r2.world.stocks.USA![PAC3]).toBe(empty.stocks.USA![PAC3]);
  });

  it("tells which bases run low", () => {
    const w = game();
    expect(lowMagazines(w, "A", sides)).toEqual([]);
    const start = Math.round(startPerBattery(w, "USA", PAC3) * 3);
    const few = Math.floor(start * MAGAZINE_RULES.lowShare);
    const low: World = { ...w, depots: { ...w.depots, "USA:al-udeid": { USA: { [PAC3]: few } } } };
    expect(lowMagazines(low, "A", sides)).toMatchObject([{ base: "USA:al-udeid", country: "USA", weapon: PAC3, left: few, low: true }]);
    expect(lowMagazines(low, "B", sides)).toEqual([]);
  });

  it("stay in balance through a war the computer plays on both sides", () => {
    let w = game(2);
    w = { ...w, ai: Object.keys(w.deployment.countries).sort() };
    for (let h = 0; h < 40; h++) w = step(w, H, sides);
    expect(w.stocks.KWT![PAC3]).not.toBe(game(2).stocks.KWT![PAC3]);
    for (const [iso, stocks] of Object.entries(w.stocks)) for (const [weapon, n] of Object.entries(stocks)) {
      if (!isInterceptor(weapon)) continue;
      expect(total(w, iso, weapon), `${iso} ${weapon}`).toBe(n);
    }
    for (const [base, by] of Object.entries(w.depots)) for (const ws of Object.values(by)) for (const [id, n] of Object.entries(ws)) expect(n, `${base} ${id}`).toBeGreaterThanOrEqual(0);
    // Forty hours of war with the computer on both sides: near five seconds alone, more while the other tests run.
  }, 20_000);
});

describe("a battery that moves", () => {
  it("takes its share of the missiles along, and puts them in the store of the new base", () => {
    const w = game();
    const had = at(w, "USA:arifjan"), there = at(w, "USA:al-udeid");
    const n = unitsAt(w.deployment, "USA:arifjan").here.find((u) => u.equipment === PAC3)!.count;
    const r = orderUnitMove(w, "USA:patriot-kwt", "USA:al-udeid", sides, 1);
    const moved = ok(r);
    const share = Math.floor(had / n);
    expect(r.ok && r.why).toMatch(new RegExp(`by road through allied countries.* It takes ${share} interceptors along`));
    expect(at(moved, "USA:arifjan")).toBe(had - share);
    expect(at(moved, "USA:al-udeid")).toBe(there);
    const unit = Object.values(moved.deployment.units).find((u) => u.move?.to === "USA:al-udeid")!;
    const after = step(moved, unit.move!.arriveS + 600, sides), plain = step(w, unit.move!.arriveS + 600, sides);
    // What came in the morning may go to another base now, so compare all of them.
    expect(total(after, "USA", PAC3)).toBe(total(plain, "USA", PAC3));
    expect(at(after, "USA:al-udeid")).toBeGreaterThanOrEqual(there + share);
    expect(magazinesAt(after, "USA:al-udeid").find((x) => x.weapon === PAC3)!.batteries).toBe(magazinesAt(w, "USA:al-udeid").find((x) => x.weapon === PAC3)!.batteries + 1);
  });

  it("takes at most what its launchers hold; the rest stays behind and can be sent on", () => {
    const w0 = game();
    const full: World = { ...w0, depots: { ...w0.depots, "USA:al-dhafra": { USA: { [PAC3]: 500 } } } };
    const n = unitsAt(full.deployment, "USA:al-dhafra").here.find((u) => u.equipment === PAC3)!.count;
    const moved = ok(orderUnitMove(full, "USA:patriot-dhafra", "USA:al-udeid", sides));
    expect(at(moved, "USA:al-dhafra")).toBe(500 - batteryLoad(PAC3) * n);
    expect(magazinesAt(moved, "USA:al-dhafra").find((r) => r.weapon === PAC3)).toMatchObject({ batteries: 0, left: 500 - batteryLoad(PAC3) * n, low: false });
    expect(planHaul(moved, { country: "USA", from: "USA:al-dhafra", to: "USA:al-udeid", weapon: PAC3, amount: 100 }, sides).ok).toBe(true);
  });

  it("goes by road through allied countries when that is quicker, by air otherwise", () => {
    const w = game();
    const near = orderUnitMove(w, "USA:patriot-psab", "USA:al-udeid", sides), far = orderUnitMove(w, "USA:patriot-kor", "USA:al-udeid", sides, 1);
    expect(why(far)).toBe("");
    expect(near.ok && near.why).toMatch(/by road through allied countries/);
    expect(far.ok && far.why).toMatch(/by transport aircraft/);
    // Iraq is on the other side: no road through it.
    const iraq = orderUnitMove(w, "USA:patriot-iraq", "USA:arifjan", sides);
    expect(iraq.ok && iraq.why).toMatch(/by transport aircraft/);
  });
});

describe("the way by road", () => {
  const road = (w: World, from: string, to: string, country = "USA") => roadRoute(w.deployment, country, w.deployment.bases[from]!, w.deployment.bases[to]!, sides);

  it("is a straight line where nothing is in the way", () => {
    const r = road(game(), "USA:al-udeid", "USA:prince-sultan");
    expect(typeof r !== "string" && r.points).toHaveLength(2);
  });

  it("goes around the Persian Gulf, over land of its own side", () => {
    const w = game();
    const r = road(w, "USA:arifjan", "USA:al-udeid");
    if (typeof r === "string") throw new Error(r);
    const a = w.deployment.bases["USA:arifjan"]!, b = w.deployment.bases["USA:al-udeid"]!;
    expect(r.points.length).toBeGreaterThan(2);
    expect(r.lengthM).toBeGreaterThan(distanceM(a, b));
    expect(r.lengthM).toBeLessThan(distanceM(a, b) * 1.3);
    for (let k = 1; k < r.points.length; k++) for (let f = 0; f <= 1; f += 0.1) {
      const p = intermediate(r.points[k - 1]!, r.points[k]!, f);
      if (distanceM(p, a) < 60_000 || distanceM(p, b) < 60_000) continue;
      expect(countryAt(p.lat, p.lon)?.name, `${p.lat} ${p.lon}`).toMatch(/Kuwait|Saudi Arabia|Qatar/);
    }
  });

  it("does not go through the other side, or over the sea to another continent", () => {
    const w = game();
    expect(road(w, "USA:al-asad", "USA:muwaffaq-salti")).toBe("Iraq is");
    expect(road(w, "USA:fort-bliss", "USA:al-udeid")).toBe("the sea is");
  });

  it("is what a battery drives too, and the map draws it", () => {
    const w = game();
    const moved = ok(orderUnitMove(w, "KWT:patriot", "QAT:doha-ad", sides, 1));
    const u = Object.values(moved.deployment.units).find((x) => x.move)!;
    expect(u.move!.route!.length).toBeGreaterThan(2);
  });
});

describe("missiles by truck", () => {
  it("leave the store at once and are there after the drive", () => {
    const w = game();
    const p = ok(planHaul(w, truck, sides));
    expect(p.arriveS - w.timeS).toBeGreaterThan((CARGO_RULES.loadH + CARGO_RULES.unloadH) * H);
    const sent = ok(orderHaul(w, truck, sides));
    expect(at(sent, truck.from)).toBe(at(w, truck.from) - 40);
    expect(at(sent, truck.to)).toBe(at(w, truck.to));
    expect(sent.stocks.USA![PAC3]).toBe(w.stocks.USA![PAC3]);
    const before = step(sent, p.arriveS - 600, sides), after = step(sent, p.arriveS + 600, sides), plain = step(w, p.arriveS + 600, sides);
    expect(before.hauls).toHaveLength(1);
    expect(after.hauls).toHaveLength(0);
    expect(at(after, truck.to) - at(plain, truck.to)).toBe(40);
    expect(after.intel.A.log.some((l) => /Trucks delivered 40 Patriot PAC-3 MSE interceptors to Al Udeid/.test(l.text))).toBe(true);
  });

  it("go to an ally with the same system and change hands there", () => {
    const w = game();
    const sent = ok(orderHaul(w, { ...truck, to: "KWT:kuwait-ad" }, sides));
    expect(sent.hauls![0]).toMatchObject({ gift: "KWT" });
    expect(sent.stocks.USA![PAC3]).toBe(w.stocks.USA![PAC3]! - 40);
    const t = sent.hauls![0]!.arriveS + 600;
    const after = step(sent, t, sides), plain = step(w, t, sides);
    expect(after.stocks.KWT![PAC3]! - plain.stocks.KWT![PAC3]!).toBe(40);
    expect(at(after, "KWT:kuwait-ad", "KWT") - at(plain, "KWT:kuwait-ad", "KWT")).toBe(40);
  });

  it("can turn back: at once before they leave, later by the way they came", () => {
    const w = game();
    const sent = ok(orderHaul(w, truck, sides));
    const early = ok(orderHaulBack(sent, sent.hauls![0]!.id));
    expect(early.hauls).toHaveLength(0);
    expect(at(early, truck.from)).toBe(at(w, truck.from));
    const road = step(sent, 6 * H, sides);
    const turned = ok(orderHaulBack(road, sent.hauls![0]!.id));
    const h = turned.hauls![0]!;
    expect(h).toMatchObject({ back: true, to: truck.from });
    expect(h.arriveS).toBe(road.timeS + (6 - CARGO_RULES.loadH) * H + CARGO_RULES.unloadH * H);
    expect(why(orderHaulBack(turned, h.id))).toMatch(/already on their way back/);
    const home = step(turned, h.arriveS - turned.timeS + 600, sides), plain = step(w, h.arriveS + 600, sides);
    expect(at(home, truck.from)).toBe(at(plain, truck.from));
    expect(why(orderHaulBack(home, h.id))).toMatch(/already arrived/);
  });

  it("are refused with a reason the player can read", () => {
    const w = game();
    const no = (o: Partial<HaulOrder>) => why(planHaul(w, { ...truck, ...o }, sides));
    expect(no({ amount: 5000 })).toMatch(/holds only/);
    expect(no({ amount: 0 })).toMatch(/at least one/);
    expect(no({ to: truck.from })).toMatch(/same base/);
    expect(no({ from: "USA:fort-bliss" })).toMatch(/The sea is in the way .* Send them with cargo aircraft/);
    expect(no({ to: "USA:ramstein" })).toMatch(/Unknown base|No Patriot/);
    expect(no({ to: "USA:mcchord" })).toMatch(/No Patriot PAC-3 MSE battery .* Move a battery there first/);
    expect(no({ weapon: "gbu-31" })).toMatch(/not an interceptor/);
    expect(no({ country: "KWT", from: "KWT:kuwait-ad", to: "IRN:isfahan" })).toMatch(/not on your side/);
  });

  it("may go ahead of a battery that is on its way", () => {
    const w = game();
    const to = "USA:shaheed-mwaffaq";
    expect(w.deployment.bases[to]).toBeUndefined();
    const free = Object.values(w.deployment.bases).find((b) => b.country === "SAU" && b.kind === "air" && !magazinesAt(w, b.id).length)!;
    expect(planHaul(w, { ...truck, to: free.id }, sides).ok).toBe(false);
    const moving = ok(orderUnitMove(w, "USA:patriot-psab", free.id, sides, 1));
    const sent = ok(orderHaul(moving, { ...truck, to: free.id }, sides));
    expect(sent.hauls![0]!.gift).toBeUndefined();
  });
});

describe("missiles by air", () => {
  const thaad = { unit: "USA:c17-charleston", count: 1, from: "USA:fort-bliss", to: "USA:israel-thaad", weapon: "thaad", amount: 10 };

  it("load and unload at the nearest air base when a site has no runway; trucks do the rest", () => {
    const w = game();
    const m = ok(planCargo(w, thaad, sides)).missions[0]!;
    expect(m.cargo).toMatchObject({ from: thaad.from, to: thaad.to });
    expect(w.deployment.bases[m.cargo!.load!]!.kind).toBe("air");
    expect(w.deployment.bases[m.cargo!.unload!]!.hostMapId).toBe(w.deployment.bases[thaad.to]!.hostMapId);
    const sent = ok(orderCargo(w, thaad, sides));
    expect(at(sent, thaad.from, "USA", "thaad")).toBe(at(w, thaad.from, "USA", "thaad") - 10);
    const landed = step(sent, m.arriveS[m.targetIndex]! + 600, sides);
    expect(landed.missions[Object.keys(sent.missions)[0]!]!.result).toMatch(/Trucks take them on to THAAD site in Israel/);
    expect(landed.hauls).toHaveLength(1);
    const t = deliveredS(m) + 600;
    const after = step(sent, t, sides), plain = step(w, t, sides);
    expect(at(after, thaad.to, "USA", "thaad") - at(plain, thaad.to, "USA", "thaad")).toBe(10);
    expect(after.stocks.USA!["thaad"]).toBe(plain.stocks.USA!["thaad"]);
  });

  it("go back where they came from when the flight is cancelled", () => {
    const w = game();
    const sent = ok(orderCargo(w, thaad, sides));
    const id = Object.keys(sent.missions)[0]!, m = sent.missions[id]!;
    const ground = ok(orderCancel(sent, { mission: id }));
    expect(at(ground, thaad.from, "USA", "thaad")).toBe(at(w, thaad.from, "USA", "thaad"));
    const air = step(sent, m.leaveS[m.cargo!.loadIndex ?? m.targetIndex - 1]! + 2 * H, sides);
    const back = ok(orderCancel(air, { mission: id }));
    const end = step(back, 72 * H, sides), plain = step(w, end.timeS, sides);
    expect(at(end, thaad.from, "USA", "thaad")).toBe(at(plain, thaad.from, "USA", "thaad"));
    expect(end.stocks.USA!["thaad"]).toBe(plain.stocks.USA!["thaad"]);
  });

  it("fly round the other side's countries, and turn back the same way", () => {
    const w = game();
    const o = { unit: "USA:c17-mcchord", count: 1, from: "USA:humphreys", to: "USA:al-udeid", weapon: PAC3, amount: 60 };
    const sent = ok(orderCargo(w, o, sides));
    const m = Object.values(sent.missions)[0]!;
    const over = (x: typeof m) => x.waypoints.slice(1).flatMap((p, i) => Array.from({ length: 101 }, (_, k) => intermediate(x.waypoints[i]!, p, k / 100)))
      .map((p) => countryAt(p.lat, p.lon)).filter((c) => c && sides(c.id) === "B").map((c) => c!.name);
    expect(m.labels.filter((l) => l === "Turning point").length).toBeGreaterThan(0);
    expect(over(m)).toEqual([]);
    expect(m.waypoints).toHaveLength(m.arriveS.length);
    expect([...m.arriveS].sort((a, b) => a - b)).toEqual(m.arriveS);
    // Called back between the turning point and Al Udeid: by the turning point to the pick-up base again.
    const air = step(sent, m.arriveS[m.targetIndex]! - 600, sides);
    const back = ok(orderCancel(air, { mission: m.id })).missions[m.id]!;
    expect(over(back)).toEqual([]);
    expect(back.cargo).toMatchObject({ to: o.from });
    expect([...back.arriveS].sort((a, b) => a - b)).toEqual(back.arriveS);
  });

  it("the quickest way is a truck nearby and a flight from far away", () => {
    const w = game();
    expect(ok(quickestWay(w, truck, sides)).by).toBe("truck");
    const far = ok(quickestWay(w, { country: "USA", from: "USA:humphreys", to: "USA:al-udeid", weapon: PAC3, amount: 100 }, sides));
    expect(far.by).toBe("air");
    expect(far.arriveS).toBeGreaterThan(12 * H);
    expect(why(quickestWay(w, { country: "KWT", from: "KWT:kuwait-ad", to: "USA:al-asad", weapon: PAC3, amount: 1 }, sides))).toMatch(/in the way|not on your side|no cargo aircraft free/);
  });
});

describe("the computer", () => {
  it("sends trucks to a site of its own that runs out, once", () => {
    const w = game();
    const low: World = { ...w, depots: { ...w.depots, "USA:al-udeid": { USA: { ...w.depots["USA:al-udeid"]!.USA, [PAC3]: 2 } } } };
    const helped = upkeepTick(low, "USA", "A", sides, 0);
    expect(helped.hauls).toHaveLength(1);
    expect(helped.hauls![0]).toMatchObject({ country: "USA", to: "USA:al-udeid", weapon: PAC3 });
    expect(upkeepTick(helped, "USA", "A", sides, 1800).hauls).toHaveLength(1);
  });
});

describe("free play after a war", () => {
  it("bases that come in bring their interceptors with them", () => {
    const all = REGIONS.reduce((a, b) => (b.forces.length > a.forces.length ? b : a));
    const w = widen(step(game(), H, sides), all.forces, all.id);
    for (const [iso, stocks] of Object.entries(w.stocks)) for (const [weapon, n] of Object.entries(stocks)) if (isInterceptor(weapon)) expect(total(w, iso, weapon), `${iso} ${weapon}`).toBe(n);
  });
});

describe("the player's orders", () => {
  const st = () => useUi.getState();
  beforeEach(() => { st().startWar(GULF_CAMPAIGN, { control: { mode: "A" } } as never); st().beginWar(); });

  it("are recorded and replay to the same war", () => {
    const w0 = st().world;
    expect(st().sendMissiles(truck)).toBe(true);
    expect(st().world.hauls).toHaveLength(1);
    expect(st().war!.orders.at(-1)).toMatchObject({ kind: "haul", o: truck });
    st().askCancel({ haul: st().world.hauls![0]!.id });
    expect(st().world.hauls).toHaveLength(1); // only asked so far
    st().confirmCancel();
    expect(st().world.hauls).toHaveLength(0);
    expect(st().war!.orders.at(-1)).toMatchObject({ kind: "haulBack" });
    expect(st().sendMissiles({ country: "USA", from: "USA:humphreys", to: "USA:al-udeid", weapon: PAC3, amount: 50 })).toBe(true);
    expect(st().war!.orders.at(-1)).toMatchObject({ kind: "cargo" });
    const orders: Order[] = [{ t: 0, kind: "haul", o: truck }, { t: 7200, kind: "haulBack", id: `h${w0.nextId}` }, { t: 9000, kind: "haul", o: { ...truck, amount: 10 } }];
    const a = replay(w0, orders, 30 * H, sides), b = replay(w0, orders, 30 * H, sides);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("are refused for a country the computer plays", () => {
    const setup = { ...st().setup, control: { mode: "countries" as const, countries: [st().deployment.countries.USA!.mapId] } };
    useUi.setState({ setup });
    expect(isControlled(setup, st().deployment.countries.KWT!.mapId)).toBe(false);
    expect(st().sendMissiles({ country: "KWT", from: "KWT:kuwait-ad", to: "USA:arifjan", weapon: PAC3, amount: 5 })).toBe(false);
    expect(st().notice?.text).toMatch(/You do not control Kuwait/);
  });
});
