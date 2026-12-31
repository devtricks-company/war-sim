/**
 * Fast attack boats, and ships that go out to attack other ships.
 *
 * A flotilla of fast boats is one unit with many boats. It never stays at sea: an attack ("raid") is one
 * trip. The boats leave port, run along the sea lanes to where their side last knew the enemy ships to
 * be, come close enough to fire, fire once, and run home. Several flotillas leave at different times so
 * that they fire together. A larger ship with anti-ship missiles can be sent out the same way; it fires
 * from much farther away.
 *
 * The defence against boats has two steps, both decided every five minutes:
 *
 * 1. Finding them. They lie low in the water: ships see them late, helicopters somewhat earlier, sea
 *    patrol drones and the coast watch from a shorter distance than real ships (seapatrol.ts, recon.ts).
 * 2. Sinking them. Helicopters of the warships, aircraft on patrol nearby, and at the end the ships' guns.
 *
 * Their missiles then meet the ships' air defence like any other salvo (defence.ts, strike.ts).
 * The same rules hold for both sides. What a boat or a ship can do comes from the catalogue; the rest is
 * a game rule in BOAT_RULES.
 */
import { EQUIPMENT_BY_ID, type FastBoat } from "../data";
import { distanceM } from "./detmath";
import {
  RULES as DEPLOY_RULES, formGroup, isFlotilla, occupiedBases,
  type DUnit, type Deployment, type LatLon, type Outcome, type Side, type SideOf,
} from "./deployment";
import { launch, makeMission, missionAt, type Mission, type World } from "./missions";
import { Book, RECON_RULES, addNote, airborne, basePosition, blur, enemyTargets, see, type Contact, type Target } from "./recon";
import { closedFor } from "./repair";
import { roll } from "./random";
import { seaRoute, type SeaRoute } from "./searoute";
import { SEA_RULES, seenShipsName } from "./seapatrol";
import { cellsLeft, shipCells } from "./supply";
import { clockText, tooEarly } from "./prewar";

export const BOAT_RULES = {
  /** Share of the top speed they keep up over the whole trip: at full speed they burn too much fuel and jump over the waves. */
  speedShare: 0.7,
  /** Hours from the order to leaving port, and in port before they can go out again (rest, fuel, new missiles). */
  prepH: 0.5,
  restH: 8,
  /** They wait this long where the ships should have been before they give up, hours. */
  searchH: 0.5,
  /** A flotilla with less than this share of its boats left turns back before it has fired. */
  breakOff: 0.3,
  /** They go for the new place once the target is seen this far from where they are heading, km. */
  followKm: 4,
  /** The way home is reckoned this much longer than a straight line, for the fuel left. */
  homeDetour: 1.25,
  /** How near a larger ship goes, as a share of its missiles' range, and how far its own radar sees another ship, km. */
  shipFireShare: 0.8,
  shipSeesKm: 40,

  /** A warship's radar and lookouts see small boats this near, km, with this chance per five minutes; larger ships at shipSeesKm. */
  warshipSeesKm: 25,
  warshipFind: 0.8,
  /** One of its helicopters is up to search: this near, with this chance per five minutes. */
  helicopterSeesKm: 60,
  helicopterFind: 0.25,
  /** The coast watch sees small boats only this near, km (real ships: RECON_RULES.coastWatchKm). */
  coastWatchKm: 40,
  /** A contact with boats that nobody has seen for this long is dropped, hours: at their speed they can be anywhere. */
  lostH: 2,

  /** Share of a ship's helicopters ready to fight at once; the hours until they are back, rearmed and refuelled; their speed. */
  helicopterReady: 0.5,
  helicopterCycleH: 1.5,
  helicopterKmh: 240,
  helicopterHit: 0.7,
  /** Armed aircraft on patrol go for boats this near, km: shots each, and chance per shot. */
  patrolKm: 100,
  patrolShots: 2,
  patrolHit: 0.6,
  /** Guns of each warship: reach, boats fired at in five minutes, and chance to sink each. */
  gunKm: 8,
  gunShots: 2,
  gunHit: 0.5,

  /** Chance that an unguided rocket from a moving boat hits the ship; and the warhead that counts as one full missile hit, kg. */
  rocketHit: 0.1,
  fullHitKg: 100,
} as const;

const H = 3600;
const KM = 1000;
const other = (s: Side): Side => (s === "A" ? "B" : "A");
const km = (m: number) => Math.round(m / KM).toLocaleString("en-GB");

// ------------------------------------------------------------------ the record

/** port: getting ready. out: on the way. search: at the last known place. home: going back. done: in port. lost: all sunk. */
export type RaidPhase = "port" | "out" | "search" | "home" | "done" | "lost";

