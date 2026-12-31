/**
 * Aircraft that fly close to space, such as the U-2 Dragon Lady. Jay asked for it on 25 Dec 2026.
 *
 * What the catalogue says about such an aircraft (`highFlight`, `swapSensors`, `listening`, `relay`)
 * does this in the game:
 *
 * - Height. It climbs for an hour to 21 km. Air defence that cannot reach that high cannot fire at it,
 *   and what can reaches a little less far. Its sensors work from 15 km up.
 * - Coffin corner. Up there it is only a few knots between too slow and too fast. It flies one speed and
 *   cannot dodge: a missile that reaches it is more likely to hit.
 * - The pilot. One pilot in a pressure suit: an hour of pure oxygen before take-off, at most 12 hours in
 *   the air, and then days of rest. A unit has a few pilots for each aircraft, and runs out of them.
 * - Sensors. One of them goes along on a flight: radar (through cloud, at night, follows vehicles), a
 *   camera (finds more, sees more through cover, clear air only) or film (sees everything in daylight, but
 *   only half a day after landing). The signals receivers always listen.
 * - Relay. Near it, new places for targets that moved reach the strike aircraft from farther off, over the
 *   link each type has, and countries of its network keep sharing when their command post is cut.
 * - Ground. It needs its own ground team, chase car and fuel, which few bases have; it stands longer
 *   after a flight; and now and then a landing goes wrong and it needs repairs.
 *
 * Its figures come from the catalogue. How much each thing matters is a game value in HIGH_RULES.
 */
import { EQUIPMENT_BY_ID, forceOf, type HighFlight, type SwapSensor, type SwapSensorId } from "../data";
import { distanceM } from "./detmath";
import type { DUnit, LatLon } from "./deployment";
import type { Mission, World } from "./missions";
import { NETWORK_RULES, networkName } from "./network";
import { isCloudy, isDaylight, missionEndS, type Contact, type Target } from "./recon";
import { roll } from "./random";
import { closedFor } from "./repair";
import { seaHeightKm, seaPatrolOf } from "./seapatrol";
import { clockText } from "./prewar";

export const HIGH_RULES = {
  /** Its sensors, receivers and relay work from this height up, km: on the way up after about 20 minutes. */
  worksFromKm: 15,
  /** It cannot dodge: a shot from air defence that reaches it hits this many times as often. */
  noDodge: 1.25,
  /** Chance per look to find a hidden group, as times RECON_RULES.imagingFind; and through cover, and to tell a dummy. */
  find: { radar: 1, camera: 1.5, film: 2.4 } satisfies Record<SwapSensorId, number>,
  cover: { radar: 0.45, camera: 0.65, film: 0.85 } satisfies Record<SwapSensorId, number>,
  dummy: { radar: 0.35, camera: 0.6, film: 1 } satisfies Record<SwapSensorId, number>,
  /** With it near the target, aircraft and missiles are sent a group's new place up to this far from the old one, km (NETWORK_RULES.redirectKm without). */
  relayRedirectKm: 80,
  /** Hours on the ground on top of the usual turnaround: pogos back on, towing, the next pilot suiting up. */
  extraTurnH: 1,
  /** Hours after landing at a base without its ground team until that team, the chase car and the fuel have followed. */
  teamH: 12,
  /** Chance that a landing goes wrong; times these for a pilot who flew long, for cloud over the base, and for a runway with holes; at most `most`. */
  hardLanding: 0.03,
  tiredH: 9,
  tired: 2,
  cloudyBase: 2,
  brokenRunway: 5,
  most: 0.5,
  /** Hours of repair after that. */
  hardLandingH: 24,
  /** Minutes at the start and end of a flight that count as take-off and landing, for the screen. */
  runwayMin: 5,
} as const;

const H = 3600;
const KM = 1000;

const aircraftOf = (id: string) => { const e = EQUIPMENT_BY_ID.get(id); return e?.kind === "aircraft" ? e : undefined; };

