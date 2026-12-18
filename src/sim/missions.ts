/**
 * Missions and the game clock. Step 5.
 *
 * A mission is a timetable: a route of waypoints with the time it reaches and leaves each one.
 * Where it is, how much fuel it has and what it is doing are worked out from the clock, so the
 * game can jump an hour in one step and still be exact and deterministic. Combat (steps 7 and 8)
 * will cut timetables short when something is shot down.
 *
 * Speeds, ranges and fuel come from the equipment catalogue. Preparation times, the fuel reserve
 * and how many fighters one tanker serves are game rules in MISSION_RULES.
 */
import { EQUIPMENT_BY_ID, type CheckedForces, type Equipment } from "../data";
import { distanceM, intermediate } from "./detmath";
import {
  advance, initialDeployment, orderGroupMove as deployGroupMove, orderMove as deployMove,
  type Deployment, type DUnit, type LatLon, type Outcome, type Side, type SideOf,
} from "./deployment";
import { ENGINE_VERSION } from "./engine";
import { EMPTY_INTEL, RECON_RULES, intelTick, missionEndS, type SideIntel } from "./recon";
import { strikeTick } from "./strike";
import type { DefenceUse } from "./defence";
import { opponentTick } from "./opponent";

export const MISSION_RULES = {
  /** Hours on the ground to arm, fuel and brief before take-off. */
  aircraftPrepH: 1,
  dronePrepH: 0.5,
  /** Hours after landing before the aircraft can fly again. */
  turnaroundH: 2,
  /** Hours a launcher needs to reload after firing. */
  launcherReloadH: 1,
  /** Minutes before the first receiver that the tanker is on station, and after the last one leaves. */
  tankerMarginMin: 15,
  /** One tanker aircraft serves this many receivers. */
  receiversPerTanker: 4,
  /** Share of fuel kept in reserve: a plan that lands with less is refused. */
  fuelReserve: 0.1,
  /** Fuel for a round trip without tankers: this many times the combat radius. */
  fuelRadiusFactor: 2,
  /** Fuel used per hour over a patrol point, as hours flown at cruise speed (it flies slowly, saving fuel). */
  loiterBurn: 0.5,
  /** Longest patrol or watch over a point, hours. */
  maxLoiterH: 12,
} as const;

const H = 3600;

export type Task = "strike" | "patrol" | "recon";
export type MissionKind = "flight" | "tanker" | "missile";

export interface Mission {
  id: string;
  kind: MissionKind;
  task: Task | "refuel" | "launch";
  side: Side;
  country: string;
  /** Unit that flies or fires it. */
  unit: string;
  /** Aircraft, drones or missiles in this mission. */
  count: number;
  /** What is flying: aircraft or drone type, or the missile fired. */
  equipment: string;
  name: string;
  waypoints: LatLon[];
  /** Time it reaches each waypoint (the first is take-off or launch). */
  arriveS: number[];
  /** Time it leaves each waypoint; later than arriveS where it holds (patrol, orbit). */
  leaveS: number[];
  /** What each waypoint is, for the operations list. */
  labels: string[];
  /** Index of the target or patrol point, the one that matters. */
  targetIndex: number;
  /** When the mission was ordered. Aircraft are busy from here. */
  orderedS: number;
  /** When the unit can be used again: after landing and turnaround, or after reloading. */
  freeS: number;
  /** Lowest fuel on the way, as a share of a full load (null for missiles). */
  minFuel: number | null;
  /** Fuel on arriving at and leaving each waypoint, as shares of a full load: [arrive0, leave0, arrive1, ...]. */
  fuel: number[] | null;
  /** Aircraft away, or launchers reloading, until freeS. */
  busyUnits: number;
  /** Refuelling points (waypoint indices) and the tanker mission serving them. */
  refuelAt: number[];
  tanker: string | null;
  oneWay: boolean;
  /** How the plan was worked out, in words. */
  why: string;
  /** Shot down: when, where, and why (step 6: reconnaissance flights over enemy air defence). */
  lost: { s: number; pos: LatLon; why: string } | null;
  /** Operation (strike package) this mission belongs to, and its job in it (step 7). */
  op: string | null;
  role: StrikeRole | null;
  /** What it strikes: the target as the side believed it, where it aimed, and the weapons. */
  aim: Aim | null;
  /** What happened at the target, once it got there. */
  result: string | null;
  /** For a weapon released by an aircraft: the aircraft's mission (its stock was counted there). */
  parent: string | null;
  /** How the defending air defence fired at it, step by step ("Why?"), once it arrived (step 8). */
  defence: string[] | null;
  /** Aircraft of the flight shot down on the way, one entry each (step 8). */
  downed?: { s: number; why: string }[];
}

