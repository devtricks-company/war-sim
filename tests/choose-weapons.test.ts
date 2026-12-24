import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  attackOptions, createGame, orderPackage, planPackage, replay, singleAttack, step, targetFromBase, weaponChoices,
  type Order, type SideOf, type World,
} from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const all = () => true;
const game = (seed = 1) => createGame(seed, FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600;

describe("choosing what attacks a target", () => {
  it("lists aircraft with each weapon they can carry, ships with their missiles, and nothing out of reach", () => {
    const w = game();
    const t = targetFromBase(w, "A", "IRN:bandar-abbas")!;
    const opts = attackOptions(w, "A", sides, all, t);
    const kinds = new Set(opts.map((o) => o.kind));
    expect(kinds.has("aircraft")).toBe(true);
    expect(kinds.has("ship")).toBe(true);
    // A unit can appear once per weapon: an F-15E unit offers bombs and cruise missiles.
    const f15 = opts.filter((o) => o.unit.equipment === "f-15e" && o.unit.country === "USA");
    expect(new Set(f15.map((o) => o.weapon)).size).toBeGreaterThan(1);
    // Aircraft first, then ships; soonest first within each.
    const firstShip = opts.findIndex((o) => o.kind === "ship");
    expect(opts.slice(0, firstShip).every((o) => o.kind === "aircraft")).toBe(true);
    // No anti-radar missiles against a base, and every option has weapons left.
    expect(opts.some((o) => o.weapon === "agm-88")).toBe(false);
    expect(opts.every((o) => o.stock >= o.per && o.free > 0 && o.arrive > w.timeS)).toBe(true);
  });

  it("offers a B-2 both its bunker buster and ordinary bombs", () => {
    const w = game();
    const b2 = Object.values(w.deployment.units).find((u) => u.equipment === "b-2a")!;
    const nuclear = targetFromBase(w, "A", Object.keys(w.deployment.bases).find((id) => w.deployment.bases[id]!.kind === "nuclear")!)!;
    const choices = weaponChoices(w, b2, nuclear).map((c) => c.id);
    expect(choices[0]).toBe("gbu-57");
    expect(choices).toContain("gbu-31");
  });

  it("lets Iran's launchers fire missiles and attack drones at a base in Israel", () => {
    const w = game();
    const t = targetFromBase(w, "B", "ISR:nevatim")!;
    const opts = attackOptions(w, "B", sides, all, t);
    expect(opts.some((o) => o.kind === "launcher" && EQUIPMENT_BY_ID.get(o.weapon)?.kind === "missile")).toBe(true);
    expect(opts.every((o) => o.kind === "aircraft" || o.role === "standoff")).toBe(true);
    const missile = opts.find((o) => o.kind === "launcher")!;
    // One launcher unit as a package of one: the missiles fly, meet Israel's air defence and are resolved.
    let world: World = ok(orderPackage(w, "B", singleAttack(t, missile.unit, missile.weapon, 4), sides));
    const m = Object.values(world.missions).find((x) => x.kind === "missile")!;
    expect(m.equipment).toBe(missile.weapon);
    expect(m.aim?.targetId).toBe("base:ISR:nevatim");
    world = step(world, m.arriveS[1]! + 600 - world.timeS, sides);
    expect(world.missions[m.id]!.result).toMatch(/on Nevatim/);
  });

  it("an attack from the base panel carries the weapon the player chose and hits with it", () => {
    const w = game();
    const t = targetFromBase(w, "A", "IRN:bandar-abbas")!;
    const f15 = attackOptions(w, "A", sides, all, t).filter((o) => o.unit.equipment === "f-15e" && o.unit.country === "USA");
    const pick = f15.find((o) => o.weapon === "jassm-er")!;
    expect(pick).toBeDefined();
    const plan = ok(planPackage(w, "A", singleAttack(t, pick.unit, "jassm-er", 2), sides));
    const plane = plan.missions.find((m) => m.kind === "flight" && m.role === "strike")!;
    expect(plane.count).toBe(2);
    expect(plane.aim?.weapon).toBe("jassm-er");
    // Cruise missiles are let go short of the target and fly on by themselves.
    const missiles = plan.missions.find((m) => m.kind === "missile" && m.parent === plane.id)!;
    expect(missiles.count).toBe(2 * pick.per);
    let world = ok(orderPackage(w, "A", singleAttack(t, pick.unit, "jassm-er", 2), sides));
    world = step(world, missiles.arriveS[1]! + 600 - world.timeS, sides);
    const done = Object.values(world.missions).find((m) => m.kind === "missile" && m.equipment === "jassm-er")!;
    expect(done.result).toMatch(/JASSM.* on Bandar Abbas/);
  });

  it("replays a single attack the same way", () => {
    const w = game();
    const t = targetFromBase(w, "A", "IRN:bandar-abbas")!;
    const ship = attackOptions(w, "A", sides, all, t).find((o) => o.kind === "ship")!;
    const orders: Order[] = [{ t: H, kind: "package", side: "A", pkg: singleAttack(t, ship.unit, ship.weapon, 4) }];
    const a = replay(w, orders, 10 * H, sides);
    const b = replay(w, orders, 10 * H, sides);
    expect(Object.values(a.missions).some((m) => m.result)).toBe(true);
    expect(JSON.stringify(a.missions)).toBe(JSON.stringify(b.missions));
  });
});