/** One flotilla (or ship) on one trip. Those that attack together share `op`. */
export interface Raid {
  id: string;
  op: string;
  side: Side;
  country: string;
  unit: string;
  /** Port it left, and the group at sea it forms while it is out. */
  home: string;
  group: string | null;
  /** Contact id of the ships it attacks, and what the side called them. */
  target: string;
  targetName: string;
  /** Boats that set out. */
  boats: number;
  orderedS: number;
  departS: number;
  phase: RaidPhase;
  searchUntilS?: number;
  fired?: { s: number; weapon: string; count: number; mission: string };
  /** Boats sunk on the way, and by what. */
  sunk: readonly { s: number; count: number; by: string }[];
  /** What happened, as its own side knows it. */
  log: readonly { s: number; text: string }[];
  endS?: number;
}

export interface BoatsState {
  raids: Readonly<Record<string, Raid>>;
  ops: number;
  /** When each flotilla that came home can go out again, by unit id. */
  restS: Readonly<Record<string, number>>;
  /** When the helicopters of each warship can fight again, by unit id. */
  helicoptersS: Readonly<Record<string, number>>;
  /** Shots each patrol flight has fired at boats, by mission id. */
  patrolShots: Readonly<Record<string, number>>;
}
const EMPTY: BoatsState = { raids: {}, ops: 0, restS: {}, helicoptersS: {}, patrolShots: {} };

export const boatsState = (w: World): BoatsState => w.boats ?? EMPTY;

export const atSea = (r: Raid): boolean => r.phase === "out" || r.phase === "search" || r.phase === "home";
const active = (r: Raid): boolean => r.phase !== "done" && r.phase !== "lost";

/** The attack a unit is on now, if any. */
export function raidOf(w: World, unitId: string): Raid | undefined {
  return w.boats && Object.values(w.boats.raids).find((r) => r.unit === unitId && active(r));
}

/** The attack a group at sea is there for, if any. */
export function raidOfGroup(w: World, baseId: string): Raid | undefined {
  return w.boats && Object.values(w.boats.raids).find((r) => r.group === baseId && atSea(r));
}

/** The groups at sea with nothing but small boats in them, kept as long as no unit changes: many looks ask for it. */
const boatGroups = new WeakMap<Deployment["units"], ReadonlySet<string>>();

/** Whether everything in a group at sea is small, fast boats: harder to see than ships. */
export function isBoatGroup(d: Deployment, baseId: string): boolean {
  let groups = boatGroups.get(d.units);
  if (!groups) {
    const boats = new Set<string>(), others = new Set<string>();
    for (const u of Object.values(d.units)) if (!u.move && u.count > 0) (isFlotilla(u) ? boats : others).add(u.base);
    groups = new Set([...boats].filter((id) => !others.has(id)));
    boatGroups.set(d.units, groups);
  }
  return groups.has(baseId) && !!d.bases[baseId]?.atSea;
}

/** What boats are called by the side that sees them: not which flotilla it is. */
export const BOATS_SEEN = "Fast attack boats";
export const BOATS_UNKNOWN = "Small boats without an AIS signal";

// ------------------------------------------------------------------ what can attack

export interface RaidArms {
  weapon: string;
  /** Missiles or rockets each boat or ship fires. */
  per: number;
  fireKm: number;
  seesKm: number;
  /** Farthest target by sea, km; no limit for larger ships. */
  reachKm: number;
  kmh: number;
  prepH: number;
  boat: FastBoat | null;
}

/** What a unit would attack ships with, or null if it cannot be sent out for that. */
export function raidArms(u: DUnit): RaidArms | null {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (e?.kind !== "ship" || !e.antiShip) return null;
  const weapon = EQUIPMENT_BY_ID.get(e.antiShip.weapon);
  if (weapon?.kind !== "missile") return null;
  const boat = e.boat ?? null;
  return {
    weapon: weapon.id, per: e.antiShip.perShip.value, boat,
    fireKm: boat ? boat.fireKm.value : weapon.rangeKm.value * BOAT_RULES.shipFireShare,
    seesKm: boat ? boat.seesKm.value : BOAT_RULES.shipSeesKm,
    reachKm: boat ? boat.reachKm.value : Infinity,
    kmh: e.maxSpeedKn.value * (boat ? BOAT_RULES.speedShare : DEPLOY_RULES.shipSpeedShare) * 1.852,
    prepH: boat ? BOAT_RULES.prepH : DEPLOY_RULES.shipPrepH,
  };
}

/** Missiles or rockets a unit can fire on one trip: what it carries now, and what its country has left. */
export function raidLoad(w: World, u: DUnit): number {
  const a = raidArms(u);
  return a ? Math.max(0, Math.min(Math.round(a.per * u.count), cellsLeft(w, u), w.stocks[u.country]?.[a.weapon] ?? 0)) : 0;
}

/** "6 boats", or the ship's name. */
export const crewWords = (u: DUnit, count = u.count): string => (isFlotilla(u) ? `${count} boat${count === 1 ? "" : "s"}` : u.name);

