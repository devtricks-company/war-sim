/**
 * Armed patrols at sea: aircraft that search the sea and carry anti-ship missiles, such as the P-8A
 * Poseidon with its Harpoons. Jay asked for the P-8A on 25 Dec 2026.
 *
 * - On an armed patrol (task "patrol") the crew works by itself. It flies closer to enemy ships it finds,
 *   until it can tell what they are and its missiles reach them, and fires.
 * - It fires only at warships whose class it knows for certain and that it, or its network, is tracking
 *   right now: never at a mark on the radar. Small, fast boats are left to helicopters and fighters.
 * - It waits for the missiles to arrive before it fires again: a ship that is out of action gets no more.
 * - It keeps off the enemy's coast and bases, and does not fly to where air defence it knows of would
 *   probably shoot it down. Ships that stay close to their own coast are safe from it, unless its missiles
 *   reach them from out at sea.
 *
 * Any aircraft with `seaPatrol` in the catalogue and an anti-ship missile in LOADOUTS gets these rules,
 * on either side. A watch or a plain search flight (task "recon") never fires.
 */
import { EQUIPMENT_BY_ID, loadsFor } from "../data";
import { BOATS_SEEN, BOATS_UNKNOWN } from "./boats";
import { changeDepot, weaponStock } from "./cargo";
import { DEG, dcos, distanceM, dsin } from "./detmath";
import type { LatLon, Side, SideOf } from "./deployment";
import { launch, missionAt, orderRetarget, retargetable, type Mission, type World } from "./missions";
import { RECON_RULES, addNote, airborne, clockText, knownDanger, type Contact } from "./recon";
import { clearOfEnemy, overSea, seaPatrolOf, seenShipsName, SEA_RULES } from "./seapatrol";

export const HUNT_RULES = {
  /** Missiles for each enemy warship, and most at one group at a time. Two hits put a warship out of action. */
  perShip: 2,
  most: 4,
  /** It flies to this share of its missiles' range from the ships, and goes after ships this near to its patrol point, km. */
  closeShare: 0.8,
  chaseKm: 463,
  /** On its way there it stays this far from enemy bases, km, and off enemy land. It looks at this many points around the ships to fire from. */
  keepOffKm: 60,
  points: 16,
  /** How often it decides on a new course, minutes. */
  everyMin: 30,
  /** Highest risk of being shot down it accepts on the way there. */
  maxRisk: 0.3,
  /** Times it tries to stay near them, hours; it stays as long as its patrol was to last if the fuel allows. */
  stayH: [4, 2, 1, 0.5] as readonly number[],
} as const;

const H = 3600;
const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const baseIdOf = (contactId: string) => contactId.replace(/^base:/, "");

/** The anti-ship missile a sea patrol aircraft carries and how many, or null for all others. */
export function antiShipLoad(equipment: string): { weapon: string; per: number; rangeKm: number } | null {
  if (!seaPatrolOf(equipment)) return null;
  for (const l of loadsFor(equipment)) {
    const e = EQUIPMENT_BY_ID.get(l.weapon);
    if (e?.kind === "missile" && e.target === "ship") return { weapon: l.weapon, per: l.perAircraft.value, rangeKm: e.rangeKm.value };
  }
  return null;
}

/** Missiles an armed patrol still has on board: its load, less what it fired, and no more than its base had in store. 0 for all other flights. */
export function antiShipLeft(w: World, m: Mission): number {
  const load = m.kind === "flight" && m.task === "patrol" ? antiShipLoad(m.equipment) : null;
  const u = w.deployment.units[m.unit];
  if (!load || !u) return 0;
  let fired = 0;
  for (const x of Object.values(w.missions)) if (x.firedBy === m.id) fired += x.count;
  return Math.max(0, Math.min(load.per * m.count - fired, weaponStock(w, u, load.weapon)));
}

/** Enemy ships at sea that the side is tracking now, without groups of small boats. */
function shipsTracked(w: World, side: Side, sideOf: SideOf, t: number): Contact[] {
  return Object.values(w.intel[side].contacts).filter((c) => {
    if (c.kind !== "base" || c.goneS !== null || c.destroyedS !== null || t - c.seenS > SEA_RULES.trackMin * 60) return false;
    const b = w.deployment.bases[baseIdOf(c.id)];
    return !!b?.atSea && c.name !== BOATS_SEEN && c.name !== BOATS_UNKNOWN && sideOf(w.deployment.countries[b.country]?.mapId ?? "") === other(side);
  });
}

/** Whether missiles are on their way to a target, or arrived so lately that what they hit is not counted yet (strikeTick runs later in the tick). */
const underFire = (w: World, side: Side, id: string, t: number): boolean =>
  Object.values(w.missions).some((m) => m.side === side && m.kind === "missile" && m.aim?.targetId === id && m.result === null && !m.lost && !m.cancelled && m.arriveS[m.targetIndex]! > t - RECON_RULES.tickS);

const shipsIn = (c: Contact): number =>
  Math.max(1, (c.contents ?? []).filter((x) => EQUIPMENT_BY_ID.get(x.equipment)?.kind === "ship").reduce((n, x) => n + x.count, 0));

