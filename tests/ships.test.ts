import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, REGION_BY_ID, sideOf } from "../src/data";
import {
  advance, attackOptions, carriesAircraft, createGame, initialDeployment, occupiedBases, orderGroupMove, orderMove, orderShipSail, planLaunch, planMove,
  replay, sailShipAlone, shipCells, shipsAt, targetFromBase, weaponsFor, type Deployment, type Order, type SideOf, type World,
} from "../src/sim";
import { enemyTargets } from "../src/sim/recon";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const start = () => initialDeployment(FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => {
  if (!o.ok) throw new Error(o.reason);
  return o.value;
};
const refused = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason!);
const ARABIAN_SEA = { lat: 18, lon: 60 };
const newBases = (before: Deployment, after: Deployment) => Object.keys(after.bases).filter((id) => !before.bases[id]);

describe("every ship is its own unit", () => {
  it("splits a unit of several ships into single ships, numbered or named", () => {
    const d = start();
    expect(d.units["USA:ddg-roosevelt"]).toBeUndefined();
    const ddg = ["USA:ddg-roosevelt.1", "USA:ddg-roosevelt.2", "USA:ddg-roosevelt.3"].map((id) => d.units[id]!);
    expect(ddg.map((u) => u.count)).toEqual([1, 1, 1]);
    expect(ddg[0]!.name).toBe("USS Paul Hamilton");
    expect(ddg.every((u) => u.base === "USA:roosevelt-csg")).toBe(true);
    // Known hull names are used.
    expect([d.units["USA:lpd-makin.1"]!.name, d.units["USA:lpd-makin.2"]!.name]).toEqual(["USS John P. Murtha", "USS Anchorage"]);
    // Without a name for each ship they are numbered.
    expect(d.units["USA:ddg-blockade.2"]!.name).toBe("Blockade destroyers (2 of 5)");
    // Aircraft stay in squadrons.
    expect(d.units["USA:cvw-roosevelt-f18"]!.count).toBeGreaterThan(1);
  });

  it("gives ship names only where there is one per ship", () => {
    for (const c of FORCES) for (const u of c.units) {
      if (!u.names) continue;
      expect(EQUIPMENT_BY_ID.get(u.equipment)?.kind, `${c.id} ${u.id}`).toBe("ship");
      expect(u.names.length, `${c.id} ${u.id}`).toBe(Math.round(u.count.value));
    }
  });

  it("has at most one carrier or assault ship in each group at sea, so each shows on its own", () => {
    const d = start();
    for (const b of Object.values(d.bases)) {
      if (!b.atSea) continue;
      expect(shipsAt(d, b.id).filter(carriesAircraft).length, b.id).toBeLessThanOrEqual(1);
      // The carrier is listed first: it is the group's main icon.
      const first = shipsAt(d, b.id)[0];
      if (shipsAt(d, b.id).some(carriesAircraft)) expect(carriesAircraft(first!), b.id).toBe(true);
    }
    for (const id of ["america-sd", "boxer-arg", "essex-sd", "makin-arg", "wasp-nf", "kearsarge-nf", "bataan-nf"]) {
      expect(shipsAt(d, `USA:${id}`).filter(carriesAircraft), id).toHaveLength(1);
    }
  });
});

