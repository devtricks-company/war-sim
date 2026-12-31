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
import { AIR_MISSILE_BY_ID, DECK_MISSILES, EQUIPMENT_BY_ID, airLoadsFor, isAirWeapon, isPodMissile, loadsFor, type CheckedForces, type Equipment, type SwapSensorId } from "../data";
import { distanceM, intermediate } from "./detmath";
import {
  RULES as DEPLOY_RULES, advance, carriesAircraft, ferryNeed, initialDeployment, overRoomText, roomUsed, orderGroupMove as deployGroupMove, orderMove as deployMove,
  sailShipAlone as deployShipSail, roomLeft, splitUnit, isSubGroup, isSubmarine, shipsAt,
  type DBase, type Deployment, type DUnit, type UnitMove, type LatLon, type Outcome, type Side, type SideOf,
} from "./deployment";
import { ENGINE_VERSION } from "./engine";
import { EMPTY_INTEL, RECON_RULES, intelTick, missionEndS, watchLaunches, type SideIntel } from "./recon";
import { strikeTick } from "./strike";
import { ewTick } from "./ew";
import { seaHuntTick } from "./seahunt";
import { isrTick, type IsrState } from "./isr";
import { CAP_TARGETS, capTick, engageList, type CapDuty, type CapState, type CapTarget } from "./cap";
import { armedTick, type PatrolAttack } from "./armed";
import { weaselTick } from "./weasel";
import type { DefenceUse, Intercepts } from "./defence";
import { opponentTick } from "./opponent";
import { cargoTick, changeDepot, initialDepots, isSiteStore, weaponStock, type Cargo, type Depots } from "./cargo";
import { haulTick, loadText, loadUp, storeOf, unloadTick, type Haul } from "./magazines";
import { comingHome, rejoin } from "./moveback";
import { cancelTick } from "./cancel";
import { COVER_RULES, earliestFireS, type Cover, type FireMode } from "./cover";
import type { Mind } from "./opponent";
import { REPAIR_RULES, baseState, closedReason, repairTick, type OutOfAction, type Repairs } from "./repair";
import { landingTick } from "./sorties";
import { HIGH_RULES, fittedSensor, highFlightOf, pilotProblem, sensorWarning, teamFollows, teamReadyS, tooLongForPilot, type FilmFrame, type Landing } from "./highflight";
import { SEA_RULES, lowUntil, seaPatrolOf, watchLimitH, type LowSpell } from "./seapatrol";
import { wayRound } from "./airway";
import { boatsTick, raidOf, raidOfGroup, type BoatsState } from "./boats";
import { cellsLeft, shipCells, supplyTick } from "./supply";
import { orderSub, subsTick } from "./submarines";
import { aswTick } from "./asw";
import { surfaceTick } from "./surface";
import { coastTick } from "./coast";
import { landTick, type LandState } from "./land";
import type { SeaState } from "./undersea";
import { hostProblem, politicsTick, sidesNow, type Left, type Support } from "./politics";
import { beforeWar, clockText, tooEarly } from "./prewar";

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
  /** New orders in the air that stay as long as the fuel lasts: tried in steps of so many minutes, down to the shortest stay. */
  fitStepMin: 5,
  fitLeastMin: 15,
  /** Longest patrol or watch over a point, hours (drones made for longer ones: watchLimitH in seapatrol.ts). */
  maxLoiterH: 12,
} as const;

const H = 3600;

export type Task = "strike" | "patrol" | "recon";
export type MissionKind = "flight" | "tanker" | "missile";

export interface Mission {
  id: string;
  kind: MissionKind;
  task: Task | "refuel" | "launch" | "cargo";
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
  /** The interceptors fired at it, missile by missile, for the map (defence.ts). Only when any were fired. */
  intercepts?: Intercepts;
  /** Weapons a cargo flight carries, from which base to which. */
  cargo?: Cargo;
  /** Aircraft of the flight shot down on the way, one entry each (step 8). */
  downed?: { s: number; why: string }[];
  /** What its weapons did at the target, item by item, once they arrived. */
  report?: DamageReport;
  /** For a salvo from a launcher unit: the share of its launchers that fire. */
  unitShare?: number;
  /** For anti-radar missiles a jamming aircraft fired back on its own: that aircraft's mission. */
  firedBy?: string;
  /** The target of its strike package this mission serves (a package can strike several targets). */
  opTarget?: string;
  /**
   * The strike or mission was cancelled: when, what happened, and whether weapons are still on board, to go
   * back to the store when it lands (weapons of flights still on the ground go back at once).
   */
  cancelled?: { s: number; why: string; back: boolean };
  /** The standing watch it flies for (isr.ts), by the watch's id. */
  watch?: string;
  /** The contact it left its watch, or its place, to look at. */
  checking?: string;
  /** A fighter patrol: its place, how long it stays, and the attackers it is meeting (cap.ts). */
  cap?: CapDuty;
  /** The air-to-air missile a fighter patrol carries, by its id (data/equipment/air-to-air.ts). Left out: the usual one of its type. */
  airWeapon?: string;
  /** What a fighter patrol goes for by itself. Left out: aircraft, drones and cruise missiles. */
  engage?: readonly CapTarget[];
  /** A bomb or missile for targets on the ground or at sea that a patrol carries besides, by catalogue id (armed.ts). */
  strike?: string;
  /** The target a patrol was sent to attack with it, and the place it goes back to afterwards (armed.ts). */
  attack?: PatrolAttack;
  /**
   * A bomb that a patrol let go near its target (armed.ts). It flies on as a mission of its own, but it is still a bomb:
   * whether it works is rolled once, when it lands, as for the bombs of a strike (strike.ts), and not on the way (defence.ts).
   */
  bomb?: true;
  /** Why its aircraft stay on the ground longer than usual after landing (step 11). */
  resting?: string;
  /** The sensor fitted for this flight, for aircraft that can swap them (highflight.ts). */
  sensor?: SwapSensorId;
  /** When a sea patrol drone is low down for a close look (seapatrol.ts). */
  low?: readonly LowSpell[];
  /** What a film camera on board has photographed so far, by target id. The truth: the side learns it when the film is developed. */
  film?: Readonly<Record<string, FilmFrame>>;
  /** When its film was developed. */
  filmDone?: number;
  /** How its landing went, for aircraft that are hard to land. */
  landing?: Landing;
}

/**
 * The damage one strike or salvo did: hits, the parts of a base they landed on, and the equipment
 * destroyed, put out of action or damaged. The truth: the attacker reads it as its crew report.
 */
export interface DamageReport {
  target: string;
  targetId: string;
  /** The base struck, or the base a struck launcher or air defence group belongs to. */
  baseId: string | null;
  /** Weapons that reached the target (after air defence) and how many hit. */
  arrived: number;
  hits: number;
  /** Parts of the base hit, with hits on each (bases only). */
  parts: { name: string; hits: number }[];
  /** Equipment destroyed or put out of action; with `backS`, only until it is repaired. */
  destroyed: { unit: string; country: string; equipment: string; count: number; what: DamageWhat; backS?: number }[];
  /** Ships hit but still working, with hits so far and the hits that put them out of action. */
  damaged: { unit: string; country: string; equipment: string; hits: number; outAt: number }[];
  /** Weapons destroyed in the base's store. */
  stores: { country: string; weapon: string; count: number }[];
  /** Share of the base's aim points hit before and after (bases only). */
  shareBefore: number | null;
  shareAfter: number | null;
  /** Why weapons missed, if some did. */
  missed: string;
}

export type DamageWhat = "aircraft" | "launcher" | "air-defence" | "radar" | "ship" | "vehicle";

/**
 * A mission's job in a strike package. Joint attacks (decoys.ts) add: decoy (aircraft that release
 * decoys ahead of the attack), jam (jamming aircraft outside the air defence's reach) and hunt (Wild
 * Weasels waiting for radars to switch on).
 */
