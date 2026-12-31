/**
 * Strike packages. Step 7.
 *
 * The player picks targets from what the side knows (contacts and known bases). The game suggests a
 * package: flights of strike aircraft with the right weapons, escorts when enemy fighters are near,
 * air defence suppression against known sites, tankers where fuel needs them, and ship-launched
 * missiles against fixed targets. Every flight and missile is timed to arrive at one time on target.
 *
 * When a weapon arrives, it hits if the target is really where the side believed it was. A launcher
 * group that moved since it was seen is missed; a rough radar fix is mostly missed. Air defence does
 * not fight strikes yet (step 8), and lasting damage to bases is step 11; here a base records the
 * share of its aim points hit.
 *
 * Numbers that are game rules live in STRIKE_RULES. Weapon loads come from src/data/equipment/loadouts.ts.
 */
import { COUNTRY_BY_ID, EQUIPMENT_BY_ID, countryAt, isAirWeapon, loadsFor, type Equipment, type Load } from "../data";
import { distanceM, intermediate } from "./detmath";
import { carriesAircraft, isFlotilla, shipsAt, type DUnit, type LatLon, type Outcome, type Side, type SideOf } from "./deployment";
import {
  busyCount, launch, perLauncher, planFlight, planLaunch, weaponsFor,
  type Aim, type DamageReport, type DamageWhat, type Mission, type Plan, type StrikeRole, type World,
} from "./missions";
import { RECON_RULES, addNote, enemyTargets, knownDanger, stillThere, type Contact, type GroupClass } from "./recon";
import { roll } from "./random";
import { defend } from "./defence";
import { changeDepot, fromBase, isSiteStore, weaponStock } from "./cargo";
import { batteriesAt, batteryLoad } from "./magazines";
import { callHome } from "./cancel";
import { REPAIR_RULES, addRepair, baseState, closedFor, repairSize } from "./repair";
import { afterHits, ownerThatLeft } from "./politics";
import { cellsLeft, shipCells } from "./supply";
import { cutUntil, postOf, redirectFor } from "./network";
import { weaselKit } from "./weasel";
import { SEA_RULES, laserOn, seenShipsName } from "./seapatrol";
import { BOAT_RULES } from "./boats";
import { isTorpedo } from "./undersea";
import { DECOY_RULES, JOINT_RULES, decoyEndS, decoyFlightS, decoyRelease, isDecoy } from "./decoys";
import { clockText, tooEarly } from "./prewar";

export const STRIKE_RULES = {
  /** Weapons needed to cover a base, by kind: runways and shelters, piers, launch pads, buildings. */
  aimPoints: { air: 8, naval: 6, missile: 6, "air-defence": 4, army: 6, artillery: 4, command: 4, nuclear: 8, oil: 6, front: 6 } as Record<string, number>,
  /** A point on the map with nothing known there. */
  pointAimPoints: 4,
  /** Weapons per air defence battery (radar and launchers). */
  weaponsPerBattery: 2,
  /** Aircraft in one flight. */
  maxPerFlight: 4,
  /** Most flights suggested for one target. */
  maxFlightsPerTarget: 4,
  /** Escort fighters per four strike aircraft, when enemy fighters are within escortThreatKm of the target. */
  escortsPerFour: 2,
  escortThreatKm: 700,
  /** Aircraft per air defence site to suppress, and the most sites suppressed per target. */
  seadAircraft: 2,
  maxSeadSites: 2,
  /** Share of a fixed target's aim points given to ship-launched missiles when ships can reach it. */
  shipShare: 0.5,
  /** Missiles and drones suggested from ground launchers per aim point: most are shot down. Used only when no aircraft or ship can reach. */
  launcherSalvo: 3,
  /** Ship missiles in one salvo, at most. */
  maxShipSalvo: 8,
  /**
   * Chance one guided weapon hits its aim point when the target is there; anti-radar missiles home on
   * the radar. Used for weapons with no published accuracy, and for the Iran-led side's missiles and
   * drones (gameValueCountries), which keep these game values (chosen 20 Dec 2026).
   */
  pHit: 0.9,
  pHitAntiRadar: 0.75,
  gameValueCountries: ["IRN", "YEM", "IRQ", "LBN"] as readonly string[],
  /**
   * Everyone else's weapons hit by their own accuracy and warhead: a weapon destroys what lies within
   * lethalK × (warhead kg)^(1/3) metres of where it lands (blast scales with the cube root of the
   * charge; game estimate: a 450 kg warhead, about 23 m), and lands within that distance of its aim
   * point with the chance its CEP gives, 1 − 0.5^((radius / CEP)²).
   */
  lethalK: 3,
  /** A warhead of this size counts as one aim point; others count by the area they destroy, (kg / aimPointKg)^(2/3). */
  aimPointKg: 450,
  /** Chance a guided bomb's guidance and fuze work (missiles roll their own reliability against air defence). */
  bombWorks: 0.95,
  /** A target within this distance of the aim point is hit; within nearKm, only by luck; beyond, missed. */
  hitKm: 1,
  /** Missiles find a group of ships that sailed this far from the aim point while they flew. */
  shipSeekKm: 30,
  nearKm: 3,
  nearShare: 0.3,
  /** Anti-radar missiles find a radar within this distance of where they were aimed. */
  antiRadarKm: 10,
  /** Ordinary bombs count half against a buried (nuclear) site. */
  bunkerShare: 0.5,
  /** Stand-off weapons are released this share of their range away from the target. */
  releaseShare: 0.8,
  /** Weapons with less range than this are dropped over the target. */
  standoffKm: 40,
  /** A target seen with this little chance of still being there gets a warning. */
  oldInfo: 0.6,
  /** A hit on a base's aircraft shelters or parking destroys one aircraft on the ground with this chance: most are in hardened shelters or spread out. */
  groundKill: 0.15,
  /** The same for a precise weapon (half its shots within preciseCepM), which can be aimed at single shelters. */
  groundKillPrecise: 0.4,
  preciseCepM: 5,
  /** A hit on a base's radars destroys one with this chance. */
  radarKill: 0.7,
  /** Hits that put a ship out of action; a carrier or assault ship takes more. */
  shipHitsOut: 2,
  carrierHitsOut: 4,
  /** Vehicles or guns destroyed by one hit of a 450 kg warhead on an army group: they are spread out and dug in. Smaller warheads destroy fewer. */
  vehiclesPerHit: 2,
  /** Share of each weapon in a base's store destroyed by one hit on the store: weapons are kept in many separate bunkers. */
  storeShare: 0.05,
} as const;

const KM = 1000;

// ------------------------------------------------------------------ targets

export interface StrikeTarget {
  /** Contact or base id ("base:IRN:shiraz", "grp:IRN:srbm-south#2"), or "point:lat,lon". */
  id: string;
  name: string;
  pos: LatLon;
  kind: "base" | "group" | "point";
  baseKind: string | null;
  cls: GroupClass | null;
  /** Launchers or batteries believed there. */
  count: number | null;
  errorKm: number;
}

export function targetFromContact(c: Contact, baseKind: string | null = null): StrikeTarget {
  return { id: c.id, name: c.name, pos: { lat: c.lat, lon: c.lon }, kind: c.kind, baseKind, cls: c.cls, count: c.count, errorKm: c.errorKm };
}

/** An enemy base the side knows of (bases from before the war are public). */
export function targetFromBase(w: World, side: Side, baseId: string): StrikeTarget | null {
  const b = w.deployment.bases[baseId];
  if (!b) return null;
  const c = w.intel[side].contacts[`base:${baseId}`];
  const pos = c && (b.built || b.atSea) ? { lat: c.lat, lon: c.lon } : { lat: b.lat, lon: b.lon };
  return { id: `base:${baseId}`, name: seenShipsName(b.name, c), pos, kind: "base", baseKind: b.kind, cls: null, count: null, errorKm: c?.errorKm ?? 0.2 };
}

export function targetFromPoint(p: LatLon): StrikeTarget {
  return { id: `point:${p.lat.toFixed(3)},${p.lon.toFixed(3)}`, name: `Point ${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}`, pos: p, kind: "point", baseKind: null, cls: null, count: null, errorKm: 0 };
}

export function aimPointsFor(t: StrikeTarget): number {
  if (t.kind === "base") return STRIKE_RULES.aimPoints[t.baseKind ?? "army"] ?? 6;
  if (t.kind === "group") return t.cls === "air-defence" ? Math.max(1, t.count ?? 1) * STRIKE_RULES.weaponsPerBattery : t.count ?? 12;
  return STRIKE_RULES.pointAimPoints;
}

type TargetType = "land" | "bunker" | "radar" | "ship";
function targetType(w: World, t: StrikeTarget): TargetType {
  if (t.kind === "base" && w.deployment.bases[t.id.replace(/^base:/, "")]?.atSea) return "ship";
  if (t.baseKind === "nuclear") return "bunker";
  if (t.cls === "air-defence") return "radar";
  return "land";
}

// ------------------------------------------------------------------ the package

export interface Element {
  id: string;
  /** Index into the package's targets. */
  target: number;
  role: StrikeRole;
  unit: string;
  count: number;
  /** Weapon carried or fired (null for escorts). */
  weapon: string | null;
  /** For air defence suppression: the known site it attacks. */
  site: { id: string; name: string; pos: LatLon } | null;
}

export interface Package {
  targets: StrikeTarget[];
  elements: Element[];
  /** Chosen time on target; null for the earliest every element can make. */
  tot: number | null;
}

export interface PackagePlan {
  missions: Mission[];
  tot: number;
  /** Earliest time on target the package can make. */
  earliest: number;
  warnings: string[];
  /** Per element: the main mission id and the weapons it carries. */
  elements: { id: string; mission: string; weapons: number; why: string }[];
  why: string;
}

/** Weapons against ordinary targets: from far off first, or bombs first. */
const STANDOFF_FIRST: readonly string[] = ["jassm-er", "storm-shadow", "rampage", "lora", "gbu-31", "gbu-39", "gbu-38"];
const BOMBS_FIRST: readonly string[] = ["gbu-31", "jassm-er", "storm-shadow", "rampage", "lora", "gbu-39", "gbu-38"];
/** Every weapon with a set place in the orders here and in weaponsForTarget. Other weapons of the catalogue come after them: fittingWeapons. */
const PLACED: ReadonlySet<string> = new Set([...STANDOFF_FIRST, "agm-88", "gbu-57", "harpoon"]);
/** What a weapon must be made for (its `target` in the catalogue) to be used against a type of target, best first. */
const FITS: Partial<Record<TargetType | "radar-only", readonly string[]>> = {
  "radar-only": ["radar"], radar: ["radar", "land"], ship: ["ship"], bunker: ["bunker", "land"],
};

/**
 * The weapons of a load that have no set place, by what the catalogue says they are for: longest reach
 * first, or shortest first when bombs go first. So a new region brings its own weapons as data only.
 */