export type StrikeRole = "strike" | "escort" | "sead" | "standoff";

export interface Aim {
  /** Contact id of the target ("base:..." or "grp:..."), or "point". */
  targetId: string;
  name: string;
  pos: LatLon;
  weapon: string;
  /** Weapons carried or fired. */
  weapons: number;
  /** Stand-off weapons released short of the target fly on as their own mission, which delivers them. */
  released?: boolean;
}

export interface World {
  readonly engineVersion: string;
  readonly seed: number;
  readonly timeS: number;
  readonly deployment: Deployment;
  readonly missions: Readonly<Record<string, Mission>>;
  /** Missiles, drones and interceptors left, by country (ISO3) and equipment id. */
  readonly stocks: Readonly<Record<string, Readonly<Record<string, number>>>>;
  readonly nextId: number;
  /** What each side has found out about the other (step 6). */
  readonly intel: Readonly<Record<Side, SideIntel>>;
  /** Launchers and batteries destroyed, by hidden group id (step 7). */
  readonly losses: Readonly<Record<string, number>>;
  /** Share of each base's aim points hit, 0 to 1, by base id (step 7). */
  readonly damage: Readonly<Record<string, number>>;
  /** Air defence rounds used since each system's last reload (step 8). */
  readonly defence: Readonly<Record<string, DefenceUse>>;
  /** Sides the computer plays, and its waves so far (step 8). */
  readonly ai: readonly Side[];
  readonly waves: Readonly<Record<Side, { n: number; lastS: number | null }>>;
}

export function createGame(seed: number, countries: readonly CheckedForces[]): World {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError(`bad seed ${seed}`);
  const stocks: Record<string, Record<string, number>> = {};
  for (const c of countries) {
    stocks[c.id] = {};
    for (const s of c.stocks) stocks[c.id]![s.equipment] = Math.round(s.count.value);
  }
  return { engineVersion: ENGINE_VERSION, seed, timeS: 0, deployment: initialDeployment(countries), missions: {}, stocks, nextId: 1, intel: { A: EMPTY_INTEL, B: EMPTY_INTEL }, losses: {}, damage: {}, defence: {}, ai: [], waves: { A: { n: 0, lastS: null }, B: { n: 0, lastS: null } } };
}

const NO_SIDES: SideOf = () => undefined;

/**
 * Moves the clock forward. Units arrive, missions fly on, aircraft land and become free again.
 * With the coalitions (sideOf), sensors look and air defence fires at every reconnaissance tick
 * on the way, so stepping an hour at once gives exactly the same result as 3,600 one-second steps.
 */
export function step(w: World, seconds: number, sideOf: SideOf = NO_SIDES): World {
  if (!(seconds >= 0)) throw new RangeError("seconds must be zero or more");
  const end = w.timeS + seconds;
  const tick = RECON_RULES.tickS;
  let world = w;
  for (let t = Math.floor(w.timeS / tick) * tick + tick; t <= end; t += tick) {
    world = { ...world, timeS: t, deployment: advance(world.deployment, t - world.deployment.timeS) };
    world = intelTick(world, t, sideOf);
    world = strikeTick(world, t, sideOf);
    world = opponentTick(world, t, sideOf);
  }
  return { ...world, timeS: end, deployment: advance(world.deployment, end - world.deployment.timeS) };
}

// ------------------------------------------------------------------ where things are

export type MissionStatus = "preparing" | "outbound" | "holding" | "returning" | "landed" | "flying" | "arrived" | "lost";

export interface MissionState {
  status: MissionStatus;
  position: LatLon;
  /** Waypoint it is heading to (or holding at). */
  next: number;
  /** Share of a full fuel load left, or null for missiles. */
  fuel: number | null;
  /** Seconds until the next waypoint. */
  etaS: number;
}

