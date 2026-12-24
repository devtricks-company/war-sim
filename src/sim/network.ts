/**
 * Network-centric warfare. Jay asked for it on 24 Dec 2026.
 *
 * Countries that join the same network (`network.joins` in each country file) share a live picture over
 * data links: what their radar planes, early-warning radars, satellites and drones see reaches every
 * battery, ship and aircraft of the network at once, and they fire on each other's tracks. A country
 * outside any network fights with what its own sensors see.
 *
 * What that changes in the game:
 * - Low-flying cruise missiles and drones: a ground radar sees them only about 40 km away, hidden by the
 *   curve of the Earth. With a radar plane of its network watching, air defence fires at them as far as
 *   it reaches, and fighters can get there in time (src/sim/defence.ts).
 * - Ballistic missiles: long-range air defence sees them early with an early-warning radar of its network.
 * - Strikes on launchers and batteries that move: when a sensor of the network sees the group at its new
 *   place before the weapons arrive, weapons with a two-way data link (Tomahawk) and aircraft with Link 16
 *   are sent the new place in flight (src/sim/strike.ts).
 * - Jamming over the target cuts the links: no shared picture there.
 *
 * Distances and times that are game choices live in NETWORK_RULES.
 */
import { EQUIPMENT_BY_ID, FORCES_BY_ISO } from "../data";
import { distanceM } from "./detmath";
import type { DUnit, LatLon } from "./deployment";
import type { Mission, World } from "./missions";
import { airborne, basePosition, type Contact } from "./recon";
import { missionAt } from "./missions";

export const NETWORK_RULES = {
  /**
   * How far off a missile or drone flying low is seen, km. A ground radar is stopped by the curve of the
   * Earth: about 40 km for something 50 m up. A radar plane looks down from above: the E-3 sees low flyers
   * beyond 375 km.
   */
  lowSeenKm: { ground: 40, radarPlane: 400 },
  /** Farthest a weapon or aircraft is sent from its aim point to a group's new place, km. A game value. */
  redirectKm: 40,
  /** The new place must be known this many minutes before the weapons arrive, to pass it on and turn. A game value. */
  updateMin: 5,
} as const;

const KM = 1000;

/** The network a country joins, or null when it fights with its own sensors only. */
export function networkName(country: string): string | null {
  return FORCES_BY_ISO.get(country)?.network.joins ?? null;
}

/** Whether two countries share a live picture: the same country, or both in the same network. */
export function sameNetwork(a: string, b: string): boolean {
  if (a === b) return true;
  const n = networkName(a);
  return n !== null && n === networkName(b);
}

/** Whether a country's combat aircraft carry a data link that brings them new targets on the way. */
export function aircraftLinked(country: string): boolean {
  return FORCES_BY_ISO.get(country)?.network.aircraftLink ?? false;
}

/** A missile or drone that flies low, under the radar: cruise missiles (not anti-radar missiles) and one-way drones. */
export function fliesLow(weaponId: string): boolean {
  const e = EQUIPMENT_BY_ID.get(weaponId);
  return e?.kind === "drone" || (e?.kind === "missile" && e.threat === "cruise" && e.target !== "radar");
}

/** A radar plane that watches a place for a country's network. */
export interface Watcher { name: string; country: string; seenKm: number }

/**
 * The radar plane of the country's network that watches this place, if any: one in the air within its
 * sensor range, or one based within its own reach (in a war they keep an orbit up). `open` says whether
 * aircraft can take off from a base now.
 */
export function radarPlaneOver(w: World, country: string, p: LatLon, at: number, open: (u: DUnit) => boolean): Watcher | null {
  let best: Watcher | null = null;
  const keep = (x: Watcher) => { if (!best || x.seenKm > best.seenKm) best = x; };
  for (const m of Object.values(w.missions)) {
    const e = EQUIPMENT_BY_ID.get(m.equipment);
    if (e?.kind !== "aircraft" || e.role !== "awacs" || !e.sensorRangeKm || !sameNetwork(country, m.country) || !airborne(m, at)) continue;
    if (distanceM(missionAt(m, at).position, p) > e.sensorRangeKm.value * KM) continue;
    keep({ name: e.name, country: m.country, seenKm: Math.min(e.sensorRangeKm.value, NETWORK_RULES.lowSeenKm.radarPlane) });
  }
  for (const u of Object.values(w.deployment.units)) {
    if (u.count < 1 || u.move || !sameNetwork(country, u.country)) continue;
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    const b = w.deployment.bases[u.base];
    if (e?.kind !== "aircraft" || e.role !== "awacs" || !e.sensorRangeKm || !b || !open(u)) continue;
    if (distanceM(basePosition(b, at), p) > e.combatRadiusKm.value * KM) continue;
    keep({ name: e.name, country: u.country, seenKm: Math.min(e.sensorRangeKm.value, NETWORK_RULES.lowSeenKm.radarPlane) });
  }
  return best;
}

/** The early-warning radar of the country's network that is still working, if any. */
export function warningRadar(w: World, country: string): string | null {
  for (const u of Object.values(w.deployment.units)) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (u.count > 0 && e?.kind === "radar" && sameNetwork(country, u.country)) return e.name;
  }
  return null;
}

/** A new place for a moving target, sent to weapons in flight. */
export interface Redirect { pos: LatLon; km: number; by: string; seenS: number; how: string }

/**
 * Whether a strike on a hidden group is sent the group's new place in flight: the shooter has a data link
 * (a weapon with a two-way link, or an aircraft with Link 16), a sensor of its network saw the group
 * somewhere else after the strike was ordered, early enough, and not too far from the old aim point.
 */
export function redirectFor(m: Mission, c: Contact | undefined, at: number): Redirect | null {
  if (!m.aim || !c || c.kind !== "group" || c.goneS !== null || c.destroyedS !== null || c.level !== "identified") return null;
  const weapon = EQUIPMENT_BY_ID.get(m.aim.weapon);
  const link = m.kind === "missile" ? (weapon?.kind === "missile" ? weapon.inFlightUpdate : undefined) : undefined;
  const how = link ? `over the ${weapon!.name}'s satellite data link` : m.kind === "flight" && aircraftLinked(m.country) ? "to the aircraft over Link 16" : null;
  if (!how || !c.byCountry || !sameNetwork(m.country, c.byCountry)) return null;
  if (c.seenS <= m.orderedS || c.seenS > at - NETWORK_RULES.updateMin * 60) return null;
  const km = distanceM(c, m.aim.pos) / KM;
  if (km < 1 || km > NETWORK_RULES.redirectKm) return null;
  return { pos: { lat: c.lat, lon: c.lon }, km, by: c.by, seenS: c.seenS, how };
}