/** The catalogue's figures for an aircraft that flies close to space, or undefined for all others. */
export const highFlightOf = (equipment: string): HighFlight | undefined => aircraftOf(equipment)?.highFlight;

// ------------------------------------------------------------------ height

/** How high it is at time t, km: climbing, at its working height, or coming down. Null for aircraft whose height the game does not follow. */
export function heightKm(m: Mission, t: number): number | null {
  const hi = highFlightOf(m.equipment);
  if (m.kind !== "flight") return null;
  if (!hi) return seaHeightKm(m, t);
  const up = (t - m.leaveS[0]!) / 60, down = (m.arriveS[m.arriveS.length - 1]! - t) / 60;
  if (up <= 0 || down <= 0 || t >= missionEndS(m)) return 0;
  const top = hi.heightKm.value, fast = hi.climbFastMin.value, all = hi.climbMin.value;
  const mid = HIGH_RULES.worksFromKm;
  const climbed = up < fast ? (up / fast) * mid : up < all ? mid + ((up - fast) / (all - fast)) * (top - mid) : top;
  return Math.min(climbed, top * Math.min(1, down / hi.descendMin.value));
}

/** The height a type cruises at, km; null when the game does not follow it. */
export const cruiseKm = (equipment: string): number | null => (highFlightOf(equipment) ?? seaPatrolOf(equipment))?.heightKm.value ?? null;

/** Whether it is high enough for its sensors and radios to work (always, for aircraft that do not fly close to space). */
export function highEnough(m: Mission, t: number): boolean {
  return !highFlightOf(m.equipment) || heightKm(m, t)! >= HIGH_RULES.worksFromKm;
}

/** What keeps a flight out of sight of ground radars: it flies low, or it is as small as an attack drone. */
export type Hidden = "low" | "small" | null;

/** How a type hides from ground radars in the hands of a country (countries say `lowFlight` in their file). */
export function hiddenAs(w: Pick<World, "region" | "files">, country: string, equipment: string): Hidden {
  const e = EQUIPMENT_BY_ID.get(equipment);
  if (e?.kind === "drone") return e.small ? "small" : null;
  return e?.kind === "aircraft" && (e.role === "fighter" || e.role === "strike") && forceOf(w, country)?.lowFlight ? "low" : null;
}
export const hiddenBy = (w: Pick<World, "region" | "files">, m: Mission): Hidden => hiddenAs(w, m.country, m.equipment);

/**
 * How far along the ground air defence reaches an aircraft at this height, km: nothing above its ceiling,
 * and less the higher it flies. One that flies low it sees only this side of the horizon, and a small
 * drone no farther off than an attack drone.
 */
export function samReachKm(sam: NonNullable<Target["sam"]>, height: number | null, hidden: Hidden = null): number {
  if (hidden === "low") return Math.min(sam.rangeKm, NETWORK_RULES.lowSeenKm.ground);
  if (hidden === "small") return Math.min(sam.rangeKm, sam.droneKm ?? sam.rangeKm);
  if (height === null || height <= 0) return sam.rangeKm;
  if (height > sam.maxAltKm) return 0;
  return Math.sqrt(Math.max(0, sam.rangeKm ** 2 - height ** 2));
}

/** How much more often a shot hits because the aircraft cannot dodge at its height. */
export const dodgeFactor = (height: number | null): number => (height !== null && height >= HIGH_RULES.worksFromKm ? HIGH_RULES.noDodge : 1);
/** The same for a flight at a height: only aircraft that fly close to space are that close to their stall. */
export const dodgeOf = (m: Mission, height: number | null): number => (highFlightOf(m.equipment) ? dodgeFactor(height) : 1);

// ------------------------------------------------------------------ sensors

