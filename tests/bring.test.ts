import { beforeEach, describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf, type WarSetup } from "../src/data";
import { bringItems, notYours, searchItems, weaponsAtBase } from "../src/ui/bringView";
import { useUi } from "../src/ui/store";
import { arrivalsFor, bringable, createGame, planUnitMoves, orderUnitMove, replay, splitUnit, step, type Order, type SideOf } from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = () => createGame(1, FORCES);

describe("moving part of a unit", () => {
  it("splits a detachment off and leaves the rest", () => {
    const w = game();
    const before = w.deployment.units["USA:f15e-sj"]!.count;
    const s = splitUnit(w.deployment, "USA:f15e-sj", 6);
    if (!s.ok) throw new Error(s.reason);
    expect(s.value.id).toBe("USA:f15e-sj.d1");
    expect(s.value.deployment.units["USA:f15e-sj"]!.count).toBe(before - 6);
    expect(s.value.deployment.units["USA:f15e-sj.d1"]!.count).toBe(6);
  });
  it("sends 6 F-15Es from home to Prince Sultan and keeps the rest at home", () => {
    const w = game();
    const before = w.deployment.units["USA:f15e-sj"]!.count;
    const r = orderUnitMove(w, "USA:f15e-sj", "USA:prince-sultan", sides, 6);
    if (!r.ok) throw new Error(r.reason);
    const d = r.value.deployment;
    expect(d.units["USA:f15e-sj"]!.count).toBe(before - 6);
    expect(d.units["USA:f15e-sj"]!.move).toBeNull();
    expect(d.units["USA:f15e-sj.d1"]!.move?.to).toBe("USA:prince-sultan");
    const later = step(r.value, 30 * 3600, sides);
    expect(later.deployment.units["USA:f15e-sj.d1"]!.base).toBe("USA:prince-sultan");
  });
  it("replays a partial move the same way", () => {
    const w = game();
    const orders: Order[] = [{ t: 3600, kind: "move", unit: "USA:f15e-sj", base: "USA:prince-sultan", count: 6 }];
    const a = replay(w, orders, 20 * 3600, sides);
    const b = replay(w, orders, 20 * 3600, sides);
    expect(a.deployment.units["USA:f15e-sj.d1"]!.count).toBe(6);
    expect(JSON.stringify(a.deployment)).toBe(JSON.stringify(b.deployment));
  });
});

describe("bring forces here", () => {
  it("lists units that can come to Al Udeid, soonest first; what is over the room needs confirming", () => {
    const w = game();
    const list = arrivalsFor(w, "USA:al-udeid", sides, (u) => u.country === "USA");
    expect(list.length).toBeGreaterThan(5);
    // What fits comes first, soonest first; then what would go over the base's room.
    for (let i = 1; i < list.length; i++) {
      if (!!list[i]!.overRoom === !!list[i - 1]!.overRoom) expect(list[i]!.arriveS).toBeGreaterThanOrEqual(list[i - 1]!.arriveS);
      else expect(list[i]!.overRoom).toBeTruthy();
    }
    expect(list.some((a) => a.unit.id === "USA:f22-langley")).toBe(true);
    // Nothing that cannot be kept at an air base, and never a carrier.
    expect(list.some((a) => a.unit.cls === "ship")).toBe(false);
    for (const a of list) {
      const r = orderUnitMove(w, a.unit.id, "USA:al-udeid", sides, a.count);
      if (a.overRoom) expect(r).toMatchObject({ ok: false, reason: expect.stringContaining("Confirm to send them anyway") });
      else expect(r.ok, `${a.unit.id}: ${r.ok ? "" : r.reason}`).toBe(true);
      expect(orderUnitMove(w, a.unit.id, "USA:al-udeid", sides, a.count, true).ok).toBe(true);
    }
  });
});

