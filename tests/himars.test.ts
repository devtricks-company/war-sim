import { describe, expect, it } from "vitest";
import { EMPTY_SCENARIO, EQUIPMENT, EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, REGIONS, isPodMissile, perPod, podsFor, sideOf, type Scenario } from "../src/data";
import {
  MISSION_RULES, batteriesAt, canAdd, createGame, depotAt, lowMagazines, magazinesAt, orderCancel, orderCargo, orderHaul, orderLaunch, orderMoveBack, orderUnitMove, perLauncher,
  planHaul, planLaunch, planMoveBack, quickestWay, scenarioFiles, sharesOf, step, storeOf, takesAlong, takesLaunchers, weaponsFor, type HaulOrder, type SideOf, type World,
} from "../src/sim";
import { withAdded, withUnit } from "../src/ui/scenarioEdit";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");
const H = 3600, KUWAIT = "USA:arifjan", HIMARS = "USA:himars-kwt";
const game = (): World => createGame(1, FORCES);
/** A game with this many of a missile at a base, taken from the store of another one so that the total stays the same. */
const stocked = (w: World, base: string, weapon: string, n: number, country = "USA"): World => {
  const now = depotAt(w, base, country, weapon), set = (by: World["depots"][string] | undefined, x: number) => ({ ...by, [country]: { ...by?.[country], [weapon]: x } });
  return { ...w, depots: { ...w.depots, [base]: set(w.depots[base], n) }, stocks: { ...w.stocks, [country]: { ...w.stocks[country], [weapon]: w.stocks[country]![weapon]! + n - now } } };
};
/** All of one weapon of a country: in stores, with launchers on the move, on trucks and in the air. */
const total = (w: World, country: string, weapon: string): number =>
  Object.values(w.depots).reduce((n, b) => n + (b[country]?.[weapon] ?? 0), 0)
  + (w.hauls ?? []).filter((h) => h.weapon === weapon && h.country === country && !h.gift).reduce((n, h) => n + h.amount, 0)
  + Object.values(w.missions).filter((m) => m.cargo?.weapon === weapon && m.country === country && !m.cargo.gift && m.result === null && !m.cancelled).reduce((n, m) => n + m.cargo!.amount, 0);
const pods = EQUIPMENT.filter((e) => isPodMissile(e.id));

describe("HIMARS and M270 in the catalogue", () => {
  it("one pod holds six rockets, two PrSM or one ATACMS; an M270 has two pods", () => {
    expect(pods.map((e) => [e.id, perPod(e.id)]).sort()).toEqual([["atacms", 1], ["er-gmlrs", 6], ["glsdb", 6], ["gmlrs", 6], ["prsm", 2]]);
    for (const e of pods) {
      expect(perLauncher({ equipment: "himars" }, e.id)).toBe(perPod(e.id));
      expect(perLauncher({ equipment: "m270" }, e.id)).toBe(2 * perPod(e.id));
      expect([podsFor("himars", e.id), podsFor("m270", e.id), podsFor("patriot-pac3", e.id)]).toEqual([1, 2, 0]);
      expect(e.kind === "missile" && e.ownLauncher && e.weightKg!.value).toBeGreaterThan(200);
    }
    const km = (id: string) => { const e = EQUIPMENT_BY_ID.get(id)!; return e.kind === "missile" ? e.rangeKm.value : 0; };
    expect([km("gmlrs") > 69, km("gmlrs") < 93, km("er-gmlrs"), km("atacms"), km("prsm")]).toEqual([true, true, 150, 300, 500]);
  });

  it("no unit of any country is a missile in a pod: the launcher is the unit, and its country has missiles for it", () => {
    let launchers = 0;
    for (const r of REGIONS) for (const f of r.forces) for (const u of f.units) {
      expect(isPodMissile(u.equipment), `${r.id} ${f.id} ${u.id}`).toBe(false);
      const e = EQUIPMENT_BY_ID.get(u.equipment);
      if (e?.kind !== "launcher") continue;
      launchers++;
      const b = f.bases.find((x) => x.id === u.base)!;
      expect(takesLaunchers({ kind: b.kind, atSea: !!b.atSea }) || b.kind === "air-defence", `${f.id} ${b.name}`).toBe(true);
      expect(f.stocks.some((s) => e.loads.some((l) => l.weapon === s.equipment) && s.count.value > 0), `${r.id} ${f.id}`).toBe(true);
    }
    expect(launchers).toBeGreaterThan(15);
  });
});