/** Why a unit cannot be sent out to attack ships now, or null when it can. */
export function raidProblem(w: World, u: DUnit): string | null {
  const a = raidArms(u);
  if (!a) return `${u.name} has no missiles against ships.`;
  if (u.count < 1) return `${u.name} is lost.`;
  if (raidOf(w, u.id)) return `${u.name} is already on an attack.`;
  if (u.move) return `${u.name} is moving to another port. Wait until it arrives.`;
  const b = w.deployment.bases[u.base];
  if (!b || b.atSea || b.kind !== "naval") return `${u.name} is not in port. Attacks start from a port.`;
  const rest = boatsState(w).restS[u.id] ?? 0;
  if (rest > w.timeS) return `${u.name} is back from an attack. It is ready again at ${clockText(rest, w)}.`;
  const shut = closedFor(w, b.id, "ship", w.timeS);
  if (shut !== null) return `The piers at ${b.name} are damaged. Nothing can leave until they are repaired.`;
  if (raidLoad(w, u) < 1) return `No ${EQUIPMENT_BY_ID.get(a.weapon)?.name ?? a.weapon} left for ${u.name}.`;
  return null;
}

/** Enemy ships at sea that the side knows of now, those seen last first. Boats are too quick to be attacked this way. */
export function raidTargets(w: World, side: Side): Contact[] {
  return Object.values(w.intel[side].contacts)
    .filter((c) => c.kind === "base" && c.goneS === null && c.destroyedS === null && !!w.deployment.bases[baseIdOf(c.id)]?.atSea && c.name !== BOATS_SEEN && c.name !== BOATS_UNKNOWN)
    .sort((a, b) => b.seenS - a.seenS || a.id.localeCompare(b.id));
}
const baseIdOf = (contactId: string) => contactId.replace(/^base:/, "");

// ------------------------------------------------------------------ planning and ordering

export interface RaidOrder {
  units: string[];
  /** Contact id of the ships to attack. */
  target: string;
}

export interface RaidLeg { unit: string; name: string; boats: number; weapon: string; weapons: number; km: number; departS: number; fireS: number }
export interface RaidPlan { target: Contact; targetName: string; legs: RaidLeg[]; fireS: number; warnings: string[] }

/** The way by sea from a port to the ships' last known place, or why it cannot be sailed. */
function wayTo(w: World, u: DUnit, a: RaidArms, c: Contact, name: string): Outcome<SeaRoute> {
  const b = w.deployment.bases[u.base]!;
  const sea = seaRoute(b, { lat: c.lat, lon: c.lon });
  if (!sea) return { ok: false, reason: `${u.name} cannot reach ${name} by sea.` };
  if (sea.lengthM / KM > a.reachKm) return { ok: false, reason: `Too far for ${u.name}: ${km(sea.lengthM)} km by sea, and it can go about ${Math.round(a.reachKm)} km out and still get home.` };
  return { ok: true, value: sea, why: "" };
}

/** Plans an attack: which way each flotilla goes, and when it leaves so that all fire at the same time. */
export function planRaid(w: World, side: Side, o: RaidOrder, sideOf: SideOf): Outcome<RaidPlan> {
  const c = w.intel[side].contacts[o.target];
  if (!c || !raidTargets(w, side).some((x) => x.id === c.id)) return { ok: false, reason: "Your side does not know where these ships are any more." };
  const targetName = seenShipsName(w.deployment.bases[baseIdOf(c.id)]!.name, c);
  if (!o.units.length) return { ok: false, reason: "Choose at least one flotilla." };
  const legs: (RaidLeg & { ready: number; travel: number })[] = [];
  for (const id of [...new Set(o.units)].sort()) {
    const u = w.deployment.units[id];
    if (!u) return { ok: false, reason: "Unknown unit." };
    if (sideOf(u.mapId) !== side) return { ok: false, reason: `${u.name} is not on your side.` };
    const no = raidProblem(w, u);
    if (no) return { ok: false, reason: no };
    const a = raidArms(u)!;
    const way = wayTo(w, u, a, c, targetName);
    if (!way.ok) return way;
    const travel = Math.max(0, way.value.lengthM / KM - a.fireKm) / a.kmh * H;
    legs.push({ unit: u.id, name: u.name, boats: u.count, weapon: a.weapon, weapons: raidLoad(w, u), km: way.value.lengthM / KM, departS: 0, fireS: 0, ready: w.timeS + a.prepH * H, travel });
  }
  const fireS = Math.round(Math.max(...legs.map((x) => x.ready + x.travel)));
  const warnings: string[] = [];
  const old = w.timeS - c.seenS;
  if (old > 2 * H) warnings.push(`Your side last saw these ships ${Math.round(old / H)} h ago. They may have sailed on: if nobody finds them again, the boats come home without firing.`);
  return {
    ok: true, why: `Fires about ${clockText(fireS, w)}.`,
    value: { target: c, targetName, legs: legs.map(({ ready: _r, travel, ...x }) => ({ ...x, departS: Math.round(fireS - travel), fireS })), fireS, warnings },
  };
}