describe("the window to bring equipment", () => {
  const setup: WarSetup = { ...GULF_EXAMPLE, control: { mode: "A" } };
  const base = "USA:prince-sultan";
  const w = game();
  const items = bringItems(w, setup, base, sides);
  const names = (q: string) => searchItems(items, q).list.map((x) => x.name);

  it("has one entry for each type, with every base it can come from, and only your own", () => {
    expect(new Set(items.map((x) => x.key)).size).toBe(items.length);
    const f35 = items.find((x) => x.key === "f-35a")!;
    expect(f35.group).toBe("combat");
    expect(f35.sources.length).toBeGreaterThan(3);
    expect(f35.free).toBe(f35.sources.reduce((n, s) => n + s.free, 0));
    expect(f35.sources[0]!.suggest).toBeLessThanOrEqual(24);
    for (const x of items) {
      expect(x.blocked === null, x.key).toBe(x.sources.length > 0);
      for (const s of x.sources) { expect(sides(w.deployment.countries[s.country]!.mapId)).toBe("A"); expect(s.base).not.toBe(base); expect(s.suggest).toBeGreaterThanOrEqual(1); }
    }
  });
  it("finds a type however it is typed", () => {
    for (const q of ["F-35A", "f35a", "f 35a", "lightning"]) expect(names(q)[0], q).toBe("F-35A Lightning II");
    expect(names("patriot")[0]).toBe("Patriot PAC-3 MSE");
    expect(names("pac3 missiles")[0]).toBe("Patriot PAC-3 MSE missiles");
    expect(names("f35").every((n) => n.startsWith("F-35"))).toBe(true);
    expect(searchItems(items, "").list).toHaveLength(items.length);
  });
  it("finds by kind, country and base, in American spelling too", () => {
    expect(names("tankers")).toEqual(expect.arrayContaining(["KC-135R Stratotanker", "Airbus A330 MRTT"]));
    expect(names("air defense")).toEqual(names("air defence"));
    expect(names("air defense")).toEqual(expect.arrayContaining(["THAAD", "Patriot PAC-3 MSE"]));
    expect(names("stealth")).toEqual(expect.arrayContaining(["F-22A Raptor", "B-2A Spirit"]));
    expect(names("qatar")).toEqual(expect.arrayContaining(["Dassault Rafale"]));
    expect(names("dhafra")).toEqual(expect.arrayContaining(["F-35A Lightning II"]));
  });
  it("understands a typing mistake, and says so", () => {
    const r = searchItems(items, "patroit");
    expect(r.guessed).toBe(true);
    expect(r.list[0]!.name).toContain("Patriot");
    expect(searchItems(items, "xyzzy")).toEqual({ list: [], guessed: false });
    expect(notYours(items, "s-400")).toBe("S-400 Triumf");
    expect(notYours(items, "xyzzy")).toBeNull();
  });
  it("says why something cannot come", () => {
    const tank = searchItems(items, "merkava").list[0]!;
    expect(tank.sources).toEqual([]);
    expect(tank.blocked).toContain("not a place for tanks");
    const { can, cannot } = bringable(w, base, sides, () => true);
    expect(cannot.some((x) => can.some((a) => a.unit.id === x.unit.id))).toBe(false);
  });
  it("knows the bombs that an aircraft's own country keeps at the base", () => {
    const at = weaponsAtBase(w, base, "f-15e", "USA").find((x) => x.weapon === "gbu-31")!;
    expect(at.here).toBe(w.depots[base]!.USA!["gbu-31"]);
    expect(weaponsAtBase(w, "USA:lincoln-csg", "f-15e", "USA")).toEqual([]);
  });
  it("offers fewer aircraft when too few tankers are free for all of them", () => {
    const units = { ...w.deployment.units };
    let left = 2;
    for (const u of Object.values(units)) if (["kc-135", "kc-135r", "kc-46", "kc-46a", "a330-mrtt", "kc-767", "kc-767j"].includes(u.equipment)) { units[u.id] = { ...u, count: left }; left = 0; }
    const few = { ...w, deployment: { ...w.deployment, units } };
    const a = arrivalsFor(few, base, sides, (u) => u.id === "USA:f15e-sj")[0]!;
    expect(a.count).toBeGreaterThan(0);
    expect(a.count).toBeLessThanOrEqual(8);
    expect(a.free).toBe(w.deployment.units["USA:f15e-sj"]!.count);
  });
});