function fittingWeapons(loads: readonly Load[], type: TargetType | "radar-only", standoffFirst: boolean): string[] {
  const fits = FITS[type] ?? ["land"];
  return loads.flatMap((l) => {
    const e = PLACED.has(l.weapon) || isDecoy(l.weapon) ? undefined : EQUIPMENT_BY_ID.get(l.weapon);
    return e?.kind === "missile" && fits.includes(e.target) ? [{ id: e.id, fit: fits.indexOf(e.target), km: e.rangeKm.value }] : [];
  }).sort((a, b) => a.fit - b.fit || (standoffFirst ? b.km - a.km : a.km - b.km) || a.id.localeCompare(b.id)).map((x) => x.id);
}

/** Weapons a unit can use against a type of target, best first, with how many each aircraft carries. */
export function weaponsForTarget(w: World, u: DUnit, type: TargetType | "radar-only", standoffFirst: boolean): { id: string; per: number }[] {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (!e) return [];
  if (e.kind === "ship") {
    if (type === "radar-only") return [];
    return weaponsFor(w, u.id).filter((m) => m.kind === "missile" && m.target === "land").map((m) => ({ id: m.id, per: shipCells(u) }));
  }
  if (e.kind !== "aircraft") return [];
  const loads = loadsFor(e.id).filter((l) => weaponStock(w, u, l.weapon) >= l.perAircraft.value);
  const order: readonly string[] = type === "radar-only" ? ["agm-88"]
    : type === "bunker" ? ["gbu-57", "gbu-31", "jassm-er", "storm-shadow", "rampage", "lora"]
    : type === "ship" ? ["harpoon", ...(standoffFirst ? STANDOFF_FIRST : BOMBS_FIRST)]
    : type === "radar" ? ["agm-88", "gbu-39", "gbu-38", "jassm-er", "gbu-31", "storm-shadow", "rampage", "lora"]
    : standoffFirst ? STANDOFF_FIRST : BOMBS_FIRST;
  return [...order, ...fittingWeapons(loads, type, standoffFirst)].flatMap((id) => { const l = loads.find((x) => x.weapon === id); return l ? [{ id, per: l.perAircraft.value }] : []; });
}

function free(w: World, u: DUnit): number {
  return u.count - busyCount(w, u.id);
}

/** Whether a weapon is made for one kind of target only: anti-ship missiles, missiles against radars. */
function madeFor(id: string, target: "ship" | "radar"): boolean {
  const e = EQUIPMENT_BY_ID.get(id);
  return e?.kind === "missile" && e.target === target;
}

/** Whether a weapon can be used against a target: anti-ship missiles only against ships, missiles against radars only against air defence. */
export function fitsTarget(w: World, weapon: string, t: StrikeTarget): boolean {
  const type = targetType(w, t);
  return (type === "radar" || !madeFor(weapon, "radar")) && (type === "ship" || !madeFor(weapon, "ship"));
}

/** Known enemy air defence that reaches a point. */
export function knownSamsCovering(w: World, side: Side, p: LatLon): Contact[] {
  const out: Contact[] = [];
  for (const c of Object.values(w.intel[side].contacts)) {
    if (c.kind !== "group" || c.goneS !== null || c.destroyedS !== null || !c.equipment || stillThere(c, w.timeS) < 0.3) continue;
    const e = EQUIPMENT_BY_ID.get(c.equipment);
    const env = e?.kind === "air-defence" ? e.envelopes.find((v) => v.threat === "aircraft") : undefined;
    if (env && distanceM(c, p) <= env.rangeKm.value * KM) out.push(c);
  }
  return out.sort((a, b) => distanceM(a, p) - distanceM(b, p));
}

export interface UnitFilter { (u: DUnit): boolean }

/** Units of the side that may take part (the player's countries), ordered by id for stable results. */
function ownUnits(w: World, side: Side, sideOf: SideOf, canUse: UnitFilter): DUnit[] {
  return Object.values(w.deployment.units)
    .filter((u) => !u.move && sideOf(u.mapId) === side && canUse(u) && free(w, u) > 0)
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Earliest arrival of one aircraft of a unit at a point, or null if it cannot get there. */
function earliestArrival(w: World, u: DUnit, p: LatLon, sideOf: SideOf): number | null {
  const r = planFlight(w, { unit: u.id, count: 1, task: "strike", target: p }, sideOf);
  return r.ok ? r.value.missions[0]!.arriveS[r.value.missions[0]!.targetIndex]! : null;
}

/** Units that could fill a role against a target, best (earliest) first. For the planner's "swap unit" menu too. */
export function candidates(w: World, side: Side, sideOf: SideOf, canUse: UnitFilter, t: StrikeTarget, role: StrikeRole): { unit: DUnit; weapon: string | null; per: number; arrive: number }[] {
  const type = targetType(w, t);
  const danger = knownSamsCovering(w, side, t.pos).length > 0;
  const out: { unit: DUnit; weapon: string | null; per: number; arrive: number }[] = [];
  for (const u of ownUnits(w, side, sideOf, canUse)) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (role === "standoff") {
      if (e?.kind !== "ship" || t.kind === "group") continue;
      const wpn = weaponsForTarget(w, u, type, true)[0];
      if (!wpn) continue;
      const p = planLaunch(w, { unit: u.id, weapon: wpn.id, count: 1, target: t.pos }, sideOf);
      if (p.ok) out.push({ unit: u, weapon: wpn.id, per: wpn.per, arrive: p.value.missions[0]!.arriveS[1]! });
      continue;
    }
    if (e?.kind !== "aircraft") continue;
    if (role === "decoy") {
      const l = loadsFor(e.id).find((x) => isDecoy(x.weapon) && weaponStock(w, u, x.weapon) >= x.perAircraft.value);
      const b = w.deployment.bases[u.base];
      if (!l || !b) continue;
      const rel = decoyRelease(b, t.pos);
      const a = earliestArrival(w, u, rel, sideOf);
      if (a !== null) out.push({ unit: u, weapon: l.weapon, per: l.perAircraft.value, arrive: a + decoyFlightS(l.weapon, rel, t.pos) });
      continue;
    }
    if (role === "jam" || role === "hunt") {
      if (role === "jam" ? !e.electronicWarfare : !e.wildWeasel) continue;
      // Planned as it will fly: waiting at the point, which takes more fuel than flying there and back.
      const r = planFlight(w, { unit: u.id, count: 1, task: "recon", target: holdPoint(w, u, t.pos, role), loiterH: (JOINT_RULES.leadMin + JOINT_RULES.stayMin) / 60 }, sideOf);
      if (r.ok) out.push({ unit: u, weapon: null, per: 0, arrive: r.value.missions[0]!.arriveS[r.value.missions[0]!.targetIndex]! });
      continue;
    }
    if (role === "escort") {
      if (e.role !== "fighter") continue;
      const a = earliestArrival(w, u, t.pos, sideOf);
      if (a !== null) out.push({ unit: u, weapon: null, per: 0, arrive: a });
      continue;
    }
    const wpn = weaponsForTarget(w, u, role === "sead" ? "radar-only" : type, danger)[0];
    if (!wpn) continue;
    const a = earliestArrival(w, u, releasePoint(w, u, wpn.id, t.pos), sideOf);
    if (a !== null) out.push({ unit: u, weapon: wpn.id, per: wpn.per, arrive: a });
  }
  // Within an hour of each other, prefer what carries more weapons per aircraft (fewer aircraft at risk).
  const best = Math.min(...out.map((c) => c.arrive));
  const bucket = (c: { arrive: number }) => Math.floor((c.arrive - best) / 3600);
  return out.sort((a, b) => bucket(a) - bucket(b) || b.per - a.per || a.arrive - b.arrive || a.unit.id.localeCompare(b.unit.id));
}

/** What fires or carries the weapon in an attack option. */
export type AttackKind = "aircraft" | "ship" | "launcher" | "drone";

/** One way to attack a target: a unit and one of its weapons, with how many it carries and when it can get there. */
export interface AttackOption {
  unit: DUnit;
  kind: AttackKind;
  /** Package role: aircraft strike (or release decoys), ships and launchers fire from where they are. */
  role: "strike" | "standoff" | "decoy";
  weapon: string;
  /** Weapons per aircraft, or per ship or launcher in one salvo. */
  per: number;
  /** Weapons left where the unit takes them from (its base's store for aircraft and rocket launchers, the country's stock otherwise). */
  stock: number;
  /** Aircraft, ships or launchers ready now. */
  free: number;
  /** Earliest time the weapons can be on the target. */
  arrive: number;
}

const ATTACK_ORDER: Record<AttackKind, number> = { aircraft: 0, ship: 1, launcher: 2, drone: 3 };

/**
 * Every weapon a unit can use against a target, best first: what the player may choose from. Aircraft
 * use the weapons of their load that their base has in store (anti-radar missiles only against air
 * defence, anti-ship missiles only against ships at sea); ships and launchers fire missiles or one-way drones from their country's stock, rocket
 * launchers the missiles in pods of their base (anti-ship missiles only against ships at sea).
 */
export function weaponChoices(w: World, u: DUnit, t: StrikeTarget): { id: string; per: number; stock: number }[] {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (!e) return [];
  const type = targetType(w, t);
  if (e.kind === "aircraft") {
    const best = weaponsForTarget(w, u, type, false).map((x) => x.id);
    const rank = (id: string) => (best.includes(id) ? best.indexOf(id) : best.length);
    return loadsFor(e.id)
      .filter((l) => weaponStock(w, u, l.weapon) >= l.perAircraft.value && (type === "radar" || !madeFor(l.weapon, "radar")) && (type === "ship" || !madeFor(l.weapon, "ship")))
      .sort((a, b) => rank(a.weapon) - rank(b.weapon) || a.weapon.localeCompare(b.weapon))
      .map((l) => ({ id: l.weapon, per: l.perAircraft.value, stock: weaponStock(w, u, l.weapon) }));
  }
  if (e.kind !== "ship" && u.cls !== "launcher") return [];
  if (e.kind === "ship" && cellsLeft(w, u) < 1) return [];
  return weaponsFor(w, u.id)
    .filter((m) => m.kind === "drone" || (m.kind === "missile" && (m.target === "land" || m.target === "bunker" || (m.target === "ship" && type === "ship") || (m.target === "radar" && type === "radar"))))
    .map((m) => ({ id: m.id, per: e.kind === "ship" ? cellsLeft(w, u) : perLauncher(u, m.id), stock: weaponStock(w, u, m.id) }));
}

/**
 * Everything of the side that can attack a target now: each aircraft unit with each weapon it can
 * carry there, each ship with its missiles, each launcher with its missiles or attack drones. Aircraft
 * first, then ships, launchers and drones; soonest first within each.
 */