/** Orders an attack on enemy ships. */
export function orderRaid(w: World, side: Side, o: RaidOrder, sideOf: SideOf): Outcome<World> {
  const p = tooEarly(w) ?? planRaid(w, side, o, sideOf);
  if (!p.ok) return p;
  const st = boatsState(w);
  const op = `Boat attack ${st.ops + 1}`;
  const raids = { ...st.raids };
  for (const x of p.value.legs) {
    const u = w.deployment.units[x.unit]!;
    const id = `${op}:${u.id}`;
    raids[id] = {
      id, op, side, country: u.country, unit: u.id, home: u.base, group: null, target: o.target, targetName: p.value.targetName, boats: u.count,
      orderedS: w.timeS, departS: x.departS, phase: "port", sunk: [],
      log: [{ s: w.timeS, text: `Ordered to attack ${p.value.targetName}: ${Math.round(x.km)} km by sea. Leaves at ${clockText(x.departS, w)}.` }],
    };
  }
  const names = p.value.legs.map((x) => (isFlotilla(w.deployment.units[x.unit]!) ? `${x.name} (${x.boats} boats)` : x.name)).join(", ");
  const why = `${op}: ${names} to ${p.value.targetName}. They fire about ${clockText(p.value.fireS, w)}.`;
  return { ok: true, value: addNote({ ...w, boats: { ...st, ops: st.ops + 1, raids } }, side, w.timeS, why), why: [why, ...p.value.warnings].join(" ") };
}

export interface RaidHomeOrder { op: string }

/** Calls everything of one attack home. What is still in port stays there. */
export function orderRaidHome(w: World, side: Side, o: RaidHomeOrder): Outcome<World> {
  const list = Object.values(boatsState(w).raids).filter((r) => r.op === o.op && r.side === side && (r.phase === "port" || r.phase === "out" || r.phase === "search"));
  if (!list.length) return { ok: false, reason: `Nothing of ${o.op} can be called back: it is on its way home, back in port or lost.` };
  let world = w;
  for (const r of list) world = turnHome(world, r, w.timeS, "Called back.");
  const why = `${o.op} was called back.`;
  return { ok: true, value: addNote(world, side, w.timeS, why), why };
}

// ------------------------------------------------------------------ the clock

const patch = (w: World, r: Raid, x: Partial<Raid>, text?: string, s = w.timeS): World => {
  const st = boatsState(w);
  const cur = st.raids[r.id] ?? r;
  return { ...w, boats: { ...st, raids: { ...st.raids, [r.id]: { ...cur, ...x, ...(text ? { log: [...cur.log, { s, text }] } : {}) } } } };
};
const raidNow = (w: World, r: Raid): Raid => boatsState(w).raids[r.id]!;

/** Sets a group at sea on its way to a point from where it is now, or null when there is no way by sea. */
export function sailTo(d: Deployment, baseId: string, to: LatLon, kmh: number, t: number, why: string): Deployment | null {
  const b = d.bases[baseId]!;
  const from = basePosition(b, t);
  const sea = seaRoute(from, to);
  if (!sea) return null;
  const move = { from, to: { lat: to.lat, lon: to.lon }, departS: t, arriveS: t + Math.max(1, Math.round(sea.lengthM / KM / kmh * H)), why, route: sea.points };
  return { ...d, bases: { ...d.bases, [baseId]: { ...b, lat: from.lat, lon: from.lon, move } } };
}

/** Turns for home, or stays in port if it had not left. */
function turnHome(w: World, r: Raid, t: number, why: string): World {
  if (r.phase === "port") return patch(w, r, { phase: "done", endS: t }, `${why} It had not left port.`, t);
  if (!atSea(r) || !r.group) return w;
  const u = w.deployment.units[r.unit]!, port = w.deployment.bases[r.home]!;
  const a = raidArms(u)!;
  let d = sailTo(w.deployment, r.group, port, a.kmh, t, `On the way home to ${port.name}.`);
  if (!d) {
    // No way found through the lanes from here: straight back.
    const b = w.deployment.bases[r.group]!, from = basePosition(b, t);
    const move = { from, to: { lat: port.lat, lon: port.lon }, departS: t, arriveS: t + Math.max(1, Math.round(distanceM(from, port) / KM / a.kmh * H)), why: `On the way home to ${port.name}.`, route: [from, { lat: port.lat, lon: port.lon }] };
    d = { ...w.deployment, bases: { ...w.deployment.bases, [r.group]: { ...b, lat: from.lat, lon: from.lon, move } } };
  }
  return patch({ ...w, deployment: d }, r, { phase: "home" }, why, t);
}

/** Leaves port as a group at sea and sets course for the ships. */
function leavePort(w: World, r: Raid, t: number): World {
  const u = w.deployment.units[r.unit]!;
  const port = w.deployment.bases[r.home]!;
  if (closedFor(w, port.id, "ship", t) !== null) {
    return addNote(patch(w, r, { phase: "done", endS: t }, `The piers at ${port.name} were damaged before it could leave.`, t), r.side, t, `${u.name} could not leave ${port.name}: the piers are damaged.`);
  }
  const f = formGroup(w.deployment, [u.id], port, u.name);
  return patch({ ...w, deployment: f.d }, r, { phase: "out", group: f.id, boats: u.count }, `${crewWords(u)} left ${port.name}.`, t);
}

