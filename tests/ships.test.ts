import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  advance, carriesAircraft, createGame, initialDeployment, occupiedBases, orderGroupMove, orderMove, orderShipSail, planMove,
  replay, sailShipAlone, shipsAt, type Deployment, type Order, type SideOf, type World,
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
    expect(d.units["USA:ddg-lincoln"]).toBeUndefined();
    const ddg = ["USA:ddg-lincoln.1", "USA:ddg-lincoln.2", "USA:ddg-lincoln.3"].map((id) => d.units[id]!);
    expect(ddg.map((u) => u.count)).toEqual([1, 1, 1]);
    expect(ddg[0]!.name).toBe("Lincoln group destroyers (1 of 3)");
    expect(ddg.every((u) => u.base === "USA:lincoln-csg")).toBe(true);
    // Known hull names are used.
    expect([d.units["USA:lpd-tripoli.1"]!.name, d.units["USA:lpd-tripoli.2"]!.name]).toEqual(["USS San Diego", "USS New Orleans"]);
    // Aircraft stay in squadrons.
    expect(d.units["USA:cvw-lincoln-f18"]!.count).toBeGreaterThan(1);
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
    for (const id of ["america-sd", "boxer-sd", "essex-sd", "makin-sd", "wasp-nf", "kearsarge-nf", "bataan-nf"]) {
      expect(shipsAt(d, `USA:${id}`).filter(carriesAircraft), id).toHaveLength(1);
    }
  });
});

describe("sailing one ship on its own", () => {
  it("takes a destroyer out of its carrier group and sails it as a group of its own", () => {
    const d = start();
    const after = ok(sailShipAlone(d, "USA:ddg-lincoln.2", ARABIAN_SEA, sides));
    const [id] = newBases(d, after);
    expect(id).toBe("USA:sea-1");
    const g = after.bases[id!]!;
    expect(g.name).toBe("Lincoln group destroyers (2 of 3)");
    expect(g.atSea).toBe(true);
    expect(g.move?.to).toEqual(ARABIAN_SEA);
    expect(after.units["USA:ddg-lincoln.2"]!.base).toBe(id);
    // The carrier group stays where it was, with its other destroyers and its aircraft.
    expect(after.bases["USA:lincoln-csg"]!.move).toBeNull();
    expect(shipsAt(after, "USA:lincoln-csg").map((u) => u.id)).toEqual(["USA:cvn72", "USA:ddg-lincoln.1", "USA:ddg-lincoln.3"]);
    expect(g.capacity.aircraft).toBe(0);
  });

  it("sails a carrier with its aircraft and leaves the other ships where they were", () => {
    const d = start();
    const r = sailShipAlone(d, "USA:cvn72", ARABIAN_SEA, sides);
    const after = ok(r);
    expect(r.ok && r.why).toMatch(/aircraft go with it; the other 3 ships stay here/);
    expect(after.bases["USA:lincoln-csg"]!.move?.to).toEqual(ARABIAN_SEA);
    expect(after.units["USA:cvw-lincoln-f18"]!.base).toBe("USA:lincoln-csg");
    const [stay] = newBases(d, after);
    expect(after.bases[stay!]!.name).toBe("Ships from USS Abraham Lincoln carrier group (Arabian Sea)");
    expect(after.bases[stay!]!.move).toBeNull();
    expect(after.bases[stay!]!.lat).toBe(d.bases["USA:lincoln-csg"]!.lat);
    expect(shipsAt(after, stay!).map((u) => u.id)).toEqual(["USA:ddg-lincoln.1", "USA:ddg-lincoln.2", "USA:ddg-lincoln.3"]);
  });

  it("sails a ship that is already alone without making another group", () => {
    let d = ok(sailShipAlone(start(), "USA:ddg-lincoln.1", ARABIAN_SEA, sides));
    d = advance(d, 30 * 24 * 3600);
    const again = ok(sailShipAlone(d, "USA:ddg-lincoln.1", { lat: 22, lon: 64 }, sides));
    expect(newBases(d, again)).toEqual([]);
    expect(again.bases["USA:sea-1"]!.move?.to).toEqual({ lat: 22, lon: 64 });
  });

  it("sails a ship out of port, and sails the whole group when asked", () => {
    const d = start();
    const fromPort = ok(sailShipAlone(d, "USA:ddg-bahrain.1", { lat: 26.5, lon: 52 }, sides));
    const [id] = newBases(d, fromPort);
    expect(fromPort.units["USA:ddg-bahrain.1"]!.base).toBe(id);
    expect(fromPort.units["USA:ddg-bahrain.2"]!.base).toBe("USA:nsa-bahrain");
    // Sailing the group takes everything in it.
    const whole = ok(orderGroupMove(d, "USA:lincoln-csg", ARABIAN_SEA, sides));
    expect(newBases(d, whole)).toEqual([]);
  });

  it("refuses land, a group that is not ready and a ship that is moving", () => {
    expect(refused(sailShipAlone(start(), "USA:ddg-lincoln.1", { lat: 24, lon: 46 }, sides))).toMatch(/on land/);
    expect(refused(sailShipAlone(start(), "USA:cvn70", ARABIAN_SEA, sides))).toMatch(/USS Carl Vinson is in port or in repair/);
    const d = ok(orderMove(start(), "USA:ddg-rota.1", "USA:nsa-bahrain", sides));
    expect(refused(sailShipAlone(d, "USA:ddg-rota.1", ARABIAN_SEA, sides))).toMatch(/already on its way/);
    expect(refused(sailShipAlone(start(), "USA:cvw-lincoln-f18", ARABIAN_SEA, sides))).toMatch(/not a ship/);
  });

  it("lets a ship join another group, but not aircraft onto a group with no carrier", () => {
    let d = ok(sailShipAlone(start(), "USA:ddg-lincoln.1", ARABIAN_SEA, sides));
    d = advance(d, 30 * 24 * 3600);
    expect(refused(planMove(d, "USA:ddg-lincoln.1", "USA:lincoln-csg", sides))).toBe("");
    expect(refused(planMove(d, "USA:cvw-lincoln-e2", "USA:sea-1", sides))).toMatch(/no carrier or assault ship/);
  });

  it("forgets a group once its last ship has left: not drawn, found or aimed at", () => {
    let d = ok(sailShipAlone(start(), "USA:ddg-lincoln.1", ARABIAN_SEA, sides));
    d = advance(d, 30 * 24 * 3600);
    expect(occupiedBases(d).has("USA:sea-1")).toBe(true);
    d = ok(orderMove(d, "USA:ddg-lincoln.1", "USA:lincoln-csg", sides));
    expect(occupiedBases(d).has("USA:sea-1")).toBe(false);
    const w: World = { ...createGame(1, FORCES), deployment: d, timeS: d.timeS };
    const seen = enemyTargets(w, "B", sides, d.timeS).map((t) => t.id);
    expect(seen).toContain("base:USA:lincoln-csg");
    expect(seen).not.toContain("base:USA:sea-1");
  });
});