/** Where a mission is and what it is doing at a time. Pure: the same inputs always give the same answer. */
export function missionAt(m: Mission, t: number): MissionState {
  const n = m.waypoints.length;
  const last = n - 1;
  if (m.lost && t >= m.lost.s) return { status: "lost", position: m.lost.pos, next: last, fuel: null, etaS: 0 };
  if (t < m.leaveS[0]!) return { status: "preparing", position: m.waypoints[0]!, next: 1, fuel: m.fuel ? 1 : null, etaS: m.leaveS[0]! - t };
  if (t >= m.arriveS[last]!) {
    return { status: m.oneWay ? "arrived" : "landed", position: m.waypoints[last]!, next: last, fuel: m.fuel ? m.fuel[last * 2]! : null, etaS: 0 };
  }
  for (let i = 0; i < last; i++) {
    if (t >= m.arriveS[i]! && t < m.leaveS[i]!) {
      const f = (t - m.arriveS[i]!) / (m.leaveS[i]! - m.arriveS[i]!);
      const fuel = m.fuel ? m.fuel[i * 2]! + (m.fuel[i * 2 + 1]! - m.fuel[i * 2]!) * f : null;
      return { status: "holding", position: m.waypoints[i]!, next: i, fuel, etaS: m.leaveS[i]! - t };
    }
    if (t >= m.leaveS[i]! && t < m.arriveS[i + 1]!) {
      const f = (t - m.leaveS[i]!) / (m.arriveS[i + 1]! - m.leaveS[i]!);
      const status: MissionStatus = m.kind === "missile" ? "flying" : i + 1 <= m.targetIndex ? "outbound" : "returning";
      const fuel = m.fuel ? m.fuel[i * 2 + 1]! + (m.fuel[(i + 1) * 2]! - m.fuel[i * 2 + 1]!) * f : null;
      return { status, position: intermediate(m.waypoints[i]!, m.waypoints[i + 1]!, f), next: i + 1, fuel, etaS: m.arriveS[i + 1]! - t };
    }
  }
  return { status: "landed", position: m.waypoints[last]!, next: last, fuel: null, etaS: 0 };
}

/** Aircraft, launchers or ships of a unit that are away or busy at a time. */
export function busyCount(w: World, unitId: string, t = w.timeS): number {
  let n = 0;
  for (const m of Object.values(w.missions)) {
    if (m.unit !== unitId || t >= m.freeS || t < m.orderedS) continue;
    n += m.busyUnits;
  }
  return n;
}

export function activeMissions(w: World): Mission[] {
  return Object.values(w.missions).filter((m) => w.timeS < missionEndS(m));
}

// ------------------------------------------------------------------ planning

export interface FlightOrder {
  unit: string;
  count: number;
  task: Task;
  target: LatLon;
  /** Hours over the target for patrol and recon. */
  loiterH?: number;
  /** Time on target: arrive exactly then, not earlier (strike packages). */
  tot?: number;
}

export interface Plan {
  missions: Mission[];
  warnings: string[];
  why: string;
}

const km = (m: number) => Math.round(m / 1000).toLocaleString("en-GB");
const hm = (s: number) => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `${m} min`; };

function unitBase(w: World, u: DUnit) {
  return w.deployment.bases[u.base];
}

function checkUnit(w: World, unitId: string, count: number, sideOf: SideOf): Outcome<{ u: DUnit; side: Side }> {
  const u = w.deployment.units[unitId];
  if (!u) return { ok: false, reason: "Unknown unit." };
  const side = sideOf(u.mapId);
  if (!side) return { ok: false, reason: `${w.deployment.countries[u.country]?.name ?? u.country} is not in the war.` };
  if (u.move) return { ok: false, reason: `${u.name} is moving to another base. Wait until it arrives.` };
  const b = unitBase(w, u);
  if (!b) return { ok: false, reason: "The unit has no base." };
  if (b.move) return { ok: false, reason: `${b.name} is sailing. Aircraft cannot launch until it arrives.` };
  if (!Number.isInteger(count) || count < 1) return { ok: false, reason: "Choose at least one." };
  const free = u.count - busyCount(w, unitId);
  if (count > free) return { ok: false, reason: `${u.name} has ${free} of ${u.count} ready now; the rest are away or being prepared.` };
  return { ok: true, value: { u, side }, why: "" };
}