/** The sensor chosen for a flight, or the first of its type; undefined for aircraft with fixed sensors. */
export function fittedSensor(equipment: string, id?: SwapSensorId): SwapSensor | undefined {
  const all = aircraftOf(equipment)?.swapSensors;
  return all?.find((x) => x.id === id) ?? all?.[0];
}
export const fittedOn = (m: Mission): SwapSensor | undefined => fittedSensor(m.equipment, m.sensor);

/** Whether a sensor of this kind sees a place at a time: radar always, a camera without cloud, film by day without cloud. */
export function clearFor(w: World, id: SwapSensorId, p: LatLon, t: number): boolean {
  if (id === "radar") return true;
  return !isCloudy(w, p.lat, p.lon, t) && (id === "camera" || isDaylight(t, p.lon, w, p.lat));
}

/** The sensor to fit for a planned flight: the camera when the sky over the point stays clear, else the radar. Film is the player's choice. */
export function bestSensor(w: World, m: Mission): SwapSensorId | undefined {
  const all = aircraftOf(m.equipment)?.swapSensors;
  if (!all) return undefined;
  return (all.find((x) => x.id === "camera" && sensorWarning(w, { ...m, sensor: x.id }) === null) ?? all[0]!).id;
}

/** What to tell about the sensor chosen for a flight: cloud or night over the point for all of the watch or part of it, or nothing. */
export function sensorWarning(w: World, m: Mission): string | null {
  const x = fittedOn(m);
  if (!x || x.id === "radar") return null;
  const p = m.waypoints[m.targetIndex]!;
  const from = m.arriveS[m.targetIndex]!, to = Math.max(from + 1, m.leaveS[m.targetIndex]!);
  let blind = 0, cloudy = 0, n = 0;
  for (let t = from; t < to; t += H / 2) {
    n++;
    if (clearFor(w, x.id, p, t)) continue;
    blind++;
    if (isCloudy(w, p.lat, p.lon, t)) cloudy++;
  }
  if (!blind) return null;
  const why = cloudy === blind ? "cloud" : cloudy === 0 ? "night" : "cloud and night";
  return blind === n
    ? `${x.name}: ${why} over the point the whole time. It will see nothing there; take the radar.`
    : `${x.name}: ${why} over the point for ${Math.round((blind / n) * 100)}% of the time there. It sees nothing then.`;
}

/** One thing on a flight's film, as it was when it was photographed. */
export interface FilmFrame {
  s: number;
  tg: Target;
  contents: Contact["contents"];
  damage: Contact["damage"] | null;
}

/** When a flight's film is developed: hours after landing; null when it carries none, or when it was lost. */
export function filmReadyS(m: Mission): number | null {
  const x = fittedOn(m);
  if (x?.id !== "film" || m.lost || m.arriveS[m.arriveS.length - 1]! <= m.leaveS[0]!) return null;
  return m.arriveS[m.arriveS.length - 1]! + (x.developH?.value ?? 0) * H;
}

// ------------------------------------------------------------------ the pilot

/** Hours in the air of a flight's timetable. */
const flownH = (m: Mission) => (m.arriveS[m.arriveS.length - 1]! - m.leaveS[0]!) / H;

/** Hours a pilot rests after a high flight of this length. */
export function pilotRestH(hi: HighFlight, hours: number): number {
  return (hi.recovery.find((x) => hours >= x.flownH) ?? hi.recovery.at(-1)!).restH.value;
}

export interface Pilots { all: number; ready: number; nextS: number | null }

/** The pilots of a unit: how many there are, how many can fly now, and when the next one has rested. Null for units without such rules. */
export function pilotsOf(w: World, unitId: string, t = w.timeS): Pilots | null {
  const u = w.deployment.units[unitId];
  const hi = u ? highFlightOf(u.equipment) : undefined;
  if (!u || !hi) return null;
  const all = Math.round(u.count * hi.pilotsPerAircraft.value);
  let away = 0;
  let nextS: number | null = null;
  for (const m of Object.values(w.missions)) {
    // Never took off, or did not come back (then the unit has one aircraft and its pilots less).
    if (m.unit !== unitId || m.kind !== "flight" || m.lost || flownH(m) <= 0) continue;
    const back = m.arriveS[m.arriveS.length - 1]! + pilotRestH(hi, flownH(m)) * H;
    if (t >= back || t < m.orderedS) continue;
    away += m.count;
    nextS = Math.min(nextS ?? Infinity, back);
  }
  return { all, ready: Math.max(0, all - away), nextS };
}