describe("missiles for HIMARS and M270 at each base", () => {
  it("are shared out over the pods and add up to the country's stock, in every region", () => {
    for (const r of REGIONS) {
      const w = createGame(1, r.forces, r.id);
      for (const [iso, stocks] of Object.entries(w.stocks)) for (const e of pods) if (stocks[e.id]) expect(total(w, iso, e.id), `${r.id} ${iso} ${e.id}`).toBe(stocks[e.id]);
      expect(lowMagazines(w, "A", () => "A").filter((x) => isPodMissile(x.weapon)), r.id).toEqual([]);
    }
  });

  it("the panel of a base lists them by type, with the launchers counted one by one", () => {
    const w = game(), n = w.deployment.units[HIMARS]!.count;
    const rows = magazinesAt(w, KUWAIT).filter((r) => isPodMissile(r.weapon));
    expect(rows.map((r) => r.weapon).sort()).toEqual(["atacms", "er-gmlrs", "gmlrs", "prsm"]);
    expect(rows.find((r) => r.weapon === "gmlrs")).toMatchObject({ country: "USA", crews: n, batteries: n, left: depotAt(w, KUWAIT, "USA", "gmlrs") });
    // An M270 counts twice, because it carries two pods.
    const kor = w.deployment.units["USA:m270-kor"]!;
    expect(magazinesAt(w, kor.base).find((r) => r.weapon === "gmlrs")).toMatchObject({ crews: kor.count, batteries: 2 * kor.count });
    expect(batteriesAt(w.deployment, kor.base, "gmlrs")).toBe(kor.count * sharesOf("m270", "gmlrs"));
  });

  it("launchers fire full pods from the store of their own base, and nothing when it is empty", () => {
    const target = { lat: 30.1, lon: 49.0 }; // about 160 km from Camp Arifjan
    const w = stocked(stocked(game(), KUWAIT, "atacms", 9), KUWAIT, "prsm", 6), n = w.deployment.units[HIMARS]!.count;
    expect(weaponsFor(w, HIMARS).map((e) => e.id)).toEqual(expect.arrayContaining(["gmlrs", "atacms", "prsm"]));
    const plan = (weapon: string, count: number) => planLaunch(w, { unit: HIMARS, weapon, count, target }, sides);
    expect(why(plan("gmlrs", 6))).toMatch(/range|reach|far/i);
    const one = ok(plan("atacms", 1)), four = ok(plan("prsm", 4));
    expect([one.missions[0]!.count, four.missions[0]!.count]).toEqual([1, 4]);
    expect(why(plan("atacms", 10))).toMatch(/Only 9 ATACMS \(unitary\) left at .*Arifjan.*Bring more from another base/);
    const fired = ok(orderLaunch(w, { unit: HIMARS, weapon: "atacms", count: 9, target }, sides));
    expect([depotAt(fired, KUWAIT, "USA", "atacms"), fired.stocks.USA!.atacms]).toEqual([0, w.stocks.USA!.atacms! - 9]);
    expect(depotAt(fired, "USA:fort-bragg", "USA", "atacms")).toBe(depotAt(w, "USA:fort-bragg", "USA", "atacms"));
    // Nine launchers have an empty pod now; the others can still fire.
    expect(why(planLaunch(fired, { unit: HIMARS, weapon: "prsm", count: 2 * (n - 9) + 2, target }, sides))).not.toBe("");
    expect(ok(planLaunch(fired, { unit: HIMARS, weapon: "prsm", count: Math.min(6, 2 * (n - 9)), target }, sides)).missions).toHaveLength(1);
    expect(weaponsFor(fired, HIMARS).map((e) => e.id)).not.toContain("atacms");
    expect(MISSION_RULES.launcherReloadH).toBe(1);
  });

  it("missiles that have not left yet go back into the store of the base when the launch is cancelled", () => {
    const w = stocked(game(), KUWAIT, "atacms", 9), target = { lat: 30.1, lon: 49.0 };
    const x = ok(orderLaunch(w, { unit: HIMARS, weapon: "atacms", count: 4, target, tot: 5 * H }, sides)), m = Object.values(x.missions).find((y) => y.equipment === "atacms")!;
    expect(depotAt(x, KUWAIT, "USA", "atacms")).toBe(5);
    const back = ok(orderCancel(x, { mission: m.id }));
    expect([depotAt(back, KUWAIT, "USA", "atacms"), back.stocks.USA!.atacms]).toEqual([9, w.stocks.USA!.atacms]);
  });
});

