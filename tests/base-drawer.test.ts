import { beforeEach, describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE } from "../src/data";
import { createGame, orderUnitMove, unitsAt, type World } from "../src/sim";
import { sideOf } from "../src/data";
import { basesHere, capabilities, facilities, inventory, isFriendlyBase } from "../src/ui/baseView";
import { useUi } from "../src/ui/store";

const w = createGame(1, FORCES);
const setup = GULF_EXAMPLE;
const everything = (id: string, world: World = w) => inventory(world, basesHere(world, setup, id));
const can = (id: string) => capabilities(w, basesHere(w, setup, id));

beforeEach(() => {
  useUi.getState().closeSpec();
  useUi.setState({ world: w, deployment: w.deployment, setup, war: null, tool: "select", selectedBaseId: null, reconOpen: false, draft: null, strike: null, photoDraft: null });
});

describe("what the base drawer shows", () => {
  it("lists every unit and every stored weapon at each friendly base, and nothing twice", () => {
    for (const b of Object.values(w.deployment.bases)) {
      if (!isFriendlyBase(w, setup, b.id)) continue;
      const bases = basesHere(w, setup, b.id);
      const items = inventory(w, bases);
      const units = bases.flatMap((x) => unitsAt(w.deployment, x.id).here);
      expect(items.filter((x) => x.group !== "Weapons stored here").reduce((n, x) => n + x.count, 0), b.id).toBe(units.reduce((n, u) => n + u.count, 0));
      const stored = bases.flatMap((x) => Object.values(w.depots[x.id] ?? {})).flatMap((c) => Object.values(c)).reduce((n, v) => n + v, 0);
      expect(items.filter((x) => x.group === "Weapons stored here").reduce((n, x) => n + x.count, 0), b.id).toBe(stored);
      expect(new Set(items.map((x) => x.key)).size).toBe(items.length);
    }
  });

  it("shows both owners' equipment at an airfield two countries share", () => {
    const f15 = everything("USA:al-udeid").filter((x) => x.equipment === "f-15e");
    expect(f15.map((x) => x.country).sort()).toEqual(["QAT", "USA"]);
    expect(everything("QAT:al-udeid").map((x) => x.key).sort()).toEqual(everything("USA:al-udeid").map((x) => x.key).sort());
  });

  it("says what a base can do from what is there", () => {
    const udeid = can("USA:al-udeid");
    expect(udeid.map((c) => c.id)).toEqual(["strike", "guard", "defend", "listen", "refuel"]);
    expect(udeid.find((c) => c.id === "defend")!.by).toBe("3 × Patriot PAC-3 MSE");
    expect(can("USA:bush-csg").map((c) => c.id)).toEqual(expect.arrayContaining(["strike", "fire", "defend", "warn", "listen", "jam"]));
    expect(can("USA:erbil")).toEqual([]);
  });

  it("follows units that leave, and shows hits on the parts of the base", () => {
    const r = orderUnitMove(w, "USA:f15e-udeid", "USA:al-dhafra", (id) => sideOf(setup, id));
    if (!r.ok) throw new Error(r.reason);
    expect(everything("USA:al-udeid", r.value).some((x) => x.country === "USA" && x.equipment === "f-15e")).toBe(false);
    expect(facilities(w, setup, w.deployment.bases["USA:al-udeid"]!)[0]).toEqual({ name: "Runway and taxiways", hits: 0 });
  });
});

describe("opening and closing the base drawer", () => {
  it("opens on a friendly base, goes to equipment and back, and closes with the base", () => {
    const s = useUi.getState();
    s.selectBase("USA:al-udeid");
    expect(useUi.getState().specBase).toBe("USA:al-udeid");
    s.openSpec("f-15e", "USA:f15e-udeid");
    expect(useUi.getState()).toMatchObject({ specId: "f-15e", specBase: "USA:al-udeid" });
    s.backToBase();
    expect(useUi.getState()).toMatchObject({ specId: null, specBase: "USA:al-udeid" });
    s.selectBase(null);
    expect(useUi.getState().specBase).toBeNull();
  });

  it("never opens on an enemy base, and closes when one is clicked", () => {
    const enemy = Object.values(w.deployment.bases).find((b) => b.country === "IRN" && !b.atSea)!.id;
    useUi.getState().selectBase("USA:al-udeid");
    useUi.getState().selectBase(enemy);
    expect(useUi.getState()).toMatchObject({ selectedBaseId: enemy, specBase: null });
  });

  it("a ship clicked on the map opens the ship, with the way to its whole group", () => {
    const ship = unitsAt(w.deployment, "USA:bush-csg").here.find((u) => EQUIPMENT_BY_ID.get(u.equipment)?.kind === "ship")!;
    useUi.getState().selectShip("USA:bush-csg", ship.id);
    expect(useUi.getState()).toMatchObject({ specUnit: ship.id, specBase: "USA:bush-csg" });
  });

  it("a flight clicked on the map has no way back to a base", () => {
    useUi.getState().selectBase("USA:al-udeid");
    useUi.getState().openSpec("f-15e", "USA:f15e-udeid", "M1");
    expect(useUi.getState().specBase).toBeNull();
  });
});