describe("sailing one ship on its own", () => {
  it("takes a destroyer out of its carrier group and sails it as a group of its own", () => {
    const d = start();
    const after = ok(sailShipAlone(d, "USA:ddg-roosevelt.2", ARABIAN_SEA, sides));
    const [id] = newBases(d, after);
    expect(id).toBe("USA:sea-1");
    const g = after.bases[id!]!;
    expect(g.name).toBe("USS Decatur");
    expect(g.atSea).toBe(true);
    expect(g.move?.to).toEqual(ARABIAN_SEA);
    expect(after.units["USA:ddg-roosevelt.2"]!.base).toBe(id);
    // The carrier group stays where it was, with its other destroyers and its aircraft.
    expect(after.bases["USA:roosevelt-csg"]!.move).toBeNull();
    expect(shipsAt(after, "USA:roosevelt-csg").map((u) => u.id)).toEqual(["USA:cvn71", "USA:ddg-roosevelt.1", "USA:ddg-roosevelt.3"]);
    expect(g.capacity.aircraft).toBe(0);
  });

  it("sails a carrier with its aircraft and leaves the other ships where they were", () => {
    const d = start();
    const r = sailShipAlone(d, "USA:cvn71", ARABIAN_SEA, sides);
    const after = ok(r);
    expect(r.ok && r.why).toMatch(/aircraft go with it; the other 3 ships stay here/);
    expect(after.bases["USA:roosevelt-csg"]!.move?.to).toEqual(ARABIAN_SEA);
    expect(after.units["USA:cvw-roosevelt-f18"]!.base).toBe("USA:roosevelt-csg");
    const [stay] = newBases(d, after);
    expect(after.bases[stay!]!.name).toBe("Ships from USS Theodore Roosevelt carrier group (Arabian Sea)");
    expect(after.bases[stay!]!.move).toBeNull();
    expect(after.bases[stay!]!.lat).toBe(d.bases["USA:roosevelt-csg"]!.lat);
    expect(shipsAt(after, stay!).map((u) => u.id)).toEqual(["USA:ddg-roosevelt.1", "USA:ddg-roosevelt.2", "USA:ddg-roosevelt.3"]);
  });

  it("sails a ship that is already alone without making another group", () => {
    let d = ok(sailShipAlone(start(), "USA:ddg-roosevelt.1", ARABIAN_SEA, sides));
    d = advance(d, 30 * 24 * 3600);
    const again = ok(sailShipAlone(d, "USA:ddg-roosevelt.1", { lat: 22, lon: 64 }, sides));
    expect(newBases(d, again)).toEqual([]);
    expect(again.bases["USA:sea-1"]!.move?.to).toEqual({ lat: 22, lon: 64 });
  });

  it("sails a ship out of port, and sails the whole group when asked", () => {
    const d = start();
    const fromPort = ok(sailShipAlone(d, "USA:ddg-norfolk.1", { lat: 36.5, lon: -73 }, sides));
    const [id] = newBases(d, fromPort);
    expect(fromPort.units["USA:ddg-norfolk.1"]!.base).toBe(id);
    expect(fromPort.units["USA:ddg-norfolk.2"]!.base).toBe("USA:norfolk");
    // Sailing the group takes everything in it.
    const whole = ok(orderGroupMove(d, "USA:roosevelt-csg", ARABIAN_SEA, sides));
    expect(newBases(d, whole)).toEqual([]);
  });

  it("refuses land, a group that is not ready and a ship that is moving", () => {
    expect(refused(sailShipAlone(start(), "USA:ddg-roosevelt.1", { lat: 24, lon: 46 }, sides))).toMatch(/on land/);
    expect(refused(sailShipAlone(start(), "USA:cvn70", ARABIAN_SEA, sides))).toMatch(/USS Carl Vinson is in port or in repair/);
    const d = ok(orderMove(start(), "USA:ddg-rota.1", "USA:nsa-bahrain", sides));
    expect(refused(sailShipAlone(d, "USA:ddg-rota.1", ARABIAN_SEA, sides))).toMatch(/already on its way/);
    expect(refused(sailShipAlone(start(), "USA:cvw-roosevelt-f18", ARABIAN_SEA, sides))).toMatch(/not a ship/);
  });

  it("lets a ship join another group, but not aircraft onto a group with no carrier", () => {
    let d = ok(sailShipAlone(start(), "USA:ddg-roosevelt.1", ARABIAN_SEA, sides));
    d = advance(d, 30 * 24 * 3600);
    expect(refused(planMove(d, "USA:ddg-roosevelt.1", "USA:roosevelt-csg", sides))).toBe("");
    expect(refused(planMove(d, "USA:cvw-roosevelt-e2", "USA:sea-1", sides))).toMatch(/no carrier or assault ship/);
  });

  it("forgets a group once its last ship has left: not drawn, found or aimed at", () => {
    let d = ok(sailShipAlone(start(), "USA:ddg-roosevelt.1", ARABIAN_SEA, sides));
    d = advance(d, 30 * 24 * 3600);
    expect(occupiedBases(d).has("USA:sea-1")).toBe(true);
    d = ok(orderMove(d, "USA:ddg-roosevelt.1", "USA:roosevelt-csg", sides));
    expect(occupiedBases(d).has("USA:sea-1")).toBe(false);
    const w: World = { ...createGame(1, FORCES), deployment: d, timeS: d.timeS };
    const seen = enemyTargets(w, "B", sides, d.timeS).map((t) => t.id);
    expect(seen).toContain("base:USA:roosevelt-csg");
    expect(seen).not.toContain("base:USA:sea-1");
  });
});