describe("ship orders in the war", () => {
  it("replays a ship sailing alone exactly", () => {
    const w0 = createGame(7, FORCES);
    const orders: Order[] = [
      { t: 3600, kind: "sailShip", unit: "USA:ddg-lincoln.3", to: ARABIAN_SEA },
      { t: 7200, kind: "sailShip", unit: "USA:cvn72", to: { lat: 23, lon: 62 } },
    ];
    const a = replay(w0, orders, 48 * 3600, sides);
    const b = replay(w0, orders, 48 * 3600, sides);
    expect(a.deployment).toEqual(b.deployment);
    expect(a.deployment.units["USA:ddg-lincoln.3"]!.base).toBe("USA:sea-1");
    expect(a.deployment.units["USA:ddg-lincoln.1"]!.base).toBe("USA:sea-2");
    expect(a.deployment.bases["USA:lincoln-csg"]!.lat).toBe(23);
  });

  it("keeps a carrier in place while its aircraft are flying", () => {
    const w0 = createGame(7, FORCES);
    const flying = replay(w0, [{ t: 0, kind: "flight", o: { unit: "USA:cvw-lincoln-f18", count: 4, task: "patrol", target: { lat: 22, lon: 61 }, loiterH: 2 } }], 600, sides);
    expect(refused(orderShipSail(flying, "USA:cvn72", ARABIAN_SEA, sides))).toMatch(/in the air/);
    // A destroyer can still leave.
    expect(refused(orderShipSail(flying, "USA:ddg-lincoln.1", ARABIAN_SEA, sides))).toBe("");
  });
});