/** Plans a flight from the unit's base to a point and back, adding a tanker when the fuel needs it. */
export function planFlight(w: World, o: FlightOrder, sideOf: SideOf): Outcome<Plan> {
  const c = checkUnit(w, o.unit, o.count, sideOf);
  if (!c.ok) return c;
  const { u, side } = c.value;
  const e = EQUIPMENT_BY_ID.get(u.equipment)!;
  if (e.kind !== "aircraft" && !(e.kind === "drone" && e.role !== "one-way-attack")) {
    return { ok: false, reason: `${u.name} does not fly missions. Use a missile launch instead.` };
  }
  const base = unitBase(w, u)!;
  const home = { lat: base.lat, lon: base.lon };
  const D = distanceM(home, o.target);
  const speed = e.cruiseSpeedKmh.value / 3.6; // m/s
  const loiterS = o.task === "strike" ? 0 : Math.min(MISSION_RULES.maxLoiterH, Math.max(0.25, o.loiterH ?? 2)) * H;
  const loiterM = loiterS * speed * MISSION_RULES.loiterBurn;
  const isDrone = e.kind === "drone";
  const F = isDrone ? e.rangeKm.value * 1000 : e.kind === "aircraft" ? MISSION_RULES.fuelRadiusFactor * e.combatRadiusKm.value * 1000 : 0;
  const usable = F * (1 - MISSION_RULES.fuelReserve);
  const warnings: string[] = [];
  if (isDrone && e.enduranceH && (2 * D) / speed + loiterS > e.enduranceH.value * H) {
    return { ok: false, reason: `${e.name} can stay up about ${Math.round(e.enduranceH.value)} h; this needs ${hm((2 * D) / speed + loiterS)}. Choose a closer point or a shorter watch.` };
  }
  const prepS = (isDrone ? MISSION_RULES.dronePrepH : MISSION_RULES.aircraftPrepH) * H;

  // Without a tanker?
  if (2 * D + loiterM <= usable) {
    const take = Math.max(w.timeS + prepS, o.tot !== undefined ? o.tot - D / speed : -Infinity);
    const wp = [home, o.target, home];
    const arrive = [take, take + D / speed, take + D / speed + loiterS + D / speed];
    const leave = [take, take + D / speed + loiterS, arrive[2]!];
    const fuel = [1, 1, 1 - D / F, 1 - (D + loiterM) / F, 1 - (2 * D + loiterM) / F, 1 - (2 * D + loiterM) / F];
    const m = makeMission(w, {
      kind: "flight", task: o.task, side, u, count: o.count, equipment: u.equipment, wp, arrive, leave,
      labels: [base.name, o.task === "strike" ? "Target" : o.task === "patrol" ? "Patrol point" : "Watch point", base.name],
      targetIndex: 1, minFuel: fuel[5]!, fuel, refuelAt: [], tanker: null, oneWay: false,
      why: `${km(2 * D)} km there and back at ${Math.round(speed * 3.6)} km/h${loiterS ? ` plus ${hm(loiterS)} over the point` : ""}. Fuel left on landing: ${Math.round(fuel[5]! * 100)}%.`,
    });
    return { ok: true, value: { missions: [m], warnings, why: m.why }, why: m.why };
  }

  // Needs a tanker: refuel on the way out and on the way back at the same point.
  if (isDrone || (e.kind === "aircraft" && !e.airRefuel)) {
    return { ok: false, reason: `Too far: ${e.name} can fly about ${km(usable / 2)} km out and back, the point is ${km(D)} km away, and it cannot refuel in the air.` };
  }
  if (loiterM >= usable) return { ok: false, reason: `A ${hm(loiterS)} watch uses more fuel than ${e.name} carries. Choose a shorter time.` };
  const a = D - (usable - loiterM) / 2; // distance from base to the refuelling point
  if (a > usable) {
    return { ok: false, reason: `Too far even with a tanker: the point is ${km(D)} km away; ${e.name} reaches about ${km(usable + (usable - loiterM) / 2)} km with one refuelling each way.` };
  }
  const ar = intermediate(home, o.target, a / D);
  const need = Math.ceil(o.count / MISSION_RULES.receiversPerTanker);
  const tk = findTanker(w, side, ar, need, sideOf);
  if (!tk) return { ok: false, reason: `Too far without a tanker (${km(D)} km), and no tanker of your side with ${need} free aircraft can reach the refuelling point.` };

  const tkE = EQUIPMENT_BY_ID.get(tk.u.equipment)!;
  const tkSpeed = (tkE.kind === "aircraft" ? tkE.cruiseSpeedKmh.value : 800) / 3.6;
  const tkBase = unitBase(w, tk.u)!;
  const tkHome = { lat: tkBase.lat, lon: tkBase.lon };
  const tkD = distanceM(tkHome, ar);
  const margin = MISSION_RULES.tankerMarginMin * 60;
  // Receiver timetable relative to its take-off at time T: reaches the point at T + a/speed.
  const tkPrep = MISSION_RULES.aircraftPrepH * H;
  const earliestTanker = w.timeS + tkPrep + tkD / tkSpeed + margin; // tanker on station by then
  const T = Math.max(w.timeS + prepS, earliestTanker - a / speed, o.tot !== undefined ? o.tot - D / speed : -Infinity);
  const tOut = T + a / speed;
  const tTarget = tOut + (D - a) / speed;
  const tBack = tTarget + loiterS + (D - a) / speed;
  const tHome = tBack + a / speed;
  const wp = [home, ar, o.target, ar, home];
  const arrive = [T, tOut, tTarget, tBack, tHome];
  const leave = [T, tOut, tTarget + loiterS, tBack, tHome];
  const fA = 1 - a / F, fT = 1 - (D - a) / F, fL = 1 - (D - a + loiterM) / F, fB = 1 - (2 * (D - a) + loiterM) / F;
  // Pairs: [arrive, leave] fuel at each waypoint (leave is after refuelling).
  const fuel = [1, 1, fA, 1, fT, fL, fB, 1, fA, fA];
  const tkId = `M${w.nextId + 1}`;
  const m = makeMission(w, {
    kind: "flight", task: o.task, side, u, count: o.count, equipment: u.equipment, wp, arrive, leave,
    labels: [base.name, "Tanker", o.task === "strike" ? "Target" : o.task === "patrol" ? "Patrol point" : "Watch point", "Tanker", base.name],
    targetIndex: 2, minFuel: Math.min(fA, fB), fuel, refuelAt: [1, 3], tanker: tkId, oneWay: false,
    why: `${km(2 * D)} km there and back at ${Math.round(speed * 3.6)} km/h${loiterS ? ` plus ${hm(loiterS)} over the point` : ""}, refuelling ${km(a)} km out, both ways, from ${need} ${tkE.name} from ${tkBase.name}.`,
  });
  if (o.tot === undefined && T > w.timeS + prepS + 60) warnings.push(`Take-off waits ${hm(T - (w.timeS + prepS))} for the tanker to get there.`);
  const tLeave = tBack + margin;
  const tankerM = makeMission({ ...w, nextId: w.nextId + 1 }, {
    kind: "tanker", task: "refuel", side, u: tk.u, count: need, equipment: tk.u.equipment,
    wp: [tkHome, ar, tkHome],
    arrive: [tOut - margin - tkD / tkSpeed, tOut - margin, tLeave + tkD / tkSpeed],
    leave: [tOut - margin - tkD / tkSpeed, tLeave, tLeave + tkD / tkSpeed],
    labels: [tkBase.name, "Refuelling point", tkBase.name], targetIndex: 1, minFuel: null, fuel: null,
    refuelAt: [], tanker: null, oneWay: false,
    why: `Orbits ${hm(tLeave - tOut + margin)} at the refuelling point for ${m.name}.`,
  });
  return { ok: true, value: { missions: [m, tankerM], warnings, why: m.why }, why: m.why };
}