export type StrikeRole = "strike" | "escort" | "sead" | "standoff" | "decoy" | "jam" | "hunt";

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
  /** The part of the world the war is fought in (src/data/regions): its country files, clouds and daylight. */
  readonly region?: string;
  readonly seed: number;
  readonly timeS: number;
  /** When the war began: null while both sides still get ready (prewar.ts). Not set when it began with the clock. */
  readonly beganS?: number | null;
  readonly deployment: Deployment;
  readonly missions: Readonly<Record<string, Mission>>;
  /** Missiles, drones and interceptors left, by country (ISO3) and equipment id. */
  readonly stocks: Readonly<Record<string, Readonly<Record<string, number>>>>;
  /** Bombs, air-launched missiles and interceptors kept at each base: aircraft and batteries use what is where they are. */
  readonly depots: Depots;
  /** Trucks with interceptors on their way from base to base (magazines.ts). */
  readonly hauls?: readonly Haul[];
  readonly nextId: number;
  /** What each side has found out about the other (step 6). */
  readonly intel: Readonly<Record<Side, SideIntel>>;
  /** Launchers and batteries destroyed, by hidden group id (step 7). */
  readonly losses: Readonly<Record<string, number>>;
  /** Share of each base's aim points hit, 0 to 1, by base id (step 7). */
  readonly damage: Readonly<Record<string, number>>;
  /** Air defence rounds used since each system's last reload (step 8). */
  readonly defence: Readonly<Record<string, DefenceUse>>;
  /** Countries the computer plays (ISO3), on either side (step 10). */
  readonly ai: readonly string[];
  /** Waves each side's computer-run countries have fired so far (step 8). */
  readonly waves: Readonly<Record<Side, { n: number; lastS: number | null }>>;
  /** Hits each ship has taken (a ship is put out of action after STRIKE_RULES.shipHitsOut). */
  readonly shipHits?: Readonly<Record<string, number>>;
  /** Air defence sites that switched their radars off to escape anti-radar missiles, until when (by hidden group id). */
  readonly quiet?: Readonly<Record<string, number>>;
  /** Launcher units with a standing order to hide between launches, by unit id (step 10). */
  readonly cover?: Readonly<Record<string, Cover>>;
  /** How each country's air defence uses its interceptors ("all" when not set). */
  readonly fireMode?: Readonly<Record<string, FireMode>>;
  /** Dummy launcher groups that were struck, by group id: gone. */
  readonly decoysHit?: Readonly<Record<string, true>>;
  /** What the computer remembers for each country it plays (ISO3). */
  readonly minds?: Readonly<Record<string, Mind>>;
  /** Enemy bases each side's radars saw aircraft or missiles leave, and when last. */
  readonly sources?: Readonly<Record<Side, Readonly<Record<string, number>>>>;
  /** Bases that a ground team for high-flying aircraft was sent to, and when it is ready there (highflight.ts). */
  readonly groundTeams?: Readonly<Record<string, number>>;
  /** Standing watches, and what the sides do with their sensors on their own (isr.ts). */
  readonly isr?: IsrState;
  /** Standing air patrols of fighters, and the fights they had (cap.ts). */
  readonly cap?: CapState;
  /** Damaged parts of bases and when each is repaired, by base id (step 11, repair.ts). */
  readonly repairs?: Readonly<Record<string, Repairs>>;
  /** The base each country repairs first, by ISO3. */
  readonly repairFirst?: Readonly<Record<string, string>>;
  /** Radars and batteries knocked out until they are repaired. */
  readonly outOfAction?: readonly OutOfAction[];
  /** Land-attack and anti-ship missiles each ship has fired since it was last full, by unit id (supply.ts). */
  readonly cellsUsed?: Readonly<Record<string, number>>;
  /** Every country's stocks at times over the last day, for the use per day. */
  readonly stockLog?: readonly { s: number; stocks: World["stocks"] }[];
  /** Attacks by fast boats and ships, and the helicopters that hunt them (boats.ts). */
  readonly boats?: BoatsState;
  /** Submarines, the hunt for them, and warships that attack other ships (undersea.ts). */
  readonly sea?: SeaState;
  /** The fronts on land: how far each sector has moved, who attacks, and what it cost (land.ts). */
  readonly land?: LandState;
  /** Support for the war in each country that was hit, by ISO3 (politics.ts). */
  readonly support?: Readonly<Record<string, Support>>;
  /** Countries that left the war. */
  readonly left?: Readonly<Record<string, Left>>;
  /** Country files of a war made in the scenario builder, by ISO3: used instead of the region's (step 13, scenario.ts). */
  readonly files?: Readonly<Record<string, CheckedForces>>;
}

/** The start of a war: every unit at its base. `region` is where it is fought; the countries are normally that region's. */
export function createGame(seed: number, countries: readonly CheckedForces[], region = "gulf"): World {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError(`bad seed ${seed}`);
  const stocks: Record<string, Record<string, number>> = {};
  for (const c of countries) {
    stocks[c.id] = {};
    for (const s of c.stocks) stocks[c.id]![s.equipment] = Math.round(s.count.value);
  }
  const deployment = initialDeployment(countries);
  return { engineVersion: ENGINE_VERSION, region, seed, timeS: 0, deployment, missions: {}, stocks, depots: initialDepots(deployment, stocks), nextId: 1, intel: { A: EMPTY_INTEL, B: EMPTY_INTEL }, losses: {}, damage: {}, defence: {}, ai: [], waves: { A: { n: 0, lastS: null }, B: { n: 0, lastS: null } }, shipHits: {}, quiet: {}, stockLog: [{ s: 0, stocks }] };
}

/**
 * Brings every country and base that this world does not have yet into it, as they stand at the start of a
 * game, and moves it to a region that has them all. For free play after a war: what the war did stays as it is.
 */