describe("bringing launchers and their missiles to another base", () => {
  it("launchers take at most one full pod of each type along, and unload it at the new base", () => {
    const w = stocked(game(), KUWAIT, "atacms", 40), u = w.deployment.units[HIMARS]!, to = "USA:al-udeid";
    const along = takesAlong(w, u, 6), n = (id: string) => along.find((x) => x.weapon === id)?.n ?? 0;
    expect([n("gmlrs"), n("atacms")]).toEqual([36, 6]);
    const r = orderUnitMove(w, HIMARS, to, sides, 6);
    expect(r.ok && r.why).toMatch(/It takes 36 GMLRS M31 and 6 ATACMS.* along/);
    const moved = ok(r), part = Object.values(moved.deployment.units).find((x) => x.move?.to === to)!;
    expect(moved.depots[storeOf(part.id)]!.USA).toMatchObject({ gmlrs: 36, atacms: 6 });
    expect(total(moved, "USA", "gmlrs")).toBe(total(w, "USA", "gmlrs"));
    const there = step(moved, part.move!.arriveS + 600, sides);
    expect(depotAt(there, to, "USA", "atacms")).toBe(6);
    expect(magazinesAt(there, to).find((x) => x.weapon === "atacms")).toMatchObject({ crews: 6, left: 6 });
    // Half way it can be called back: the missiles come home too.
    const half = step(moved, part.move!.leaveS + H, sides), p = ok(planMoveBack(half, part.id, sides));
    expect(p.lines.join(" ")).toMatch(/36 GMLRS M31.* and 6 ATACMS|36 GMLRS M31 and/);
    const home = ok(orderMoveBack(half, part.id, sides)), end = step(home, home.deployment.units[part.id]!.move!.arriveS - half.timeS + 600, sides);
    expect(depotAt(end, KUWAIT, "USA", "atacms")).toBe(40);
  });

  it("a HIMARS far away is flown, by a C-130 if one is near; it needs less time to get ready than an air defence battery", () => {
    const w = game();
    const h = ok(orderUnitMove(w, "USA:himars-bragg", "USA:al-udeid", sides, 6)), p = ok(orderUnitMove(w, "USA:patriot-kor", "USA:al-udeid", sides, 1));
    const move = (x: World) => Object.values(x.deployment.units).find((u) => u.move?.to === "USA:al-udeid")!.move!;
    expect(move(h).byAir).toBeTruthy();
    expect(move(h).leaveS).toBeLessThan(move(p).leaveS);
    const m270 = ok(orderUnitMove(w, "USA:m270-sill", "USA:al-udeid", sides, 2));
    expect(["c-17a", "c-5m"]).toContain(move(m270).byAir);
  });

  it("trucks bring missiles from an allied base by road, and cargo aircraft bring them from the United States", () => {
    const w = stocked(game(), KUWAIT, "atacms", 30), to = "USA:prince-sultan";
    const o: HaulOrder = { country: "USA", from: KUWAIT, to, weapon: "atacms", amount: 12 };
    // No launcher stands there yet: missiles for rocket launchers may be sent ahead.
    expect(batteriesAt(w.deployment, to, "atacms")).toBe(0);
    const road = ok(planHaul(w, o, sides)), sent = ok(orderHaul(w, o, sides));
    expect(depotAt(sent, KUWAIT, "USA", "atacms")).toBe(18);
    expect(depotAt(step(sent, road.arriveS + 600, sides), to, "USA", "atacms")).toBe(12);
    const far: HaulOrder = { country: "USA", from: "USA:fort-bragg", to: KUWAIT, weapon: "gmlrs", amount: 120 };
    const way = ok(quickestWay(w, far, sides));
    expect(way.by).toBe("air");
    if (way.by !== "air") return;
    const flown = ok(orderCargo(w, way.order, sides)), had = depotAt(w, KUWAIT, "USA", "gmlrs");
    expect(total(flown, "USA", "gmlrs")).toBe(total(w, "USA", "gmlrs"));
    let x = flown;
    while (x.timeS < way.arriveS + H) x = step(x, 2 * H, sides);
    expect(depotAt(x, KUWAIT, "USA", "gmlrs")).toBeGreaterThanOrEqual(had + 120);
  });

  it("they cannot be sent where no launcher can stand", () => {
    const w = game();
    const o: HaulOrder = { country: "USA", from: KUWAIT, to: "SAU:riyadh-ad", weapon: "gmlrs", amount: 6 };
    const ad = Object.values(w.deployment.bases).find((b) => b.kind === "air-defence" && b.country === "SAU")!;
    expect(why(planHaul(w, { ...o, to: ad.id }, sides))).toMatch(/Rocket launchers cannot stand at/);
  });
});

describe("rocket launchers in the scenario builder", () => {
  const SMALL: Scenario = { ...EMPTY_SCENARIO, region: "gulf", A: { name: "A", countries: ["840", "682"] }, B: { name: "B", countries: ["364"] } };
  const stock = (s: Scenario, iso: string, id: string) => scenarioFiles(s).A.find((f) => f.id === iso)!.stocks.find((x) => x.equipment === id)?.count.value ?? 0;
  it("more or fewer pods bring more or fewer missiles, and a new owner gets the usual types", () => {
    const some = ok(withAdded(SMALL, "SAU", "himars", 12, "SAU:taif"));
    expect(stock(SMALL, "SAU", "gmlrs")).toBe(0);
    expect(stock(some, "SAU", "gmlrs")).toBeGreaterThan(12 * 6);
    const none = withUnit(SMALL, HIMARS, { n: 0 }), all = scenarioFiles(SMALL).A.find((f) => f.id === "USA")!;
    const pods = all.units.reduce((n, u) => n + u.count.value * podsFor(u.equipment, "gmlrs"), 0), gone = all.units.find((u) => u.id === "himars-kwt")!.count.value;
    expect(stock(none, "USA", "gmlrs")).toBe(Math.round((stock(SMALL, "USA", "gmlrs") * (pods - gone)) / pods));
    expect(canAdd(EQUIPMENT_BY_ID.get("atacms")!)).toBe(false);
    expect(canAdd(EQUIPMENT_BY_ID.get("m270")!)).toBe(true);
  });
});
