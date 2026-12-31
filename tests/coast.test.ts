import { describe, expect, it } from "vitest";
import { CAMPAIGN_BY_ID, EQUIPMENT_BY_ID, regionOf, sideOf } from "../src/data";
import {
  COAST_RULES, SURFACE_RULES, coastMissile, createGame, orderCoast, replay, seaState, step,
  type DBase, type DUnit, type LatLon, type Order, type Side, type SideOf, type World,
} from "../src/sim";
import { useUi } from "../src/ui/store";

const H = 3600;
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };

// The coast of Taiwan with one battery, and warships of China at sea. Side A is the coalition.
const SETUP = CAMPAIGN_BY_ID.get("taiwan-1")!.setup;
const sides: SideOf = (id) => sideOf(SETUP, id);
const EMPTY = { ...createGame(1, regionOf({ region: "taiwan" }).forces), region: "taiwan", ai: [] } as World;
const COAST = EMPTY.deployment.bases["TWN:coast-south"]!;
const west = (km: number): LatLon => ({ lat: COAST.lat, lon: COAST.lon - km / 102.7 });
function sea(km: number, o: { ships?: number; launchers?: number; seed?: number; equipment?: string } = {}): World {
  const p = west(km), twn = EMPTY.deployment.countries["TWN"]!.mapId, chn = EMPTY.deployment.countries["CHN"]!.mapId;
  const group: DBase = {
    id: "CHN:fleet", country: "CHN", hostMapId: chn, name: "Fleet", lat: p.lat, lon: p.lon, kind: "naval", atSea: true, built: false, readyAtS: 0,
    capacity: { aircraft: 0, launchers: 0, airDefence: 0, ships: 12 }, move: null,
  };
  const units: Record<string, DUnit> = { battery: { id: "battery", country: "TWN", mapId: twn, name: "Battery", equipment: o.equipment ?? "hsiung-feng-3", count: o.launchers ?? 8, cls: "launcher", base: COAST.id, move: null } };
  for (let i = 0; i < (o.ships ?? 1); i++) units[`ship${i}`] = { id: `ship${i}`, country: "CHN", mapId: chn, name: `Ship ${i}`, equipment: "type-054a", count: 1, cls: "ship", base: group.id, move: null };
  return { ...EMPTY, seed: o.seed ?? 1, deployment: { ...EMPTY.deployment, bases: { [COAST.id]: COAST, [group.id]: group }, units } };
}
const run = (w: World, h: number): World => step(w, h * H, sides);
const shots = (w: World) => Object.values(w.missions).filter((m) => m.unit === "battery");
const news = (w: World, side: Side): string => w.intel[side].log.map((l) => l.text).join("\n");
/** The coalition is told where the fleet is, as if a drone kept it in sight. */
const tracked = (w: World): World => ({ ...w, intel: { ...w.intel, A: { ...w.intel.A, contacts: {
  ...w.intel.A.contacts,
  "base:CHN:fleet": { ...(run(ok(orderCoast(sea(100), { unit: "battery", act: "hold" }, sides)), 1).intel.A.contacts["base:CHN:fleet"]!), lat: w.deployment.bases["CHN:fleet"]!.lat, lon: w.deployment.bases["CHN:fleet"]!.lon, seenS: w.timeS, by: "A drone" },
} } } });

