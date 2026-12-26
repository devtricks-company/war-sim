import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf, type Equipment } from "../src/data";
import { TANK_RANGE_KM } from "../src/data/equipment/drones";
import { createGame, missionAt, orderFlight, planFlight, planRetarget, step, type SideOf } from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { keyFact } from "../src/ui/baseView";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = () => createGame(1, FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const refused = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason!);
type Drone = Extract<Equipment, { kind: "drone" }>;
const drone = (id: string) => EQUIPMENT_BY_ID.get(id) as Drone;

const w0 = game();
const home = w0.deployment.bases[w0.deployment.units["USA:mq9"]!.base]!;
/** A point due south of the MQ-9's base, `km` away. */
const south = (km: number) => ({ lat: home.lat - km / 111.19, lon: home.lon });
const recon = (km: number, loiterH: number) => planFlight(w0, { unit: "USA:mq9", count: 1, task: "recon", target: south(km), loiterH }, sides);

/** Drones that must stay within reach of their ground station's radio: more fuel does not take them further. */
const RADIO_LIMITED: ReadonlySet<string> = new Set(["tb2"]);

describe("external fuel tanks on armed reconnaissance drones", () => {
  it("gives the MQ-9A and drones like it 3,000 km", () => {
    for (const id of ["mq-9a", "hermes-900", "wing-loong-2", "shahed-129"]) {
      const d = drone(id);
      expect(d.rangeKm.value, id).toBe(3000);
      expect(d.externalTanks?.count.value, id).toBe(2);
      expect(d.externalTanks!.rangeWithoutKm.value, id).toBeLessThan(3000);
    }
  });

  it("follows one rule for both sides: only what can stay up long enough gets the tanks", () => {
    const armed = [...EQUIPMENT_BY_ID.values()].filter((e): e is Drone => e.kind === "drone" && e.role === "isr-strike");
    expect(armed.length).toBeGreaterThanOrEqual(6);
    for (const d of armed) {
      const canStayUpKm = d.enduranceH!.value * d.cruiseSpeedKmh.value;
      if (d.externalTanks) expect(canStayUpKm, d.id).toBeGreaterThanOrEqual(TANK_RANGE_KM);
      else expect(d.rangeKm.value >= TANK_RANGE_KM || canStayUpKm < TANK_RANGE_KM || RADIO_LIMITED.has(d.id), d.id).toBe(true);
    }
  });

  it("sends an MQ-9A to a point it could not reach before, and brings it home with its reserve", () => {
    const before = drone("mq-9a").externalTanks!.rangeWithoutKm.value;
    expect(2 * 1100).toBeGreaterThan(before);
    const m = ok(recon(1100, 2)).missions[0]!;
    expect(distanceM(home, m.waypoints[1]!) / 1000).toBeCloseTo(1100, -1);
    expect(m.tanker).toBeNull();
    expect(m.minFuel!).toBeGreaterThanOrEqual(0.1);
    // 2,200 km there and back and 2 h over the point at half fuel use (313 km), from 3,000 km.
    expect(m.fuel!.at(-1)!).toBeCloseTo(1 - (2200 + 313) / 3000, 2);
  });

  it("still refuses a point beyond the fuel, and says how long it can stay when only the watch is too long", () => {
    expect(refused(recon(1400, 0.25))).toMatch(/Too far: MQ-9A Reaper can fly about 1,350 km out and back/);
    expect(refused(recon(1200, 6))).toMatch(/Not enough fuel for 6 h over the point: 1,200 km away, MQ-9A Reaper can stay about 1 h 45 min/);
    expect(refused(recon(1200, 1.75))).toBe("");
  });

  it("counts the tanks for new orders in the air too", () => {
    let w = ok(orderFlight(w0, { unit: "USA:mq9", count: 1, task: "recon", target: south(300), loiterH: 1 }, sides));
    const id = Object.keys(w.missions)[0]!;
    w = step(w, 1.4 * 3600, sides);
    expect(missionAt(w.missions[id]!, w.timeS).status).toBe("outbound");
    const next = ok(planRetarget(w, { mission: id, target: south(1100), loiterH: 1 })).missions[0]!;
    expect(next.fuel!.at(-1)!).toBeGreaterThanOrEqual(0.1);
  });

  it("shows the tanks in the base drawer's line", () => {
    expect(keyFact(drone("mq-9a"))).toMatch(/3,000 km with extra tanks/);
    expect(keyFact(drone("rq-4b"))).not.toMatch(/tanks/);
  });
});