/** Fires everything on board at the ships, as a salvo like any other, and turns for home. */
function fire(w: World, r: Raid, c: Contact, t: number): World {
  const u = w.deployment.units[r.unit]!;
  const a = raidArms(u)!;
  const weapon = EQUIPMENT_BY_ID.get(a.weapon)!;
  const count = raidLoad(w, u);
  const from = basePosition(w.deployment.bases[r.group!]!, t);
  const to = { lat: c.lat, lon: c.lon };
  const kmh = weapon.kind === "missile" ? weapon.speedKmh.value : 1000;
  const flight = Math.max(1, distanceM(from, to) / KM / kmh * H);
  const m0 = makeMission({ ...w, timeS: t }, {
    kind: "missile", task: "launch", side: r.side, u, count, equipment: a.weapon, wp: [from, to], arrive: [t, t + flight], leave: [t, t + flight],
    labels: [u.name, "Target"], targetIndex: 1, minFuel: null, fuel: null, refuelAt: [], tanker: null, oneWay: true,
    why: `${r.op}: ${crewWords(u)} fired ${count} × ${weapon.name} from ${km(distanceM(from, to))} km away. ${Math.round(flight) < 100 ? `${Math.round(flight)} seconds` : `${Math.round(flight / 60)} min`} in the air.`,
  });
  const m: Mission = {
    ...m0, op: r.op, role: "standoff", busyUnits: 0, name: `${r.op}: ${count} × ${weapon.name} at ${r.targetName}`,
    aim: { targetId: r.target, name: r.targetName, pos: to, weapon: a.weapon, weapons: count },
  };
  const world = launch(w, { missions: [m], warnings: [], why: m.why });
  const text = `Fired ${count} × ${weapon.name} at ${r.targetName} from ${km(distanceM(from, to))} km.`;
  const fired = patch(world, r, { fired: { s: t, weapon: a.weapon, count, mission: m.id } }, text, t);
  return addNote(turnHome(fired, raidNow(fired, r), t, "Turned for home."), r.side, t, `${r.op}: ${u.name} fired ${count} × ${weapon.name} at ${r.targetName}.`);
}

/** Back in port: the group at sea ends, the unit is a port unit again, and it rests. */
function arrive(w: World, r: Raid, t: number): World {
  const u = w.deployment.units[r.unit]!;
  const port = w.deployment.bases[r.home]!;
  const st = boatsState(w);
  const readyS = t + BOAT_RULES.restH * H;
  const lost = r.boats - u.count;
  const cells = w.cellsUsed?.[u.id];
  const world: World = {
    ...w, deployment: { ...w.deployment, units: { ...w.deployment.units, [u.id]: { ...u, base: r.home } } },
    ...(cells ? { cellsUsed: { ...w.cellsUsed, [u.id]: Math.min(cells, shipCells(u)) } } : {}),
    boats: { ...st, restS: { ...st.restS, [u.id]: readyS } },
  };
  const text = `${crewWords(u)} back in ${port.name}${lost > 0 ? `, ${lost} lost` : ""}. Ready again at ${clockText(readyS, w)}.`;
  return dropContact(patch(world, r, { phase: "done", endS: t }, text, t), other(r.side), r.group!, t, `went into port at ${port.name}`, SEA_RULES.trackMin * 60);
}

/** Takes a group off the other side's map: it is back in port, or nobody has seen it for too long. Told only if it was in view within `toldS`. */
function dropContact(w: World, side: Side, group: string, t: number, how: string, toldS: number): World {
  const id = `base:${group}`;
  const c = w.intel[side].contacts[id];
  if (!c || c.goneS !== null || c.destroyedS !== null) return w;
  const book = new Book(w.intel[side]);
  book.contacts[id] = { ...c, goneS: t };
  if (t - c.seenS <= toldS) book.note(t, `${c.name} ${how}.`);
  book.changed = true;
  return { ...w, intel: { ...w.intel, [side]: book.done() } };
}