/** Why no pilot can take these aircraft up, or null. */
export function pilotProblem(w: World, u: DUnit, count: number): string | null {
  const p = pilotsOf(w, u.id);
  if (!p || count <= p.ready) return null;
  const name = EQUIPMENT_BY_ID.get(u.equipment)?.name ?? u.name;
  return `${p.ready ? `Only ${p.ready}` : "None"} of the ${p.all} ${name} pilots ${p.ready === 1 ? "is" : "are"} rested. After a long flight in the pressure suit a pilot rests up to three days.${p.nextS === null ? "" : ` The next one can fly at ${clockText(p.nextS, w)}.`}`;
}

/** Why a flight is too long for its one pilot, or null. */
export function tooLongForPilot(equipment: string, seconds: number): string | null {
  const hi = highFlightOf(equipment);
  if (!hi || seconds <= hi.maxFlightH.value * H + 1) return null;
  return `${EQUIPMENT_BY_ID.get(equipment)!.name} has one pilot, who flies at most ${hi.maxFlightH.value} h; this needs ${(seconds / H).toFixed(1)} h. Choose a closer point or a shorter watch.`;
}

// ------------------------------------------------------------------ on the ground

/** When the ground team, chase car and fuel are at the unit's base: 0 when they are there, or when it needs none. */
export function teamReadyS(w: World, u: DUnit): number {
  const hi = highFlightOf(u.equipment);
  return !hi || hi.groundTeamAt.includes(u.base) ? 0 : w.groundTeams?.[u.base] ?? 0;
}

/** Sends the ground team after a unit that moves to a base without one: the world with the time it is ready there, and what to say. */
export function teamFollows(w: World, equipment: string, toBase: string, arriveS: number): { world: World; note: string } {
  const hi = highFlightOf(equipment);
  if (!hi || hi.groundTeamAt.includes(toBase) || w.groundTeams?.[toBase] !== undefined) return { world: w, note: "" };
  const at = Math.round(arriveS + HIGH_RULES.teamH * H);
  return {
    world: { ...w, groundTeams: { ...w.groundTeams, [toBase]: at } },
    note: ` This base has no ground team for it. The crew, the chase car and its special fuel follow by air: it can fly from there from ${clockText(at, w)}.`,
  };
}

export interface Landing { hard: boolean; chance: number; why: string }

/** How a landing went: the chance that it was a hard one, what raised it, and the roll. Null for ordinary aircraft. */
export function landingOf(w: World, m: Mission): Landing | null {
  if (!highFlightOf(m.equipment) || m.kind !== "flight") return null;
  const down = m.arriveS[m.arriveS.length - 1]!;
  const home = m.waypoints[m.waypoints.length - 1]!;
  const base = w.deployment.units[m.unit]?.base;
  const why: string[] = [];
  let p: number = HIGH_RULES.hardLanding;
  const more = (x: number, text: string) => { p *= x; why.push(`× ${x} ${text}`); };
  if (flownH(m) >= HIGH_RULES.tiredH) more(HIGH_RULES.tired, `after ${flownH(m).toFixed(1)} h in the air`);
  if (isCloudy(w, home.lat, home.lon, down)) more(HIGH_RULES.cloudyBase, "in bad weather");
  if (base && closedFor(w, base, "aircraft", down) !== null) more(HIGH_RULES.brokenRunway, "on a damaged runway");
  const chance = Math.min(HIGH_RULES.most, p);
  const hard = roll(w.seed, "landing", m.id) < chance;
  return { hard, chance, why: `Chance of a hard landing ${Math.round(HIGH_RULES.hardLanding * 100)}%${why.length ? ` ${why.join(" ")} = ${Math.round(chance * 100)}%` : ""}.` };
}