export function attackOptions(w: World, side: Side, sideOf: SideOf, canUse: UnitFilter, t: StrikeTarget): AttackOption[] {
  const out: AttackOption[] = [];
  for (const u of ownUnits(w, side, sideOf, canUse)) {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (!e || (e.kind !== "aircraft" && e.kind !== "ship" && u.cls !== "launcher")) continue;
    for (const c of weaponChoices(w, u, t)) {
      if (e.kind === "aircraft") {
        const decoy = isDecoy(c.id);
        const b = w.deployment.bases[u.base];
        const rel = decoy && b ? decoyRelease(b, t.pos) : releasePoint(w, u, c.id, t.pos);
        const a = earliestArrival(w, u, rel, sideOf);
        if (a === null) continue;
        const wpn = EQUIPMENT_BY_ID.get(c.id);
        const fly = wpn?.kind === "missile" ? distanceM(rel, t.pos) / (wpn.speedKmh.value / 3.6) : 0;
        out.push({ unit: u, kind: "aircraft", role: decoy ? "decoy" : "strike", weapon: c.id, per: c.per, stock: c.stock, free: free(w, u), arrive: Math.round(a + fly) });
        continue;
      }
      const p = planLaunch(w, { unit: u.id, weapon: c.id, count: 1, target: t.pos }, sideOf);
      if (!p.ok) continue;
      const kind: AttackKind = e.kind === "ship" ? "ship" : EQUIPMENT_BY_ID.get(c.id)?.kind === "drone" ? "drone" : "launcher";
      out.push({ unit: u, kind, role: "standoff", weapon: c.id, per: c.per, stock: c.stock, free: free(w, u), arrive: p.value.missions[0]!.arriveS[1]! });
    }
  }
  return out.sort((a, b) => ATTACK_ORDER[a.kind] - ATTACK_ORDER[b.kind] || a.arrive - b.arrive || a.unit.id.localeCompare(b.unit.id) || a.weapon.localeCompare(b.weapon));
}

/** A strike on one target by one unit with the weapon the player chose: a package of one (the base panel's Mission and Fire). */
export function singleAttack(t: StrikeTarget, unit: DUnit, weapon: string, count: number): Package {
  const role: StrikeRole = unit.cls !== "aircraft" ? "standoff" : isDecoy(weapon) ? "decoy" : "strike";
  return { targets: [t], elements: [{ id: "E1", target: 0, role, unit: unit.id, count, weapon, site: null }], tot: null };
}

/** Where an aircraft lets a weapon go: over the target for bombs, short of it for stand-off missiles. */
export function releasePoint(w: World, u: DUnit, weapon: string, target: LatLon): LatLon {
  const e = EQUIPMENT_BY_ID.get(weapon);
  const b = w.deployment.bases[u.base];
  if (!b || e?.kind !== "missile" || e.rangeKm.value < STRIKE_RULES.standoffKm) return target;
  const D = distanceM(b, target);
  const f = Math.min(0.9, (e.rangeKm.value * STRIKE_RULES.releaseShare * KM) / Math.max(1, D));
  return intermediate(target, b, f);
}

/**
 * Where a jamming aircraft or Wild Weasel waits in a joint attack: on the way from its base, a share of
 * its jamming range (Growlers) or of HARM range (Wild Weasels) short of the target.
 */
export function holdPoint(w: World, u: DUnit, target: LatLon, role: "jam" | "hunt"): LatLon {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  const harm = EQUIPMENT_BY_ID.get("agm-88");
  const km = role === "jam"
    ? (e?.kind === "aircraft" ? e.electronicWarfare?.jamKm.value ?? 0 : 0) * JOINT_RULES.jamShare
    : (harm?.kind === "missile" ? harm.rangeKm.value : 0) * JOINT_RULES.huntShare;
  const b = w.deployment.bases[u.base];
  if (!b || km <= 0) return target;
  return intermediate(target, b, Math.min(0.9, (km * KM) / Math.max(1, distanceM(b, target))));
}

/** How a package is put together: the usual one, or a joint attack with decoys, jamming, Wild Weasels and stealth bombers. */
export type PackageStyle = "usual" | "joint";

/**
 * Suggests a package for the targets: strike flights (several bases, four aircraft each), ship
 * missiles against fixed targets, escorts if enemy fighters are near, and suppression of known air
 * defence that covers a target. A side with no aircraft or ships in reach gets a salvo from its launchers.
 *
 * A joint attack (style "joint", decoys.ts) also sends, for each target, decoys released just ahead of
 * the attack, a pair of jamming aircraft and a pair of Wild Weasels waiting outside the air defence's
 * reach, and prefers stealth aircraft for the strike.
 */
export function suggestPackage(w: World, side: Side, sideOf: SideOf, canUse: UnitFilter, targets: StrikeTarget[], style: PackageStyle = "usual"): Package {
  const elements: Element[] = [];
  const used = new Map<string, number>();
  const left = (u: DUnit) => free(w, u) - (used.get(u.id) ?? 0);
  const take = (u: DUnit, n: number) => used.set(u.id, (used.get(u.id) ?? 0) + n);
  // Weapons already given to earlier elements of this package, by country and weapon.
  const spent = new Map<string, number>();
  // Aircraft and rocket launchers share their base's store; ships and other launchers share the country's stock.
  const pool = (u: DUnit, weapon: string) => fromBase(EQUIPMENT_BY_ID.get(u.equipment), weapon) ? `${u.country}:${u.base}:${weapon}` : `${u.country}:${weapon}`;
  const stockLeft = (u: DUnit, weapon: string) => weaponStock(w, u, weapon) - (spent.get(pool(u, weapon)) ?? 0);
  const spend = (u: DUnit, weapon: string | null, n: number) => { if (weapon) spent.set(pool(u, weapon), (spent.get(pool(u, weapon)) ?? 0) + n); };
  let k = 0;
  const id = () => `E${++k}`;
  const enemyFighters = Object.values(w.deployment.units).filter((u) => {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    return e?.kind === "aircraft" && e.role === "fighter" && sideOf(u.mapId) !== side && sideOf(u.mapId) !== undefined;
  });

  targets.forEach((t, ti) => {
    const first = elements.length;
    let need = aimPointsFor(t);
    // Ship missiles take part of a fixed target.
    if (t.kind !== "group") {
      const ship = candidates(w, side, sideOf, canUse, t, "standoff").find((c) => left(c.unit) > 0);
      if (ship) {
        const missiles = Math.min(STRIKE_RULES.maxShipSalvo, Math.ceil(need * STRIKE_RULES.shipShare), left(ship.unit) * ship.per, stockLeft(ship.unit, ship.weapon!));
        if (missiles > 0) {
          elements.push({ id: id(), target: ti, role: "standoff", unit: ship.unit.id, count: missiles, weapon: ship.weapon, site: null });
          take(ship.unit, Math.ceil(missiles / ship.per));
          spend(ship.unit, ship.weapon, missiles);
          need -= missiles;
        }
      }
    }
    let strikers = 0;
    let flights = 0;
    const strike = candidates(w, side, sideOf, canUse, t, "strike");
    // A joint attack sends the aircraft hardest to see first (keeping the order otherwise).
    const stealthy = (c: { unit: DUnit }) => (EQUIPMENT_BY_ID.get(c.unit.equipment) as { signature?: string } | undefined)?.signature === "stealth";
    for (const c of style === "joint" ? [...strike.filter(stealthy), ...strike.filter((x) => !stealthy(x))] : strike) {
      if (need <= 0 || flights >= STRIKE_RULES.maxFlightsPerTarget) break;
      const n = Math.min(left(c.unit), STRIKE_RULES.maxPerFlight, Math.ceil(need / c.per), Math.floor(stockLeft(c.unit, c.weapon!) / c.per));
      if (n < 1) continue;
      elements.push({ id: id(), target: ti, role: "strike", unit: c.unit.id, count: n, weapon: c.weapon, site: null });
      take(c.unit, n);
      spend(c.unit, c.weapon, n * c.per);
      need -= n * c.per;
      strikers += n;
      flights++;
    }
    // Nothing flies or sails there: missiles and drones from the ground, enough that some get through.
    if (strikers === 0 && need === aimPointsFor(t)) {
      const atSea = !!w.deployment.bases[t.id.replace(/^base:/, "")]?.atSea;
      let want = need * STRIKE_RULES.launcherSalvo;
      const tried = new Set<string>();
      for (const o of attackOptions(w, side, sideOf, canUse, t)) {
        const e = EQUIPMENT_BY_ID.get(o.weapon);
        if (want <= 0) break;
        if ((o.kind !== "launcher" && o.kind !== "drone") || tried.has(o.unit.id) || (atSea && e?.kind === "missile" && e.target !== "ship")) continue;
        tried.add(o.unit.id);
        const n = Math.min(left(o.unit) * o.per, stockLeft(o.unit, o.weapon), want);
        if (n < 1) continue;
        elements.push({ id: id(), target: ti, role: "standoff", unit: o.unit.id, count: n, weapon: o.weapon, site: null });
        take(o.unit, Math.ceil(n / o.per));
        spend(o.unit, o.weapon, n);
        want -= n;
      }
    }
    // A joint attack: jamming aircraft and Wild Weasels first (suppression below takes what is left), then decoys.
    if (style === "joint") {
      const joint: Element[] = [];
      for (const role of ["jam", "hunt"] as const) {
        const c = candidates(w, side, sideOf, canUse, t, role).find((x) => left(x.unit) >= 1);
        if (!c) continue;
        const n = Math.min(left(c.unit), JOINT_RULES.pair);
        joint.push({ id: id(), target: ti, role, unit: c.unit.id, count: n, weapon: null, site: null });
        take(c.unit, n);
      }
      const sites = knownSamsCovering(w, side, t.pos).length;
      const want = Math.min(JOINT_RULES.maxDecoys, Math.max(1, sites) * JOINT_RULES.decoysPerSite);
      const d = candidates(w, side, sideOf, canUse, t, "decoy").find((x) => left(x.unit) >= 1 && stockLeft(x.unit, x.weapon!) >= x.per);
      if (d) {
        const n = Math.min(left(d.unit), STRIKE_RULES.maxPerFlight, Math.ceil(want / d.per), Math.floor(stockLeft(d.unit, d.weapon!) / d.per));
        joint.unshift({ id: id(), target: ti, role: "decoy", unit: d.unit.id, count: n, weapon: d.weapon, site: null });
        take(d.unit, n);
        spend(d.unit, d.weapon, n * d.per);
      }
      // Listed in the order they go in: decoys, jamming, Wild Weasels, then the attack.
      elements.splice(first, 0, ...joint);
    }
    // Suppress known air defence covering the target.
    for (const site of knownSamsCovering(w, side, t.pos).slice(0, STRIKE_RULES.maxSeadSites)) {
      const st = targetFromContact(site);
      const c = candidates(w, side, sideOf, canUse, st, "sead").find((x) => left(x.unit) >= 1 && stockLeft(x.unit, x.weapon!) >= x.per);
      if (!c) continue;
      const n = Math.min(left(c.unit), STRIKE_RULES.seadAircraft, Math.floor(stockLeft(c.unit, c.weapon!) / c.per));
      spend(c.unit, c.weapon, n * c.per);
      elements.push({ id: id(), target: ti, role: "sead", unit: c.unit.id, count: n, weapon: c.weapon, site: { id: site.id, name: site.name, pos: { lat: site.lat, lon: site.lon } } });
      take(c.unit, n);
    }
    // Escorts when enemy fighters could reach the target.
    const threat = enemyFighters.some((u) => {
      const b = w.deployment.bases[u.base];
      return b && distanceM(b, t.pos) <= STRIKE_RULES.escortThreatKm * KM;
    });
    if (threat && strikers > 0) {
      let n = Math.ceil(strikers / 4) * STRIKE_RULES.escortsPerFour;
      for (const c of candidates(w, side, sideOf, canUse, t, "escort")) {
        if (n <= 0) break;
        const m = Math.min(left(c.unit), n, STRIKE_RULES.maxPerFlight);
        if (m < 1) continue;
        elements.push({ id: id(), target: ti, role: "escort", unit: c.unit.id, count: m, weapon: null, site: null });
        take(c.unit, m);
        n -= m;
      }
    }
  });
  // Numbered in the order listed.
  return { targets, elements: elements.map((e, i) => ({ ...e, id: `E${i + 1}` })), tot: null };
}