function findTanker(w: World, side: Side, at: LatLon, need: number, sideOf: SideOf): { u: DUnit; d: number } | null {
  let best: { u: DUnit; d: number } | null = null;
  for (const u of Object.values(w.deployment.units)) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (e?.kind !== "aircraft" || e.role !== "tanker" || u.move) continue;
    if (sideOf(u.mapId) !== side) continue;
    if (u.count - busyCount(w, u.id) < need) continue;
    const b = w.deployment.bases[u.base];
    if (!b || b.move) continue;
    const d = distanceM(b, at);
    if (d > e.combatRadiusKm.value * 1000) continue;
    if (!best || d < best.d || (d === best.d && u.id < best.u.id)) best = { u, d };
  }
  return best;
}

export interface LaunchOrder {
  unit: string;
  /** Missile or one-way drone from the country's stock. */
  weapon: string;
  count: number;
  target: LatLon;
  /** Time on target: launch so the missiles arrive then. */
  tot?: number;
}

/** Weapons a unit can fire from its country's stock. */
export function weaponsFor(w: World, unitId: string): Equipment[] {
  const u = w.deployment.units[unitId];
  if (!u) return [];
  const own = EQUIPMENT_BY_ID.get(u.equipment);
  const stock = w.stocks[u.country] ?? {};
  const out: Equipment[] = [];
  for (const id of Object.keys(stock).sort()) {
    const e = EQUIPMENT_BY_ID.get(id);
    if (!e || (stock[id] ?? 0) <= 0) continue;
    if (own?.kind === "ship" && e.kind === "missile" && e.launch === "ship") out.push(e);
    else if (u.cls === "launcher" && own?.kind === "missile" && e.kind === "missile" && e.launch === "ground" && e.threat === own.threat) out.push(e);
    else if (u.cls === "launcher" && own?.kind === "drone" && e.kind === "drone" && e.role === "one-way-attack") out.push(e);
    else if (u.cls === "launcher" && own?.id === e.id) out.push(e);
  }
  return out;
}

