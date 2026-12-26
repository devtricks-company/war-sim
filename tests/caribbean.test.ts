import { describe, expect, it } from "vitest";
import { CARIBBEAN, EQUIPMENT_BY_ID, LOADOUTS, REGIONS, WORLD, forceOf, regionOf, sideOf, type WarSetup } from "../src/data";
import { createGame, planMove, sameNetwork, seaRoute, step, type Mission } from "../src/sim";
import { useUi } from "../src/ui/store";

const H = 3600;
const WORLD_OF = { region: "world" };
const force = (id: string) => CARIBBEAN.forces.find((f) => f.id === id)!;
const war = (A: string[], B: string[]): WarSetup => ({ A: { name: "A", countries: A }, B: { name: "B", countries: B }, control: { mode: "countries", countries: [] } });
/** Free play with the computer on both sides. */
function play(setup: WarSetup, ai: string[], hours: number) {
  const sides = (id: string) => sideOf(setup, id);
  return step({ ...createGame(1, WORLD.forces, WORLD.id), ai }, hours * H, sides);
}
const by = (ms: Mission[], iso: string) => ms.filter((m) => m.country === iso);

describe("Cuba and Venezuela (Jay asked 26 Dec 2026)", () => {
  it("are in free play, with the US bases near them, and not on the start screen", () => {
    expect(REGIONS).not.toContain(CARIBBEAN);
    expect(CARIBBEAN.campaigns).toEqual([]);
    for (const iso of ["CUB", "VEN"]) expect(forceOf(WORLD_OF, iso)?.units.length, iso).toBeGreaterThan(10);
    const usa = forceOf(WORLD_OF, "USA")!;
    for (const b of ["guantanamo", "homestead", "key-west", "roosevelt-roads", "esb-williams"]) expect(usa.bases.some((x) => x.id === b), b).toBe(true);
    expect(regionOf(WORLD_OF).parts).toContain(CARIBBEAN);
  });

  it("can be put on a side from the screen", () => {
    const st = () => useUi.getState();
    st().freePlay("gulf");
    st().assignCountry("192", "B");
    st().assignCountry("862", "B");
    st().assignCountry("840", "A");
    st().advanceTime(H);
    expect(st().world.deployment.countries["CUB"]).toBeDefined();
    expect(Object.values(st().world.deployment.units).some((u) => u.country === "VEN" && u.equipment === "su-30mk2")).toBe(true);
  });

  it("counts Cuba's fighters as what they are: none that fly", () => {
    for (const u of force("CUB").units) {
      const e = EQUIPMENT_BY_ID.get(u.equipment)!;
      if (e.kind === "aircraft") expect(e.role, u.id).toBe("transport");
    }
    expect(force("CUB").weaknesses.join(" ")).toMatch(/No fighter flies/);
  });

  it("gives every missile an aircraft or launcher that fires it, and every fighter something to drop", () => {
    for (const iso of ["CUB", "VEN"]) {
      const f = force(iso), stock = new Set(f.stocks.map((s) => s.equipment));
      const carried = new Set(f.units.flatMap((u) => {
        const e = EQUIPMENT_BY_ID.get(u.equipment)!;
        return [u.equipment, ...(LOADOUTS[u.equipment] ?? []).map((l) => l.weapon), ...(e.kind === "ship" && e.antiShip ? [e.antiShip.weapon] : [])];
      }));
      for (const s of stock) expect(carried.has(s), `${iso} ${s}`).toBe(true);
      for (const u of f.units) if (EQUIPMENT_BY_ID.get(u.equipment)!.kind === "missile") expect(stock.has(u.equipment), `${iso} ${u.id}`).toBe(true);
    }
    expect(LOADOUTS["su-30mk2"]!.every((l) => force("VEN").stocks.some((s) => s.equipment === l.weapon))).toBe(true);
  });

  it("keeps the two apart: Venezuela has a network of its own, Cuba's batteries fight alone", () => {
    expect(sameNetwork(WORLD_OF, "VEN", "CUB")).toBe(false);
    expect(sameNetwork(WORLD_OF, "USA", "VEN")).toBe(false);
    expect(force("CUB").network.joins).toBeNull();
  });

  it("lets the US and Cuba strike each other, and Cuba reach Guantánamo Bay from its own side of the fence", () => {
    const w = play(war(["840"], ["192"]), ["CUB", "USA"], 36);
    const ms = Object.values(w.missions);
    expect(by(ms, "USA").some((m) => m.kind === "missile")).toBe(true);
    expect(by(ms, "CUB").some((m) => m.equipment === "grad" && /Guant/.test(m.name))).toBe(true);
    // The rockets reach 40 km: nothing else of the US is near enough.
    expect(by(ms, "CUB").filter((m) => m.equipment === "grad").every((m) => /Guant/.test(m.name))).toBe(true);
  });

  it("lets Venezuela answer a strike with its Su-30s", () => {
    const w = play(war(["840"], ["862"]), ["USA", "VEN"], 72);
    expect(by(Object.values(w.missions), "VEN").some((m) => m.equipment === "su-30mk2")).toBe(true);
  }, 20_000);

  it("does not let Cuba use the American base on its island", () => {
    const setup = war(["840"], ["192"]);
    const d = createGame(1, WORLD.forces, WORLD.id).deployment;
    const an26 = Object.values(d.units).find((u) => u.country === "CUB" && u.equipment === "an-26")!;
    expect(planMove(d, an26.id, "USA:leeward-point", (id) => sideOf(setup, id)).ok).toBe(false);
  });

  it("has sea lanes around Cuba and to Venezuela", () => {
    const at = (iso: string, id: string) => force(iso).bases.find((b) => b.id === id)!;
    const from = at("USA", "norfolk");
    const toGuantanamo = seaRoute(from, at("USA", "guantanamo"))!, toHavana = seaRoute(from, at("CUB", "havana-naval"))!, toCabello = seaRoute(from, at("VEN", "puerto-cabello"))!;
    // By sea: about 1,900 km to Guantánamo Bay, 1,900 to Havana, 3,000 to Puerto Cabello.
    for (const [r, lo, hi] of [[toGuantanamo, 1800, 2400], [toHavana, 1600, 2200], [toCabello, 2900, 3700]] as const) {
      expect(r.lengthM / 1000).toBeGreaterThan(lo);
      expect(r.lengthM / 1000).toBeLessThan(hi);
    }
    expect(toGuantanamo.passages).toContain("the Windward Passage");
  });
});