// ------------------------------------------------------------------ planning the missions

interface ElementResult { missions: Mission[]; arrive: number; weapons: number; why: string }

/** Plans one element on a world (with its time on target, or as early as possible). */
function planElement(w: World, pkg: Package, el: Element, sideOf: SideOf, tot: number | undefined, op: string): Outcome<ElementResult> {
  const t = pkg.targets[el.target];
  const u = w.deployment.units[el.unit];
  if (!t || !u) return { ok: false, reason: "Unknown target or unit." };
  const unitName = u.name;
  if (el.role === "standoff") {
    const r = planLaunch(w, { unit: el.unit, weapon: el.weapon ?? "", count: el.count, target: t.pos, ...(tot !== undefined ? { tot } : {}) }, sideOf);
    if (!r.ok) return { ok: false, reason: `${unitName}: ${r.reason}` };
    const m = r.value.missions[0]!;
    const aim: Aim = { targetId: t.id, name: t.name, pos: t.pos, weapon: m.equipment, weapons: el.count };
    const named = { ...m, op, opTarget: t.id, role: el.role, aim, name: `${op} · Missiles ${m.id}: ${el.count} × ${eqName(m.equipment)}` };
    return { ok: true, why: m.why, value: { missions: [named], arrive: m.arriveS[1]!, weapons: el.count, why: m.why } };
  }
  if (el.role === "decoy" || isDecoy(el.weapon)) return planDecoys(w, t, u, el, sideOf, tot, op);
  if (el.role === "jam" || el.role === "hunt") return planHold(w, t, u, el, el.role, sideOf, tot, op);
  const aimAt = el.role === "sead" && el.site ? el.site.pos : t.pos;
  const aimName = el.role === "sead" && el.site ? el.site.name : t.name;
  const aimId = el.role === "sead" && el.site ? el.site.id : t.id;
  const wpn = el.weapon ? EQUIPMENT_BY_ID.get(el.weapon) : undefined;
  const release = el.weapon ? releasePoint(w, u, el.weapon, aimAt) : aimAt;
  const standoff = !!wpn && wpn.kind === "missile" && (release.lat !== aimAt.lat || release.lon !== aimAt.lon);
  const weaponFlight = standoff && wpn?.kind === "missile" ? distanceM(release, aimAt) / (wpn.speedKmh.value / 3.6) : 0;
  const per = el.weapon ? loadsFor(u.equipment).find((l) => l.weapon === el.weapon)?.perAircraft.value ?? 0 : 0;
  const stock = el.weapon ? weaponStock(w, u, el.weapon) : 0;
  const weapons = el.weapon ? Math.min(el.count * per, stock) : 0;
  if (el.weapon && weapons < 1) {
    const atBase = EQUIPMENT_BY_ID.get(u.equipment)?.kind === "aircraft" && isAirWeapon(el.weapon);
    return { ok: false, reason: atBase
      ? `${unitName}: no ${eqName(el.weapon)} stored at ${w.deployment.bases[u.base]?.name}. Fly some there with cargo aircraft (C-17 or C-5).`
      : `${unitName}: no ${eqName(el.weapon)} left in ${w.deployment.countries[u.country]?.name}'s stock.` };
  }
  const task = el.role === "escort" ? "patrol" as const : "strike" as const;
  const r = planFlight(w, {
    unit: el.unit, count: el.count, task, target: release,
    ...(el.role === "escort" ? { loiterH: 0.25 } : {}),
    ...(tot !== undefined ? { tot: Math.round(tot - weaponFlight - (el.role === "escort" ? 300 : 0)) } : {}),
  }, sideOf);
  if (!r.ok) return { ok: false, reason: `${unitName}: ${r.reason}` };
  const [main, ...rest] = r.value.missions as [Mission, ...Mission[]];
  const label = el.role === "strike" ? "Strike" : el.role === "sead" ? "Suppression" : "Escort";
  const aim: Aim | null = el.weapon ? { targetId: aimId, name: aimName, pos: aimAt, weapon: el.weapon, weapons, ...(standoff ? { released: true } : {}) } : null;
  const plane: Mission = {
    ...main, op, opTarget: t.id, role: el.role, aim,
    name: `${op} · ${label} ${main.id}: ${el.count} × ${eqName(main.equipment)}`,
    labels: main.labels.map((l, i) => (i === main.targetIndex ? (standoff ? "Release point" : el.role === "escort" ? "Escort point" : "Target") : l)),
  };
  const out: Mission[] = [plane, ...rest.map((m) => ({ ...m, op, opTarget: t.id, name: `${op} · ${m.name}` }))];
  // Escorts arrive five minutes ahead; report them against the package time.
  let arrive = plane.arriveS[plane.targetIndex]! + (el.role === "escort" ? 300 : 0);
  if (standoff && aim) {
    // The weapons fly on from the release point to the target as their own mission.
    const relS = plane.arriveS[plane.targetIndex]!;
    const id = `M${Math.max(w.nextId, ...out.map((m) => Number(m.id.slice(1)) + 1))}`;
    arrive = relS + Math.round(weaponFlight);
    out.push({
      ...plane, id, kind: "missile", task: "launch", role: el.role, equipment: el.weapon!, count: weapons,
      name: `${op} · ${eqName(el.weapon!)} ${id}: ${weapons} from ${plane.id}`,
      waypoints: [release, aimAt], arriveS: [relS, arrive], leaveS: [relS, arrive], labels: ["Release point", "Target"], targetIndex: 1,
      orderedS: w.timeS, freeS: w.timeS, busyUnits: 0, minFuel: null, fuel: null, refuelAt: [], tanker: null, oneWay: true,
      why: `${weapons} × ${eqName(el.weapon!)} released ${Math.round(distanceM(release, aimAt) / KM)} km from the target.`,
      aim: { ...aim, released: false }, parent: plane.id,
    });
  }
  return { ok: true, why: plane.why, value: { missions: out, arrive, weapons, why: plane.why } };
}

/**
 * Decoys: the aircraft flies to the release point; the decoys fly on as their own mission, reach the
 * target DECOY_RULES.aheadS before the time on target, and circle over it until their fuel runs out.
 */
function planDecoys(w: World, t: StrikeTarget, u: DUnit, el: Element, sideOf: SideOf, tot: number | undefined, op: string): Outcome<ElementResult> {
  const weapon = el.weapon ?? "";
  const b = w.deployment.bases[u.base];
  const per = loadsFor(u.equipment).find((l) => l.weapon === weapon)?.perAircraft.value ?? 0;
  const weapons = Math.min(el.count * per, weaponStock(w, u, weapon));
  if (!b || !isDecoy(weapon)) return { ok: false, reason: `${u.name}: it carries no decoys.` };
  if (weapons < 1) return { ok: false, reason: `${u.name}: no ${eqName(weapon)} stored at ${b.name}. Fly some there with cargo aircraft (C-17 or C-5).` };
  const release = decoyRelease(b, t.pos);
  const flyS = decoyFlightS(weapon, release, t.pos);
  const r = planFlight(w, {
    unit: el.unit, count: el.count, task: "strike", target: release,
    ...(tot !== undefined ? { tot: tot - DECOY_RULES.aheadS - flyS } : {}),
  }, sideOf);
  if (!r.ok) return { ok: false, reason: `${u.name}: ${r.reason}` };
  const [main, ...rest] = r.value.missions as [Mission, ...Mission[]];
  const aim: Aim = { targetId: t.id, name: t.name, pos: t.pos, weapon, weapons, released: true };
  const plane: Mission = {
    ...main, op, opTarget: t.id, role: "decoy", aim,
    name: `${op} · Decoys ${main.id}: ${el.count} × ${eqName(main.equipment)}`,
    labels: main.labels.map((l, i) => (i === main.targetIndex ? "Decoy release" : l)),
  };
  const out: Mission[] = [plane, ...rest.map((m) => ({ ...m, op, opTarget: t.id, name: `${op} · ${m.name}` }))];
  const relS = plane.arriveS[plane.targetIndex]!;
  const arrive = relS + flyS;
  const end = decoyEndS(weapon, relS, flyS);
  const id = `M${Math.max(w.nextId, ...out.map((m) => Number(m.id.slice(1)) + 1))}`;
  out.push({
    ...plane, id, kind: "missile", task: "launch", role: "decoy", equipment: weapon, count: weapons,
    name: `${op} · Decoys ${id}: ${weapons} × ${eqName(weapon)} from ${plane.id}`,
    waypoints: [release, t.pos, t.pos], arriveS: [relS, arrive, end], leaveS: [relS, end, end], labels: ["Released", "Over the target", "Out of fuel"], targetIndex: 1,
    orderedS: w.timeS, freeS: w.timeS, busyUnits: 0, minFuel: null, fuel: null, refuelAt: [], tanker: null, oneWay: true,
    why: `${weapons} × ${eqName(weapon)} released ${Math.round(distanceM(release, t.pos) / KM)} km from ${t.name}. They get there just before the attack and circle over it until ${clockText(end, w)}, looking like fighters on the enemy's radar.`,
    aim: { ...aim, released: false }, parent: plane.id,
  });
  return { ok: true, why: plane.why, value: { missions: out, arrive: arrive + DECOY_RULES.aheadS, weapons, why: plane.why } };
}

