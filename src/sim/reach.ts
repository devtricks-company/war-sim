/**
 * How far the things a flight carries reach: its weapons, and its jammer or sensors. The map draws
 * these as dashed rings that move with the aircraft. Nothing here changes a result; it only reads
 * what the simulation already knows about the flight.
 */
import { EQUIPMENT_BY_ID } from "../data";
import { capLeft, gearOf, isCap } from "./cap";
import { strikeLeft, strikeLoad } from "./armed";
import { EW_RULES, harmsLeft } from "./ew";
import { fittedOn } from "./highflight";
import type { Mission, World } from "./missions";
import { airborne, flightSensor, type SensorKind } from "./recon";
import { antiShipLeft, antiShipLoad } from "./seahunt";
import { isLow, listeningOf, seaPatrolOf, shipReachKm } from "./seapatrol";

export interface Reach {
  /** A weapon it still carries, the reach of its jamming, or what its sensors see. */
  kind: "weapon" | "jam" | "sensor";
  rangeKm: number;
  /** Catalogue id of the weapon, or of the aircraft for jamming and sensors. */
  equipment: string;
  /** For sensors: what kind (radar for aircraft, listening, cameras). */
  sensor?: SensorKind;
  /** The air-to-air missiles of fighters on patrol (cap.ts), which are no weapon of the catalogue: equipment is then the fighter. */
  air?: boolean;
  /** The sensor fitted for this flight, for aircraft that swap them ("Radar", "Camera", "Film"); for sea patrol types what it looks for ("Ships", "Land", "Camera"). */
  fitted?: string;
}

/**
 * What a flight in the air carries at time t and how far each reaches, longest first. At most one
 * weapon (the one it still carries; bombs and missiles are gone once it reaches its target or
 * release point) and one piece of equipment: jamming for jamming aircraft, otherwise its sensors
 * (and the signals receivers that fly along with them on the U-2, the Triton and the P-8A, and the search for ships of the last two).
 * Missiles, tankers, flights on the ground and flights shot down reach nothing.
 */
export function flightReach(w: World, m: Mission, t: number): Reach[] {
  if (m.kind !== "flight" || !airborne(m, t)) return [];
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  if (!e) return [];
  const out: Reach[] = [];
  const weapon = weaponCarried(w, m, t);
  const wpn = weapon ? EQUIPMENT_BY_ID.get(weapon) : undefined;
  if (wpn?.kind === "missile") out.push({ kind: "weapon", rangeKm: wpn.rangeKm.value, equipment: wpn.id });
  else if (isCap(m) && capLeft(w, m) > 0) out.push({ kind: "weapon", rangeKm: gearOf(m).reachKm, equipment: e.id, air: true });
  // A patrol that also carries bombs or missiles for a target on the ground (armed.ts).
  const carried = strikeLoad(m), bomb = carried ? EQUIPMENT_BY_ID.get(carried.weapon) : undefined;
  if (carried && bomb?.kind === "missile" && strikeLeft(w, m) > 0) out.push({ kind: "weapon", rangeKm: bomb.rangeKm.value, equipment: bomb.id });
  const ew = e.kind === "aircraft" ? e.electronicWarfare : undefined;
  const sensor = flightSensor(m);
  if (ew) out.push({ kind: "jam", rangeKm: ew.jamKm.value, equipment: e.id });
  else if (sensor) {
    const sp = seaPatrolOf(m.equipment);
    const fitted = sp ? "Land" : fittedOn(m)?.short;
    out.push({ kind: "sensor", rangeKm: sensor.rangeKm, equipment: e.id, sensor: sensor.kind, ...(fitted ? { fitted } : {}) });
    const listening = listeningOf(m.equipment);
    if (listening) out.push({ kind: "sensor", rangeKm: listening.rangeKm.value, equipment: e.id, sensor: "sigint" });
    if (sp) out.push({ kind: "sensor", rangeKm: shipReachKm(m, t), equipment: e.id, sensor: "imaging", fitted: "Ships" });
    if (sp && isLow(m, t)) out.push({ kind: "sensor", rangeKm: sp.camera.rangeKm.value, equipment: e.id, sensor: "imaging", fitted: "Camera" });
  }
  return out.sort((a, b) => b.rangeKm - a.rangeKm);
}

/** The weapon a flight still has on board at time t, or null. */
export function weaponCarried(w: World, m: Mission, t: number): string | null {
  // The strike weapon is dropped at the target, or let go at the release point for stand-off missiles.
  if (m.aim && m.aim.weapons > 0 && t < m.arriveS[m.targetIndex]!) return m.aim.weapon;
  // Jamming aircraft and Wild Weasels keep anti-radar missiles to fire at radars that track them.
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  if (e?.kind === "aircraft" && (e.electronicWarfare || e.wildWeasel) && harmsLeft(w, m) > 0) return EW_RULES.harm;
  // Armed patrols at sea keep anti-ship missiles for the warships they find.
  if (antiShipLeft(w, m) > 0) return antiShipLoad(m.equipment)!.weapon;
  return null;
}