describe("one order from several bases", () => {
  const base = "USA:prince-sultan";
  beforeEach(() => {
    useUi.getState().startWar("gulf-7", { player: "A", control: { mode: "A" } });
    useUi.getState().beginWar();
  });
  const st = () => useUi.getState();
  const sent = () => Object.values(st().deployment.units).filter((u) => u.move?.to === base && !u.move.withMission);

  it("sends all parts, records each order, and a shared war replays the same", () => {
    st().openBring(base);
    expect(st().playing).toBe(false);
    st().bring(base, [{ unit: "USA:f35-dhafra", count: 12 }, { unit: "USA:f35-msab", count: 6 }].filter((p) => st().deployment.units[p.unit]));
    expect(st().bringTo!.said).toMatchObject({ ok: true, text: expect.stringContaining("F-35A Lightning II") });
    const n = st().war!.orders.length;
    expect(n).toBe(sent().length);
    const again = replay(st().war!.snaps[0]!, st().war!.orders, st().world.timeS, (id) => sideOf(st().setup, id));
    expect(again.deployment.units).toEqual(st().deployment.units);
  });
  it("asks once when together they are more than the base has room for", () => {
    st().openBring(base);
    const list = arrivalsFor(st().world, base, (id) => sideOf(st().setup, id), (u) => u.equipment === "patriot-pac3");
    const picks = list.slice(0, 2).map((a) => ({ unit: a.unit.id, count: Math.min(3, a.free) }));
    expect(planUnitMoves(st().world, picks, base, (id) => sideOf(st().setup, id))).toMatchObject({ ok: true, value: { overRoom: expect.stringContaining("air defence batteries") } });
    st().bring(base, picks);
    expect(sent()).toEqual([]);
    expect(st().roomConfirm!.moves).toHaveLength(2);
    st().confirmRoomMove();
    expect(sent()).toHaveLength(2);
    expect(st().roomConfirm).toBeNull();
    expect(st().war!.orders.every((o) => o.kind === "move" && o.overRoom)).toBe(true);
  });
  it("sends none when one of them cannot go", () => {
    st().openBring(base);
    const before = st().world;
    const tank = Object.values(before.deployment.units).find((u) => u.cls === "ground" && u.country === "ISR")!;
    st().bring(base, [{ unit: "USA:f35-dhafra", count: 4 }, { unit: tank.id, count: 1 }]);
    expect(st().bringTo!.said!.ok).toBe(false);
    expect(st().world).toBe(before);
    expect(st().war!.orders).toEqual([]);
  });
  it("brings missiles and bombs from several bases", () => {
    st().openBring(base);
    const items = bringItems(st().world, st().setup, base, (id) => sideOf(st().setup, id));
    for (const key of ["store:patriot-pac3", "store:jassm-er"]) {
      const x = items.find((i) => i.key === key)!;
      const n = st().war!.orders.length;
      st().bring(base, x.sources.slice(0, 2).map((s) => ({ country: s.country, from: s.base, weapon: x.equipment, amount: Math.min(5, s.free) })));
      expect(st().bringTo!.said, key).toMatchObject({ ok: true });
      expect(st().war!.orders.length).toBe(n + 2);
    }
  });
  it("lets the clock run on as before when the window closes", () => {
    st().setPlaying(true);
    st().openBring(base);
    expect(st().playing).toBe(false);
    st().closeBring();
    expect(st().playing).toBe(true);
    st().setPlaying(false);
  });
});