/** Jamming aircraft or Wild Weasels: wait outside the air defence's reach from before the time on target until after it. */
function planHold(w: World, t: StrikeTarget, u: DUnit, el: Element, role: "jam" | "hunt", sideOf: SideOf, tot: number | undefined, op: string): Outcome<ElementResult> {
  const hold = holdPoint(w, u, t.pos, role);
  const lead = JOINT_RULES.leadMin * 60;
  const r = planFlight(w, {
    unit: el.unit, count: el.count, task: "recon", target: hold, loiterH: (JOINT_RULES.leadMin + JOINT_RULES.stayMin) / 60,
    ...(tot !== undefined ? { tot: tot - lead } : {}),
  }, sideOf);
  if (!r.ok) return { ok: false, reason: `${u.name}: ${r.reason}` };
  const [main, ...rest] = r.value.missions as [Mission, ...Mission[]];
  const km = Math.round(distanceM(hold, t.pos) / KM);
  const does = role === "jam"
    ? "jamming the radars there, and firing HARMs at any radar that tracks your aircraft or decoys"
    : "listening for radars, and firing HARMs first at any that switch on to track your aircraft or decoys";
  const plane: Mission = {
    ...main, op, opTarget: t.id, role, aim: null,
    name: `${op} · ${role === "jam" ? "Jamming" : "Wild Weasels"} ${main.id}: ${el.count} × ${eqName(main.equipment)}`,
    labels: main.labels.map((l, i) => (i === main.targetIndex ? (role === "jam" ? "Jamming point" : "Hunting point") : l)),
    why: `${main.why} Waits ${km} km from ${t.name} from ${JOINT_RULES.leadMin} min before the time on target until ${JOINT_RULES.stayMin} min after, ${does}.`,
  };
  const out: Mission[] = [plane, ...rest.map((m) => ({ ...m, op, opTarget: t.id, name: `${op} · ${m.name}` }))];
  return { ok: true, why: plane.why, value: { missions: out, arrive: plane.arriveS[plane.targetIndex]! + lead, weapons: 0, why: plane.why } };
}

const eqName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;

/** Works out every mission of a package so all arrive at one time on target, with warnings. */
export function planPackage(w: World, side: Side, pkg: Package, sideOf: SideOf): Outcome<PackagePlan> {
  if (pkg.targets.length === 0) return { ok: false, reason: "Pick at least one target." };
  if (pkg.elements.length === 0) return { ok: false, reason: "No aircraft, ships or weapons of yours can reach these targets." };
  for (const x of pkg.targets) {
    const gone = ownerThatLeft(w, x.id);
    if (gone) return { ok: false, reason: `${gone} left the war: ${x.name} may not be attacked any more.` };
  }
  const op = `Op ${opNumber(w)}`;
  // 1. The earliest each element can make, planned one after another so tankers are shared fairly.
  let earliest = w.timeS;
  let wk = w;
  for (const el of pkg.elements) {
    const r = planElement(wk, pkg, el, sideOf, undefined, op);
    if (!r.ok) return r;
    earliest = Math.max(earliest, r.value.arrive);
    wk = launch(wk, { missions: r.value.missions, warnings: [], why: "" });
  }
  earliest = Math.ceil(earliest / 60) * 60;
  // 2. Plan them again with one time on target. If a tanker cannot be in two places, try a little later.
  let lastReason = "";
  for (let extra = 0; extra <= 6 * 3600; extra += 900) {
    const tot = Math.max(earliest, pkg.tot ?? 0) + extra;
    const r = timed(w, pkg, sideOf, tot, op);
    if (!r.ok) { lastReason = r.reason; continue; }
    const { missions, els } = r.value;
    const late = extra > 0 ? [`Time on target moved ${extra / 60} min later than asked: tankers were needed in two places.`] : [];
    const warnings = [...late, ...packageWarnings(w, side, pkg, missions, sideOf, tot)];
    const nAircraft = missions.filter((m) => m.kind === "flight" && m.role).reduce((n, m) => n + m.count, 0);
    const nWeapons = els.reduce((n, e) => n + e.weapons, 0);
    const bases = new Set(missions.filter((m) => m.role).map((m) => w.deployment.units[m.unit]?.base));
    const why = `${nAircraft} aircraft and ${nWeapons} weapons from ${bases.size} base${bases.size === 1 ? "" : "s"}, all on target at ${clockText(tot, w)}.`;
    return { ok: true, why, value: { missions, tot, earliest, warnings, elements: els, why } };
  }
  return { ok: false, reason: lastReason || "The package cannot be timed." };
}

function timed(w: World, pkg: Package, sideOf: SideOf, tot: number, op: string): Outcome<{ missions: Mission[]; els: PackagePlan["elements"] }> {
  let wk = w;
  const missions: Mission[] = [];
  const els: PackagePlan["elements"] = [];
  for (const el of pkg.elements) {
    const r = planElement(wk, pkg, el, sideOf, tot, op);
    if (!r.ok) return r;
    if (Math.abs(r.value.arrive - tot) > 120) {
      return { ok: false, reason: `${wk.deployment.units[el.unit]?.name} cannot make ${clockText(tot, w)}: a tanker it needs is busy. Choose a later time on target or remove a flight.` };
    }
    wk = launch(wk, { missions: r.value.missions, warnings: [], why: "" });
    missions.push(...r.value.missions);
    els.push({ id: el.id, mission: r.value.missions[0]!.id, weapons: r.value.weapons, why: r.value.why });
  }
  return { ok: true, why: "", value: { missions, els } };
}

function opNumber(w: World): number {
  let n = 0;
  for (const m of Object.values(w.missions)) if (m.op?.startsWith("Op ")) n = Math.max(n, Number(m.op.slice(3)) || 0);
  return n + 1;
}

/** What the player should know before launching: air defence on the way, neutral airspace, old target information. */
function packageWarnings(w: World, side: Side, pkg: Package, missions: Mission[], sideOf: SideOf, tot: number): string[] {
  const out: string[] = [];
  const sams = new Map<string, number>();
  const neutral = new Set<string>();
  for (const m of missions) {
    if (m.kind !== "flight") continue;
    if (m.role === "strike" || m.role === "escort" || m.role === "decoy" || m.role === "jam" || m.role === "hunt") {
      for (const name of knownDanger(w, side, m).threats) sams.set(name, (sams.get(name) ?? 0) + 1);
    }
    for (const id of neutralOver(m.waypoints, sideOf)) neutral.add(id);
  }
  if (sams.size) out.push(`Flights pass within reach of known air defence: ${[...sams.keys()].join(", ")}. From step 8 it will shoot back; suppression flights and stand-off weapons help.`);
  if (neutral.size) out.push(`Routes cross neutral airspace: ${[...neutral].map((id) => COUNTRY_BY_ID.get(id)?.name ?? id).join(", ")}. It is closed unless they agree.`);
  for (const t of pkg.targets) {
    const c = w.intel[side].contacts[t.id];
    if (c && c.destroyedS !== null) out.push(`${t.name} was reported destroyed at ${clockText(c.destroyedS, w)}: there is nothing left to hit.`);
    else if (t.kind === "group" && c) {
      if (c.goneS !== null) out.push(`${t.name} has moved since it was seen: the strike will hit an empty place. Find it again first.`);
      else if (stillThere(c, tot) < STRIKE_RULES.oldInfo) out.push(`${t.name} was seen ${Math.round((w.timeS - c.seenS) / 360) / 10} h ago; by ${clockText(tot, w)} there is only ${Math.round(stillThere(c, tot) * 100)}% chance it is still there. Strike sooner or look again.`);
      if (c.errorKm > STRIKE_RULES.hitKm) {
        // Bombs dropped by Wild Weasels: their targeting pod searches around the fix.
        const els = pkg.elements.filter((el) => pkg.targets[el.target] === t && el.weapon);
        const podded = t.cls === "air-defence" && els.length > 0 && els.every((el) => {
          const kit = weaselKit(w.deployment.units[el.unit]?.equipment ?? "");
          const wpn = EQUIPMENT_BY_ID.get(el.weapon!);
          return !!kit && c.errorKm <= kit.podKm.value && el.role === "strike" && !(wpn?.kind === "missile" && (wpn.target === "radar" || wpn.rangeKm.value >= STRIKE_RULES.standoffKm));
        });
        out.push(podded
          ? `${t.name} is known only within ${Math.round(c.errorKm * 10) / 10} km (radar signals). The Wild Weasels' targeting pod will search around the fix and guide the bombs onto it.`
          : `${t.name} is known only within ${Math.round(c.errorKm)} km (radar signals). Most weapons will miss; look with a drone or satellite first.`);
      }
    }
    if (t.kind === "point") out.push(`${t.name} is a point on the map, not a target you have found.`);
  }
  for (const el of pkg.elements) {
    if (!el.weapon) continue;
    const u = w.deployment.units[el.unit];
    const per = el.role === "standoff" ? 1 : loadsFor(u?.equipment ?? "").find((l) => l.weapon === el.weapon)?.perAircraft.value ?? 0;
    const want = el.count * per;
    const have = u ? weaponStock(w, u, el.weapon) : 0;
    if (want > have) out.push(`${u?.name}: only ${have} ${eqName(el.weapon)} left; it carries ${have}, not ${want}.`);
  }
  return out;
}

/** Map ids of neutral countries a route flies over. */
export function neutralOver(points: readonly LatLon[], sideOf: SideOf): string[] {
  const out = new Set<string>();
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!, b = points[i + 1]!;
    const n = Math.max(2, Math.ceil(distanceM(a, b) / 40_000));
    for (let k = 1; k < n; k++) {
      const p = intermediate(a, b, k / n);
      const c = countryAt(p.lat, p.lon);
      if (c && !sideOf(c.id)) out.add(c.id);
    }
  }
  return [...out].sort();
}

/** Plans and launches a package. */
export function orderPackage(w: World, side: Side, pkg: Package, sideOf: SideOf): Outcome<World> {
  const p = tooEarly(w) ?? planPackage(w, side, pkg, sideOf);
  if (!p.ok) return p;
  const plan: Plan = { missions: p.value.missions, warnings: p.value.warnings, why: p.value.why };
  return { ok: true, value: launch(w, plan), why: p.value.why };
}

// ------------------------------------------------------------------ what happens at the target

/** Whether a mission delivers weapons itself (a stand-off weapon's own mission does it for the aircraft). */
function delivers(m: Mission): boolean {
  return !!m.aim && !m.aim.released && m.result === null && !m.cancelled && !isTorpedo(m);
}

/** Strikes that reach their target during this tick: roll each weapon, destroy what is hit, tell both sides. */
export function strikeTick(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  const busy = new Map<string, number>();
  const arriving = Object.values(w.missions)
    .filter((m0) => delivers(m0) && m0.arriveS[m0.targetIndex]! <= t && m0.arriveS[m0.targetIndex]! > t - RECON_RULES.tickS)
    // Decoys first: they arrive just ahead of the attack, and the air defence fires at them before the rest.
    .sort((a, b) => Number(isDecoy(b.equipment)) - Number(isDecoy(a.equipment)) || a.arriveS[a.targetIndex]! - b.arriveS[b.targetIndex]! || Number(a.id.slice(1)) - Number(b.id.slice(1)));
  for (const m0 of arriving) {
    const at = m0.arriveS[m0.targetIndex]!;
    if (m0.lost && m0.lost.s <= at) continue;
    const parent = m0.parent ? world.missions[m0.parent] : undefined;
    if (parent?.lost && parent.lost.s <= m0.leaveS[0]!) continue; // the aircraft never released them
    if (m0.kind === "missile" && isDecoy(m0.equipment)) {
      const d = defend(world, m0, at, sideOf, busy);
      world = decoysArrive(d.world, m0, at, d.through, d.summary, d.lines, d.intercepts);
      continue;
    }
    // Missiles and drones meet the defending side's air defence first (step 8).
    if (m0.kind === "missile") {
      const d = defend(world, m0, at, sideOf, busy);
      world = { ...d.world, missions: { ...d.world.missions, [m0.id]: { ...m0, defence: d.lines, ...(d.intercepts.groups.length ? { intercepts: d.intercepts } : {}) } } };
      world = resolve(world, world.missions[m0.id]!, at, sideOf, d.through, d.summary);
    } else {
      world = resolve(world, m0, at, sideOf, m0.aim!.weapons, "");
    }
    const report = world.missions[m0.id]?.report;
    if (report?.baseId && report.hits > 0 && report.parts.length) {
      world = groundFlights(world, report.baseId, t, sideOf);
      world = afterHits(world, report.baseId, report.hits, repairSize(m0.aim!.weapon), m0.side, at, sideOf);
    }
  }
  return world;
}

