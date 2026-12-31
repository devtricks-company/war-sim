import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, isAirWeapon, sideOf } from "../src/data";
import {
  createGame, depotAt, orderCargo, orderPackage, suggestPackage, targetFromBase, perAircraft, planCargo, replay, step, weaponStock, weaponsForTarget,
  type Order, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = () => createGame(1, FORCES);

function depotSum(w: World, country: string, weapon: string): number {
  let n = 0;
  for (const b of Object.values(w.depots)) n += b[country]?.[weapon] ?? 0;
  return n;
}

describe("weapons stored at bases", () => {
  it("shares every country's air weapons over its bases, adding up to the stock", () => {
    const w = game();
    for (const [country, stock] of Object.entries(w.stocks)) {
      for (const [weapon, n] of Object.entries(stock)) {
        if (isAirWeapon(weapon)) expect(depotSum(w, country, weapon), `${country} ${weapon}`).toBe(n);
      }
    }
  });
  it("puts weapons where the aircraft that carry them are", () => {
    const w = game();
    expect(depotAt(w, "USA:prince-sultan", "USA", "gbu-31")).toBeGreaterThan(0);
    expect(depotAt(w, "USA:charleston", "USA", "gbu-31")).toBe(0);
  });
  it("aircraft only load what their own base holds", () => {
    const w = game();
    const u = Object.values(w.deployment.units).find((x) => x.base === "USA:prince-sultan" && x.equipment === "f-15e")
      ?? Object.values(w.deployment.units).find((x) => x.base === "USA:prince-sultan" && x.cls === "aircraft" && weaponsForTarget(w, x, "land", false).length > 0)!;
    expect(weaponsForTarget(w, u, "land", false).length).toBeGreaterThan(0);
    const empty: World = { ...w, depots: { ...w.depots, "USA:prince-sultan": {} } };
    expect(weaponStock(empty, u, "gbu-31")).toBe(0);
    expect(weaponsForTarget(empty, u, "land", false)).toEqual([]);
  });
});

describe("strikes take weapons from the aircraft's own base", () => {
  it("a strike package empties only the stores of the bases its aircraft fly from", () => {
    const w = game();
    const pkg = suggestPackage(w, "A", sides, () => true, [targetFromBase(w, "A", "IRN:kermanshah")!]);
    const r = orderPackage(w, "A", pkg, sides);
    if (!r.ok) throw new Error(r.reason);
    for (const [country, stock] of Object.entries(r.value.stocks)) {
      for (const [weapon, n] of Object.entries(stock)) {
        if (isAirWeapon(weapon)) expect(depotSum(r.value, country, weapon), `${country} ${weapon}`).toBe(n);
      }
    }
    const flights = Object.values(r.value.missions).filter((m) => m.kind === "flight" && m.aim?.weapon && isAirWeapon(m.aim.weapon));
    expect(flights.length).toBeGreaterThan(0);
    for (const m of flights) {
      const base = w.deployment.units[m.unit]!.base;
      expect(depotAt(r.value, base, m.country, m.aim!.weapon)).toBeLessThan(depotAt(w, base, m.country, m.aim!.weapon));
    }
  });
});

describe("cargo flights", () => {
  const order = { unit: "USA:c17-charleston", count: 2, from: "USA:seymour-johnson", to: "USA:al-udeid", weapon: "gbu-31", amount: 80 };

  it("a C-17 carries 77.5 tonnes: 82 GBU-31s each; the flight loads at Seymour Johnson and unloads at Al Udeid", () => {
    const w = game();
    expect(perAircraft(w.deployment.units["USA:c17-charleston"]!, "gbu-31")).toBe(Math.floor(77500 / 943));
    const p = planCargo(w, order, sides);
    if (!p.ok) throw new Error(p.reason);
    const m = p.value.missions[0]!;
    expect(m.task).toBe("cargo");
    // The turning points keep it out of Iraq and Iran.
    expect(m.labels.map((l) => l.split(" (")[0])).toEqual(["Joint Base Charleston", "Load at Seymour Johnson Air Force Base", "Turning point", "Unload at Al Udeid Air Base", "Turning point", "Joint Base Charleston"]);
    expect(m.cargo).toEqual({ weapon: "gbu-31", amount: 80, from: order.from, to: order.to, loadIndex: 1 });
    expect(m.arriveS[m.targetIndex]!).toBeGreaterThan(12 * 3600);
  });
  it("takes the bombs out of the store at once and delivers them when it lands", () => {
    const w = game();
    const before = { from: depotAt(w, order.from, "USA", "gbu-31"), to: depotAt(w, order.to, "USA", "gbu-31") };
    const r = orderCargo(w, order, sides);
    if (!r.ok) throw new Error(r.reason);
    expect(depotAt(r.value, order.from, "USA", "gbu-31")).toBe(before.from - 80);
    expect(depotAt(r.value, order.to, "USA", "gbu-31")).toBe(before.to);
    const m = Object.values(r.value.missions).find((x) => x.cargo)!;
    const later = step(r.value, m.arriveS[m.targetIndex]! - r.value.timeS + 300, sides);
    expect(depotAt(later, order.to, "USA", "gbu-31")).toBe(before.to + 80);
    expect(later.missions[m.id]!.result).toContain("delivered 80");
    expect(later.stocks.USA!["gbu-31"]).toBe(w.stocks.USA!["gbu-31"]);
    expect(depotSum(later, "USA", "gbu-31")).toBe(w.stocks.USA!["gbu-31"]);
  });
  it("refuses a load too heavy for the aircraft, a ship, and more than the store holds", () => {
    const w = game();
    expect(planCargo(w, { ...order, count: 1, amount: 100 }, sides)).toMatchObject({ ok: false, reason: expect.stringContaining("needs 2") });
    const ship = Object.values(w.deployment.bases).find((b) => b.country === "USA" && b.atSea)!;
    expect(planCargo(w, { ...order, to: ship.id }, sides)).toMatchObject({ ok: false, reason: expect.stringContaining("cannot land") });
    expect(planCargo(w, { ...order, from: "USA:charleston" }, sides)).toMatchObject({ ok: false, reason: expect.stringContaining("holds only 0") });
    expect(planCargo(w, { ...order, unit: "USA:f15e-sj" }, sides)).toMatchObject({ ok: false, reason: expect.stringContaining("not a cargo aircraft") });
  });
  it("replays a cargo flight the same way", () => {
    const w = game();
    const orders: Order[] = [{ t: 3600, kind: "cargo", o: order }];
    const a = replay(w, orders, 40 * 3600, sides);
    const b = replay(w, orders, 40 * 3600, sides);
    expect(depotAt(a, order.to, "USA", "gbu-31") - depotAt(w, order.to, "USA", "gbu-31")).toBe(80);
    expect(JSON.stringify(a.depots)).toBe(JSON.stringify(b.depots));
  });
});
