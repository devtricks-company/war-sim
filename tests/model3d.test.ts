import { Box3, type BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { EQUIPMENT, EQUIPMENT_BY_ID, loadsFor } from "../src/data";
import { armsInside, armsOf, frameOf, lookOf, posesOf, type Look } from "../src/render/model3d/catalog";
import { hasMark } from "../src/render/model3d/marks";
import { shotOf } from "../src/render/model3d/weapons";
import { elsewhere, modelOf } from "../src/ui/modelView";
import { useUi } from "../src/ui/store";

/** The 3D view of one aircraft, weapon, vehicle, ship or satellite (Jay, 28 Dec 2026). */
const boxOf = (l: Look): Box3 => { const b = new Box3(); for (const g of l.built.values()) { g.computeBoundingBox(); b.union(g.boundingBox!); } return b; };
const triangles = (l: Look) => [...l.built.values()].reduce((n, g: BufferGeometry) => n + g.getAttribute("position").count / 3, 0);
const show = (id: string, pose: ReturnType<typeof posesOf>[number], weapon: string | null = null, country = "USA") => lookOf(id, { pose, weapon, country });
const kinds = [...new Set(EQUIPMENT.map((e) => e.kind))];

describe("every type has its own 3D model", () => {
  it.each(kinds)("%s: solid, the right length, and standing on the ground", { timeout: 60_000 }, (kind) => {
    const wrong: string[] = [];
    for (const e of EQUIPMENT.filter((x) => x.kind === kind)) for (const pose of posesOf(e.id)) {
      const l = show(e.id, pose, armsOf(e.id)[0]?.weapon ?? null, e.origin), b = boxOf(l), long = b.max.z - b.min.z, at = `${e.id} ${pose}`;
      if (![b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(Number.isFinite)) wrong.push(`${at}: broken`);
      if (triangles(l) < 400) wrong.push(`${at}: only ${triangles(l)} triangles`);
      if (triangles(l) > 200_000) wrong.push(`${at}: ${triangles(l)} triangles`);
      if (l.scene === "apron" && Math.abs(b.min.y - l.floor) > 0.12) wrong.push(`${at}: lowest point ${b.min.y.toFixed(2)}, ground ${l.floor.toFixed(2)}`);
      if (l.scene === "field" && (b.min.y < -0.25 || b.min.y > 0.1)) wrong.push(`${at}: lowest point ${b.min.y.toFixed(2)}`);
      // A raised launcher is shorter, a satellite has panels and dishes around its body.
      if (l.sized && (long < l.len * (pose === "ready" ? 0.7 : 0.8) || long > l.len * (l.scene === "space" ? 2.6 : 1.7))) wrong.push(`${at}: ${long.toFixed(1)} m drawn, ${l.len.toFixed(1)} m told`);
    }
    expect(wrong).toEqual([]);
  });

  it("every weapon that an aircraft can take has a model and can be hung under it", { timeout: 60_000 }, () => {
    const wrong: string[] = [];
    for (const e of EQUIPMENT.filter((x) => frameOf(x.id))) for (const l of loadsFor(e.id)) {
      if (!shotOf(l.weapon)) { wrong.push(`${e.id}: no model of ${l.weapon}`); continue; }
      const bare = triangles(show(e.id, "air")), armed = triangles(show(e.id, "air", l.weapon));
      if (armsInside(e.id) ? armed !== bare : armsOf(e.id).length > 0 && armed <= bare) wrong.push(`${e.id} with ${l.weapon}: ${bare} and ${armed} triangles`);
    }
    expect(wrong).toEqual([]);
  });

  it("offers the ways that fit the item, the most telling one first", () => {
    expect(posesOf("f-16")).toEqual(["air", "ground"]);
    expect(posesOf("patriot-pac3")).toEqual(["ready", "road", "missile"]);
    expect(posesOf("kilo")).toEqual(["sea", "under"]);
    expect(posesOf("arleigh-burke")).toEqual(["sea"]);
    expect(posesOf("sm-3")).toEqual(["missile"]);
    expect(posesOf("mk-48")).toEqual(["under"]);
    expect(posesOf("kh-11")).toEqual(["space"]);
  });

  it("wears the colours of the country that has it", () => {
    expect(show("f-16", "air", null, "ISR").coat).not.toEqual(show("f-16", "air", null, "USA").coat);
    expect(show("abrams", "ground", null, "POL").coat).not.toEqual(show("abrams", "ground", null, "USA").coat);
    expect(["USA", "ISR", "IRN", "RUS", "CHN", "UKR"].every(hasMark)).toBe(true);
    expect(hasMark("OMN")).toBe(false);
  });
});

describe("the button View in 3D", () => {
  const war = () => { const s = useUi.getState(); s.startWar("gulf-1", { player: "A", control: { mode: "A" } }); useUi.getState().beginWar(); };
  const now = () => modelOf(useUi.getState());

  it("shows the item of the open drawer, stays on for the next one and stops with the drawer", () => {
    war();
    const unit = Object.values(useUi.getState().deployment.units).find((u) => u.equipment === "f-15e" && u.country === "USA")!;
    useUi.getState().openSpec("f-15e", unit.id);
    expect(useUi.getState().model3d).toBe(false);
    useUi.getState().open3dModel();
    expect(now()).toMatchObject({ id: "f-15e", country: "USA", missile: false });
    // Only weapons that the United States has: no Israeli Rampage.
    expect(now()!.arms).toContain("gbu-31");
    expect(now()!.arms).not.toContain("rampage");
    useUi.getState().openSpec("arleigh-burke");
    expect(useUi.getState().model3d).toBe(true);
    useUi.getState().closeSpec();
    expect(useUi.getState().model3d).toBe(false);
    expect(now()).toBeNull();
  });

  it("wears the colours of a country that uses it when it was opened from a list", () => {
    war();
    useUi.getState().openSpec("f-14a");
    expect(EQUIPMENT_BY_ID.get("f-14a")!.origin).toBe("USA");
    expect(now()!.country).toBe("IRN");
  });

  it("gives nothing away about an enemy group that is not identified", () => {
    war();
    const s = useUi.getState(), c = { id: "grp:x", kind: "group", country: "IRN", name: "Launchers", equipment: "ghadr", count: 4, lat: 33, lon: 48, errorKm: 5, firstS: 0, seenS: 0, by: "test", level: "suspected", contents: null, goneS: null } as never as (typeof s.world.intel.A.contacts)[string];
    const put = (level: "suspected" | "identified") => useUi.setState({ world: { ...s.world, intel: { ...s.world.intel, A: { ...s.world.intel.A, contacts: { [c.id]: { ...c, level } } } } } });
    put("suspected"); useUi.getState().openContact(c.id); useUi.getState().open3dModel();
    expect(now()).toBeNull();
    put("identified");
    expect(now()).toMatchObject({ id: "ghadr", country: "IRN" });
  });

  it("makes way when an order needs a click on the map", () => {
    war();
    const s = useUi.getState(), ship = Object.values(s.deployment.units).find((u) => u.equipment === "arleigh-burke")!;
    s.openSpec(ship.equipment, ship.id); s.open3dModel();
    const before = elsewhere(useUi.getState());
    useUi.getState().startSailShip(ship.id);
    expect(elsewhere(useUi.getState())).not.toBe(before);
  });
});