/**
 * Decoys over the target: the air defence fired at them as at aircraft (defend). Nothing is hit. The
 * crews' report says how many shots they drew; when none are left, they stop drawing fire.
 */
function decoysArrive(w: World, m: Mission, at: number, through: number, summary: string, lines: string[], intercepts: Mission["intercepts"]): World {
  const aim = m.aim!;
  const end = m.arriveS[m.arriveS.length - 1]!;
  const fired = intercepts?.groups.reduce((k, g) => k + g.shots.reduce((x, s) => x + s.fired, 0), 0) ?? 0;
  const result = `${aim.weapons} × ${eqName(aim.weapon)} over ${aim.name} at ${clockText(at, w)}: ${summary}.${through > 0 ? ` The rest circle over it until ${clockText(end, w)}, drawing the radars' attention from your aircraft.` : " None are left to draw fire."}`;
  const lost = through < 1 ? { s: at, pos: aim.pos, why: "All the decoys were shot down or failed." } : null;
  const missions = { ...w.missions, [m.id]: { ...m, result, defence: lines, lost, ...(intercepts?.groups.length ? { intercepts } : {}) } };
  if (m.parent && missions[m.parent]) missions[m.parent] = { ...missions[m.parent]!, result };
  let world: World = { ...w, missions };
  world = addNote(world, m.side, at, `${m.op ?? m.name}: ${result} (crew report)`);
  if (fired > 0) world = addNote(world, m.side === "A" ? "B" : "A", at, `Air defence near ${aim.name} fired ${fired} interceptor${fired === 1 ? "" : "s"} at ${aim.weapons} aircraft on radar. They were decoys.`);
  return world;
}

/** A base that was just closed: flights and launches that had not left yet, and would have before it opens again, are called off. */
function groundFlights(w: World, baseId: string, t: number, sideOf: SideOf): World {
  let world = w;
  let stopped = 0;
  for (const m of Object.values(w.missions)) {
    const u = w.deployment.units[m.unit];
    if (!u || u.base !== baseId || u.move || m.kind === "tanker" || m.parent || m.cancelled || m.leaveS[0]! <= t) continue;
    const until = closedFor(w, baseId, u.cls, t);
    if (u.cls === "ship" || until === null || m.leaveS[0]! >= until) continue;
    const before = world;
    world = callHome(world, m.id, `Called off: ${w.deployment.bases[baseId]!.name} was hit and is closed until about ${clockText(until, w)}.`);
    if (world !== before) stopped++;
  }
  const b = w.deployment.bases[baseId];
  const side = b ? sideOf(w.deployment.countries[b.country]?.mapId ?? "") : undefined;
  if (stopped && side) world = addNote(world, side, t, `${stopped} mission${stopped === 1 ? "" : "s"} from ${b!.name} called off: the base is closed.`);
  return world;
}

/** What a hit on a part of a base can destroy. */
type PartEffect = "aircraft" | "ships" | "radars" | "store" | "vehicles" | "guns" | null;

/**
 * What each kind of base is made of: the parts weapons land on, with weights (a share of the base's
 * aim points each). Game values, so the report can say where hits landed and what they destroyed.
 */
export const BASE_PARTS: Readonly<Record<string, readonly (readonly [string, number, PartEffect])[]>> = {
  air: [["Runway and taxiways", 2, null], ["Aircraft shelters and parking", 2, "aircraft"], ["Weapons store", 1, "store"], ["Fuel store", 1, null], ["Hangars and workshops", 1, null], ["Command and operations", 1, null]],
  naval: [["Piers and ships in port", 2, "ships"], ["Missile and ammunition stores", 1, "store"], ["Fuel store", 1, null], ["Workshops", 1, null], ["Command", 1, null]],
  missile: [["Launch pads", 2, null], ["Tunnels and missile stores", 2, null], ["Workshops", 1, null], ["Command", 1, null]],
  "air-defence": [["Radar positions", 2, "radars"], ["Launcher positions", 1, null], ["Command", 1, null]],
  army: [["Barracks", 2, null], ["Vehicle parks", 2, null], ["Stores", 1, null], ["Command", 1, null]],
  artillery: [["Gun and launcher positions", 3, "guns"], ["Ammunition stores", 1, "store"], ["Vehicle parks", 1, null], ["Command", 1, null]],
  command: [["Command buildings", 2, null], ["Communications", 1, null], ["Bunker", 1, null]],
  nuclear: [["Underground halls", 4, null], ["Entrances and tunnels", 2, null], ["Power and support buildings", 2, null]],
  front: [["Tanks and vehicles", 5, "vehicles"], ["Artillery positions", 3, "guns"], ["Supply dumps", 2, null], ["Field command posts", 1, null]],
  oil: [["Storage tanks", 3, null], ["Processing plant", 2, null], ["Loading terminal", 1, null]],
};

/** Parts of a base right now: its kind's parts, plus parking, radars or piers where there are aircraft, radars or ships. A group at sea is all ships. */
function partsOf(w: World, baseId: string): { name: string; weight: number; effect: PartEffect }[] {
  const b = w.deployment.bases[baseId];
  if (!b) return [];
  if (b.atSea) return [{ name: "Ships", weight: 1, effect: "ships" }];
  const here = Object.values(w.deployment.units).filter((u) => u.base === baseId && !u.move && u.count > 0);
  const list = (BASE_PARTS[b.kind] ?? BASE_PARTS["army"]!).map(([name, weight, effect]) => ({ name, weight, effect }));
  const has = (e: PartEffect) => list.some((p) => p.effect === e);
  if (!has("aircraft") && here.some((u) => u.cls === "aircraft")) list.push({ name: "Aircraft parking", weight: 1, effect: "aircraft" });
  if (!has("radars") && here.some((u) => EQUIPMENT_BY_ID.get(u.equipment)?.kind === "radar")) list.push({ name: "Radars", weight: 1, effect: "radars" });
  if (!has("ships") && here.some((u) => u.cls === "ship")) list.push({ name: "Piers and ships in port", weight: 1, effect: "ships" });
  return list;
}

const pickWeighted = <T,>(items: readonly T[], weight: (x: T) => number, r: number): T | undefined => {
  const total = items.reduce((n, x) => n + weight(x), 0);
  let at = r * total;
  for (const x of items) { at -= weight(x); if (at < 0) return x; }
  return items[items.length - 1];
};

/** How one weapon of a country performs: chance to hit its aim point when the target is there, aim points per hit, and why. */
export function weaponEffect(weaponId: string, country: string, bomb: boolean): { p: number; points: number; why: string; lethalM: number | null; light?: true } {
  const weapon = EQUIPMENT_BY_ID.get(weaponId);
  const antiRadar = weapon?.kind === "missile" && weapon.target === "radar";
  const base = antiRadar ? STRIKE_RULES.pHitAntiRadar : STRIKE_RULES.pHit;
  if (STRIKE_RULES.gameValueCountries.includes(country)) return { p: base, points: 1, why: `${Math.round(base * 100)}% per weapon that arrives`, lethalM: null };
  const wh = weapon && "warheadKg" in weapon && weapon.warheadKg ? weapon.warheadKg.value : STRIKE_RULES.aimPointKg;
  const points = Math.round((wh / STRIKE_RULES.aimPointKg) ** (2 / 3) * 100) / 100;
  const cep = weapon?.kind === "missile" ? weapon.cepM?.value : undefined;
  if (cep === undefined || antiRadar) return { p: base, points, why: `${Math.round(base * 100)}% per weapon that arrives (no published accuracy)`, lethalM: null };
  const lethalM = STRIKE_RULES.lethalK * Math.cbrt(wh);
  const within = 1 - 0.5 ** ((lethalM / cep) ** 2);
  const p = within * (bomb ? STRIKE_RULES.bombWorks : 1);
  const why = `${Math.round(p * 100)}% per weapon that arrives: a ${Math.round(wh)} kg warhead destroys what is within about ${Math.round(lethalM)} m, and with half of them landing within ${cep} m, ${Math.round(within * 100)}% land that close${bomb ? `; ${Math.round(STRIKE_RULES.bombWorks * 100)}% of guided bombs work` : ""}`;
  return { p, points, why, lethalM };
}

/** The same for rockets fired at ships at sea. */
function rocketEffect(warheadKg: number): ReturnType<typeof weaponEffect> & { light: true } {
  const p = BOAT_RULES.rocketHit, points = Math.round(Math.min(1, warheadKg / BOAT_RULES.fullHitKg) * 100) / 100;
  return { p, points, lethalM: null, light: true, why: `${Math.round(p * 100)}% per rocket that arrives: they are unguided and fired from a moving boat; each hit counts as ${points} of a missile hit` };
}