describe("coastal missiles", () => {
  it("fire by themselves at warships their own radar sees near the coast, and say why", () => {
    const w = run(sea(25), 2);
    expect(shots(w).length).toBeGreaterThan(0);
    expect(shots(w)[0]!.count).toBeLessThanOrEqual(SURFACE_RULES.perShip);
    expect(news(w, "A")).toMatch(/The radar of Battery saw .* 25 km away/);
    expect(news(w, "A")).toMatch(/Battery fires \d × Hsiung Feng II \/ III \(coast\) at .*km away: .* is tracking them/);
  });

  it("do not see ships beyond the horizon, but fire at those that others track within reach", () => {
    const far = sea(265); // further out than the coast watch sees (250 km)
    expect(shots(run(far, 3))).toEqual([]);
    expect(COAST_RULES.radarKm).toBeLessThan(265);
    const w = run(tracked(far), 1);
    expect(shots(w).length).toBeGreaterThan(0);
  });

  it("do not fire at ships out of reach of the missile", () => {
    const reach = coastMissile({ equipment: "hsiung-feng-3", cls: "launcher" })!.rangeKm;
    expect(shots(run(tracked(sea(reach + 40)), 1))).toEqual([]);
  });

  it("wait for the first salvo to arrive before they fire again, and need time to load", () => {
    const w = run(sea(25, { launchers: 4 }), 1);
    expect(new Set(shots(w).map((m) => m.op)).size).toBe(1);
  });

  it("hold their fire when told to, and take it up again", () => {
    const w = sea(25);
    const held = ok(orderCoast(w, { unit: "battery", act: "hold" }, sides));
    expect(seaState(held).coastHold).toEqual({ battery: true });
    const quiet = run(held, 3);
    expect(shots(quiet)).toEqual([]);
    expect(shots(run(ok(orderCoast(quiet, { unit: "battery", act: "fire" }, sides)), 2)).length).toBeGreaterThan(0);
  });

  it("are only launchers on land with missiles against ships", () => {
    expect(coastMissile({ equipment: "typhon", cls: "launcher" })).toBeNull();
    expect(coastMissile({ equipment: "harpoon-ship", cls: "ship" })).toBeNull();
    const w = sea(25);
    const r = orderCoast(w, { unit: "ship0", act: "hold" }, sides);
    expect(r.ok).toBe(false);
  });

  it("sink or damage ships", () => {
    let hit = 0;
    for (let seed = 1; seed <= 6; seed++) if ((run(sea(25, { seed }), 8).damage["CHN:fleet"] ?? 0) > 0 || !run(sea(25, { seed }), 8).deployment.units["ship0"]!.count) hit++;
    expect(hit).toBeGreaterThan(0);
  });

  it("play the same from the same orders", () => {
    const orders: Order[] = [{ t: 0, kind: "coast", o: { unit: "battery", act: "hold" } }, { t: 2 * H, kind: "coast", o: { unit: "battery", act: "fire" } }];
    const one = replay(sea(25), orders, 5 * H, sides), two = replay(sea(25), orders, 5 * H, sides);
    expect(one.missions).toEqual(two.missions);
    expect(shots(one).length).toBeGreaterThan(0);
    expect(shots(one).every((m) => m.leaveS[0]! >= 2 * H)).toBe(true);
  });

  it("stand on the coasts of the countries that have them, with a missile, launchers and stocks", () => {
    const has = (region: string, iso: string, equipment: string) => {
      const f = regionOf({ region }).forces.find((x) => x.id === iso)!;
      expect(f.units.some((u) => u.equipment === equipment && u.count.value > 0), `${iso} ${equipment}`).toBe(true);
      expect(f.stocks.some((s) => s.equipment === equipment && s.count.value > 0), `${iso} stock of ${equipment}`).toBe(true);
      const e = EQUIPMENT_BY_ID.get(equipment);
      expect(e?.kind === "missile" && e.target === "ship" && e.launch === "ground", equipment).toBe(true);
    };
    for (const [region, iso, equipment] of [
      ["ukraine", "RUS", "oniks"], ["ukraine", "RUS", "kh-35"], ["ukraine", "UKR", "neptune"], ["ukraine", "UKR", "harpoon-coast"],
      ["baltic", "RUS", "oniks"], ["baltic", "EST", "blue-spear"], ["baltic", "FIN", "blue-spear"], ["baltic", "SWE", "rbs-15-coast"], ["baltic", "POL", "nsm"],
      ["south-asia", "PAK", "zarb"], ["taiwan", "TWN", "hsiung-feng-3"], ["taiwan", "CHN", "yj-12b"], ["taiwan", "USA", "nsm"], ["gulf", "IRN", "noor"],
    ] as const) has(region, iso, equipment);
  });

  it("have one switch for all of a player's batteries, and the order is in the shared war", () => {
    const st = () => useUi.getState();
    st().startWar("taiwan-1", { player: "A", control: { mode: "A" } });
    st().beginWar();
    const mine = Object.values(st().deployment.units).filter((u) => u.country === "TWN" && coastMissile(u)).map((u) => u.id);
    const theirs = Object.values(st().deployment.units).filter((u) => u.country === "CHN" && coastMissile(u)).map((u) => u.id);
    st().orderBatteries([...mine, ...theirs], "hold");
    for (const id of mine) expect(seaState(st().world).coastHold[id], id).toBe(true);
    for (const id of theirs) expect(st().war!.orders.some((o) => o.kind === "coast" && o.o.unit === id), id).toBe(false);
    expect(st().war!.orders.filter((o) => o.kind === "coast").length).toBe(mine.length);
  });
});