/** Armed patrols at one tick: they fire at the warships in reach, and fly after those that are not. */
export function seaHuntTick(w: World, t: number, sideOf: SideOf): World {
  const patrols = Object.values(w.missions).filter((m) => m.kind === "flight" && m.task === "patrol" && antiShipLoad(m.equipment) && airborne(m, t));
  if (!patrols.length) return w;
  let world = w;
  for (const p of patrols) {
    const left = antiShipLeft(world, p);
    if (left < 1 || missionAt(p, t).status === "returning") continue;
    const at = missionAt(p, t).position;
    const load = antiShipLoad(p.equipment)!;
    const near = shipsTracked(world, p.side, sideOf, t)
      .map((c) => ({ c, km: distanceM(at, c) / KM }))
      .sort((a, b) => a.km - b.km || a.c.id.localeCompare(b.c.id));
    const shot = near.find((x) => x.c.level === "identified" && x.km <= load.rangeKm && !underFire(world, p.side, x.c.id, t));
    if (shot) world = fire(world, p, shot.c, shot.km, Math.min(left, HUNT_RULES.most, HUNT_RULES.perShip * shipsIn(shot.c)), load.weapon, t);
    else if (t % (HUNT_RULES.everyMin * 60) === 0 && !near.some((x) => x.km <= load.rangeKm)) world = goAfter(world, p, near.filter((x) => distanceM(p.waypoints[p.targetIndex]!, x.c) <= HUNT_RULES.chaseKm * KM), load.rangeKm, sideOf, t);
  }
  return world;
}

function fire(w: World, p: Mission, c: Contact, km: number, n: number, weapon: string, t: number): World {
  const e = EQUIPMENT_BY_ID.get(weapon);
  const u = w.deployment.units[p.unit];
  if (e?.kind !== "missile" || !u) return w;
  const name = EQUIPMENT_BY_ID.get(p.equipment)!.name;
  const ships = seenShipsName(w.deployment.bases[baseIdOf(c.id)]?.name ?? c.name, c);
  const id = `M${w.nextId}`;
  const arrive = t + Math.max(60, Math.round((km * KM) / (e.speedKmh.value / 3.6)));
  const from = missionAt(p, t).position, to = { lat: c.lat, lon: c.lon };
  const m: Mission = {
    id, kind: "missile", task: "launch", side: p.side, country: p.country, unit: p.unit, count: n, equipment: weapon,
    name: `${e.name} ${id}: ${n} from ${p.id} (${name})`,
    waypoints: [from, to], arriveS: [t, arrive], leaveS: [t, arrive], labels: ["Fired", "Ships"], targetIndex: 1,
    orderedS: t, freeS: t, minFuel: null, fuel: null, busyUnits: 0, refuelAt: [], tanker: null, oneWay: true,
    why: `${name} (${p.id}) on armed patrol was tracking ${ships} and fired ${n} × ${e.name} from ${Math.round(km)} km.`,
    lost: null, op: null, role: "strike",
    aim: { targetId: c.id, name: ships, pos: to, weapon, weapons: n },
    result: null, parent: null, defence: null, firedBy: p.id,
  };
  const world = launch(w, { missions: [m], warnings: [], why: "" });
  return addNote({ ...world, depots: changeDepot(world.depots, u.base, u.country, weapon, -n) }, p.side, t,
    `${name} (${p.id}) fired ${n} × ${e.name} at ${ships} from ${Math.round(km)} km at ${clockText(t)}. They arrive at ${clockText(arrive)}.`);
}

/** Places at sea from which its missiles reach ships there, on a way that keeps off the enemy's coast and bases; the nearest first. */
function firingPoints(w: World, side: Side, from: LatLon, ships: LatLon, km: number, sideOf: SideOf): LatLon[] {
  return Array.from({ length: HUNT_RULES.points }, (_, i) => {
    const a = (i / HUNT_RULES.points) * 2 * Math.PI;
    return { lat: ships.lat + (km * dsin(a)) / 111.2, lon: ships.lon + (km * dcos(a)) / (111.2 * dcos(ships.lat * DEG)) };
  }).filter((p) => overSea(p) && clearOfEnemy(w, side, from, p, sideOf, HUNT_RULES.keepOffKm)).sort((a, b) => distanceM(from, a) - distanceM(from, b));
}

/** Flies closer to the nearest ships it can reach: near enough for its missiles, and off the enemy's coast. */
function goAfter(w: World, p: Mission, ships: readonly { c: Contact; km: number }[], rangeKm: number, sideOf: SideOf, t: number): World {
  const now = { ...w, timeS: t };
  if (!ships.length || !retargetable(now, p.id).ok) return w;
  const s = missionAt(p, t), at = s.position;
  const heading = p.waypoints[p.targetIndex]!;
  // It already flies to a point from which its missiles reach one of them.
  if (s.status === "outbound" && ships.some((x) => distanceM(heading, x.c) <= rangeKm * KM)) return w;
  const e = EQUIPMENT_BY_ID.get(p.equipment);
  if (e?.kind !== "aircraft") return w;
  const speedMs = e.cruiseSpeedKmh.value / 3.6;
  for (const { c, km } of ships) {
    const target = firingPoints(w, p.side, at, c, rangeKm * HUNT_RULES.closeShare, sideOf)[0];
    if (!target) continue;
    const planned = (p.leaveS[p.targetIndex]! - t - distanceM(at, target) / speedMs) / H;
    for (const loiterH of [planned, ...HUNT_RULES.stayH.filter((h) => h < planned)]) {
      if (loiterH < 0.25) continue;
      const r = orderRetarget(now, { mission: p.id, target, loiterH });
      if (!r.ok) continue;
      if (knownDanger(w, p.side, r.value.missions[p.id]!, t).risk > HUNT_RULES.maxRisk) break;
      const what = seenShipsName(w.deployment.bases[baseIdOf(c.id)]?.name ?? c.name, c);
      return addNote({ ...r.value, timeS: w.timeS }, p.side, t,
        `${e.name} (${p.id}) is going after ${c.level === "identified" ? what : "the ships it found"}, ${Math.round(km)} km away${c.level === "identified" ? "" : ", to see what they are"}.`);
    }
  }
  return w;
}