/** Fires missiles or one-way drones from a launcher unit or ship at a point. */
export function planLaunch(w: World, o: LaunchOrder, sideOf: SideOf): Outcome<Plan> {
  const c = checkUnit(w, o.unit, 1, sideOf);
  if (!c.ok) return c;
  const { u, side } = c.value;
  const weapon = EQUIPMENT_BY_ID.get(o.weapon);
  if (!weapon || !weaponsFor(w, o.unit).some((e) => e.id === o.weapon)) {
    return { ok: false, reason: `${u.name} cannot fire ${weapon?.name ?? o.weapon}, or none are left.` };
  }
  if (weapon.kind !== "missile" && weapon.kind !== "drone") return { ok: false, reason: "Not a missile." };
  const left = w.stocks[u.country]?.[o.weapon] ?? 0;
  if (o.count > left) return { ok: false, reason: `Only ${left} ${weapon.name} left.` };
  const own = EQUIPMENT_BY_ID.get(u.equipment)!;
  const perLauncher = own.kind === "ship" ? Math.max(1, Math.round(own.missileCells.value)) : 1;
  const free = (u.count - busyCount(w, u.id)) * perLauncher;
  if (o.count > free) {
    return { ok: false, reason: `${u.name} can fire ${free} now (${perLauncher === 1 ? "one per launcher" : `${perLauncher} cells per ship`}); the rest are reloading.` };
  }
  const base = unitBase(w, u)!;
  const from = { lat: base.lat, lon: base.lon };
  const D = distanceM(from, o.target);
  const range = weapon.rangeKm.value * 1000;
  if (D > range) return { ok: false, reason: `Out of range: ${weapon.name} reaches about ${km(range)} km; the point is ${km(D)} km away.` };
  const speed = (weapon.kind === "missile" ? weapon.speedKmh.value : weapon.cruiseSpeedKmh.value) / 3.6;
  const flight = D / speed;
  const t0 = Math.max(w.timeS, o.tot !== undefined ? o.tot - flight : -Infinity);
  const launchers = Math.ceil(o.count / perLauncher);
  const m = makeMission(w, {
    kind: "missile", task: "launch", side, u, count: o.count, equipment: o.weapon,
    wp: [from, o.target], arrive: [t0, t0 + flight], leave: [t0, t0 + flight],
    labels: [base.name, "Target"], targetIndex: 1, minFuel: null, fuel: null, refuelAt: [], tanker: null, oneWay: true,
    why: `${o.count} ${weapon.name}, ${km(D)} km at about ${Math.round(speed * 3.6).toLocaleString("en-GB")} km/h: ${hm(flight)} in the air.`,
  });
  // The launchers (not the missiles) are what is busy while reloading.
  m.freeS = Math.round(t0 + MISSION_RULES.launcherReloadH * H);
  m.busyUnits = launchers;
  return { ok: true, value: { missions: [m], warnings: [], why: m.why }, why: m.why };
}