function resolve(w: World, m: Mission, at: number, sideOf: SideOf, weapons: number, defended: string): World {
  const aim = m.aim!;
  const weapon = EQUIPMENT_BY_ID.get(aim.weapon);
  const antiRadar = weapon?.kind === "missile" && weapon.target === "radar";
  // Unguided rockets fired at ships from a moving boat: few hit, and each counts only by its small warhead.
  const atShips = !!w.deployment.bases[aim.targetId.replace(/^base:/, "")]?.atSea;
  const perf = weapon?.kind === "missile" && weapon.threat === "rocket" && atShips ? rocketEffect(weapon.warheadKg.value) : weaponEffect(aim.weapon, m.country, m.kind === "flight" || !!m.bomb);
  const p = perf.p;
  const target = enemyTargets(w, m.side, sideOf, at).find((x) => x.id === aim.targetId);
  let located = 1;
  let where = "";
  let sent = "";
  if (!target) {
    const gone = ownerThatLeft(w, aim.targetId);
    where = gone ? `${gone} had left the war, so they were not used` : aim.targetId.startsWith("point:") ? "nothing of the enemy's was there" : "the target was already destroyed or gone";
    located = 0;
  } else if (target.kind === "group") {
    // The group moved, and a sensor of the network saw it at its new place: sent there in flight.
    const r = target.decoy ? null : redirectFor(w, m, w.intel[m.side].contacts[aim.targetId], at);
    if (r) sent = ` The group had moved ${Math.round(r.km)} km; ${r.by} saw it there at ${clockText(r.seenS, w)}, and the new place was sent ${r.how}.`;
    const d = distanceM(target.pos, r?.pos ?? aim.pos) / KM;
    // A sea patrol drone low over the group measures its place by laser, and bombers of its network get it before they drop.
    const laser = !antiRadar && !target.decoy && m.kind === "flight" && d > STRIKE_RULES.hitKm && d <= SEA_RULES.laserFollowKm ? laserOn(w, m.country, m.side, target, at) : null;
    // A Wild Weasel's targeting pod, pointed at the fix, finds an air defence site nearby and guides bombs dropped over it onto it.
    const podKm = !antiRadar && !r && !target.decoy && target.cls === "air-defence" && m.kind === "flight" ? weaselKit(m.equipment)?.podKm.value ?? 0 : 0;
    if (antiRadar && target.emits && d <= STRIKE_RULES.antiRadarKm) located = 1;
    else if (d <= STRIKE_RULES.hitKm) located = 1;
    else if (laser) { located = 1; sent = ` The group had driven ${d.toFixed(1)} km. The ${laser.name} (${laser.id}) kept it in view and measured its new place by laser for the bombers.`; }
    else if (d <= podKm) { located = 1; sent = ` Its targeting pod found the battery ${d.toFixed(1)} km from the fix and the bombs were guided onto it.`; }
    else if (d <= STRIKE_RULES.nearKm) { located = STRIKE_RULES.nearShare; where = `the group was ${d.toFixed(1)} km from the aim point`; }
    else { located = 0; where = `the group was ${Math.round(d)} km from where it was believed to be`; }
  } else if (w.deployment.bases[target.baseId]?.atSea) {
    const r = redirectFor(w, m, w.intel[m.side].contacts[aim.targetId], at);
    if (r) sent = ` The ships had sailed ${Math.round(r.km)} km; ${r.by} tracked them, and their new place was sent ${r.how}.`;
    const d = distanceM(target.pos, r?.pos ?? aim.pos) / KM;
    if (d > STRIKE_RULES.shipSeekKm) { located = 0; where = `the ships had sailed ${Math.round(d)} km from the aim point`; }
  }
  let hits = 0;
  for (let i = 0; i < weapons; i++) if (roll(w.seed, "hit", m.id, i) < p * located) hits++;
  /** What the crews see is left of a hidden group after the strike, and whether a group of ships at sea has none left. */
  let groupLeft: number | null = null;
  let seaGroupGone = false;
  const chance = Math.round(p * located * 100);
  let effect = "";
  let losses = w.losses, damage = w.damage, units = w.deployment.units, depots = w.depots, stocks = w.stocks, shipHits = w.shipHits ?? {}, decoysHit = w.decoysHit;
  let repairs = w.repairs?.[target?.baseId ?? ""];
  const outOfAction = [...(w.outOfAction ?? [])];
  const report: DamageReport = {
    target: aim.name, targetId: aim.targetId, baseId: target?.baseId ?? null, arrived: weapons, hits,
    parts: [], destroyed: [], damaged: [], stores: [], shareBefore: null, shareAfter: null, missed: where,
  };
  const destroy = (u: DUnit, n: number, what: DamageWhat, backS?: number) => {
    const row = report.destroyed.find((x) => x.unit === u.id && x.what === what);
    if (row) row.count += n;
    else report.destroyed.push({ unit: u.id, country: u.country, equipment: u.equipment, count: n, what, ...(backS ? { backS } : {}) });
  };
  /** Knocked out, not destroyed: it works again when it has been repaired. */
  const knockOut = (u: DUnit, n: number, what: DamageWhat, hours: number, group: string | null) => {
    const backS = at + hours * 3600;
    outOfAction.push({ unit: u.id, count: n, backS, group });
    destroy(u, n, what, backS);
  };
  if (target && hits > 0) {
    if (target.decoy) {
      decoysHit = { ...decoysHit, [target.id]: true };
      groupLeft = 0;
      effect = "they were dummies: no real launchers were there";
    } else if (target.kind === "group") {
      // An anti-radar missile that hits wrecks the battery's radar, which puts the whole battery out of action.
      const perWeapon = target.cls === "air-defence" && !antiRadar ? 1 / STRIKE_RULES.weaponsPerBattery : 1;
      const killed = Math.min(target.count, Math.floor(hits * perWeapon + 1e-9));
      if (killed > 0) {
        losses = { ...losses, [target.id]: (losses[target.id] ?? 0) + killed };
        const u = target.unitId ? units[target.unitId] : undefined;
        if (u) {
          units = { ...units, [u.id]: { ...u, count: Math.max(0, u.count - killed) } };
          // An anti-radar missile wrecks the radar only: with another one the battery fires again.
          if (antiRadar && target.cls === "air-defence") knockOut(u, killed, "air-defence", REPAIR_RULES.batteryBackH, target.id);
          else destroy(u, killed, target.cls === "air-defence" ? "air-defence" : "launcher");
        }
      }
      groupLeft = target.count - killed;
      effect = `${killed} of ${target.count} ${target.cls === "air-defence" ? "batteries" : "launchers"} ${antiRadar && target.cls === "air-defence" ? `knocked out for about ${REPAIR_RULES.batteryBackH} h (radar hit)` : "destroyed"}`;
    } else {
      const b = w.deployment.bases[target.baseId];
      const need = STRIKE_RULES.aimPoints[b?.kind ?? "army"] ?? 6;
      const eff = hits * perf.points * (b?.kind === "nuclear" && weapon?.kind === "missile" && weapon.target !== "bunker" ? STRIKE_RULES.bunkerShare : 1);
      const before = damage[target.baseId] ?? 0;
      // An army group is no fixed place: what counts is what it lost, and its supplies and command posts (repairs).
      const army = b?.kind === "front";
      const share = Math.min(1, before + eff / need);
      if (!army) {
        damage = { ...damage, [target.baseId]: share };
        report.shareBefore = before;
        report.shareAfter = share;
      }
      // Where each hit landed, and what it destroyed there.
      const parts = partsOf(w, target.baseId);
      const here = Object.values(w.deployment.units).filter((u) => u.base === target.baseId && !u.move);
      const ground = new Map(here.filter((u) => u.cls === "aircraft").map((u) => [u.id, Math.max(0, u.count - busyCount(w, u.id, at))]));
      const unitNow = (id: string) => units[id]!;
      const first = baseState(w, target.baseId, at).first;
      for (let i = 0; i < hits; i++) {
        const part = pickWeighted(parts, (x) => x.weight, roll(w.seed, "part", m.id, i));
        if (!part) break;
        const row = report.parts.find((x) => x.name === part.name);
        if (row) row.hits++; else report.parts.push({ name: part.name, hits: 1 });
        repairs = addRepair(repairs, part.name, repairSize(aim.weapon), at, first);
        const r = roll(w.seed, "effect", m.id, i);
        const r2 = roll(w.seed, "which", m.id, i);
        if (part.effect === "aircraft" && r < groundKillOf(weapon)) {
          const on = here.filter((u) => (ground.get(u.id) ?? 0) > 0);
          const u = pickWeighted(on, (x) => ground.get(x.id) ?? 0, r2);
          if (u) {
            ground.set(u.id, (ground.get(u.id) ?? 0) - 1);
            const cur = unitNow(u.id);
            units = { ...units, [u.id]: { ...cur, count: Math.max(0, cur.count - 1) } };
            destroy(u, 1, "aircraft");
          }
        } else if (part.effect === "radars" && r < STRIKE_RULES.radarKill) {
          const on = here.filter((u) => EQUIPMENT_BY_ID.get(u.equipment)?.kind === "radar" && unitNow(u.id).count > 0);
          const u = pickWeighted(on, () => 1, r2);
          if (u) { const cur = unitNow(u.id); units = { ...units, [u.id]: { ...cur, count: cur.count - 1 } }; knockOut(u, 1, "radar", REPAIR_RULES.radarBackH, null); }
        } else if (part.effect === "ships") {
          const on = here.filter((u) => u.cls === "ship" && unitNow(u.id).count > 0);
          const u = pickWeighted(on, () => 1, r2);
          if (u && isFlotilla(u)) {
            // A small boat is gone with one hit.
            const cur = unitNow(u.id);
            units = { ...units, [u.id]: { ...cur, count: cur.count - 1 } };
            destroy(u, 1, "ship");
          } else if (u) {
            const n = Math.round(((shipHits[u.id] ?? 0) + (perf.light ? perf.points : 1)) * 100) / 100;
            const out = carriesAircraft(u) ? STRIKE_RULES.carrierHitsOut : STRIKE_RULES.shipHitsOut;
            shipHits = { ...shipHits, [u.id]: n };
            report.damaged = report.damaged.filter((x) => x.unit !== u.id);
            if (n >= out - 0.005) { const cur = unitNow(u.id); units = { ...units, [u.id]: { ...cur, count: 0 } }; destroy(u, 1, "ship"); }
            else report.damaged.push({ unit: u.id, country: u.country, equipment: u.equipment, hits: n, outAt: out });
          }
        } else if (part.effect === "vehicles" || part.effect === "guns") {
          const on = here.filter((u) => u.cls === "ground" && unitNow(u.id).count > 0);
          const guns = on.filter((u) => { const x = EQUIPMENT_BY_ID.get(u.equipment); return x?.kind === "ground" && x.role === "artillery"; });
          const some = part.effect === "guns" ? guns : on.filter((u) => !guns.includes(u));
          const u = pickWeighted(some.length ? some : on, (x) => unitNow(x.id).count, r2);
          if (u) {
            const cur = unitNow(u.id);
            const n = Math.min(cur.count, Math.floor(STRIKE_RULES.vehiclesPerHit * perf.points + r));
            if (n > 0) { units = { ...units, [u.id]: { ...cur, count: cur.count - n } }; destroy(u, n, "vehicle"); }
          }
        } else if (part.effect === "store") {
          // A share of every weapon kept in the base's store. What is loaded in the launchers stands elsewhere.
          for (const [country, byWeapon] of Object.entries(depots[target.baseId] ?? {}).sort(([x], [y]) => x.localeCompare(y))) {
            for (const [wpn, n] of Object.entries(byWeapon).sort(([x], [y]) => x.localeCompare(y))) {
              const inStore = isSiteStore(wpn) ? Math.max(0, n - batteriesAt(w.deployment, target.baseId, wpn, country) * batteryLoad(wpn)) : n;
              const lost = Math.min(inStore, Math.ceil(inStore * STRIKE_RULES.storeShare));
              if (lost < 1) continue;
              depots = changeDepot(depots, target.baseId, country, wpn, -lost);
              stocks = { ...stocks, [country]: { ...stocks[country], [wpn]: Math.max(0, (stocks[country]?.[wpn] ?? 0) - lost) } };
              const s0 = report.stores.find((x) => x.country === country && x.weapon === wpn);
              if (s0) s0.count += lost; else report.stores.push({ country, weapon: wpn, count: lost });
            }
          }
        }
      }
      report.parts.sort((x, y) => y.hits - x.hits || x.name.localeCompare(y.name));
      seaGroupGone = !!b?.atSea && shipsAt({ ...w.deployment, units }, target.baseId).length === 0;
      effect = `${Math.round(share * 100)}% of the base's aim points now hit${perf.points !== 1 ? ` (each hit counts as ${perf.points} aim points for its warhead)` : ""}${b?.kind === "nuclear" && weapon?.kind === "missile" && weapon.target !== "bunker" ? " (ordinary bombs count half against a buried site)" : ""}`;
      const lostText = destroyedText(report);
      // Ships at sea have no aim points of a base: what counts is which of them are hit.
      if (army) effect = [lostText || "no vehicles destroyed", ...["Supply dumps", "Field command posts"].filter((x) => report.parts.some((y) => y.name === x)).map((x) => `${x.toLowerCase()} hit`)].join(", ");
      else if (b?.atSea && lostText) effect = lostText;
      else if (lostText) effect += `; ${lostText}`;
      // The command post of a network: enough hits cut the network until it is repaired.
      const post = postOf(w, target.baseId);
      if (post && cutUntil(w, target.baseId, at) === null && cutUntil({ ...w, repairs: { ...w.repairs, [target.baseId]: repairs! } }, target.baseId, at) !== null) {
        effect += `; ${post.network} is cut until it is repaired: ${post.ifCut === "alone" ? "each battery now fights alone, with its own radar" : "the partners no longer share what their sensors see"}`;
      }
    }
  }
  const head = `${aim.weapons} × ${eqName(aim.weapon)} on ${aim.name} at ${clockText(at, w)}`;
  const through = defended ? ` Air defence: ${defended}.` : "";
  const result = weapons < 1
    ? `${head}: none got through.${through}`
    : `${head}: ${hits} hit${hits === 1 ? "" : "s"}${effect ? `, ${effect}` : ""}.${sent}${where && hits < weapons ? ` Missed because ${where}.` : ""}${through} (${located < 1 ? `${chance}% per weapon that arrives` : perf.why}.)`;
  const missions = { ...w.missions, [m.id]: { ...m, result, report } };
  if (m.parent && w.missions[m.parent]) missions[m.parent] = { ...missions[m.parent]!, result, report };
  const own = w.intel[m.side];
  const contact = own.contacts[aim.targetId];
  const contacts = contact ? { ...own.contacts, [aim.targetId]: { ...afterStrike(contact, result, at, groupLeft, seaGroupGone), ...(target?.decoy && groupLeft === 0 ? { decoy: true as const, name: "Dummy launchers" } : {}) } } : own.contacts;
  const enemy: Side = m.side === "A" ? "B" : "A";
  const theirs = w.intel[enemy];
  const intel = {
    ...w.intel,
    [m.side]: { ...own, contacts, log: [...own.log, { s: at, text: `${m.op ?? m.name}: ${result} (crew report)` }].slice(-RECON_RULES.logLength) },
    [enemy]: target ? { ...theirs, log: [...theirs.log, { s: at, text: `${target.name} was struck: ${hits} hit${hits === 1 ? "" : "s"}${effect ? `, ${effect}` : ""}.` }].slice(-RECON_RULES.logLength) } : theirs,
  };
  return {
    ...w, missions, losses, damage, intel, depots, stocks, shipHits, ...(decoysHit ? { decoysHit } : {}),
    ...(target && repairs ? { repairs: { ...w.repairs, [target.baseId]: repairs } } : {}), ...(outOfAction.length ? { outOfAction } : {}),
    deployment: units === w.deployment.units ? w.deployment : { ...w.deployment, units },
  };
}