// ------------------------------------------------------------------ relay

export interface Relay {
  mission: Mission;
  name: string;
  /** The link it uses to reach this type of aircraft. */
  linkTo: (equipment: string) => string;
}

/** The relay aircraft of a country's network that has this place in sight at time t, if any: the nearest. */
export function relayOver(w: World, country: string, p: LatLon, t: number, at: (m: Mission, t: number) => LatLon): Relay | null {
  const net = networkName(w, country);
  if (!net) return null;
  let best: Relay | null = null;
  let bestD = Infinity;
  for (const m of Object.values(w.missions)) {
    const e = m.kind === "flight" ? aircraftOf(m.equipment) : undefined;
    if (!e?.relay || t < m.leaveS[0]! || t >= missionEndS(m) || networkName(w, m.country) !== net || !highEnough(m, t)) continue;
    const d = distanceM(at(m, t), p);
    if (d > e.relay.rangeKm.value * KM || d >= bestD) continue;
    const { links } = e.relay;
    bestD = d;
    best = { mission: m, name: e.name, linkTo: (id) => (links.find((l) => l.to?.includes(id)) ?? links.find((l) => !l.to) ?? links[0]!).name };
  }
  return best;
}

// ------------------------------------------------------------------ for the screen

export type HighPhaseId = "waiting" | "oxygen" | "takeoff" | "climb" | "high" | "descent" | "landing" | "ground";
export interface HighPhase { id: HighPhaseId; text: string }

/** What such an aircraft is doing now, step by step from the pilot's oxygen to the wing-tip skids. Null for ordinary aircraft, and when lost. */
export function highPhase(m: Mission, t: number): HighPhase | null {
  const hi = highFlightOf(m.equipment);
  if (!hi || m.kind !== "flight" || (m.lost && t >= m.lost.s)) return null;
  const off = m.leaveS[0]!, down = m.arriveS[m.arriveS.length - 1]!;
  const min = HIGH_RULES.runwayMin * 60;
  if (down <= off) return { id: "ground", text: "On the ground." };
  if (t < off - hi.oxygenMin.value * 60) return { id: "waiting", text: "Being fuelled and fitted with its sensors." };
  if (t < off) return { id: "oxygen", text: "The pilot is in the pressure suit, breathing pure oxygen before take-off." };
  if (t < off + min) return { id: "takeoff", text: "Taking off: the pogos, the small wheels under its wings, drop away." };
  if (t >= down) return t < down + 1800
    ? { id: "ground", text: "Stopped, one wing tip on its skid. The crew puts the pogos back so that it can roll." }
    : { id: "ground", text: "On the ground." };
  if (t >= down - min) return { id: "landing", text: "Landing: the chase car races behind it and calls out the height, and the pilot stalls it onto its wheels." };
  const h = heightKm(m, t)!;
  if (h >= hi.heightKm.value - 1e-6) {
    const [lo, up] = hi.speedMarginKn.range ?? [hi.speedMarginKn.value, hi.speedMarginKn.value];
    return { id: "high", text: `At ${hi.heightKm.value.toFixed(1)} km on autopilot, with ${lo === up ? lo : `${lo} to ${up}`} knots between too slow and too fast.` };
  }
  const climbing = (t - off) / 60 < hi.climbMin.value && down - t > hi.descendMin.value * 60;
  return climbing
    ? { id: "climb", text: `Climbing, now at ${h.toFixed(1)} km.${h < HIGH_RULES.worksFromKm ? ` Its sensors work from ${HIGH_RULES.worksFromKm} km.` : ""}` }
    : { id: "descent", text: `Coming down, now at ${h.toFixed(1)} km.` };
}