/** One step of one trip. */
function move(w: World, r0: Raid, t: number, sideOf: SideOf): World {
  let world = w, r = r0;
  const u = world.deployment.units[r.unit];
  if (!u || u.count < 1) return patch(world, r, { phase: "lost", endS: t }, "Lost.", t);
  if (r.phase !== "home" && sideOf(u.mapId) !== r.side) return turnHome(world, r, t, "Its country left the war.");
  if (r.phase === "port") {
    if (t < r.departS) return world;
    world = leavePort(world, r, t);
    r = raidNow(world, r);
    if (!r.group) return world;
  }
  const a = raidArms(u)!;
  const b = world.deployment.bases[r.group!]!;
  const pos = basePosition(b, t);
  if (r.phase === "home") return b.move ? world : arrive(world, r, t);

  // 1. Look for the ships with its own radar and eyes.
  const target = world.deployment.bases[baseIdOf(r.target)];
  if (target && occupiedBases(world.deployment).has(target.id)) {
    const real = basePosition(target, t);
    if (distanceM(pos, real) <= a.seesKm * KM) {
      const tg = enemyTargets(world, r.side, sideOf, t).find((x) => x.id === r.target);
      if (tg) {
        const book = new Book(world.intel[r.side]);
        see(book, world, tg, { level: "located", pos: blur(world.seed, real, 0.5, "raid", r.id, t), errorKm: 0.5, by: u.name, byCountry: u.country }, t);
        world = { ...world, intel: { ...world.intel, [r.side]: book.done() } };
      }
    }
  }
  const c = world.intel[r.side].contacts[r.target];
  if (!c || c.destroyedS !== null || c.goneS !== null) return turnHome(world, r, t, `${r.targetName} is no longer there.`);
  if (u.count < r.boats * BOAT_RULES.breakOff) return addNote(turnHome(world, r, t, "Too many boats lost: it breaks off."), r.side, t, `${u.name} broke off: ${r.boats - u.count} of ${r.boats} boats lost.`);

  // 2. In range of ships that are in sight now: fire.
  const away = distanceM(pos, c) / KM;
  const inSight = t - c.seenS <= SEA_RULES.trackMin * 60;
  if (inSight && away <= a.fireKm) return fire(world, r, c, t);

  // 3. Fuel for the way home.
  const port = world.deployment.bases[r.home]!;
  if (a.reachKm < Infinity) {
    const budgetS = 2 * a.reachKm / a.kmh * H;
    if (t - r.departS + distanceM(pos, port) / KM * BOAT_RULES.homeDetour / a.kmh * H > budgetS) return addNote(turnHome(world, r, t, "Only enough fuel left to get home."), r.side, t, `${u.name} turned back: it has only enough fuel left to get home.`);
  }

  // 4. Steer for the last known place, or wait there for a while.
  const aimed = b.move ? distanceM(b.move.to, c) / KM : away;
  if (aimed > BOAT_RULES.followKm) {
    const d = sailTo(world.deployment, b.id, { lat: c.lat, lon: c.lon }, a.kmh, t, `${r.op}: on the way to attack ${r.targetName}.`);
    if (!d) return turnHome(world, r, t, `There is no way by sea to where ${r.targetName} went.`);
    const { searchUntilS: _s, ...rest } = r;
    return patch({ ...world, deployment: d }, rest as Raid, { phase: "out" });
  }
  if (b.move) return world;
  if (r.phase !== "search") return patch(world, r, { phase: "search", searchUntilS: t + BOAT_RULES.searchH * H }, `Reached the place where ${r.targetName} was last seen. Nothing in sight: it looks around.`, t);
  if (t >= (r.searchUntilS ?? 0)) return addNote(turnHome(world, r, t, "Found nothing. Turned for home."), r.side, t, `${u.name} did not find ${r.targetName} and turned for home.`);
  return world;
}

// ------------------------------------------------------------------ the defence against boats

interface Warship { u: DUnit; pos: LatLon; where: string; helicopters: { name: string; ready: number; missiles: number; weapon: string; reachKm: number } | null }

/** The side's warships, where they are now, with the helicopters each can send up at once. */
function warships(w: World, side: Side, sideOf: SideOf, t: number): Warship[] {
  return Object.values(w.deployment.units).flatMap((u) => {
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    const b = w.deployment.bases[u.base];
    if (e?.kind !== "ship" || e.boat || u.count < 1 || u.move || !b || sideOf(u.mapId) !== side) return [];
    const h = e.helicopters;
    return [{
      u, pos: basePosition(b, t), where: b.name,
      helicopters: h && h.count.value > 0 ? { name: h.name, ready: Math.max(1, Math.ceil(h.count.value * BOAT_RULES.helicopterReady)), missiles: h.missiles.value, weapon: h.weapon, reachKm: h.reachKm.value } : null,
    }];
  }).sort((a, b) => a.u.id.localeCompare(b.u.id));
}

/** Helicopters of a warship: how many it can send up at once, and when they are ready. Null when it has none. For the screen. */
export function helicoptersOf(w: World, u: DUnit): { name: string; count: number; ready: number; missiles: number; weapon: string; reachKm: number; busyUntilS: number | null } | null {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  const h = e?.kind === "ship" ? e.helicopters : undefined;
  if (!h || h.count.value <= 0) return null;
  const until = boatsState(w).helicoptersS[u.id] ?? 0;
  return { name: h.name, count: h.count.value, ready: Math.max(1, Math.ceil(h.count.value * BOAT_RULES.helicopterReady)), missiles: h.missiles.value, weapon: h.weapon, reachKm: h.reachKm.value, busyUntilS: until > w.timeS ? until : null };
}