interface MakeArgs {
  kind: MissionKind; task: Mission["task"]; side: Side; u: DUnit; count: number; equipment: string;
  wp: LatLon[]; arrive: number[]; leave: number[]; labels: string[]; targetIndex: number;
  minFuel: number | null; fuel: number[] | null; refuelAt: number[]; tanker: string | null; oneWay: boolean; why: string;
}

function makeMission(w: World, a: MakeArgs): Mission {
  const id = `M${w.nextId}`;
  const e = EQUIPMENT_BY_ID.get(a.equipment);
  const last = a.arrive.length - 1;
  const what = `${a.count} × ${e?.name}`;
  const verb = a.task === "strike" ? "Strike" : a.task === "patrol" ? "Patrol" : a.task === "recon" ? "Recon" : a.task === "refuel" ? "Tanker" : "Launch";
  return {
    id, kind: a.kind, task: a.task, side: a.side, country: a.u.country, unit: a.u.id, count: a.count, equipment: a.equipment,
    name: `${verb} ${id}: ${what}`,
    waypoints: a.wp, arriveS: a.arrive.map(Math.round), leaveS: a.leave.map(Math.round), labels: a.labels, targetIndex: a.targetIndex,
    orderedS: w.timeS,
    freeS: Math.round(a.arrive[last]! + (a.oneWay ? 0 : MISSION_RULES.turnaroundH * H)),
    minFuel: a.minFuel, fuel: a.fuel, busyUnits: a.count, refuelAt: a.refuelAt, tanker: a.tanker, oneWay: a.oneWay, why: a.why,
    lost: null, op: null, role: null, aim: null, result: null, parent: null, defence: null,
  };
}

/** Adds planned missions to the world: takes the weapons out of stock and gives the missions ids. */
export function launch(w: World, plan: Plan): World {
  const missions = { ...w.missions };
  const stocks = { ...w.stocks };
  let nextId = w.nextId;
  for (const m of plan.missions) {
    missions[m.id] = m;
    nextId = Math.max(nextId, Number(m.id.slice(1)) + 1);
    if (m.kind === "missile" && !m.parent) stocks[m.country] = { ...stocks[m.country], [m.equipment]: (stocks[m.country]?.[m.equipment] ?? 0) - m.count };
    else if (m.aim && m.aim.weapon) stocks[m.country] = { ...stocks[m.country], [m.aim.weapon]: (stocks[m.country]?.[m.aim.weapon] ?? 0) - m.aim.weapons };
  }
  return { ...w, missions, stocks, nextId };
}

export function orderFlight(w: World, o: FlightOrder, sideOf: SideOf): Outcome<World> {
  const p = planFlight(w, o, sideOf);
  return p.ok ? { ok: true, value: launch(w, p.value), why: [p.why, ...p.value.warnings].join(" ") } : p;
}

export function orderLaunch(w: World, o: LaunchOrder, sideOf: SideOf): Outcome<World> {
  const p = planLaunch(w, o, sideOf);
  return p.ok ? { ok: true, value: launch(w, p.value), why: p.why } : p;
}

// ------------------------------------------------------------------ deployment orders that missions affect

/** Moves a unit to another base, unless some of it is away on a mission. */
export function orderUnitMove(w: World, unitId: string, toBaseId: string, sideOf: SideOf): Outcome<World> {
  const busy = busyCount(w, unitId);
  if (busy > 0) return { ok: false, reason: `${busy} of ${w.deployment.units[unitId]?.name} are away on missions or reloading. Wait until they are back.` };
  const r = deployMove({ ...w.deployment, timeS: w.timeS }, unitId, toBaseId, sideOf);
  return r.ok ? { ok: true, why: r.why, value: { ...w, deployment: r.value } } : r;
}

/** Sails a group at sea, unless its aircraft are out on missions. */
export function orderSail(w: World, baseId: string, to: LatLon, sideOf: SideOf): Outcome<World> {
  for (const m of Object.values(w.missions)) {
    const u = w.deployment.units[m.unit];
    if (u?.base === baseId && w.timeS < missionEndS(m) && !m.oneWay) {
      return { ok: false, reason: `Aircraft from ${w.deployment.bases[baseId]?.name} are in the air. The group sails once they are back.` };
    }
  }
  const r = deployGroupMove({ ...w.deployment, timeS: w.timeS }, baseId, to, sideOf);
  return r.ok ? { ok: true, why: r.why, value: { ...w, deployment: r.value } } : r;
}