export function widen(w: World, countries: readonly CheckedForces[], region: string): World {
  const all = createGame(w.seed, countries, region);
  const d = w.deployment, more = all.deployment;
  const added = new Set(Object.keys(more.bases).filter((id) => !d.bases[id]));
  const pick = <T>(from: Readonly<Record<string, T>>, keep: (id: string, x: T) => boolean) => Object.fromEntries(Object.entries(from).filter(([id, x]) => keep(id, x)));
  const newStores = pick(all.depots, (id) => added.has(id) || (id.startsWith("unit:") && !d.units[id.slice(5)] && added.has(more.units[id.slice(5)]?.base ?? "")));
  const depots = { ...w.depots, ...newStores };
  const stocks: Record<string, Record<string, number>> = Object.fromEntries(Object.entries(all.stocks).map(([iso, s]) => [iso, { ...s, ...w.stocks[iso] }]));
  // The interceptors and missiles in pods at the bases that are new come on top of what the war left.
  for (const by of Object.values(newStores)) for (const [iso, ws] of Object.entries(by)) for (const [id, n] of Object.entries(ws)) {
    if (isSiteStore(id) && w.stocks[iso]?.[id] !== undefined) stocks[iso]![id]! += n;
  }
  return {
    ...w, region,
    deployment: {
      ...d,
      countries: { ...more.countries, ...d.countries },
      bases: { ...d.bases, ...pick(more.bases, (id) => added.has(id)) },
      units: { ...d.units, ...pick(more.units, (id, u) => added.has(u.base) && !d.units[id]) },
    },
    stocks,
    depots,
    ...(w.files ? { files: { ...Object.fromEntries(countries.map((c) => [c.id, c])), ...w.files } } : {}),
  };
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
  // Before the war both sides move and look around, and nobody fires (prewar.ts).
  const war = !beforeWar(w);
  let world = w;
  for (let t = Math.floor(w.timeS / tick) * tick + tick; t <= end; t += tick) {
    const home = comingHome(world.deployment, t);
    world = { ...world, timeS: t, deployment: advance(world.deployment, t - world.deployment.timeS) };
    // Batteries and trucks that have arrived put their interceptors into the store of the base.
    world = haulTick(unloadTick(world), t);
    // Part of a unit whose move was cancelled is one unit with the rest again.
    for (const id of home) world = rejoin(world, id);
    // A country that left the war is neutral from then on.
    const sides = sidesNow(world, sideOf);
    world = repairTick(world, t, sides);
    world = supplyTick(world, t, sides);
    // Wild Weasels shoot first at radars that switch on, before the batteries can fire (weasel.ts).
    if (war) world = weaselTick(world, t, sides);
    world = intelTick(world, t, sides);
    world = watchLaunches(world, t, sides);
    // Fast boats sail, fire and are hunted (boats.ts). Their missiles arrive at the next tick.
    world = boatsTick(world, t, sides);
    // Warships at sea look out for each other and fire (surface.ts).
    world = surfaceTick(world, t, sides);
    // Coastal missiles fire at the enemy warships their side tracks (coast.ts).
    world = coastTick(world, t, sides);
    // Submarines listen, sail and fire torpedoes (submarines.ts), and are hunted (asw.ts).
    world = subsTick(world, t, sides);
    world = aswTick(world, t, sides);
    if (war) world = ewTick(world, t, sides);
    // Armed patrols at sea fire at the warships they track (seahunt.ts).
    if (war) world = seaHuntTick(world, t, sides);
    // Fighters on patrol meet the attackers they can reach, before these drop their weapons (cap.ts).
    world = capTick(world, t, sides);
    // Patrols that were sent to attack a target let their weapons go when they are near enough (armed.ts).
    if (war) world = armedTick(world, t, sides);
    world = landingTick(world, t, tick);
    world = strikeTick(world, t, sides);
    // Army groups at the front fight, and the line moves (land.ts).
    world = landTick(world, t, sides);
    world = isrTick(world, t, sides);
    world = politicsTick(world, t, sides);
    world = opponentTick(world, t, sidesNow(world, sideOf));
    world = cargoTick(world, t, tick);
    world = cancelTick(world, t, tick);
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
  /** A turning point on the way there and back, to stay clear of air defence. Only without a tanker. */
  via?: LatLon;
  /** Which sensor to fit, for aircraft that can swap them; the first of its type when left out. */
  sensor?: SwapSensorId;
  /** Go down over the point for a close look, for sea patrol drones. */
  low?: boolean;
  /** For a fighter patrol: the air-to-air missile it takes, by its id; its usual one when left out. */
  airWeapon?: string;
  /** For a fighter patrol: what it goes for by itself; everything when left out. */
  engage?: readonly CapTarget[];
  /** For a patrol: a bomb or missile it carries besides, to attack a target it is given later (armed.ts). */
  strike?: string;
}

/** Why a patrol cannot have these missiles, these targets or this strike weapon, or null. */
function kitProblem(w: World, u: DUnit, o: FlightOrder): string | null {
  if (o.task !== "patrol") return null;
  const e = EQUIPMENT_BY_ID.get(u.equipment)!;
  if (o.airWeapon !== undefined && !airLoadsFor(u.equipment).some((l) => l.weapon === o.airWeapon)) {
    return `${e.name} does not carry ${AIR_MISSILE_BY_ID.get(o.airWeapon)?.name ?? "that air-to-air missile"}.`;
  }
  if (o.engage && (!o.engage.length || o.engage.some((x) => !CAP_TARGETS.includes(x)))) return "Choose at least one kind of target for the patrol: aircraft, drones or cruise missiles.";
  if (o.strike === undefined) return null;
  const l = loadsFor(u.equipment).find((x) => x.weapon === o.strike);
  const name = EQUIPMENT_BY_ID.get(o.strike)?.name ?? "that weapon";
  if (!l || seaPatrolOf(u.equipment)) return `${e.name} does not carry ${name} on a patrol.`;
  if (weaponStock(w, u, o.strike) < l.perAircraft.value) return `No ${name} stored at ${unitBase(w, u)?.name ?? "its base"}. Fly some there with cargo aircraft, or patrol without it.`;
  return null;
}

/** What a patrol takes along of its order: its missiles, its targets and its strike weapon. */
function kitOf(o: FlightOrder): Pick<Mission, "airWeapon" | "engage" | "strike"> {
  if (o.task !== "patrol") return {};
  const engage = engageList(o.engage);
  return { ...(o.airWeapon ? { airWeapon: o.airWeapon } : {}), ...(engage ? { engage } : {}), ...(o.strike ? { strike: o.strike } : {}) };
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
  const host = hostProblem(w, u, b, side);
  if (host) return { ok: false, reason: host };
  const closed = u.cls === "ship" ? null : closedReason(w, b.id, u.cls);
  if (closed) return { ok: false, reason: closed };
  const free = u.count - busyCount(w, unitId);
  if (count > free) return { ok: false, reason: `${u.name} has ${free} of ${u.count} ready now; the rest are away, resting or being prepared.` };
  return { ok: true, value: { u, side }, why: "" };
}

/**
 * How far an aircraft or drone flies on one load of fuel, km. For aircraft: there and back again at
 * its combat radius, or its published ferry range where the radius already includes hours of waiting.
 */
export function fuelRangeKm(e: Equipment): number {
  if (e.kind === "drone") return e.rangeKm.value;
  return e.kind === "aircraft" ? e.ferryRangeKm?.value ?? MISSION_RULES.fuelRadiusFactor * e.combatRadiusKm.value : 0;
}

/** Plans a flight from the unit's base to a point and back, adding a tanker when the fuel needs it. */
export function planFlight(w: World, order: FlightOrder, sideOf: SideOf): Outcome<Plan> {
  const c = checkUnit(w, order.unit, order.count, sideOf);
  if (!c.ok) return c;
  const { u, side } = c.value;
  const e = EQUIPMENT_BY_ID.get(u.equipment)!;
  if (e.kind !== "aircraft" && !(e.kind === "drone" && e.role !== "one-way-attack")) {
    return { ok: false, reason: `${u.name} does not fly missions. Use a missile launch instead.` };
  }
  const kit = kitProblem(w, u, order);
  if (kit) return { ok: false, reason: kit };
  const base = unitBase(w, u)!;
  const home = { lat: base.lat, lon: base.lon };
  // A drone or aircraft that patrols the sea goes round enemy countries, over a base of its own side.
  const round = !order.via && seaPatrolOf(u.equipment) ? wayRound(w, side, home, order.target, sideOf) : undefined;
  const o: FlightOrder = round ? { ...order, via: round } : order;
  const toTurn = o.via ? distanceM(home, o.via) : 0;
  const D = o.via ? toTurn + distanceM(o.via, o.target) : distanceM(home, o.target);
  const speed = e.cruiseSpeedKmh.value / 3.6; // m/s
  const loiterS = o.task === "strike" ? 0 : Math.min(watchLimitH(u.equipment), Math.max(0.25, o.loiterH ?? 2)) * H;
  if (o.low && !seaPatrolOf(u.equipment)) return { ok: false, reason: `${e.name} does not go down for a close look.` };
  const burn = MISSION_RULES.loiterBurn * (o.low && o.task !== "strike" ? SEA_RULES.lowBurn : 1);
  const loiterM = loiterS * speed * burn;
  const isDrone = e.kind === "drone";
  const F = fuelRangeKm(e) * 1000;
  const usable = F * (1 - MISSION_RULES.fuelReserve);
  const warnings: string[] = [];
  if (isDrone && e.enduranceH && (2 * D) / speed + loiterS > e.enduranceH.value * H) {
    const most = Math.floor((e.enduranceH.value - (2 * D) / speed / H) * 4) / 4;
    return { ok: false, reason: `${e.name} can stay up about ${Math.round(e.enduranceH.value)} h; this needs ${hm((2 * D) / speed + loiterS)}. Choose a closer point or a shorter watch${most >= 0.25 && loiterS > most * H ? `: at most ${hm(most * H)} there` : ""}.` };
  }
  const hi = highFlightOf(u.equipment);
  if (hi) {
    const no = pilotProblem(w, u, o.count) ?? tooLongForPilot(u.equipment, (2 * D) / speed + loiterS);
    if (no) return { ok: false, reason: no };
  }
  const slow = baseState(w, base.id).slowStart;
  // A pilot in a pressure suit breathes pure oxygen first. The ground team may still be on its way.
  const readyS = ((isDrone ? MISSION_RULES.dronePrepH : MISSION_RULES.aircraftPrepH) + (hi ? hi.oxygenMin.value / 60 : 0) + (slow ? REPAIR_RULES.slowStartH : 0)) * H;
  const prepS = Math.max(readyS, teamReadyS(w, u) - w.timeS);
  if (prepS > readyS) warnings.push(`${base.name} has no ground team for it yet: take-off waits until ${clockText(w.timeS + prepS, w)}.`);
  if (slow) warnings.push(`${base.name} is damaged: getting ready takes ${REPAIR_RULES.slowStartH} h longer.`);

  if (o.via) {
    if (2 * D + loiterM > usable) return { ok: false, reason: `Too far for the way round enemy ${round ? "countries" : "air defence"}: ${km(2 * D)} km there and back.` };
    const take = Math.max(w.timeS + prepS, o.tot !== undefined ? o.tot - D / speed : -Infinity);
    const there = take + D / speed, off = there + loiterS;
    const turn = [take + toTurn / speed, off + (D - toTurn) / speed] as const;
    const left = (m: number) => 1 - m / F;
    const fuel = [1, 1, left(toTurn), left(toTurn), left(D), left(D + loiterM), left(2 * D - toTurn + loiterM), left(2 * D - toTurn + loiterM), left(2 * D + loiterM), left(2 * D + loiterM)];
    const m = makeMission(w, {
      kind: "flight", task: o.task, side, u, count: o.count, equipment: u.equipment, wp: [home, o.via, o.target, o.via, home],
      arrive: [take, turn[0], there, turn[1], off + D / speed], leave: [take, turn[0], off, turn[1], off + D / speed],
      labels: [base.name, "Turning point", o.task === "strike" ? "Target" : o.task === "patrol" ? "Patrol point" : "Watch point", "Turning point", base.name],
      targetIndex: 2, minFuel: fuel[9]!, fuel, refuelAt: [], tanker: null, oneWay: false,
      why: `${km(2 * D)} km there and back at ${Math.round(speed * 3.6)} km/h, round enemy ${round ? "countries" : "air defence"}${loiterS ? `, plus ${hm(loiterS)} over the point` : ""}. Fuel left on landing: ${Math.round(fuel[9]! * 100)}%.`,
    });
    return { ok: true, value: { missions: [fitOut(w, m, o, warnings)], warnings, why: m.why }, why: m.why };
  }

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
    return { ok: true, value: { missions: [fitOut(w, m, o, warnings)], warnings, why: m.why }, why: m.why };
  }

  // Needs a tanker: refuel on the way out and on the way back at the same point.
  if (isDrone || (e.kind === "aircraft" && !e.airRefuel)) {
    // Near enough to fly there and back, but not with that many hours over the point.
    const stayH = Math.floor(((usable - 2 * D) / (speed * burn) / H) * 4) / 4;
    if (stayH >= 0.25) return { ok: false, reason: `Not enough fuel for ${hm(loiterS)} over the point: ${km(D)} km away, ${e.name} can stay about ${hm(stayH * H)} and still get home. Choose a shorter time.` };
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
  const m: Mission = { ...makeMission(w, {
    kind: "flight", task: o.task, side, u, count: o.count, equipment: u.equipment, wp, arrive, leave,
    labels: [base.name, "Tanker", o.task === "strike" ? "Target" : o.task === "patrol" ? "Patrol point" : "Watch point", "Tanker", base.name],
    targetIndex: 2, minFuel: Math.min(fA, fB), fuel, refuelAt: [1, 3], tanker: tkId, oneWay: false,
    why: `${km(2 * D)} km there and back at ${Math.round(speed * 3.6)} km/h${loiterS ? ` plus ${hm(loiterS)} over the point` : ""}, refuelling ${km(a)} km out, both ways, from ${need} ${tkE.name} from ${tkBase.name}.`,
  }), ...kitOf(o) };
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

/** Seconds a flight stays over its point. */
const loiterOf = (m: Mission): number => m.leaveS[m.targetIndex]! - m.arriveS[m.targetIndex]!;

/** Puts the chosen sensor on a flight whose type can swap them, and counts the longer time on the ground of high-flying aircraft. */
function fitOut(w: World, m: Mission, o: FlightOrder, warnings: string[]): Mission {
  const x = fittedSensor(m.equipment, o.sensor);
  const out: Mission = {
    ...m, ...kitOf(o), ...(x ? { sensor: x.id } : {}),
    ...(o.low && loiterOf(m) > 0 ? { low: [{ fromS: m.arriveS[m.targetIndex]!, toS: m.leaveS[m.targetIndex]! }] } : {}),
    ...(highFlightOf(m.equipment) ? { freeS: Math.round(m.freeS + HIGH_RULES.extraTurnH * H) } : {}),
  };
  const warn = sensorWarning(w, out);
  if (warn) warnings.push(warn);
  return out;
}

function findTanker(w: World, side: Side, at: LatLon, need: number, sideOf: SideOf): { u: DUnit; d: number } | null {
  let best: { u: DUnit; d: number } | null = null;
  for (const u of Object.values(w.deployment.units)) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (e?.kind !== "aircraft" || e.role !== "tanker" || u.move) continue;
    if (sideOf(u.mapId) !== side) continue;
    if (u.count - busyCount(w, u.id) < need) continue;
    const b = w.deployment.bases[u.base];
    if (!b || b.move || closedReason(w, b.id, "aircraft") || hostProblem(w, u, b, side)) continue;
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

/** Missiles one launcher of a unit fires in a salvo of this type: a rocket launcher empties all its pods, others fire one each. */
export function perLauncher(u: Pick<DUnit, "equipment">, weapon: string): number {
  const e = EQUIPMENT_BY_ID.get(u.equipment), load = e?.kind === "launcher" ? e.loads.find((l) => l.weapon === weapon) : undefined;
  return load && e?.kind === "launcher" ? e.pods.value * load.perPod.value : 1;
}

/** Weapons a unit can fire: from its country's stock, or for rocket launchers from the store of their base. */
export function weaponsFor(w: World, unitId: string): Equipment[] {
  const u = w.deployment.units[unitId];
  if (!u) return [];
  const own = EQUIPMENT_BY_ID.get(u.equipment);
  const stock = w.stocks[u.country] ?? {};
  const out: Equipment[] = [];
  if (own?.kind === "launcher") return own.loads.flatMap((l) => (weaponStock(w, u, l.weapon) > 0 ? EQUIPMENT_BY_ID.get(l.weapon) ?? [] : []));
  for (const id of Object.keys(stock).sort()) {
    const e = EQUIPMENT_BY_ID.get(id);
    if (!e || (stock[id] ?? 0) <= 0) continue;
    // Ships with their own kind of anti-ship missile fire that one; fast boats only fire when they go out for an attack (boats.ts).
    // Ships with no room for such missiles (carriers, landing ships) fire none. Missiles against ships from launchers on deck are the crew's own business (surface.ts).
    if (own?.kind === "ship" && e.kind === "missile" && !own.boat && (own.antiShip ? own.antiShip.weapon === e.id : e.launch === "ship" && !DECK_MISSILES.has(e.id) && shipCells(u) > 0)) out.push(e);
    else if (u.cls === "launcher" && own?.kind === "missile" && e.kind === "missile" && e.launch === "ground" && e.threat === own.threat && (own.id === e.id || (!own.ownLauncher && !e.ownLauncher))) out.push(e);
    else if (u.cls === "launcher" && own?.kind === "drone" && e.kind === "drone" && e.role === "one-way-attack" && (own.id === e.id || (!own.ownLauncher && !e.ownLauncher))) out.push(e);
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
  const own = EQUIPMENT_BY_ID.get(u.equipment)!;
  const left = weaponStock(w, u, o.weapon);
  if (o.count > left) return { ok: false, reason: own.kind === "launcher" ? `Only ${left} ${weapon.name} left at ${unitBase(w, u)?.name}. Bring more from another base.` : `Only ${left} ${weapon.name} left.` };
  const ship = own.kind === "ship";
  const each = ship ? shipCells(u) : perLauncher(u, o.weapon);
  const free = ship ? cellsLeft(w, u) : (u.count - busyCount(w, u.id)) * each;
  if (o.count > free) {
    return { ok: false, reason: ship
      ? `${u.name} has ${free} of ${each} missiles for land and ship targets left. It takes on more only in a friendly port.`
      : `${u.name} can fire ${free} now (${each === 1 ? "one" : each} per launcher); the rest are reloading.` };
  }
  const base = unitBase(w, u)!;
  const from = { lat: base.lat, lon: base.lon };
  const D = distanceM(from, o.target);
  const range = weapon.rangeKm.value * 1000;
  if (D > range) return { ok: false, reason: `Out of range: ${weapon.name} reaches about ${km(range)} km; the point is ${km(D)} km away.` };
  const speed = (weapon.kind === "missile" ? weapon.speedKmh.value : weapon.cruiseSpeedKmh.value) / 3.6;
  const flight = D / speed;
  // Launchers under cover need time to come out first, and more at a damaged base.
  const state = ship ? null : baseState(w, base.id);
  const ready = earliestFireS(w, u.id) + (state?.slowStart ? REPAIR_RULES.slowStartH * H : 0);
  const t0 = Math.max(ready, o.tot !== undefined ? o.tot - flight : -Infinity);
  const launchers = Math.ceil(o.count / each);
  const m = makeMission(w, {
    kind: "missile", task: "launch", side, u, count: o.count, equipment: o.weapon,
    wp: [from, o.target], arrive: [t0, t0 + flight], leave: [t0, t0 + flight],
    labels: [base.name, "Target"], targetIndex: 1, minFuel: null, fuel: null, refuelAt: [], tanker: null, oneWay: true,
    why: `${o.count} ${weapon.name}, ${km(D)} km at about ${Math.round(speed * 3.6).toLocaleString("en-GB")} km/h: ${hm(flight)} in the air.${earliestFireS(w, u.id) > w.timeS ? ` The launchers were under cover: they come out first (up to ${COVER_RULES.readyH} h).` : ""}${state?.slowStart ? ` ${base.name} is damaged: it takes ${REPAIR_RULES.slowStartH} h longer.` : ""}`,
  });
  // The launchers (not the missiles) are what is busy while reloading.
  m.freeS = Math.round(t0 + MISSION_RULES.launcherReloadH * (state?.slowTurn ? REPAIR_RULES.slowTurnFactor : 1) * H);
  m.busyUnits = launchers;
  if (u.cls === "launcher") m.unitShare = launchers / Math.max(1, u.count);
  return { ok: true, value: { missions: [m], warnings: [], why: m.why }, why: m.why };
}

export interface MakeArgs {
  kind: MissionKind; task: Mission["task"]; side: Side; u: DUnit; count: number; equipment: string;
  wp: LatLon[]; arrive: number[]; leave: number[]; labels: string[]; targetIndex: number;
  minFuel: number | null; fuel: number[] | null; refuelAt: number[]; tanker: string | null; oneWay: boolean; why: string;
}

export function makeMission(w: World, a: MakeArgs): Mission {
  const id = `M${w.nextId}`;
  const e = EQUIPMENT_BY_ID.get(a.equipment);
  const last = a.arrive.length - 1;
  const what = `${a.count} × ${e?.name}`;
  const verb = a.task === "strike" ? "Strike" : a.task === "patrol" ? "Patrol" : a.task === "recon" ? (e?.kind === "aircraft" && e.electronicWarfare ? "Jamming" : e?.kind === "aircraft" && e.wildWeasel ? "Wild Weasel" : "Recon") : a.task === "refuel" ? "Tanker" : a.task === "cargo" ? "Cargo" : "Launch";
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
  let depots = w.depots;
  let nextId = w.nextId;
  let cellsUsed = w.cellsUsed;
  for (const m of plan.missions) {
    missions[m.id] = m;
    nextId = Math.max(nextId, Number(m.id.slice(1)) + 1);
    if (m.kind === "missile" && !m.parent) {
      stocks[m.country] = { ...stocks[m.country], [m.equipment]: (stocks[m.country]?.[m.equipment] ?? 0) - m.count };
      const by = w.deployment.units[m.unit];
      if (by && isPodMissile(m.equipment)) depots = changeDepot(depots, by.base, m.country, m.equipment, -m.count);
      if (by?.cls === "ship" && !m.firedBy) cellsUsed = { ...cellsUsed, [m.unit]: (cellsUsed?.[m.unit] ?? 0) + m.count };
    }
    else if (m.aim && m.aim.weapon && !m.parent) {
      stocks[m.country] = { ...stocks[m.country], [m.aim.weapon]: (stocks[m.country]?.[m.aim.weapon] ?? 0) - m.aim.weapons };
      // Aircraft take bombs and air-launched missiles from their own base's store.
      const u = w.deployment.units[m.unit];
      if (m.kind === "flight" && u && isAirWeapon(m.aim.weapon)) depots = changeDepot(depots, u.base, m.country, m.aim.weapon, -m.aim.weapons);
    }
  }
  return { ...w, missions, stocks, depots, nextId, ...(cellsUsed ? { cellsUsed } : {}) };
}

export function orderFlight(w: World, o: FlightOrder, sideOf: SideOf): Outcome<World> {
  const p = (o.task === "strike" && tooEarly(w)) || planFlight(w, o, sideOf);
  return p.ok ? { ok: true, value: launch(w, p.value), why: [p.why, ...p.value.warnings].join(" ") } : p;
}

export function orderLaunch(w: World, o: LaunchOrder, sideOf: SideOf): Outcome<World> {
  const p = tooEarly(w) ?? planLaunch(w, o, sideOf);
  return p.ok ? { ok: true, value: launch(w, p.value), why: p.why } : p;
}

// ------------------------------------------------------------------ new orders for a flight in the air

/** Sends a flight that is already out (or still getting ready) to a new point, then home. */
export interface RetargetOrder {
  mission: string;
  target: LatLon;
  /** Hours over the new point for patrol and recon; the old watch time when left out. */
  loiterH?: number;
  /** Go down over the new point for a close look, for sea patrol drones. */
  low?: boolean;
  /**
   * Orders of a player: when the fuel does not last for these hours, it stays as long as it does. A tanker that waits
   * for it fills it up again before it goes on, also when it refuelled there already.
   */
  fit?: boolean;
}

/**
 * Whether a mission can be given a new target now: reconnaissance, patrol and plain flights can;
 * missiles, tankers, cargo flights and strike-package flights keep their route. The reason when not.
 */
export function retargetable(w: World, id: string): Outcome<Mission> {
  const m = w.missions[id];
  if (!m) return { ok: false, reason: "Unknown mission." };
  if (m.kind === "missile") return { ok: false, reason: "A missile cannot change target once it is fired." };
  if (m.kind === "tanker") return { ok: false, reason: "Tankers fly to meet other aircraft and keep their route." };
  if (m.task === "cargo") return { ok: false, reason: "Cargo flights keep their route. Send another cargo flight instead." };
  if (m.cancelled) return { ok: false, reason: m.op ? "Its strike was cancelled; it is flying home." : "It was cancelled; it is flying home." };
  if (m.op || m.aim) return { ok: false, reason: "Flights of a strike package keep their target. You can cancel the strike instead, or plan a new one." };
  if (m.oneWay) return { ok: false, reason: "This flight is moving to another base and keeps its route." };
  const s = missionAt(m, w.timeS);
  if (s.status === "lost") return { ok: false, reason: "This flight was shot down." };
  if (s.status === "landed") return { ok: false, reason: "This flight has already landed. Plan a new mission." };
  return { ok: true, value: m, why: "" };
}

/** One leg of a new route: fly to a point, stay there a while, and maybe refuel from a tanker. */
interface Leg { pos: LatLon; label: string; holdS: number; refuel: boolean; /** Fuel used while it stays there, as MISSION_RULES.loiterBurn. */ burn?: number }

type Flown =
  | { ok: true; wp: LatLon[]; arrive: number[]; leave: number[]; labels: string[]; fuel: number[]; refuels: number[]; lastRefuelS: number | null }
  | { ok: false };

/** Flies legs from a point and time with a share of fuel: times and fuel at each point, or not ok if the fuel runs below the reserve. */
function flyLegs(from: LatLon, start: number, f0: number, legs: Leg[], speed: number, F: number, onStationS: number, reserve: number = MISSION_RULES.fuelReserve): Flown {
  const wp: LatLon[] = [], arrive: number[] = [], leave: number[] = [], labels: string[] = [], fuel: number[] = [], refuels: number[] = [];
  let pos = from, t = start, f = f0, lastRefuelS: number | null = null;
  for (const [i, l] of legs.entries()) {
    const d = distanceM(pos, l.pos);
    t += d / speed; f -= d / F;
    if (f < reserve - 1e-9) return { ok: false };
    const fa = f;
    let out = t + l.holdS;
    f -= (l.holdS * speed * (l.burn ?? MISSION_RULES.loiterBurn)) / F;
    if (l.refuel) { out = Math.max(out, onStationS); f = 1; refuels.push(i); lastRefuelS = t; }
    wp.push(l.pos); arrive.push(t); leave.push(out); labels.push(l.label); fuel.push(fa, f);
    pos = l.pos; t = out;
  }
  return { ok: true, wp, arrive, leave, labels, fuel, refuels, lastRefuelS };
}

/** The part of a flight's timetable already flown at time t, and where and when new orders start. */
interface FlownPart {
  wp: LatLon[]; arrive: number[]; leave: number[]; labels: string[]; fuel: number[];
  from: LatLon; start: number; f0: number;
  /** Waypoints kept, including the one where the new orders start. */
  passed: number;
  /** Refuelling points already passed, and those still ahead. */
  refuelDone: number[];
  ahead: number[];
}

/**
 * Cuts a flight's timetable at time t. On the ground, it keeps its take-off; over a point, it leaves
 * now; on the way, a new waypoint (cutLabel) marks where it is. `earlier` relabels the old target
 * ("Earlier watch point") when it was already reached.
 */
export function flownPart(m: Mission, t: number, cutLabel: string, earlier: boolean): FlownPart {
  const now = missionAt(m, t);
  const ti = m.targetIndex;
  const fuelOld = m.fuel ?? [];
  const wp: LatLon[] = [], arrive: number[] = [], leave: number[] = [], labels: string[] = [], fuel: number[] = [];
  const keep = (i: number, leaveAt = m.leaveS[i]!, fuelLeave?: number) => {
    wp.push(m.waypoints[i]!); arrive.push(m.arriveS[i]!); leave.push(leaveAt);
    labels.push(earlier && i === ti && i > 0 ? `Earlier ${m.labels[i]!.toLowerCase()}` : m.labels[i]!);
    fuel.push(fuelOld[i * 2] ?? 1, fuelLeave ?? fuelOld[i * 2 + 1] ?? 1);
  };
  let from: LatLon, start: number, f0: number;
  if (now.status === "preparing") {
    keep(0);
    from = m.waypoints[0]!; start = m.leaveS[0]!; f0 = 1;
  } else if (now.status === "holding") {
    for (let i = 0; i < now.next; i++) keep(i);
    keep(now.next, t, now.fuel ?? 1);
    from = m.waypoints[now.next]!; start = t; f0 = now.fuel ?? 1;
  } else {
    for (let i = 0; i < now.next; i++) keep(i);
    f0 = now.fuel ?? 1;
    wp.push(now.position); arrive.push(t); leave.push(t); labels.push(cutLabel); fuel.push(f0, f0);
    from = now.position; start = t;
  }
  return {
    wp, arrive, leave, labels, fuel, from, start, f0, passed: wp.length,
    refuelDone: m.refuelAt.filter((i) => i < now.next), ahead: m.refuelAt.filter((i) => i >= now.next),
  };
}

/** The flight's tanker if it is still waiting for it (not landed or lost) and a refuelling is still ahead. */
function waitingTanker(w: World, m: Mission, part: FlownPart, t: number): Mission | undefined {
  const tk = part.ahead.length && m.tanker ? w.missions[m.tanker] : undefined;
  return tk && !["landed", "lost", "arrived"].includes(missionAt(tk, t).status) ? tk : undefined;
}

/** The turn round enemy countries that a sea patrol drone took off with, when it still lies on the way of this leg. */
function turnLeg(m: Mission, from: LatLon, to: LatLon): Leg[] {
  const via = seaPatrolOf(m.equipment) ? m.waypoints[m.labels.indexOf("Turning point")] : undefined;
  if (!via) return [];
  const a = distanceM(from, via), b = distanceM(via, to);
  return Math.min(a, b) > 100_000 && a + b <= SEA_RULES.turnAgain * distanceM(from, to) ? [{ pos: via, label: "Turning point", holdS: 0, refuel: false }] : [];
}

type Picked = { legs: Leg[]; flown: Extract<Flown, { ok: true }>; tanker: Mission | null };

/**
 * Tries routes in order and takes the first the fuel allows. A route that meets the waiting tanker
 * keeps it on station long enough (up to MISSION_RULES.maxLoiterH); `waitNote` says why it waits.
 */
function pickRoute(routes: Leg[][], part: FlownPart, speed: number, F: number, tkOn: Mission | undefined, waitNote: string, reserve?: number): { picked: Picked | null; tankerTooLong: boolean } {
  const stationFrom = tkOn ? tkOn.arriveS[tkOn.targetIndex]! : 0;
  const margin = MISSION_RULES.tankerMarginMin * 60;
  let tankerTooLong = false;
  for (const legs of routes) {
    const flown = flyLegs(part.from, part.start, part.f0, legs, speed, F, stationFrom, reserve);
    if (!flown.ok) continue;
    let tanker: Mission | null = null;
    if (flown.lastRefuelS !== null && tkOn) {
      const si = tkOn.targetIndex;
      const until = Math.max(tkOn.leaveS[si]!, Math.round(flown.lastRefuelS + margin));
      if (until - tkOn.arriveS[si]! > MISSION_RULES.maxLoiterH * H) { tankerTooLong = true; continue; }
      const delta = until - tkOn.leaveS[si]!;
      tanker = delta <= 0 ? null : {
        ...tkOn,
        leaveS: tkOn.leaveS.map((x, i) => (i === si ? until : i > si ? x + delta : x)),
        arriveS: tkOn.arriveS.map((x, i) => (i > si ? x + delta : x)),
        freeS: tkOn.freeS + delta,
        why: `${tkOn.why.replace(/ Waits longer.*$/, "")} ${waitNote}`,
      };
    }
    return { picked: { legs, flown, tanker }, tankerTooLong };
  }
  return { picked: null, tankerTooLong };
}

/** Hours a flight stays over its new point: as ordered, or as long as over the old one. */
function newLoiterH(m: Mission, o: RetargetOrder): number {
  const old = (m.leaveS[m.targetIndex]! - m.arriveS[m.targetIndex]!) / H;
  return Math.min(watchLimitH(m.equipment), Math.max(0.25, o.loiterH ?? (old || 2)));
}

/** Plans new orders for a flight that is out (routeTo). With `fit` a stay that is too long for its fuel becomes the longest one that is possible. */
export function planRetarget(w: World, o: RetargetOrder): Outcome<Plan> {
  const asked = routeTo(w, o);
  const m = w.missions[o.mission];
  if (asked.ok || !o.fit || !m || m.task === "strike" || !retargetable(w, o.mission).ok) return asked;
  const R = MISSION_RULES, wantMin = newLoiterH(m, o) * 60;
  for (let min = (Math.ceil(wantMin / R.fitStepMin) - 1) * R.fitStepMin; min >= R.fitLeastMin; min -= R.fitStepMin) {
    const r = routeTo(w, { ...o, loiterH: min / 60 });
    if (!r.ok) continue;
    const why = `It can stay ${hm(min * 60)} there, not ${hm(wantMin * 60)}: longer needs more fuel than it has${r.value.missions[0]!.tanker ? ", even with its tanker" : ""}.`;
    return { ...r, value: { ...r.value, warnings: [why, ...r.value.warnings] } };
  }
  return routeTo(w, { ...o, loiterH: R.fitLeastMin / 60 });
}

/**
 * Plans the new route of a flight from where it is now: to the new point, over it for the watch
 * time, then back to the base or ship it took off from. The part already flown stays as it was.
 * Fuel is checked from what is left now. A flight whose tanker is still waiting for it meets that
 * tanker again on the way home if it needs to (the tanker stays on station longer, up to
 * MISSION_RULES.maxLoiterH); if it can get home without it, the tanker goes home. Drones must also
 * stay within their endurance.
 */
function routeTo(w: World, o: RetargetOrder): Outcome<Plan> {
  const r = retargetable(w, o.mission);
  if (!r.ok) return r;
  const m = r.value;
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  if (!e || (e.kind !== "aircraft" && e.kind !== "drone")) return { ok: false, reason: "Only aircraft and drones can be sent to a new point." };
  const t = w.timeS;
  const speed = e.cruiseSpeedKmh.value / 3.6;
  const F = fuelRangeKm(e) * 1000;
  const last = m.waypoints.length - 1;
  const home = m.waypoints[last]!;
  const homeName = m.labels[last]!;
  const ti = m.targetIndex;
  const loiterS = m.task === "strike" ? 0 : newLoiterH(m, o) * H;
  if (o.low && !seaPatrolOf(m.equipment)) return { ok: false, reason: `${e.name} does not go down for a close look.` };
  const burn = MISSION_RULES.loiterBurn * (o.low ? SEA_RULES.lowBurn : 1);

  // The part already flown, up to where the new orders start.
  const part = flownPart(m, t, "New orders", true);
  const { wp, arrive, leave, labels, fuel, from, start, f0, passed, refuelDone, ahead } = part;

  // The tanker still waiting for it, if any: where it orbits.
  const tkOn = waitingTanker(w, m, part, t);
  const station = tkOn ? m.waypoints[ahead[0]!]! : null;
  const pointLabel = m.task === "strike" ? "Target" : m.task === "patrol" ? "Patrol point" : "Watch point";
  const point: Leg = { pos: o.target, label: pointLabel, holdS: loiterS, refuel: false, burn };
  const homeLeg: Leg = { pos: home, label: homeName, holdS: 0, refuel: false };
  const tankerLeg = (): Leg => ({ pos: station!, label: "Tanker", holdS: 0, refuel: true });

  // Straight there and home; else meet the tanker on the way back; else also on the way out (if not met yet).
  const there = turnLeg(m, from, o.target), back = turnLeg(m, o.target, home);
  const routes: Leg[][] = [[point, homeLeg]];
  // Round enemy countries first, if the fuel allows.
  if (there.length || back.length) routes.unshift([...there, point, ...back, homeLeg]);
  if (station) {
    routes.push([point, tankerLeg(), homeLeg]);
    // Filled up again first, also when it refuelled there on the way out.
    if (o.fit) routes.push([tankerLeg(), point, homeLeg]);
    if (o.fit || ahead.some((i) => i <= ti)) routes.push([tankerLeg(), point, tankerLeg(), homeLeg]);
  }
  const { picked: chosen, tankerTooLong } = pickRoute(routes, part, speed, F, tkOn, `Waits longer for ${m.name} after its new orders.`);

  const pct = (x: number) => `${Math.round(x * 100)}%`;
  if (!chosen) {
    if (tankerTooLong) return { ok: false, reason: `Its tanker cannot stay on station that long (at most ${MISSION_RULES.maxLoiterH} h). Choose a closer point or a shorter watch.` };
    const d1 = distanceM(from, o.target), d2 = distanceM(o.target, home);
    const spare = (f0 - MISSION_RULES.fuelReserve) * F;
    const withTk = station ? ", even with its tanker" : "";
    if (o.fit) {
      const reach = ((1 - MISSION_RULES.fuelReserve) * F - loiterS * speed * burn) / 2, away = station ? distanceM(station, o.target) : 0;
      if (station && away > reach) return { ok: false, reason: `Too far from its tanker: with a full tank ${e.name} can fly about ${km(reach)} km from the tanker and back, and the new point is ${km(away)} km from it. Choose a closer point.` };
      return { ok: false, reason: `Too far for the fuel left${withTk}: it has ${pct(f0)} now, the new point is ${km(d1)} km away and ${km(d2)} km from ${homeName}. Choose a closer point${!station && e.kind === "aircraft" && e.airRefuel ? ", or send a new flight from the base: a tanker goes with it when it needs one" : ""}.` };
    }
    if (loiterS > 0 && d1 + d2 < spare && !station) {
      const maxH = Math.floor(((spare - d1 - d2) / (speed * burn) / H) * 4) / 4;
      if (maxH >= 0.25) return { ok: false, reason: `Not enough fuel for ${hm(loiterS)} over the new point: with ${pct(f0)} left it can stay about ${hm(maxH * H)} there and still get home.` };
    }
    return { ok: false, reason: `Too far for the fuel left${withTk}: it has ${pct(f0)} now, the new point is ${km(d1)} km away and ${km(d2)} km from ${homeName}${loiterS ? `, and ${hm(loiterS)} over it uses more` : ""}. Choose a closer point${loiterS ? " or a shorter watch" : ""}.` };
  }

  const { flown, tanker } = chosen;
  const tHome = flown.arrive[flown.arrive.length - 1]!;
  if (e.kind === "drone" && e.enduranceH) {
    const air = tHome - m.leaveS[0]!;
    if (air > e.enduranceH.value * H) {
      return { ok: false, reason: `${e.name} can stay up about ${Math.round(e.enduranceH.value)} h in all; with the new point it would be ${hm(air)}. Choose a closer point or a shorter watch.` };
    }
  }
  const tooLong = tooLongForPilot(m.equipment, tHome - m.leaveS[0]!);
  if (tooLong) return { ok: false, reason: tooLong };
  wp.push(...flown.wp); arrive.push(...flown.arrive); leave.push(...flown.leave); labels.push(...flown.labels); fuel.push(...flown.fuel);
  const refuelAt = [...refuelDone, ...flown.refuels.map((i) => passed + i)];
  const targetIndex = passed + chosen.legs.indexOf(point);
  const landing = fuel[fuel.length - 1]!;
  const d1 = distanceM(from, o.target), d2 = distanceM(o.target, home);
  const first = flown.refuels[0] !== undefined && flown.refuels[0] < chosen.legs.indexOf(point);
  const tkNote = flown.refuels.length ? ` Refuels from its tanker ${flown.refuels.length > 1 ? "on the way out and back" : first ? "on the way there" : "on the way back"}.` : tkOn ? " Its tanker is no longer needed and goes home." : "";
  const why = `New orders at ${clockText(start, w)}: ${km(d1)} km to the new point${loiterS ? `, ${hm(loiterS)} over it` : ""}, then ${km(d2)} km back to ${homeName}.${tkNote} Fuel left on landing: ${pct(landing)}.`;
  const spells = [...lowUntil(m, t), ...(o.low && loiterS > 0 ? [{ fromS: Math.round(arrive[targetIndex]!), toS: Math.round(leave[targetIndex]!) }] : [])];
  const next: Mission = {
    ...m, ...(m.low || spells.length ? { low: spells } : {}),
    waypoints: wp, arriveS: arrive.map(Math.round), leaveS: leave.map(Math.round), labels, fuel,
    targetIndex, minFuel: Math.min(...fuel), refuelAt, tanker: refuelAt.length ? m.tanker : null,
    freeS: Math.round(tHome + MISSION_RULES.turnaroundH * H),
    why,
  };
  const out: Mission[] = [next];
  if (tanker) out.push(tanker);
  else if (tkOn && !flown.refuels.length) {
    const back = tankerHome(tkOn, t, m.name);
    if (back) out.push(back);
  }
  return { ok: true, value: { missions: out, warnings: [], why }, why };
}

/**
 * Calls a flight home now (it was cancelled). Still on the ground, it stays there and its
 * aircraft are free at once. In the air, it turns from where it is straight back to the base or
 * ship it took off from, meeting its waiting tanker on the way if it needs the fuel; a tanker it
 * no longer needs goes home. Returns the changed missions; the flight's `why` starts with `note`.
 */
export function planHome(w: World, id: string, note: string): Outcome<Mission[]> {
  const m = w.missions[id];
  if (!m || m.kind !== "flight") return { ok: false, reason: "Only aircraft and drones can be called back." };
  const t = w.timeS;
  const now = missionAt(m, t);
  if (now.status === "lost") return { ok: false, reason: `${m.name} was shot down.` };
  if (now.status === "landed" || now.status === "arrived") return { ok: false, reason: `${m.name} has already landed.` };
  if (now.status === "returning") return { ok: false, reason: `${m.name} is already on its way home.` };
  const last = m.waypoints.length - 1;
  const tk = m.tanker ? w.missions[m.tanker] : undefined;
  if (now.status === "preparing") {
    const base = m.waypoints[0]!, baseName = m.labels[0]!;
    const stay: Mission = {
      ...m, ...(m.low ? { low: [] } : {}), waypoints: [base, base], arriveS: [t, t], leaveS: [t, t], labels: [baseName, baseName], targetIndex: 1,
      fuel: m.fuel ? [1, 1, 1, 1] : null, minFuel: m.fuel ? 1 : null, refuelAt: [], tanker: null, freeS: t,
      why: `${note} It had not taken off: the aircraft stay at ${baseName} and are free again now.`,
    };
    const back = tk ? tankerHome(tk, t, m.name) : null;
    return { ok: true, value: back ? [stay, back] : [stay], why: stay.why };
  }
  const e = EQUIPMENT_BY_ID.get(m.equipment);
  if (!e || (e.kind !== "aircraft" && e.kind !== "drone")) return { ok: false, reason: "Only aircraft and drones can be called back." };
  const speed = e.cruiseSpeedKmh.value / 3.6;
  const F = fuelRangeKm(e) * 1000;
  const home = m.waypoints[last]!;
  const homeName = m.labels[last]!;
  const part = flownPart(m, t, "Turns for home", false);
  const tkOn = waitingTanker(w, m, part, t);
  const station = tkOn ? m.waypoints[part.ahead[0]!]! : null;
  const homeLeg: Leg = { pos: home, label: homeName, holdS: 0, refuel: false };
  const routes: Leg[][] = [[homeLeg]];
  const turn = turnLeg(m, part.from, home);
  if (turn.length) routes.unshift([...turn, homeLeg]);
  if (station) routes.push([{ pos: station, label: "Tanker", holdS: 0, refuel: true }, homeLeg]);
  const waitNote = `Waits longer for ${m.name} on its way home.`;
  let { picked } = pickRoute(routes, part, speed, F, tkOn, waitNote);
  // Called back, it has to get home: into its fuel reserve if it must.
  if (!picked) picked = pickRoute(routes, part, speed, F, tkOn, waitNote, 0).picked;
  if (!picked) return { ok: false, reason: `${m.name} cannot get home from where it is without its tanker.` };
  const { flown, tanker } = picked;
  const wp = [...part.wp, ...flown.wp], arrive = [...part.arrive, ...flown.arrive], leave = [...part.leave, ...flown.leave];
  const labels = [...part.labels, ...flown.labels], fuel = [...part.fuel, ...flown.fuel];
  const refuelAt = [...part.refuelDone, ...flown.refuels.map((i) => part.passed + i)];
  const tHome = flown.arrive[flown.arrive.length - 1]!;
  const landing = fuel[fuel.length - 1]!;
  const tkNote = flown.refuels.length ? " Refuels from its tanker on the way." : tkOn ? " Its tanker is no longer needed and goes home." : "";
  const why = `${note} Turns for home ${km(distanceM(part.from, home))} km from ${homeName} and lands at ${clockText(tHome, w)}.${tkNote} Fuel left on landing: ${Math.round(landing * 100)}%.`;
  const next: Mission = {
    ...m, ...(m.low ? { low: lowUntil(m, t) } : {}),
    // The point where it turned is its last "target": from there on it is returning.
    waypoints: wp, arriveS: arrive.map(Math.round), leaveS: leave.map(Math.round), labels, fuel,
    targetIndex: part.passed - 1, minFuel: Math.min(...fuel), refuelAt, tanker: refuelAt.length ? m.tanker : null,
    freeS: Math.round(tHome + MISSION_RULES.turnaroundH * H),
    why,
  };
  const out: Mission[] = [next];
  if (tanker) out.push(tanker);
  else if (tkOn && !flown.refuels.length) {
    const back = tankerHome(tkOn, t, m.name);
    if (back) out.push(back);
  }
  return { ok: true, value: out, why };
}

/** A tanker no longer needed: it goes straight home from where it is (or stays on the ground). Null if already down. */
function tankerHome(tk: Mission, t: number, forName: string): Mission | null {
  const s = missionAt(tk, t);
  if (s.status === "landed" || s.status === "lost" || s.status === "arrived") return null;
  const last = tk.waypoints.length - 1;
  const home = tk.waypoints[last]!;
  const homeName = tk.labels[last]!;
  const note = ` Sent home early: ${forName} no longer needs it.`;
  if (s.status === "preparing") {
    return { ...tk, waypoints: [home, home], arriveS: [t, t], leaveS: [t, t], labels: [homeName, homeName], targetIndex: 1, freeS: t, why: tk.why + note };
  }
  const e = EQUIPMENT_BY_ID.get(tk.equipment);
  const speed = (e?.kind === "aircraft" ? e.cruiseSpeedKmh.value : 800) / 3.6;
  const keepTo = s.status === "holding" ? s.next : s.next - 1;
  const wp = tk.waypoints.slice(0, keepTo + 1), arrive = tk.arriveS.slice(0, keepTo + 1), leave = tk.leaveS.slice(0, keepTo + 1), labels = tk.labels.slice(0, keepTo + 1);
  if (s.status === "holding") leave[keepTo] = t;
  else { wp.push(s.position); arrive.push(t); leave.push(t); labels.push("Turns for home"); }
  const tHome = Math.round(t + distanceM(s.position, home) / speed);
  wp.push(home); arrive.push(tHome); leave.push(tHome); labels.push(homeName);
  return {
    ...tk, waypoints: wp, arriveS: arrive, leaveS: leave, labels, targetIndex: Math.min(tk.targetIndex, wp.length - 2),
    freeS: Math.round(tHome + MISSION_RULES.turnaroundH * H), why: tk.why + note,
  };
}

/** Gives a flight its new route (see planRetarget). It keeps its id, aircraft and what happened so far. */
export function orderRetarget(w: World, o: RetargetOrder): Outcome<World> {
  const p = planRetarget(w, o);
  if (!p.ok) return p;
  const missions = { ...w.missions };
  for (const m of p.value.missions) missions[m.id] = m;
  return { ok: true, value: { ...w, missions }, why: p.why };
}

// ------------------------------------------------------------------ deployment orders that missions affect

/**
 * Moves a unit (or `count` of it) to another base, unless some of it is away on a mission. Long
 * ferry flights take tankers along, which then stay at the new base. A base's room is a soft
 * limit: a move that would put it over is refused unless `overRoom` is set (the player confirmed).
 */
export function orderUnitMove(w: World, unitId: string, toBaseId: string, sideOf: SideOf, count?: number, overRoom = false): Outcome<World> {
  const u = w.deployment.units[unitId];
  if (!u) return { ok: false, reason: "Unknown unit." };
  if (u.cls === "aircraft") {
    const closed = closedReason(w, u.base, "aircraft");
    if (closed) return { ok: false, reason: closed };
  }
  if (raidOf(w, unitId)) return { ok: false, reason: `${u.name} is on an attack. Call it back first, or wait until it is home.` };
  const busy = busyCount(w, unitId);
  const want = Math.min(count ?? u.count, u.count);
  if (want > u.count - busy) {
    return { ok: false, reason: busy >= u.count || count === undefined
      ? `${busy} of ${u.name} are away on missions, resting or reloading. Wait until they are ready, or move only the ${u.count - busy} that are free.`
      : `Only ${u.count - busy} of ${u.name} are free; ${busy} are away on missions, resting or reloading.` };
  }
  const r = deployMove({ ...w.deployment, timeS: w.timeS }, unitId, toBaseId, sideOf, want < u.count ? want : undefined, true);
  if (!r.ok) return r;
  // The unit that moves: the whole unit, or the detachment just split off.
  const moved = Object.values(r.value.units).find((x) => x.move && !w.deployment.units[x.id]?.move && x.move.to === toBaseId && (x.id === unitId || x.id.startsWith(`${unitId}.d`)));
  let out: World = { ...w, deployment: r.value };
  let why = r.why;
  if (moved) {
    const t = ferryTankers(out, moved, sideOf);
    if (!t.ok) return t;
    if (t.value) { out = t.value.world; why = t.value.why; }
    const team = teamFollows(out, moved.equipment, toBaseId, out.deployment.units[moved.id]!.move!.arriveS);
    out = loadUp(team.world, moved.id);
    why += team.note;
    const along = Object.entries(out.depots[storeOf(moved.id)]?.[moved.country] ?? {}).flatMap(([weapon, n]) => (n > 0 ? [{ weapon, n }] : []));
    if (along.length) why += ` It takes ${loadText(along)} along.`;
  }
  const over = roomWarning(w, out, toBaseId);
  if (over && !overRoom) return { ok: false, reason: `${over} Confirm to send them anyway.` };
  return { ok: true, why: over ? `${why} ${over.replace("with this move it would have", "it is now over its limit with")}` : why, value: out };
}

/** Room that a move takes past a base's limit, in words: null if it fits. */
function roomWarning(before: World, after: World, baseId: string): string | null {
  const b = after.deployment.bases[baseId];
  if (!b) return null;
  const was = roomUsed(before.deployment, baseId), now = roomUsed(after.deployment, baseId);
  const grew = (["aircraft", "launchers", "airDefence", "ships"] as const).some((k) => now[k] > b.capacity[k] && now[k] > was[k]);
  return grew ? overRoomText(after.deployment, baseId) : null;
}

/**
 * Whether a move would put a base over its room, and by how much, in words, so the player can be
 * asked to confirm first. Null when it fits, or when the move is refused for another reason.
 */
export function moveRoomWarning(w: World, unitId: string, toBaseId: string, sideOf: SideOf, count?: number): string | null {
  const r = orderUnitMove(w, unitId, toBaseId, sideOf, count, true);
  return r.ok ? roomWarning(w, r.value, toBaseId) : null;
}

/**
 * A long ferry flight of aircraft that refuel in the air: tankers of the side fly to the start
 * first, then with the fighters to the destination, and stay there (they move again only when the
 * player orders it). Picks the side's tanker unit with enough free aircraft that can be at the
 * start soonest; the fighters wait on the ground for it. Null when no tanker is needed.
 */
export function ferryTankers(w: World, u: DUnit, sideOf: SideOf): Outcome<{ world: World; move: UnitMove; why: string } | null> {
  const mv = u.move;
  if (!mv) return { ok: true, value: null, why: "" };
  const dist = distanceM(mv.fromPos, mv.toPos);
  const f = ferryNeed(u, dist);
  if (!f || f.tankers === 0) return { ok: true, value: null, why: "" };
  const side = sideOf(u.mapId);
  if (!side) return { ok: false, reason: `${w.deployment.countries[u.country]?.name ?? u.country} is not in the war.` };
  const ready = w.timeS + DEPLOY_RULES.aircraftPrepH * H;
  let best: { tk: DUnit; at: number; base: DBase; speed: number } | null = null;
  for (const tk of Object.values(w.deployment.units)) {
    const e = EQUIPMENT_BY_ID.get(tk.equipment);
    if (e?.kind !== "aircraft" || e.role !== "tanker" || tk.move || sideOf(tk.mapId) !== side) continue;
    if (tk.count - busyCount(w, tk.id) < f.tankers) continue;
    const b = w.deployment.bases[tk.base];
    if (!b || b.move || b.atSea || closedReason(w, b.id, "aircraft")) continue;
    const speed = Math.min(DEPLOY_RULES.ferryMaxKmh, e.cruiseSpeedKmh.value) / 3.6;
    const at = w.timeS + MISSION_RULES.aircraftPrepH * H + distanceM(b, mv.fromPos) / speed;
    if (!best || at < best.at || (at === best.at && tk.id < best.tk.id)) best = { tk, at, base: b, speed };
  }
  const what = `${u.name} must fly ${km(dist)} km and reach about ${km(f.rangeM)} km on one tank`;
  if (!best) {
    return { ok: false, reason: `${what}, so it needs ${f.tankers} tanker${f.tankers > 1 ? "s" : ""} (one for every ${DEPLOY_RULES.ferryReceiversPerTanker} aircraft) to refuel it ${f.stops} time${f.stops > 1 ? "s" : ""} on the way. No tanker unit of your side has ${f.tankers} free now. Wait for tankers to come back, or move fewer aircraft.` };
  }
  const { tk, base } = best;
  const tkE = EQUIPMENT_BY_ID.get(tk.equipment)!;
  // The fighters leave when they are ready and the tankers have joined them.
  const depart = Math.round(Math.max(ready, best.at));
  const wait = depart - ready;
  const flyS = mv.arriveS - ready;
  const arriveDest = depart + flyS;
  const toName = w.deployment.bases[mv.to]?.name ?? "the new base";
  const fromName = w.deployment.bases[mv.from]?.name ?? "the start";
  const move: UnitMove = {
    // They take off together: the fighters stay on the ground until the tankers have joined them.
    ...mv, departS: depart, arriveS: arriveDest, leaveS: depart, reachS: arriveDest,
    why: `${mv.why.replace(/\.$/, "").replace(/^Takes [^:]+:/, `Takes ${hm(arriveDest - w.timeS)}:`)}. ${f.tankers} × ${tkE.name} from ${base.name} fly with it${wait > 60 ? `; it waits ${hm(wait)} for them to get there` : ""}, and stay at ${toName}.`,
  };
  // The tankers that go: a detachment of the tanker unit, which moves to the new base for good.
  const split = splitUnit(w.deployment, tk.id, f.tankers);
  if (!split.ok) return split;
  const d0 = split.value.deployment;
  const tkUnit = d0.units[split.value.id]!;
  const home = { lat: base.lat, lon: base.lon };
  const sameStart = distanceM(home, mv.fromPos) < 1000;
  const takeOff = w.timeS + MISSION_RULES.aircraftPrepH * H;
  const wp = sameStart ? [home, mv.toPos] : [home, mv.fromPos, mv.toPos];
  const arrive = sameStart ? [depart, arriveDest] : [takeOff, best.at, arriveDest];
  const leave = sameStart ? [depart, arriveDest] : [takeOff, depart, arriveDest];
  const labels = sameStart ? [base.name, toName] : [base.name, `Joins ${u.name} at ${fromName}`, toName];
  const w0: World = { ...w, deployment: d0 };
  const mission = makeMission(w0, {
    kind: "tanker", task: "refuel", side, u: tkUnit, count: f.tankers, equipment: tkUnit.equipment,
    wp, arrive, leave, labels, targetIndex: wp.length - 1, minFuel: null, fuel: null, refuelAt: [], tanker: null, oneWay: true,
    why: `Flies with ${u.count} × ${EQUIPMENT_BY_ID.get(u.equipment)?.name} from ${fromName} to ${toName} (${km(dist)} km), refuelling them ${f.stops} time${f.stops > 1 ? "s" : ""}, and stays at ${toName}.`,
  });
  mission.name = `Tanker ${mission.id}: ${f.tankers} × ${tkE.name} with ${u.name}`;
  const tkMove: UnitMove = {
    from: tkUnit.base, to: mv.to, fromPos: home, toPos: mv.toPos, departS: w.timeS, arriveS: Math.round(arriveDest), leaveS: leave[0]!, reachS: Math.round(arriveDest),
    why: mission.why, withMission: mission.id,
  };
  const deployment = { ...d0, units: { ...d0.units, [u.id]: { ...u, move }, [tkUnit.id]: { ...tkUnit, move: tkMove } } };
  const world = launch({ ...w0, deployment }, { missions: [mission], warnings: [], why: mission.why });
  return { ok: true, value: { world, move, why: move.why }, why: move.why };
}

/**
 * A unit that could be sent to a base: how many are suggested, how many are free, from where, how long it takes, and the
 * room it would take past the limit.
 */
export interface Arrival { unit: DUnit; from: string; count: number; free: number; arriveS: number; why: string; overRoom: string | null }

/** The part of a unit that an order has just sent to a base: the unit itself, or the detachment split off for it. */
function sentTo(before: World, after: World, unitId: string, toBaseId: string): DUnit | undefined {
  return Object.values(after.deployment.units).find((x) => x.move?.to === toBaseId && !x.move.withMission && !before.deployment.units[x.id]?.move && (x.id === unitId || x.id.startsWith(`${unitId}.d`)));
}

/** When part of a unit would be at a base, or why it cannot go there. Going over the base's room is allowed here. */
export function planUnitMove(w: World, unitId: string, toBaseId: string, sideOf: SideOf, count?: number): Outcome<{ world: World; arriveS: number }> {
  const r = orderUnitMove(w, unitId, toBaseId, sideOf, count, true);
  if (!r.ok) return r;
  const m = sentTo(w, r.value, unitId, toBaseId)?.move;
  return m ? { ok: true, why: m.why, value: { world: r.value, arriveS: m.arriveS } } : { ok: false, reason: `${w.deployment.units[unitId]?.name ?? unitId} cannot be sent there now.` };
}

/**
 * Everything of a side that could be brought to a base now, soonest first: units that may be kept
 * there with free aircraft or launchers. Each offers as many as fit in the room left, or all that
 * are free when none fit (the player can confirm going over the limit). Also the units that cannot come, each with the reason.
 */
export function bringable(w: World, toBaseId: string, sideOf: SideOf, canUse: (u: DUnit) => boolean): { can: Arrival[]; cannot: { unit: DUnit; why: string }[] } {
  const d = { ...w.deployment, timeS: w.timeS };
  const to = d.bases[toBaseId];
  const can: Arrival[] = [], cannot: { unit: DUnit; why: string }[] = [];
  if (!to) return { can, cannot };
  for (const u of Object.values(d.units)) {
    if (u.count < 1 || (u.base === toBaseId && !u.move) || u.move?.to === toBaseId || u.cls === "space" || !canUse(u)) continue;
    if (u.move) { cannot.push({ unit: u, why: `${u.name} is on its way to ${d.bases[u.move.to]?.name ?? "another base"}.` }); continue; }
    const free = u.count - busyCount(w, u.id);
    if (free < 1) { cannot.push({ unit: u, why: `${u.name} is out on missions, or resting after them.` }); continue; }
    const room = roomLeft(d, toBaseId, u.cls);
    let n = room >= 1 ? Math.min(free, room) : free;
    let r = planUnitMove(w, u.id, toBaseId, sideOf, n);
    // Too few tankers are free to refuel all of them on the way: offer as many as can go.
    const tankers = r.ok ? 0 : ferryNeed({ ...u, count: n }, distanceM(d.bases[u.base]!, to))?.tankers ?? 0;
    for (let k = tankers - 1; !r.ok && k > 0; k = Math.floor(k / 2)) r = planUnitMove(w, u.id, toBaseId, sideOf, n = k * DEPLOY_RULES.ferryReceiversPerTanker);
    if (!r.ok) { cannot.push({ unit: u, why: r.reason }); continue; }
    can.push({ unit: u, from: u.base, count: n, free, arriveS: r.value.arriveS, why: r.why, overRoom: roomWarning(w, r.value.world, toBaseId) });
  }
  can.sort((a, b) => Number(!!a.overRoom) - Number(!!b.overRoom) || a.arriveS - b.arriveS || a.unit.id.localeCompare(b.unit.id));
  return { can, cannot };
}

export function arrivalsFor(w: World, toBaseId: string, sideOf: SideOf, canUse: (u: DUnit) => boolean): Arrival[] {
  return bringable(w, toBaseId, sideOf, canUse).can;
}

/** Several units, or parts of them, sent to one base with one order: all of them go, or none. */
export function planUnitMoves(w: World, moves: readonly { unit: string; count: number }[], toBaseId: string, sideOf: SideOf): Outcome<{ world: World; arriveS: number; overRoom: string | null }> {
  let world = w, arriveS = 0, why = "";
  for (const m of moves) {
    const r = planUnitMove(world, m.unit, toBaseId, sideOf, m.count);
    if (!r.ok) return r;
    world = r.value.world; arriveS = Math.max(arriveS, r.value.arriveS); why = r.why;
  }
  return moves.length ? { ok: true, why, value: { world, arriveS, overRoom: roomWarning(w, world, toBaseId) } } : { ok: false, reason: "Choose at least one." };
}

/** Sails a group at sea, unless its aircraft are out on missions. */
export function orderSail(w: World, baseId: string, to: LatLon, sideOf: SideOf): Outcome<World> {
  const raid = raidOfGroup(w, baseId);
  if (raid) return { ok: false, reason: `${w.deployment.bases[baseId]?.name} is on an attack and finds its own way. You can call it back.` };
  if (isSubGroup(w.deployment, baseId)) return orderSub(w, { unit: shipsAt(w.deployment, baseId)[0]?.id ?? "", act: "sail", to }, sideOf);
  const air = airborneFrom(w, baseId);
  if (air) return { ok: false, reason: air };
  const r = deployGroupMove({ ...w.deployment, timeS: w.timeS }, baseId, to, sideOf);
  return r.ok ? { ok: true, why: r.why, value: { ...w, deployment: r.value } } : r;
}

/** Why a group cannot sail yet because its aircraft are flying (they need its deck to land on), or null. */
export function airborneFrom(w: World, baseId: string): string | null {
  for (const m of Object.values(w.missions)) {
    const u = w.deployment.units[m.unit];
    if (u?.base === baseId && w.timeS < missionEndS(m) && !m.oneWay) {
      return `Aircraft from ${w.deployment.bases[baseId]?.name} are in the air. It sails once they are back.`;
    }
  }
  return null;
}

/**
 * Sails one ship on its own to a point at sea (see deployment.sailShipAlone). A carrier takes its
 * aircraft along, so it waits until they are back on deck.
 */
export function orderShipSail(w: World, unitId: string, to: LatLon, sideOf: SideOf): Outcome<World> {
  const u = w.deployment.units[unitId];
  if (u && isSubmarine(u)) return orderSub(w, { unit: unitId, act: "sail", to }, sideOf);
  if (u && raidOf(w, unitId)) return { ok: false, reason: `${u.name} is on an attack and finds its own way. You can call it back.` };
  if (u && carriesAircraft(u)) {
    const air = airborneFrom(w, u.base);
    if (air) return { ok: false, reason: air };
  }
  const r = deployShipSail({ ...w.deployment, timeS: w.timeS }, unitId, to, sideOf);
  return r.ok ? { ok: true, why: r.why, value: { ...w, deployment: r.value } } : r;
}