/** The side's ships look for attackers near them. */
function lookout(w: World, side: Side, ships: readonly Warship[], raids: readonly Raid[], targets: ReadonlyMap<string, Target>, t: number): World {
  const book = new Book(w.intel[side]);
  for (const r of raids) {
    const tg = targets.get(`base:${r.group}`);
    if (!tg) continue;
    const small = isBoatGroup(w.deployment, r.group!);
    const old = book.contacts[tg.id];
    const tracked = !!old && old.goneS === null && t - old.seenS <= SEA_RULES.trackMin * 60;
    for (const s of ships) {
      const d = distanceM(s.pos, tg.pos) / KM;
      const near = d <= (small ? BOAT_RULES.warshipSeesKm : BOAT_RULES.shipSeesKm);
      const flown = !near && !!s.helicopters && d <= BOAT_RULES.helicopterSeesKm;
      if (!near && !flown) continue;
      if (roll(w.seed, "lookout", s.u.id, r.id, t) >= (near ? BOAT_RULES.warshipFind : tracked ? BOAT_RULES.warshipFind : BOAT_RULES.helicopterFind)) continue;
      see(book, w, tg, { level: "identified", pos: blur(w.seed, tg.pos, 0.5, "lookout", s.u.id, r.id, t), errorKm: 0.5, by: near ? s.u.name : `${s.helicopters!.name} from ${s.u.name}`, byCountry: s.u.country, ...(tracked ? { tracked: true as const } : {}) }, t);
      if (!tracked || old?.level === "suspected") book.note(t, `${near ? s.u.name : `A helicopter from ${s.u.name}`} saw ${tg.name.toLowerCase()} ${Math.round(d)} km from ${s.where}.`);
      break;
    }
  }
  return book.changed ? { ...w, intel: { ...w.intel, [side]: book.done() } } : w;
}

/** Fires shots at a flotilla until they are used up or no boat is left. Returns the boats sunk and shots fired. */
function shoot(w: World, boats: number, shots: number, chance: number, ...key: (string | number)[]): { sunk: number; fired: number } {
  let sunk = 0, fired = 0;
  while (fired < shots && sunk < boats) if (roll(w.seed, "boat", ...key, fired++) < chance) sunk++;
  return { sunk, fired };
}

const GUNS = "Ships' guns";

/** Everything of the side that can sink boats fires at those it has in view: aircraft on patrol, helicopters, then guns. */
function hunt(w: World, side: Side, ships: readonly Warship[], raids: readonly Raid[], t: number): World {
  let world = w;
  const seen = raids.filter((r) => {
    const c = w.intel[side].contacts[`base:${r.group}`];
    return isBoatGroup(w.deployment, r.group!) && !!c && c.goneS === null && c.destroyedS === null && t - c.seenS <= SEA_RULES.trackMin * 60;
  });
  if (!seen.length) return w;
  const left = (r: Raid) => world.deployment.units[r.unit]!.count;
  const posOf = new Map(seen.map((r) => [r.id, basePosition(w.deployment.bases[r.group!]!, t)]));
  /** Boats with some left, nearest first. */
  const near = (p: LatLon, reachKm: number) => seen.map((r) => ({ r, km: distanceM(p, posOf.get(r.id)!) / KM })).filter((x) => x.km <= reachKm && left(x.r) > 0).sort((a, b) => a.km - b.km || a.r.id.localeCompare(b.r.id));
  const tally = new Map<string, { r: Raid; by: string; from: string; sunk: number }>();
  const hit = (r: Raid, sunk: number, by: string, from: string) => {
    const k = `${r.id}|${by}`;
    const x = tally.get(k) ?? { r, by, from, sunk: 0 };
    tally.set(k, { ...x, sunk: x.sunk + sunk });
    if (sunk < 1) return;
    const u = world.deployment.units[r.unit]!;
    world = { ...world, deployment: { ...world.deployment, units: { ...world.deployment.units, [u.id]: { ...u, count: u.count - sunk } } } };
  };
  const state = (x: Partial<BoatsState>) => { world = { ...world, boats: { ...boatsState(world), ...x } }; };

  for (const m of Object.values(w.missions).sort((x, y) => x.id.localeCompare(y.id))) {
    if (m.side !== side || m.kind !== "flight" || m.task !== "patrol" || !airborne(m, t)) continue;
    const e = EQUIPMENT_BY_ID.get(m.equipment);
    if (e?.kind !== "aircraft" || (e.role !== "fighter" && e.role !== "strike")) continue;
    const shots = m.count * BOAT_RULES.patrolShots - (boatsState(world).patrolShots[m.id] ?? 0);
    const at = missionAt(m, t).position;
    const x = shots > 0 ? near(at, BOAT_RULES.patrolKm)[0] : undefined;
    if (!x) continue;
    const s = shoot(w, left(x.r), shots, BOAT_RULES.patrolHit, m.id, x.r.id, t);
    state({ patrolShots: { ...boatsState(world).patrolShots, [m.id]: (boatsState(world).patrolShots[m.id] ?? 0) + s.fired } });
    hit(x.r, s.sunk, `${e.name} on patrol`, m.name);
  }
  for (const s of ships) {
    const h = s.helicopters;
    if (!h || (boatsState(world).helicoptersS[s.u.id] ?? 0) > t) continue;
    // Only boats known long enough for the helicopters to have flown there.
    const x = near(s.pos, h.reachKm).find((y) => y.km <= BOAT_RULES.helicopterKmh * (t - w.intel[side].contacts[`base:${y.r.group}`]!.firstS + RECON_RULES.tickS) / H);
    if (!x) continue;
    const out = shoot(w, left(x.r), h.ready * h.missiles, BOAT_RULES.helicopterHit, s.u.id, x.r.id, t);
    state({ helicoptersS: { ...boatsState(world).helicoptersS, [s.u.id]: t + Math.round((BOAT_RULES.helicopterCycleH + x.km / BOAT_RULES.helicopterKmh) * H) } });
    hit(x.r, out.sunk, `${h.name.replace(/^.* and /, "")} helicopters`, s.where);
  }
  for (const s of ships) {
    const x = near(s.pos, BOAT_RULES.gunKm)[0];
    if (!x) continue;
    hit(x.r, shoot(w, left(x.r), BOAT_RULES.gunShots, BOAT_RULES.gunHit, "gun", s.u.id, x.r.id, t).sunk, GUNS, s.where);
  }

  for (const { r, by, from, sunk } of tally.values()) {
    const u = world.deployment.units[r.unit]!;
    const rest = u.count > 0 ? `${u.count} left` : "none left";
    const what = sunk > 0 ? `sank ${sunk} boat${sunk === 1 ? "" : "s"} (${rest})` : "fired and missed";
    world = addNote(world, side, t, `${by} ${by === GUNS ? "at" : "from"} ${from} ${what}.`);
    if (sunk > 0) {
      const cur = raidNow(world, r);
      world = patch(world, cur, { sunk: [...cur.sunk, { s: t, count: sunk, by }] }, `${sunk} boat${sunk === 1 ? "" : "s"} sunk by ${by === GUNS ? "the ships' guns" : by}. ${u.count > 0 ? `${u.count} left.` : "None left."}`, t);
      world = addNote(world, r.side, t, `${u.name}: ${sunk} boat${sunk === 1 ? "" : "s"} sunk by ${by === GUNS ? "the ships' guns" : by}. ${u.count > 0 ? `${u.count} left.` : "None left."}`);
    }
    if (u.count < 1) {
      const id = `base:${r.group}`;
      const c = world.intel[side].contacts[id];
      if (c && c.destroyedS === null) world = { ...world, intel: { ...world.intel, [side]: { ...world.intel[side], contacts: { ...world.intel[side].contacts, [id]: { ...c, destroyedS: t } } } } };
    }
  }
  return world;
}