describe("ship orders in the war", () => {
  it("replays a ship sailing alone exactly", () => {
    const w0 = createGame(7, FORCES);
    const orders: Order[] = [
      { t: 3600, kind: "sailShip", unit: "USA:ddg-roosevelt.3", to: ARABIAN_SEA },
      { t: 7200, kind: "sailShip", unit: "USA:cvn71", to: { lat: 23, lon: 62 } },
    ];
    const a = replay(w0, orders, 48 * 3600, sides);
    const b = replay(w0, orders, 48 * 3600, sides);
    expect(a.deployment).toEqual(b.deployment);
    expect(a.deployment.units["USA:ddg-roosevelt.3"]!.base).toBe("USA:sea-1");
    expect(a.deployment.units["USA:ddg-roosevelt.1"]!.base).toBe("USA:sea-2");
    expect(a.deployment.bases["USA:roosevelt-csg"]!.lat).toBe(23);
  });

  it("keeps a carrier in place while its aircraft are flying", () => {
    const w0 = createGame(7, FORCES);
    const flying = replay(w0, [{ t: 0, kind: "flight", o: { unit: "USA:cvw-roosevelt-f18", count: 4, task: "patrol", target: { lat: 22, lon: 61 }, loiterH: 2 } }], 600, sides);
    expect(refused(orderShipSail(flying, "USA:cvn71", ARABIAN_SEA, sides))).toMatch(/in the air/);
    // A destroyer can still leave.
    expect(refused(orderShipSail(flying, "USA:ddg-roosevelt.1", ARABIAN_SEA, sides))).toBe("");
  });
});

describe("which ships fire missiles at land and ships", () => {
  it("carriers and landing ships fire none, in every region: they attack with their aircraft", () => {
    let seen = 0;
    for (const [id, r] of REGION_BY_ID) {
      const w = createGame(1, r.forces, id);
      for (const u of Object.values(w.deployment.units)) {
        const e = EQUIPMENT_BY_ID.get(u.equipment);
        if (e?.kind !== "ship" || (e.role !== "carrier" && e.role !== "amphibious")) continue;
        seen++;
        expect(shipCells(u), `${id} ${u.id}`).toBe(0);
        expect(weaponsFor(w, u.id), `${id} ${u.id}`).toEqual([]);
      }
    }
    expect(seen).toBeGreaterThan(30);
  });

  it("destroyers of the same group still fire Tomahawks, and an order to the carrier is refused with the reason", () => {
    const w = createGame(1, FORCES);
    const at = { lat: 27.5, lon: 57 };
    expect(weaponsFor(w, "USA:ddg-roosevelt.1").map((e) => e.id)).toEqual(["tomahawk"]);
    expect(refused(planLaunch(w, { unit: "USA:ddg-roosevelt.1", weapon: "tomahawk", count: 4, target: at }, sides))).toBe("");
    for (const unit of ["USA:cvn71", "USA:lhd8"]) {
      expect(refused(planLaunch(w, { unit, weapon: "tomahawk", count: 4, target: at }, sides)), unit).toMatch(/cannot fire Tomahawk/);
    }
  });

  it("the strike planner offers the missiles of destroyers and submarines only", () => {
    const w = createGame(1, FORCES);
    const ships = attackOptions(w, "A", sides, () => true, targetFromBase(w, "A", "IRN:bushehr")!).filter((o) => o.kind === "ship");
    expect(ships.length).toBeGreaterThan(0);
    for (const o of ships) expect(["destroyer", "submarine"], o.unit.id).toContain((EQUIPMENT_BY_ID.get(o.unit.equipment) as { role: string }).role);
    expect(ships.every((o) => o.weapon === "tomahawk")).toBe(true); // not the Harpoons on their decks
  });
});
