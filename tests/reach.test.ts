import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  attackOptions, createGame, flightReach, orderFlight, orderPackage, singleAttack, targetFromBase,
  type Mission, type SideOf, type World,
} from "../src/sim";
import { reachLabel } from "../src/ui/missionView";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const all = () => true;
const game = (seed = 1): World => ({ ...createGame(seed, FORCES), ai: [] });
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const range = (id: string) => {
  const e = EQUIPMENT_BY_ID.get(id);
  return e?.kind === "missile" ? e.rangeKm.value : NaN;
};
const flight = (w: World, unit: string): Mission => Object.values(w.missions).find((m) => m.unit === unit && m.kind === "flight")!;

/** An attack on Bandar Abbas by two aircraft of a type with the given weapon. */
function attack(equipment: string, weapon: string): { w: World; m: Mission } {
  const w = game();
  const t = targetFromBase(w, "A", "IRN:bandar-abbas")!;
  const pick = attackOptions(w, "A", sides, all, t).find((o) => o.unit.equipment === equipment && o.weapon === weapon && o.unit.country === "USA")!;
  expect(pick).toBeDefined();
  const w2 = ok(orderPackage(w, "A", singleAttack(t, pick.unit, weapon, 2), sides));
  return { w: w2, m: flight(w2, pick.unit.id) };
}

describe("how far a flight's weapons and equipment reach (the map's dashed rings)", () => {
  it("a strike flight shows its stand-off missile's range from take-off until it lets them go", () => {
    const { w, m } = attack("f-15e", "jassm-er");
    const release = m.arriveS[m.targetIndex]!;
    expect(flightReach(w, m, m.leaveS[0]! - 60)).toEqual([]); // still on the ground
    const outbound = flightReach(w, m, (m.leaveS[0]! + release) / 2);
    expect(outbound).toEqual([{ kind: "weapon", rangeKm: range("jassm-er"), equipment: "jassm-er" }]);
    // Once the missiles are released the aircraft carries nothing with a reach.
    expect(flightReach(w, m, release + 60)).toEqual([]);
  });

  it("a bomber shows its bomb's short glide range until it reaches the target", () => {
    const { w, m } = attack("f-15e", "gbu-31");
    const over = m.arriveS[m.targetIndex]!;
    expect(flightReach(w, m, over - 60)[0]).toMatchObject({ kind: "weapon", equipment: "gbu-31", rangeKm: range("gbu-31") });
    expect(flightReach(w, m, over + 60)).toEqual([]);
  });

  it("a jamming aircraft shows its jamming reach and the anti-radar missiles it keeps to fire back", () => {
    const w = ok(orderFlight(game(), { unit: "USA:cvw-bush-ea18", count: 2, task: "recon", target: { lat: 25.5, lon: 58 }, loiterH: 1 }, sides));
    const m = flight(w, "USA:cvw-bush-ea18");
    const r = flightReach(w, m, m.arriveS[m.targetIndex]! + 600);
    const ea = EQUIPMENT_BY_ID.get("ea-18g");
    const jamKm = ea?.kind === "aircraft" ? ea.electronicWarfare?.jamKm.value : NaN;
    expect(r).toContainEqual({ kind: "jam", rangeKm: jamKm, equipment: "ea-18g" });
    expect(r).toContainEqual({ kind: "weapon", rangeKm: range("agm-88"), equipment: "agm-88" });
    // Longest first, so the bigger ring's label is placed first.
    expect(r[0]!.rangeKm).toBeGreaterThanOrEqual(r[1]!.rangeKm);
  });

  it("an AWACS shows how far its radar sees all the way out and back", () => {
    const w = ok(orderFlight(game(), { unit: "USA:e3", count: 1, task: "recon", target: { lat: 26, lon: 51 }, loiterH: 2 }, sides));
    const m = flight(w, "USA:e3");
    const e3 = EQUIPMENT_BY_ID.get("e-3");
    const km = e3?.kind === "aircraft" ? e3.sensorRangeKm?.value : NaN;
    for (const t of [m.leaveS[0]! + 300, m.arriveS[m.targetIndex]! + 60, m.arriveS[m.arriveS.length - 1]! - 300]) {
      expect(flightReach(w, m, t)).toEqual([{ kind: "sensor", rangeKm: km, equipment: "e-3", sensor: "air" }]);
    }
    expect(flightReach(w, m, m.arriveS[m.arriveS.length - 1]! + 60)).toEqual([]); // landed
  });

  it("missiles in flight and tankers have no ring", () => {
    const { w } = attack("f-15e", "jassm-er");
    for (const m of Object.values(w.missions).filter((x) => x.kind !== "flight")) {
      expect(flightReach(w, m, (m.leaveS[0]! + m.arriveS[m.arriveS.length - 1]!) / 2)).toEqual([]);
    }
  });

  it("writes short labels on the rings", () => {
    expect(reachLabel({ kind: "weapon", rangeKm: 926, equipment: "jassm-er" })).toBe("AGM-158B JASSM-ER 926 km");
    expect(reachLabel({ kind: "weapon", rangeKm: 24, equipment: "gbu-31" })).toBe("GBU-31 JDAM 24 km");
    expect(reachLabel({ kind: "weapon", rangeKm: 115, equipment: "agm-88" })).toBe("AGM-88 HARM 115 km");
    expect(reachLabel({ kind: "jam", rangeKm: 150, equipment: "ea-18g" })).toBe("Jamming 150 km");
    expect(reachLabel({ kind: "sensor", rangeKm: 400, equipment: "e-3", sensor: "air" })).toBe("Radar 400 km");
  });
});
