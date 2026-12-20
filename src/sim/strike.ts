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
import { COUNTRY_BY_ID, EQUIPMENT_BY_ID, countryAt, isAirWeapon, loadsFor, type Equipment } from "../data";
import { distanceM, intermediate } from "./detmath";
import type { DUnit, LatLon, Outcome, Side, SideOf } from "./deployment";
import {
  busyCount, launch, planFlight, planLaunch, weaponsFor,
  type Aim, type Mission, type Plan, type StrikeRole, type World,
} from "./missions";
import { RECON_RULES, clockText, enemyTargets, knownDanger, stillThere, type Contact, type GroupClass } from "./recon";
import { roll } from "./random";
import { defend } from "./defence";
import { weaponStock } from "./cargo";

export const STRIKE_RULES = {
  /** Weapons needed to cover a base, by kind: runways and shelters, piers, launch pads, buildings. */
  aimPoints: { air: 8, naval: 6, missile: 6, "air-defence": 4, army: 6, command: 4, nuclear: 8, oil: 6 } as Record<string, number>,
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
  /** Ship missiles in one salvo, at most. */
  maxShipSalvo: 8,
  /** Chance one guided weapon hits its aim point when the target is there; anti-radar missiles home on the radar. */
  pHit: 0.9,
  pHitAntiRadar: 0.75,
  /** A target within this distance of the aim point is hit; within nearKm, only by luck; beyond, missed. */
  hitKm: 1,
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
  return { id: `base:${baseId}`, name: b.name, pos, kind: "base", baseKind: b.kind, cls: null, count: null, errorKm: c?.errorKm ?? 0.2 };
}

export function targetFromPoint(p: LatLon): StrikeTarget {
  return { id: `point:${p.lat.toFixed(3)},${p.lon.toFixed(3)}`, name: `Point ${p.lat.toFixed(2)}, ${p.lon.toFixed(2)}`, pos: p, kind: "point", baseKind: null, cls: null, count: null, errorKm: 0 };
}

export function aimPointsFor(t: StrikeTarget): number {
  if (t.kind === "base") return STRIKE_RULES.aimPoints[t.baseKind ?? "army"] ?? 6;
  if (t.kind === "group") return t.cls === "air-defence" ? Math.max(1, t.count ?? 1) * STRIKE_RULES.weaponsPerBattery : t.count ?? 12;
  return STRIKE_RULES.pointAimPoints;
}

