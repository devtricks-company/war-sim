import { describe, expect, it } from "vitest";
import { EMPTY_SETUP, EQUIPMENT_BY_ID, REGIONS, WORLD, cloudChance, forceOf, forceOnMap, regionOf, sideOf, skyOver, type CheckedForces, type WarSetup } from "../src/data";
import { createGame, isCloudy, isDaylight, sameNetwork, step, widen } from "../src/sim";
import { baseMarkers } from "../src/ui/deployView";
import { startWorld, useUi } from "../src/ui/store";

const H = 3600;
/** Every region with country files, also those without a war of their own yet (the Caribbean). */
const PARTS = WORLD.parts!;
const total = (f: CheckedForces, equipment: string) => f.units.filter((u) => u.equipment === equipment).reduce((n, u) => n + u.count.value, 0);
const st = () => useUi.getState();

describe("the whole world, for free play", () => {
  it("has every country of every region once, with every base it has anywhere", () => {
    for (const r of REGIONS) expect(PARTS).toContain(r);
    const isos = new Set(PARTS.flatMap((r) => r.forces.map((f) => f.id)));
    expect(WORLD.forces.map((f) => f.id).sort()).toEqual([...isos].sort());
    for (const r of PARTS) for (const f of r.forces) {
      const all = new Set(forceOf(WORLD_OF, f.id)!.bases.map((b) => b.id));
      for (const b of f.bases) expect(all.has(b.id), `${f.id} ${b.id} (${r.id})`).toBe(true);
    }
    for (const f of WORLD.forces) {
      const bases = new Set(f.bases.map((b) => b.id));
      expect(bases.size, f.id).toBe(f.bases.length);
      expect(new Set(f.units.map((u) => u.id)).size, f.id).toBe(f.units.length);
      for (const u of f.units) { expect(bases.has(u.base), `${f.id} ${u.id}`).toBe(true); expect(EQUIPMENT_BY_ID.has(u.equipment)).toBe(true); }
      expect(forceOnMap(WORLD_OF, f.mapId)).toBe(f);
    }
  });

  it("is not on the start screen, and a country with one file is the same as in its region", () => {
    expect(REGIONS).not.toContain(WORLD);
    const once = PARTS.flatMap((r) => r.forces.map((f) => f)).filter((f, _, all) => all.filter((x) => x.id === f.id).length === 1);
    expect(once.length).toBe(WORLD.forces.length - 2);
    for (const f of once) { const w = forceOf(WORLD_OF, f.id)!; expect(w.units).toBe(f.units); expect(w.stocks).toBe(f.stocks); }
  });

  it("counts what stands in two files of a country once", () => {
    const usa = forceOf(WORLD_OF, "USA")!, rus = forceOf(WORLD_OF, "RUS")!;
    const gulf = forceOf({ region: "gulf" }, "USA")!, baltic = forceOf({ region: "baltic" }, "RUS")!, south = forceOf({ region: "ukraine" }, "RUS")!;
    // Bombers and satellites are in all of its files.
    for (const e of ["b-2a", "b-52h", "b-1b", "sbirs", "nimitz"]) expect(total(usa, e), e).toBe(total(gulf, e));
    for (const e of ["tu-95ms", "tu-22m3", "a-50", "il-78", "il-20m", "mig-31k", "persona"]) expect(total(rus, e), e).toBe(total(south, e));
    // What only one of them has is added: Kaliningrad's batteries, the ships of both fleets, both early-warning radars.
    expect(total(rus, "s-400")).toBe(total(south, "s-400") + total(baltic, "s-400"));
    expect(total(rus, "buyan-m")).toBe(total(south, "buyan-m") + total(baltic, "buyan-m"));
    expect(total(rus, "voronezh-dm")).toBe(2);
    // One squadron of the F-22s in Alaska is at Kadena.
    expect(total(usa, "f-22a")).toBeLessThan(total(gulf, "f-22a") + 24);
    // A stock is the country's total, or grows with its batteries.
    const stock = (f: CheckedForces, e: string) => f.stocks.find((s) => s.equipment === e)?.count.value ?? 0;
    expect(stock(usa, "tomahawk")).toBe(stock(gulf, "tomahawk"));
    expect(stock(usa, "lrasm")).toBeGreaterThan(0);
    expect(stock(rus, "s-400")).toBe(stock(south, "s-400") + stock(baltic, "s-400"));
  });

  it("links the US to its partners everywhere, Russia to Belarus, and nobody else to them", () => {
    for (const iso of ["GBR", "KWT", "JPN", "POL", "TWN"].filter((x) => forceOf(WORLD_OF, x))) expect(sameNetwork(WORLD_OF, "USA", iso), iso).toBe(true);
    expect(sameNetwork(WORLD_OF, "RUS", "BLR")).toBe(true);
    for (const iso of ["UKR", "IRN", "CHN", "IND"]) { expect(sameNetwork(WORLD_OF, "USA", iso), iso).toBe(false); expect(sameNetwork(WORLD_OF, "RUS", iso), iso).toBe(false); }
    for (const f of WORLD.forces) if (f.network.post) expect(forceOf(WORLD_OF, f.network.post.base.split(":")[0]!)!.bases.some((b) => b.id === f.network.post!.base.split(":")[1]), f.id).toBe(true);
  });

  it("gives every place the sky of the nearest region", () => {
    for (const r of PARTS) {
      expect(skyOver(WORLD_OF, r.view.lat, r.view.lon).id).toBe(r.id);
      expect(skyOver({ region: r.id }, 0, 0).id).toBe(r.id);
      for (let t = 0; t < 72 * H; t += 6 * H) {
        const { lat, lon } = r.view;
        expect(isCloudy({ seed: 5, region: "world" }, lat, lon, t)).toBe(isCloudy({ seed: 5, region: r.id }, lat, lon, t));
        expect(isDaylight(t, lon, WORLD_OF, lat)).toBe(isDaylight(t, lon, { region: r.id }, lat));
      }
      expect(cloudChance(r.view.lat, r.clouds)).toBeGreaterThan(0);
    }
    expect(regionOf(WORLD_OF).held).toEqual(regionOf({ region: "ukraine" }).held);
  });

  it("plays a war between countries of different regions, by the computer on both sides", () => {
    const setup: WarSetup = { A: { name: "A", countries: ["804", "616", "440"] }, B: { name: "B", countries: ["643", "112"] }, control: { mode: "countries", countries: [] } };
    const sides = (id: string) => sideOf(setup, id);
    const w = step({ ...createGame(1, WORLD.forces, WORLD.id), ai: ["BLR", "LTU", "POL", "RUS", "UKR"] }, 12 * H, sides);
    const fired = new Set(Object.values(w.missions).map((m) => m.country));
    for (const iso of ["RUS", "UKR"]) expect(fired.has(iso), iso).toBe(true);
    expect(["POL", "LTU", "BLR"].some((iso) => fired.has(iso))).toBe(true);
    // A neutral country stays out of it.
    expect([...fired].every((iso) => ["BLR", "LTU", "POL", "RUS", "UKR"].includes(iso))).toBe(true);
  });
});