/**
 * The side's contact after its crews report on a strike: a hidden group with nothing left, or a group
 * of ships at sea with no ship left, is marked destroyed (the map stops drawing it and the planner
 * stops offering it). A group partly destroyed shows how many are left, if the number was known.
 */
function afterStrike(c: Contact, result: string, at: number, groupLeft: number | null, seaGroupGone: boolean): Contact {
  const out: Contact = { ...c, struck: result };
  if (c.destroyedS !== null) return out;
  if (seaGroupGone || (groupLeft !== null && groupLeft < 1)) return { ...out, destroyedS: at, count: c.kind === "group" ? 0 : c.count };
  if (groupLeft !== null && c.count !== null && groupLeft < c.count) return { ...out, count: groupLeft, name: c.name.replace(/\(\d+\)$/, `(${groupLeft})`) };
  return out;
}

/** Chance a hit on aircraft shelters or parking destroys an aircraft: higher for precise weapons. */
export function groundKillOf(weapon: Equipment | undefined): number {
  const cep = weapon?.kind === "missile" ? weapon.cepM?.value : undefined;
  return cep !== undefined && cep <= STRIKE_RULES.preciseCepM ? STRIKE_RULES.groundKillPrecise : STRIKE_RULES.groundKill;
}

const boatType = (id: string): boolean => { const e = EQUIPMENT_BY_ID.get(id); return e?.kind === "ship" && !!e.boat; };

/** Equipment a strike destroyed, in words: "2 F-4E Phantom II destroyed on the ground, USS X put out of action". */
export function destroyedText(r: DamageReport): string {
  const out: string[] = [];
  for (const d of r.destroyed) {
    const name = eqName(d.equipment);
    if (d.what === "aircraft") out.push(`${d.count} ${name} destroyed on the ground`);
    else if (d.what === "ship") out.push(boatType(d.equipment) ? `${d.count} ${name}${d.count === 1 ? "" : "s"} sunk` : `${name} put out of action`);
    else if (d.what === "vehicle") out.push(`${d.count} ${name} destroyed`);
    else if (d.what === "radar") out.push(`${d.count} ${name} knocked out for about ${REPAIR_RULES.radarBackH} h`);
  }
  for (const d of r.damaged) out.push(`${eqName(d.equipment)} damaged`);
  const st = r.stores.reduce((n, x) => n + x.count, 0);
  if (st > 0) out.push(`${st} weapons destroyed in the store`);
  return out.join(", ");
}

/** Damage done to one base over the war: every hit, where it landed, and what was lost there. */
export interface BaseDamage {
  baseId: string;
  name: string;
  /** Share of its aim points hit (0 to 1). */
  share: number;
  strikes: number;
  hits: number;
  parts: { name: string; hits: number }[];
  destroyed: DamageReport["destroyed"];
  stores: DamageReport["stores"];
  lastS: number;
}

/** All damage one side's strikes have done so far: per base (most hit first), and everything destroyed, added up. */
export interface DamageSummary {
  bases: BaseDamage[];
  /** Equipment destroyed or put out of action, added up by equipment and kind, most first. */
  destroyed: { equipment: string; what: DamageWhat; count: number; /** Only knocked out: it is repaired. */ back: boolean }[];
  /** Ships hit but still working, with hits so far. */
  damaged: { unit: string; equipment: string; hits: number; outAt: number }[];
  stores: { weapon: string; count: number }[];
  strikes: number;
  hits: number;
}

/** Adds up the damage reports of every strike and salvo by a side. */
export function damageSummary(w: World, by: Side): DamageSummary {
  const bases = new Map<string, BaseDamage>();
  const destroyed = new Map<string, DamageSummary["destroyed"][number]>();
  const stores = new Map<string, number>();
  const damaged = new Map<string, { unit: string; equipment: string; hits: number; outAt: number }>();
  let strikes = 0, hits = 0;
  const reports = Object.values(w.missions)
    .filter((m) => m.side === by && m.report && !m.parent)
    .sort((a, b) => a.arriveS[a.targetIndex]! - b.arriveS[b.targetIndex]! || a.id.localeCompare(b.id));
  for (const m of reports) {
    const r = m.report!;
    strikes++;
    hits += r.hits;
    for (const d of r.destroyed) {
      const back = d.backS !== undefined;
      const k = `${d.what}:${d.equipment}:${back}`;
      const row = destroyed.get(k) ?? { equipment: d.equipment, what: d.what, count: 0, back };
      row.count += d.count;
      destroyed.set(k, row);
      damaged.delete(d.unit);
    }
    for (const d of r.damaged) damaged.set(d.unit, { unit: d.unit, equipment: d.equipment, hits: d.hits, outAt: d.outAt });
    for (const st of r.stores) stores.set(st.weapon, (stores.get(st.weapon) ?? 0) + st.count);
    if (!r.baseId) continue;
    const b = w.deployment.bases[r.baseId];
    const bd = bases.get(r.baseId) ?? { baseId: r.baseId, name: b?.name ?? r.baseId, share: w.damage[r.baseId] ?? 0, strikes: 0, hits: 0, parts: [], destroyed: [], stores: [], lastS: 0 };
    bd.strikes++;
    bd.hits += r.hits;
    bd.lastS = Math.max(bd.lastS, m.arriveS[m.targetIndex]!);
    for (const p of r.parts) { const x = bd.parts.find((y) => y.name === p.name); if (x) x.hits += p.hits; else bd.parts.push({ ...p }); }
    for (const d of r.destroyed) { const x = bd.destroyed.find((y) => y.unit === d.unit && y.what === d.what && (y.backS === undefined) === (d.backS === undefined)); if (x) { x.count += d.count; if (d.backS) x.backS = Math.max(x.backS ?? 0, d.backS); } else bd.destroyed.push({ ...d }); }
    for (const st of r.stores) { const x = bd.stores.find((y) => y.country === st.country && y.weapon === st.weapon); if (x) x.count += st.count; else bd.stores.push({ ...st }); }
    bases.set(r.baseId, bd);
  }
  // Fast boats sunk by helicopters, patrols and guns (boats.ts).
  for (const r of Object.values(w.boats?.raids ?? {})) {
    const count = r.side === by ? 0 : r.sunk.reduce((n, x) => n + x.count, 0);
    const equipment = w.deployment.units[r.unit]?.equipment;
    if (count < 1 || !equipment) continue;
    const row = destroyed.get(`ship:${equipment}:false`) ?? { equipment, what: "ship" as const, count: 0, back: false };
    destroyed.set(`ship:${equipment}:false`, { ...row, count: row.count + count });
  }
  for (const bd of bases.values()) bd.parts.sort((x, y) => y.hits - x.hits || x.name.localeCompare(y.name));
  return {
    bases: [...bases.values()].sort((a, b) => b.share - a.share || b.hits - a.hits || a.name.localeCompare(b.name)),
    destroyed: [...destroyed.values()].sort((a, b) => b.count - a.count || a.equipment.localeCompare(b.equipment)),
    damaged: [...damaged.values()],
    stores: [...stores.entries()].map(([weapon, count]) => ({ weapon, count })).sort((a, b) => b.count - a.count),
    strikes, hits,
  };
}

/** For the UI: equipment kind check without importing data there. */
export function isStrikeCapable(e: Equipment | undefined): boolean {
  return !!e && e.kind === "aircraft" && loadsFor(e.id).length > 0;
}