type TargetType = "land" | "bunker" | "radar";
function targetType(t: StrikeTarget): TargetType {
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

/** Weapons a unit can use against a type of target, best first, with how many each aircraft carries. */
export function weaponsForTarget(w: World, u: DUnit, type: TargetType | "radar-only", standoffFirst: boolean): { id: string; per: number }[] {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (!e) return [];
  if (e.kind === "ship") {
    if (type === "radar-only") return [];
    return weaponsFor(w, u.id).filter((m) => m.kind === "missile" && m.target === "land").map((m) => ({ id: m.id, per: Math.max(1, Math.round(e.missileCells.value)) }));
  }
  if (e.kind !== "aircraft") return [];
  const loads = loadsFor(e.id).filter((l) => weaponStock(w, u, l.weapon) >= l.perAircraft.value);
  const order: string[] = type === "radar-only" ? ["agm-88"]
    : type === "bunker" ? ["gbu-57", "gbu-31", "jassm-er", "storm-shadow", "rampage", "lora"]
    : type === "radar" ? ["agm-88", "jassm-er", "gbu-31", "storm-shadow", "rampage", "lora"]
    : standoffFirst ? ["jassm-er", "storm-shadow", "rampage", "lora", "gbu-31"] : ["gbu-31", "jassm-er", "storm-shadow", "rampage", "lora"];
  return order.flatMap((id) => { const l = loads.find((x) => x.weapon === id); return l ? [{ id, per: l.perAircraft.value }] : []; });
}

function free(w: World, u: DUnit): number {
  return u.count - busyCount(w, u.id);
}

/** Known enemy air defence that reaches a point. */
function knownSamsCovering(w: World, side: Side, p: LatLon): Contact[] {
  const out: Contact[] = [];
  for (const c of Object.values(w.intel[side].contacts)) {
    if (c.kind !== "group" || c.goneS !== null || !c.equipment || stillThere(c, w.timeS) < 0.3) continue;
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
  const type = targetType(t);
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
 * Suggests a package for the targets: strike flights (several bases, four aircraft each), ship
 * missiles against fixed targets, escorts if enemy fighters are near, and suppression of known air
 * defence that covers a target.
 */
export function suggestPackage(w: World, side: Side, sideOf: SideOf, canUse: UnitFilter, targets: StrikeTarget[]): Package {
  const elements: Element[] = [];
  const used = new Map<string, number>();
  const left = (u: DUnit) => free(w, u) - (used.get(u.id) ?? 0);
  const take = (u: DUnit, n: number) => used.set(u.id, (used.get(u.id) ?? 0) + n);
  // Weapons already given to earlier elements of this package, by country and weapon.
  const spent = new Map<string, number>();
  // Aircraft share their base's store; ships and launchers share the country's stock.
  const pool = (u: DUnit, weapon: string) => EQUIPMENT_BY_ID.get(u.equipment)?.kind === "aircraft" && isAirWeapon(weapon) ? `${u.country}:${u.base}:${weapon}` : `${u.country}:${weapon}`;
  const stockLeft = (u: DUnit, weapon: string) => weaponStock(w, u, weapon) - (spent.get(pool(u, weapon)) ?? 0);
  const spend = (u: DUnit, weapon: string | null, n: number) => { if (weapon) spent.set(pool(u, weapon), (spent.get(pool(u, weapon)) ?? 0) + n); };
  let k = 0;
  const id = () => `E${++k}`;
  const enemyFighters = Object.values(w.deployment.units).filter((u) => {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    return e?.kind === "aircraft" && e.role === "fighter" && sideOf(u.mapId) !== side && sideOf(u.mapId) !== undefined;
  });

  targets.forEach((t, ti) => {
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
    for (const c of candidates(w, side, sideOf, canUse, t, "strike")) {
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
  return { targets, elements, tot: null };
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
    const named = { ...m, op, role: el.role, aim, name: `${op} · Missiles ${m.id}: ${el.count} × ${eqName(m.equipment)}` };
    return { ok: true, why: m.why, value: { missions: [named], arrive: m.arriveS[1]!, weapons: el.count, why: m.why } };
  }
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
    ...main, op, role: el.role, aim,
    name: `${op} · ${label} ${main.id}: ${el.count} × ${eqName(main.equipment)}`,
    labels: main.labels.map((l, i) => (i === main.targetIndex ? (standoff ? "Release point" : el.role === "escort" ? "Escort point" : "Target") : l)),
  };
  const out: Mission[] = [plane, ...rest.map((m) => ({ ...m, op, name: `${op} · ${m.name}` }))];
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

const eqName = (id: string) => EQUIPMENT_BY_ID.get(id)?.name ?? id;

/** Works out every mission of a package so all arrive at one time on target, with warnings. */
export function planPackage(w: World, side: Side, pkg: Package, sideOf: SideOf): Outcome<PackagePlan> {
  if (pkg.targets.length === 0) return { ok: false, reason: "Pick at least one target." };
  if (pkg.elements.length === 0) return { ok: false, reason: "No aircraft, ships or weapons of yours can reach these targets." };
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
    const why = `${nAircraft} aircraft and ${nWeapons} weapons from ${bases.size} base${bases.size === 1 ? "" : "s"}, all on target at ${clockText(tot)}.`;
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
      return { ok: false, reason: `${wk.deployment.units[el.unit]?.name} cannot make ${clockText(tot)}: a tanker it needs is busy. Choose a later time on target or remove a flight.` };
    }
    wk = launch(wk, { missions: r.value.missions, warnings: [], why: "" });
    missions.push(...r.value.missions);
    els.push({ id: el.id, mission: r.value.missions[0]!.id, weapons: r.value.weapons, why: r.value.why });
  }
  return { ok: true, why: "", value: { missions, els } };
}

function opNumber(w: World): number {
  let n = 0;
  for (const m of Object.values(w.missions)) if (m.op) n = Math.max(n, Number(m.op.replace(/\D/g, "")) || 0);
  return n + 1;
}

/** What the player should know before launching: air defence on the way, neutral airspace, old target information. */
function packageWarnings(w: World, side: Side, pkg: Package, missions: Mission[], sideOf: SideOf, tot: number): string[] {
  const out: string[] = [];
  const sams = new Map<string, number>();
  const neutral = new Set<string>();
  for (const m of missions) {
    if (m.kind !== "flight") continue;
    if (m.role === "strike" || m.role === "escort") {
      for (const name of knownDanger(w, side, m).threats) sams.set(name, (sams.get(name) ?? 0) + 1);
    }
    for (const id of neutralOver(m.waypoints, sideOf)) neutral.add(id);
  }
  if (sams.size) out.push(`Flights pass within reach of known air defence: ${[...sams.keys()].join(", ")}. From step 8 it will shoot back; suppression flights and stand-off weapons help.`);
  if (neutral.size) out.push(`Routes cross neutral airspace: ${[...neutral].map((id) => COUNTRY_BY_ID.get(id)?.name ?? id).join(", ")}. It is closed unless they agree.`);
  for (const t of pkg.targets) {
    const c = w.intel[side].contacts[t.id];
    if (t.kind === "group" && c) {
      if (c.goneS !== null) out.push(`${t.name} has moved since it was seen: the strike will hit an empty place. Find it again first.`);
      else if (stillThere(c, tot) < STRIKE_RULES.oldInfo) out.push(`${t.name} was seen ${Math.round((w.timeS - c.seenS) / 360) / 10} h ago; by ${clockText(tot)} there is only ${Math.round(stillThere(c, tot) * 100)}% chance it is still there. Strike sooner or look again.`);
      if (c.errorKm > STRIKE_RULES.hitKm) out.push(`${t.name} is known only within ${Math.round(c.errorKm)} km (radar signals). Most weapons will miss; look with a drone or satellite first.`);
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
  const p = planPackage(w, side, pkg, sideOf);
  if (!p.ok) return p;
  const plan: Plan = { missions: p.value.missions, warnings: p.value.warnings, why: p.value.why };
  return { ok: true, value: launch(w, plan), why: p.value.why };
}

// ------------------------------------------------------------------ what happens at the target

/** Whether a mission delivers weapons itself (a stand-off weapon's own mission does it for the aircraft). */
function delivers(m: Mission): boolean {
  return !!m.aim && !m.aim.released && m.result === null;
}

/** Strikes that reach their target during this tick: roll each weapon, destroy what is hit, tell both sides. */
export function strikeTick(w: World, t: number, sideOf: SideOf): World {
  let world = w;
  const busy = new Map<string, number>();
  const arriving = Object.values(w.missions)
    .filter((m0) => delivers(m0) && m0.arriveS[m0.targetIndex]! <= t && m0.arriveS[m0.targetIndex]! > t - RECON_RULES.tickS)
    .sort((a, b) => a.arriveS[a.targetIndex]! - b.arriveS[b.targetIndex]! || Number(a.id.slice(1)) - Number(b.id.slice(1)));
  for (const m0 of arriving) {
    const at = m0.arriveS[m0.targetIndex]!;
    if (m0.lost && m0.lost.s <= at) continue;
    const parent = m0.parent ? world.missions[m0.parent] : undefined;
    if (parent?.lost && parent.lost.s <= m0.leaveS[0]!) continue; // the aircraft never released them
    // Missiles and drones meet the defending side's air defence first (step 8).
    if (m0.kind === "missile") {
      const d = defend(world, m0, at, sideOf, busy);
      world = { ...d.world, missions: { ...d.world.missions, [m0.id]: { ...m0, defence: d.lines } } };
      world = resolve(world, world.missions[m0.id]!, at, sideOf, d.through, d.summary);
    } else {
      world = resolve(world, m0, at, sideOf, m0.aim!.weapons, "");
    }
  }
  return world;
}

function resolve(w: World, m: Mission, at: number, sideOf: SideOf, weapons: number, defended: string): World {
  const aim = m.aim!;
  const weapon = EQUIPMENT_BY_ID.get(aim.weapon);
  const antiRadar = weapon?.kind === "missile" && weapon.target === "radar";
  const p = antiRadar ? STRIKE_RULES.pHitAntiRadar : STRIKE_RULES.pHit;
  const target = enemyTargets(w, m.side, sideOf, at).find((x) => x.id === aim.targetId);
  let located = 1;
  let where = "";
  if (!target) {
    where = aim.targetId.startsWith("point:") ? "nothing of the enemy's was there" : "the target was already destroyed or gone";
    located = 0;
  } else if (target.kind === "group") {
    const d = distanceM(target.pos, aim.pos) / KM;
    if (antiRadar && target.emits && d <= STRIKE_RULES.antiRadarKm) located = 1;
    else if (d <= STRIKE_RULES.hitKm) located = 1;
    else if (d <= STRIKE_RULES.nearKm) { located = STRIKE_RULES.nearShare; where = `the group was ${d.toFixed(1)} km from the aim point`; }
    else { located = 0; where = `the group was ${Math.round(d)} km from where it was believed to be`; }
  }
  let hits = 0;
  for (let i = 0; i < weapons; i++) if (roll(w.seed, "hit", m.id, i) < p * located) hits++;
  const chance = Math.round(p * located * 100);
  let effect = "";
  let losses = w.losses, damage = w.damage, units = w.deployment.units;
  if (target && hits > 0) {
    if (target.kind === "group") {
      const perWeapon = target.cls === "air-defence" ? 1 / STRIKE_RULES.weaponsPerBattery : 1;
      const killed = Math.min(target.count, Math.floor(hits * perWeapon + 1e-9));
      if (killed > 0) {
        losses = { ...losses, [target.id]: (losses[target.id] ?? 0) + killed };
        const u = target.unitId ? units[target.unitId] : undefined;
        if (u) units = { ...units, [u.id]: { ...u, count: Math.max(0, u.count - killed) } };
      }
      effect = `${killed} of ${target.count} ${target.cls === "air-defence" ? "batteries" : "launchers"} destroyed`;
    } else {
      const b = w.deployment.bases[target.baseId];
      const need = STRIKE_RULES.aimPoints[b?.kind ?? "army"] ?? 6;
      const eff = b?.kind === "nuclear" && weapon?.kind === "missile" && weapon.target !== "bunker" ? hits * STRIKE_RULES.bunkerShare : hits;
      const share = Math.min(1, (damage[target.baseId] ?? 0) + eff / need);
      damage = { ...damage, [target.baseId]: share };
      effect = `${Math.round(share * 100)}% of the base's aim points now hit${b?.kind === "nuclear" && weapon?.kind === "missile" && weapon.target !== "bunker" ? " (ordinary bombs count half against a buried site)" : ""}`;
    }
  }
  const head = `${aim.weapons} × ${eqName(aim.weapon)} on ${aim.name} at ${clockText(at)}`;
  const through = defended ? ` Air defence: ${defended}.` : "";
  const result = weapons < 1
    ? `${head}: none got through.${through}`
    : `${head}: ${hits} hit${hits === 1 ? "" : "s"}${effect ? `, ${effect}` : ""}.${where && hits < weapons ? ` Missed because ${where}.` : ""}${through} (${chance}% per weapon that arrives.)`;
  const missions = { ...w.missions, [m.id]: { ...m, result } };
  if (m.parent && w.missions[m.parent]) missions[m.parent] = { ...missions[m.parent]!, result };
  const own = w.intel[m.side];
  const contact = own.contacts[aim.targetId];
  const contacts = contact ? { ...own.contacts, [aim.targetId]: { ...contact, struck: result } } : own.contacts;
  const enemy: Side = m.side === "A" ? "B" : "A";
  const theirs = w.intel[enemy];
  const intel = {
    ...w.intel,
    [m.side]: { ...own, contacts, log: [...own.log, { s: at, text: `${m.op ?? m.name}: ${result} (crew report)` }].slice(-RECON_RULES.logLength) },
    [enemy]: target ? { ...theirs, log: [...theirs.log, { s: at, text: `${target.name} was struck: ${hits} hit${hits === 1 ? "" : "s"}${effect ? `, ${effect}` : ""}.` }].slice(-RECON_RULES.logLength) } : theirs,
  };
  return { ...w, missions, losses, damage, intel, deployment: units === w.deployment.units ? w.deployment : { ...w.deployment, units } };
}

/** For the UI: equipment kind check without importing data there. */
export function isStrikeCapable(e: Equipment | undefined): boolean {
  return !!e && e.kind === "aircraft" && loadsFor(e.id).length > 0;
}