const WORLD_OF = { region: "world" };

describe("leaving a war for free play", () => {
  it("keeps what the war did and brings in the countries that were not there", () => {
    const c = regionOf({ region: "south-asia" }).campaigns[0]!;
    const w0 = step(startWorld(c, ["IND", "PAK"]), 12 * H, (id) => sideOf(c.setup, id));
    const w = widen(w0, WORLD.forces, WORLD.id);
    expect(w.timeS).toBe(w0.timeS);
    for (const [id, u] of Object.entries(w0.deployment.units)) expect(w.deployment.units[id]).toBe(u);
    expect(w.missions).toBe(w0.missions);
    expect(w.stocks["IND"]).toEqual(w0.stocks["IND"]);
    expect(Object.keys(w.deployment.countries).sort()).toEqual(WORLD.forces.map((f) => f.id).sort());
    expect(Object.values(w.deployment.units).some((u) => u.country === "UKR")).toBe(true);
    expect(w.stocks["UKR"]).toEqual(createGame(1, WORLD.forces, WORLD.id).stocks["UKR"]);
    // It goes on from there.
    expect(step(w, H, (id) => sideOf(c.setup, id)).timeS).toBe(13 * H);
  });
  it("adds the bases a country has outside the region, but no unit twice", () => {
    const c = regionOf({ region: "taiwan" }).campaigns[0]!;
    const w = widen(startWorld(c, []), WORLD.forces, WORLD.id);
    const usa = Object.values(w.deployment.units).filter((u) => u.country === "USA");
    const fresh = Object.values(createGame(1, WORLD.forces, WORLD.id).deployment.units).filter((u) => u.country === "USA");
    expect(w.deployment.bases["USA:al-udeid"]).toBeDefined();
    const n = (us: typeof usa, e: string) => us.filter((u) => u.equipment === e).reduce((k, u) => k + u.count, 0);
    for (const e of ["b-2a", "f-22a", "nimitz", "patriot-pac3"]) expect(n(usa, e), e).toBe(n(fresh, e));
  });
  it("works from the screen", () => {
    st().startWar("ukraine-3", { player: "A", control: { mode: "A" } });
    st().beginWar();
    st().advanceTime(3 * H);
    const setup = st().setup;
    st().freePlay();
    expect(st().war).toBeNull();
    expect(st().world.timeS).toBe(3 * H);
    expect(st().setup).toEqual(setup);
    st().assignCountry("616", "A"); // Poland joins
    st().advanceTime(H);
    expect(st().world.deployment.countries["POL"]).toBeDefined();
  });
});

describe("neutral countries on the map in free play", () => {
  it("shows the bases of every country in grey, and in their side's colour once it is on one", () => {
    st().freePlay("ukraine");
    const d = st().deployment;
    expect(baseMarkers(d, EMPTY_SETUP, null)).toEqual([]);
    const grey = baseMarkers(d, EMPTY_SETUP, null, undefined, null, new Set(), true);
    for (const f of WORLD.forces) expect(grey.some((m) => m.id.startsWith(`${f.id}:`) && m.cls.includes("neutral")), f.id).toBe(true);
    st().assignCountry("804", "A");
    const now = baseMarkers(d, st().setup, null, undefined, null, new Set(), true);
    expect(now.filter((m) => m.id.startsWith("UKR:")).every((m) => m.cls.includes("side-a"))).toBe(true);
    expect(now.filter((m) => m.id.startsWith("RUS:")).every((m) => m.cls.includes("neutral"))).toBe(true);
  });
  it("puts a country on a side with a click on one of its bases, while you pick sides", () => {
    st().freePlay("gulf");
    st().selectBase("RUS:belbek");
    expect(st().selectedBaseId).toBe("RUS:belbek");
    expect(st().setup.B.countries).toEqual([]);
    st().setBrush("B");
    st().selectBase("RUS:belbek");
    expect(st().setup.B.countries).toEqual(["643"]);
    st().setBrush("inspect");
  });
});