/** Everything about attacks by boats at one tick: they sail, look and fire, and the ships they attack look out and shoot. */
export function boatsTick(w: World, t: number, sideOf: SideOf): World {
  if (!w.boats || !Object.values(w.boats.raids).some(active)) return w;
  let world = w;
  for (const id of Object.keys(w.boats.raids)) {
    const r = boatsState(world).raids[id]!;
    if (active(r)) world = move(world, r, t, sideOf);
  }
  for (const side of ["A", "B"] as const) {
    const raids = Object.values(boatsState(world).raids).filter((r) => r.side === other(side) && atSea(r) && world.deployment.units[r.unit]!.count > 0);
    if (!raids.length) continue;
    const ships = warships(world, side, sideOf, t);
    // Most of a trip is far from any ship: then there is nothing to look for yet.
    const close = raids.filter((r) => { const at = basePosition(world.deployment.bases[r.group!]!, t); return ships.some((s) => distanceM(s.pos, at) <= BOAT_RULES.helicopterSeesKm * KM); });
    if (close.length) {
      const targets = new Map(enemyTargets(world, side, sideOf, t).filter((x) => x.kind === "base").map((x) => [x.id, x]));
      world = lookout(world, side, ships, close, targets, t);
    }
    world = hunt(world, side, ships, raids, t);
    for (const r of raids) {
      const c = world.intel[side].contacts[`base:${r.group}`];
      if (c && isBoatGroup(world.deployment, r.group!) && t - c.seenS > BOAT_RULES.lostH * H) world = dropContact(world, side, r.group!, t, "", -1);
    }
  }
  return world;
}

/** What an attack is doing now, for lists. */
export function raidStatus(w: World, r: Raid): string {
  const b = r.group ? w.deployment.bases[r.group] : undefined;
  switch (r.phase) {
    case "port": return `Leaves ${w.deployment.bases[r.home]?.name ?? "port"} at ${clockText(r.departS, w)}`;
    case "out": {
      const c = w.intel[r.side].contacts[r.target];
      const at = b ? basePosition(b, w.timeS) : null;
      return `On the way to ${r.targetName}${c && at ? `, ${km(distanceM(at, c))} km away` : ""}`;
    }
    case "search": return `Looking for ${r.targetName}`;
    case "home": return b?.move ? `On the way home, in port at ${clockText(b.move.arriveS, w)}` : "On the way home";
    case "done": return r.fired ? "Back in port" : "Back in port, did not fire";
    case "lost": return "All lost";
  }
}
