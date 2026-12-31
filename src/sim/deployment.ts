/**
 * Deployment: which units are at which base, and moving them. Step 4.
 *
 * Everything here is pure and deterministic: a function takes the current deployment and returns
 * a new one, or a refusal with a reason the player can read. Base space, travel speeds and build
 * times are game rules, not real-world figures; they live in RULES so they are easy to find and tune.
 * No country names in this file (CLAUDE.md rule 5): everything comes from the country files.
 */
import {
  BUILD_KINDS, EQUIPMENT_BY_ID, ISO3_TO_NUMERIC, countryAt, heldAt,
  type Base as DataBase, type BuildKind, type CheckedForces, type Equipment, type HeldLand, type Submarine,
} from "../data";
import { distanceM, intermediate } from "./detmath";
import { roadRoute, type RoadRoute } from "./roadroute";
import { wayRound } from "./airway";
import { opensToSea, passagesText, seaRoute, shoreNear } from "./searoute";

export type Side = "A" | "B";
/** Which coalition a country (by map id) is in, or undefined when neutral. */
export type SideOf = (mapId: string) => Side | undefined;

/** What a unit needs from a base. */
export type UnitClass = "aircraft" | "launcher" | "air-defence" | "ship" | "space" | "ground";

export interface Capacity {
  /** Aircraft and reconnaissance drones. */
  aircraft: number;
  /** Missile and rocket launchers, one-way drone launch teams. */
  launchers: number;
  /** Air defence batteries and radars. */
  airDefence: number;
  ships: number;
}

export interface LatLon { lat: number; lon: number }

export interface GroupMove {
  from: LatLon; to: LatLon; departS: number; arriveS: number; why: string;
  /** The way by sea, from start to end, so the group sails around land (see searoute.ts). */
  route: readonly LatLon[];
}

export interface DBase {
  /** "ISO3:base-id", unique across countries. */
  id: string;
  /** Owner country, ISO alpha-3. */
  country: string;
  /** Map id of the country the base stands in (or the owner's, at sea). */
  hostMapId: string;
  name: string;
  lat: number;
  lon: number;
  kind: DataBase["kind"];
  atSea: boolean;
  /** On land its owner holds inside the host country in a war: ground units drive there from home. */
  occupied?: true;
  /** The front has passed it and the enemy holds it: nothing can be there (land.ts). */
  fallen?: true;
  /** Built by the player during the game. */
  built: boolean;
  /** Game time when a built base is ready, or when a group in port or in repair can sail. 0 when ready. */
  readyAtS: number;
  capacity: Capacity;
  /** A group at sea that is sailing somewhere. */
  move: GroupMove | null;
}

export interface UnitMove {
  from: string;
  to: string;
  fromPos: LatLon;
  toPos: LatLon;
  departS: number;
  /** When it is ready at the new base. */
  arriveS: number;
  /** When it leaves the old base (packed up, ready to fly or to sail), and when it reaches the new one and starts to set up. */
  leaveS: number;
  reachS: number;
  /** How the travel time was worked out, in words. */
  why: string;
  /** The move was cancelled: it is on its way back to the base it left (moveback.ts). */
  back?: true;
  /** Flown as this mission (tankers that go with fighters): the map shows the flight, not a separate move. */
  withMission?: string;
  /** Flown there by cargo aircraft of this type (equipment id): batteries and launchers that cannot drive. */
  byAir?: string;
  /**
   * Ships: the way by sea, from start to end (searoute.ts). Batteries that drive around a bay: the way by road (roadroute.ts).
   * Batteries that fly round enemy countries: the way through the air (airway.ts). Others go in a straight line.
   */
  route?: readonly LatLon[];
}

export interface DUnit {
  /** "ISO3:unit-id". */
  id: string;
  country: string;
  mapId: string;
  name: string;
  equipment: string;
  /** Aircraft, launchers, batteries or ships (the middle of the published range, rounded). */
  count: number;
  cls: UnitClass;
  /** Base it is at, or leaving from while it moves. */
  base: string;
  move: UnitMove | null;
}

export interface Deployment {
  timeS: number;
  bases: Readonly<Record<string, DBase>>;
  units: Readonly<Record<string, DUnit>>;
  /** Owner ISO3 to map id, and whether it can airlift ground units. */
  countries: Readonly<Record<string, { mapId: string; name: string; airlift: boolean }>>;
}

export type Outcome<T> = { ok: true; value: T; why: string } | { ok: false; reason: string };

/** Game rules for deployment. Not real-world numbers, so no sources: tune them freely. */
export const RULES = {
  /** A real base has room for this many times what was there at the start. A soft limit: the player can confirm and go over it. */
  roomFactor: 1.5,
  /** Room at a base at the start, by kind, when it had nothing of that class. */
  baseRoom: {
    air: { aircraft: 48, launchers: 20, airDefence: 6, ships: 0 },
    naval: { aircraft: 0, launchers: 20, airDefence: 4, ships: 8 },
    missile: { aircraft: 0, launchers: 60, airDefence: 6, ships: 0 },
    "air-defence": { aircraft: 0, launchers: 0, airDefence: 8, ships: 0 },
    army: { aircraft: 0, launchers: 40, airDefence: 6, ships: 0 },
    artillery: { aircraft: 0, launchers: 40, airDefence: 4, ships: 0 },
    command: { aircraft: 0, launchers: 0, airDefence: 4, ships: 0 },
    nuclear: { aircraft: 0, launchers: 0, airDefence: 6, ships: 0 },
    oil: { aircraft: 0, launchers: 0, airDefence: 4, ships: 0 },
    front: { aircraft: 0, launchers: 0, airDefence: 6, ships: 0 },
  } satisfies Record<DataBase["kind"], Capacity>,
  /** A group at sea: aircraft room comes from its carriers; this is room for escorts. */
  groupShips: 12,
  /**
   * Bases built during the game, by kind: hours until it is ready, room, and how far it must be from any other base, km.
   * An air base is a forward airstrip for a few squadrons; a naval base is a pier with a store. Positions for guns,
   * launchers or batteries need little more than levelled ground, so they are ready soonest and may stand close to others.
   * Every kind can be ready in time to be of use in a war of three days.
   */
  build: {
    air: { hours: 48, spacingKm: 30, room: { aircraft: 24, launchers: 20, airDefence: 4, ships: 0 } },
    naval: { hours: 48, spacingKm: 20, room: { aircraft: 0, launchers: 20, airDefence: 4, ships: 6 } },
    army: { hours: 24, spacingKm: 15, room: { aircraft: 0, launchers: 10, airDefence: 4, ships: 0 } },
    artillery: { hours: 12, spacingKm: 10, room: { aircraft: 0, launchers: 36, airDefence: 2, ships: 0 } },
    missile: { hours: 24, spacingKm: 15, room: { aircraft: 0, launchers: 40, airDefence: 4, ships: 0 } },
    "air-defence": { hours: 12, spacingKm: 10, room: { aircraft: 0, launchers: 0, airDefence: 8, ships: 0 } },
  } satisfies Record<BuildKind, { hours: number; spacingKm: number; room: Capacity }>,
  /** Bases one country may build in a war, of all kinds together. */
  maxBuiltPerCountry: 12,
  /** A naval base goes to the shore closest to the point that was chosen, at most this far away, km. */
  shoreKm: 25,
  /** Aircraft: hours to get ready before a ferry flight. */
  aircraftPrepH: 2,
  /** Ferry flights fly at about airliner speed with tankers, even for aircraft that can fly faster. */
  ferryMaxKmh: 850,
  /** Ferry range without refuelling (drop tanks, no weapons), as times the combat radius. */
  ferryRangeFactor: 3,
  /** Aircraft that cannot refuel in the air land on the way: hours per stop. */
  ferryStopH: 2,
  /** One tanker flies with this many aircraft on a long ferry flight. */
  ferryReceiversPerTanker: 4,
  /** Ground units by road: hours to pack up and set up again, speed and how much longer roads are than a straight line. */
  roadSetupH: 6,
  roadKmh: 40,
  roadFactor: 1.3,
  /** Tanks and artillery go by road or rail only, through land of their own side: at most this far over sea or through land of others, km. */
  roadGapKm: 45,
  /** Ground units by air: hours to arrange the airlift and set up, and transport speed. */
  airliftSetupH: 30,
  /** A rocket launcher (HIMARS, M270) is one vehicle that rolls on and off by itself: fewer hours. */
  airliftSetupLauncherH: 12,
  airliftKmh: 750,
  /** Cargo aircraft that carry this much take the vehicles of a battery, kg. Smaller ones do not. */
  airliftPayloadKg: 45_000,
  /** The aircraft shown when neither the country nor a partner has such a big one in its files. */
  airliftOther: "c-130",
  /** Ships: hours to sail and share of top speed used in transit. They follow sea lanes around land (searoute.ts). */
  shipPrepH: 4,
  /** Fast boats that move to another port are ready to leave sooner. */
  boatPrepH: 1,
  shipSpeedShare: 0.75,
} as const;

const H = 3600;

// ------------------------------------------------------------------ building the start state

export function classOf(e: Equipment): UnitClass {
  switch (e.kind) {
    case "aircraft": return "aircraft";
    case "drone": return e.role === "one-way-attack" ? "launcher" : "aircraft";
    // A torpedo is never a unit of its own: submarines, ships and aircraft carry it.
    case "torpedo":
    case "missile":
    case "launcher": return "launcher";
    case "air-defence":
    case "radar": return "air-defence";
    case "ship": return "ship";
    case "satellite":
    case "warning-satellite": return "space";
    case "ground": return "ground";
  }
}

const capKey = (cls: UnitClass): keyof Capacity | null =>
  cls === "aircraft" ? "aircraft" : cls === "launcher" ? "launchers" : cls === "air-defence" ? "airDefence" : cls === "ship" ? "ships" : null;

/** Whether a unit is a flotilla of small, fast boats: one unit with many boats, which goes out only for attacks (boats.ts). */
export const isFlotilla = (u: Pick<DUnit, "equipment">): boolean => { const e = EQUIPMENT_BY_ID.get(u.equipment); return e?.kind === "ship" && !!e.boat; };

/** What the catalogue says about a submarine, or undefined for all other units. */
export function submarineOf(u: Pick<DUnit, "equipment">): Submarine | undefined {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  return e?.kind === "ship" ? e.submarine : undefined;
}
export const isSubmarine = (u: Pick<DUnit, "equipment">): boolean => !!submarineOf(u);

/** The groups at sea that are one submarine, kept as long as no unit changes: many looks ask for it. */
const subGroups = new WeakMap<Deployment["units"], ReadonlySet<string>>();

/** Whether a group at sea is a submarine: no radar, satellite or patrol sees it, only those who hunt it under water (asw.ts). */
export function isSubGroup(d: Deployment, baseId: string): boolean {
  let groups = subGroups.get(d.units);
  if (!groups) subGroups.set(d.units, groups = new Set(Object.values(d.units).filter(isSubmarine).map((u) => u.base)));
  return groups.has(baseId) && !!d.bases[baseId]?.atSea;
}

/** The speed a ship keeps up on a long trip, knots. A submarine goes only as fast as it stays quiet. */
const tripKn = (u: DUnit): number => {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  return submarineOf(u)?.quietKn.value ?? (e?.kind === "ship" ? e.maxSpeedKn.value : 20) * RULES.shipSpeedShare;
};

/** Room a unit takes at a base: a flotilla of small boats lies at one pier, like one ship. */
const roomFor = (u: DUnit): number => (isFlotilla(u) ? Math.min(1, u.count) : u.count);

/** Turns the approved country files into the starting deployment (where everything is on the date the country files describe). */
export function initialDeployment(countries: readonly CheckedForces[]): Deployment {
  const bases: Record<string, DBase> = {};
  const units: Record<string, DUnit> = {};
  const owners: Record<string, { mapId: string; name: string; airlift: boolean }> = {};
  for (const c of countries) {
    owners[c.id] = { mapId: c.mapId, name: c.name, airlift: c.airlift };
    for (const b of c.bases) {
      bases[`${c.id}:${b.id}`] = {
        id: `${c.id}:${b.id}`, country: c.id,
        hostMapId: b.host ? (ISO3_TO_NUMERIC[b.host] ?? b.host) : c.mapId,
        name: b.name, lat: b.lat, lon: b.lon, kind: b.kind, atSea: !!b.atSea, ...(b.occupied ? { occupied: true as const } : {}),
        built: false, readyAtS: b.atSea && b.readyInDays ? Math.round(b.readyInDays * 24 * H) : 0, capacity: { ...RULES.baseRoom[b.kind] }, move: null,
      };
    }
    for (const u of c.units) {
      const e = EQUIPMENT_BY_ID.get(u.equipment);
      if (!e) throw new Error(`${c.id} unit ${u.id}: unknown equipment ${u.equipment}`);
      const count = Math.max(1, Math.round(u.count.value));
      const unit: DUnit = {
        id: `${c.id}:${u.id}`, country: c.id, mapId: c.mapId, name: u.name, equipment: u.equipment,
        // A made war can start a unit at an ally's base, written in full: "POL:lask" (scenario.ts).
        count, cls: classOf(e), base: u.base.includes(":") ? u.base : `${c.id}:${u.base}`, move: null,
      };
      if (unit.cls !== "ship" || count === 1 || isFlotilla(unit)) { units[unit.id] = unit; continue; }
      // Every ship is its own unit, so each one shows on the map and takes its own orders.
      for (let k = 1; k <= count; k++) {
        const id = `${unit.id}.${k}`;
        units[id] = { ...unit, id, count: 1, name: u.names?.length === count ? u.names[k - 1]! : `${u.name} (${k} of ${count})` };
      }
    }
  }
  // Room: the base's default, or half as much again as was there at the start, whichever is more.
  const load = new Map<string, Capacity>();
  for (const u of Object.values(units)) {
    const k = capKey(u.cls);
    if (!k) continue;
    const l = load.get(u.base) ?? { aircraft: 0, launchers: 0, airDefence: 0, ships: 0 };
    l[k] += roomFor(u);
    load.set(u.base, l);
  }
  for (const b of Object.values(bases)) {
    const l = load.get(b.id);
    if (b.atSea) {
      b.capacity = { aircraft: carrierRoom(units, b.id), launchers: 0, airDefence: 0, ships: RULES.groupShips };
      continue;
    }
    if (!l) continue;
    for (const k of ["aircraft", "launchers", "airDefence", "ships"] as const) {
      if (l[k] > 0) b.capacity[k] = Math.max(b.capacity[k], Math.ceil(l[k] * RULES.roomFactor));
    }
  }
  return { timeS: 0, bases, units, countries: owners };
}

/** Aircraft room of a group at sea: the sum of its carriers' aircraft. */
function carrierRoom(units: Readonly<Record<string, DUnit>>, baseId: string): number {
  let room = 0;
  for (const u of Object.values(units)) {
    if (u.base !== baseId || u.move) continue;
    const e = EQUIPMENT_BY_ID.get(u.equipment);
    if (e?.kind === "ship" && e.aircraft) room += Math.round(e.aircraft.value) * u.count;
  }
  return room;
}

// ------------------------------------------------------------------ questions about the state

interface AtBase { here: DUnit[]; inbound: DUnit[]; used: Capacity }
// Asked for every base on the map in every tick, and the same until a unit changes: all units are walked
// through once for all bases, not once for each base.
const byBase = new WeakMap<Deployment["units"], ReadonlyMap<string, AtBase>>();
function atBase(d: Deployment, baseId: string): AtBase | undefined {
  let known = byBase.get(d.units);
  if (!known) {
    const by = new Map<string, AtBase>();
    for (const u of Object.values(d.units)) {
      const id = u.move ? u.move.to : u.base;
      let at = by.get(id);
      if (!at) by.set(id, at = { here: [], inbound: [], used: { aircraft: 0, launchers: 0, airDefence: 0, ships: 0 } });
      (u.move ? at.inbound : at.here).push(u);
      const k = capKey(u.cls);
      if (k) at.used[k] += roomFor(u);
    }
    byBase.set(d.units, known = by);
  }
  return known.get(baseId);
}

/** How much of each kind of room a base uses, counting units on their way there. */
export function roomUsed(d: Deployment, baseId: string): Capacity {
  return { ...(atBase(d, baseId)?.used ?? { aircraft: 0, launchers: 0, airDefence: 0, ships: 0 }) };
}

/** How many more units of a class fit at a base, counting units on their way there. */
export function roomLeft(d: Deployment, baseId: string, cls: UnitClass): number {
  const b = d.bases[baseId];
  const k = capKey(cls);
  if (!b || !k) return 0;
  return Math.max(0, b.capacity[k] - roomUsed(d, baseId)[k]);
}

/** Units at a base (not counting ones that left), and units on their way to it. */
export function unitsAt(d: Deployment, baseId: string): { here: DUnit[]; inbound: DUnit[] } {
  const at = atBase(d, baseId);
  return { here: [...(at?.here ?? [])], inbound: [...(at?.inbound ?? [])] };
}

/**
 * Ships that carry aircraft (carriers and amphibious assault ships). Each leads a group at sea: its
 * aircraft live on the group, so it sails with the group and never leaves it.
 */
export const carriesAircraft = (u: Pick<DUnit, "equipment">): boolean => { const e = EQUIPMENT_BY_ID.get(u.equipment); return e?.kind === "ship" && !!e.aircraft; };
const isCarrier = carriesAircraft;

/**
 * Bases with something at them or on the way to them. A group at sea whose last ship has left is
 * not in this set: it is no longer drawn, found or aimed at.
 */
export function occupiedBases(d: Deployment): ReadonlySet<string> {
  const known = occupied.get(d.units);
  if (known) return known;
  const out = new Set<string>();
  for (const u of Object.values(d.units)) {
    if (u.count < 1) continue;
    out.add(u.move ? u.move.to : u.base);
  }
  occupied.set(d.units, out);
  return out;
}
// Asked for many times in every tick, and the same until a unit changes.
const occupied = new WeakMap<Deployment["units"], ReadonlySet<string>>();
const ships = new WeakMap<Deployment["units"], ReadonlyMap<string, DUnit[]>>();

/** Ships at a base, not counting ones that have left: the group's carrier (if any) first, then by id. */
export function shipsAt(d: Deployment, baseId: string): DUnit[] {
  let known = ships.get(d.units);
  if (!known) {
    const by = new Map<string, DUnit[]>();
    for (const u of Object.values(d.units)) {
      if (u.move || u.cls !== "ship" || u.count < 1) continue;
      const list = by.get(u.base);
      if (list) list.push(u); else by.set(u.base, [u]);
    }
    for (const list of by.values()) list.sort((a, b) => Number(isCarrier(b)) - Number(isCarrier(a)) || a.id.localeCompare(b.id));
    ships.set(d.units, known = by);
  }
  return [...(known.get(baseId) ?? [])];
}

/** Where a base is, or for a group under way, where it is going (units fly to meet it there). */
function posOf(b: DBase): LatLon {
  return b.move ? b.move.to : { lat: b.lat, lon: b.lon };
}

const km = (m: number) => Math.round(m / 1000).toLocaleString("en-GB");
const hours = (h: number) => (h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24 * 10) / 10} days`);

/** Whether missile and rocket launchers can stand at a kind of base. */
export const takesLaunchers = (b: Pick<DBase, "kind" | "atSea">): boolean => !b.atSea && (b.kind === "missile" || b.kind === "artillery" || b.kind === "army" || b.kind === "naval" || b.kind === "air");

/** Why a kind of unit cannot be kept at a kind of base, or null if it can. */
export function stationProblem(u: Pick<DUnit, "name" | "equipment" | "cls">, b: Pick<DBase, "name" | "kind" | "atSea">): string | null {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (!e) return "Unknown equipment.";
  switch (u.cls) {
    case "space": return "Satellites stay in orbit; they cannot be moved to a base.";
    case "aircraft":
      if (b.atSea) return e.kind === "aircraft" && e.carrier ? null : `${e.name} cannot fly from a ship.`;
      return b.kind === "air" ? null : `${b.name} has no runway for aircraft. Choose an air base.`;
    case "launcher":
      if (b.atSea) return "Launchers cannot be based at sea.";
      return takesLaunchers(b) ? null : `${b.name} is not a place for launchers. Choose an air base, a missile base, an artillery base, an army base or a port.`;
    case "air-defence":
      return b.atSea ? "Land air defence batteries cannot be based at sea." : null;
    case "ground":
      if (b.kind === "artillery") return e.kind === "ground" && e.role === "artillery" ? null : `${b.name} has positions for guns and rocket launchers only. Send ${e.kind === "ground" && e.role === "infantry" ? "infantry" : "tanks and vehicles"} to an army base or to an army group at the front.`;
      return b.kind === "front" || b.kind === "army" ? null : `${b.name} is not a place for ${e.kind === "ground" && e.role === "infantry" ? "infantry" : "tanks and artillery"}. Choose an army group at the front or an army base.`;
    case "ship":
      if (b.atSea && isSubmarine(u)) return `${u.name} works alone: a submarine does not join a group of ships.`;
      if (b.atSea && isFlotilla(u)) return `${u.name} stays in port between attacks: small boats carry little fuel and cannot stay at sea.`;
      return b.atSea || b.kind === "naval" ? null : `${b.name} is not a port. Ships go to naval bases or groups at sea.`;
  }
}

/** Whether units of `country` may use base `b`: their own bases, or an ally's base in an allied country. */
export function accessProblem(d: Deployment, country: string, b: DBase, sideOf: SideOf): string | null {
  if (b.country === country) return null; // its own bases, including ones abroad by existing agreement
  const me = d.countries[country];
  if (!me) return "Unknown country.";
  const mySide = sideOf(me.mapId);
  if (!mySide) return `${me.name} is not in the war. Put it in a coalition first.`;
  const owner = d.countries[b.country];
  if (!owner || sideOf(owner.mapId) !== mySide) return `${b.name} belongs to ${owner?.name ?? b.country}, which is not on your side.`;
  // An ally's base may be used unless it stands in an enemy country (neutral hosts are allowed).
  const hostSide = sideOf(b.hostMapId);
  if (hostSide !== undefined && hostSide !== mySide) {
    return `${b.name} stands in a country that is not on your side, and it has not agreed to host ${me.name}'s forces.`;
  }
  return null;
}

// ------------------------------------------------------------------ orders

/** Plans moving a unit to another base: the travel time, or the reason it is not allowed. */
export function planMove(d: Deployment, unitId: string, toBaseId: string, sideOf: SideOf, overRoom = false): Outcome<Omit<UnitMove, "why">> {
  const u = d.units[unitId];
  const to = d.bases[toBaseId];
  if (!u) return { ok: false, reason: "Unknown unit." };
  if (!to) return { ok: false, reason: "Unknown base." };
  const from = d.bases[u.base];
  if (!from) return { ok: false, reason: "The unit's base no longer exists." };
  if (u.move) return { ok: false, reason: u.move.back ? `${u.name} is on its way back to ${d.bases[u.move.to]?.name}. Wait until it is there.` : `${u.name} is already on its way to ${d.bases[u.move.to]?.name}. Wait until it arrives, or cancel the move.` };
  if (u.base === toBaseId) return { ok: false, reason: `${u.name} is already at ${to.name}.` };
  if (isCarrier(u)) return { ok: false, reason: `${u.name} carries the group's aircraft, so it leads its own group and cannot join another or go into port. Sail it on the map instead.` };
  if (from.move && from.atSea) return { ok: false, reason: `${from.name} is sailing. Wait until it arrives before moving units off it.` };
  if (to.fallen) return { ok: false, reason: `${to.name} is in the enemy's hands.` };
  if (to.built && to.readyAtS > d.timeS) return { ok: false, reason: `${to.name} is still being built. It is ready in ${hours((to.readyAtS - d.timeS) / H)}.` };

  const station = stationProblem(u, to);
  if (station) return { ok: false, reason: station };
  if (isSubGroup(d, to.id)) return { ok: false, reason: `${to.name} is a submarine. It works alone.` };
  if (u.cls === "aircraft" && to.atSea && to.capacity.aircraft === 0) {
    return { ok: false, reason: `${to.name} has no carrier or assault ship for aircraft to fly from.` };
  }
  const access = accessProblem(d, u.country, to, sideOf);
  if (access) return { ok: false, reason: access };

  const full = overRoom ? null : roomProblem(d, u, to);
  if (full) return { ok: false, reason: full };

  const a = posOf(from), b = posOf(to);
  const dist = distanceM(a, b);
  const e = EQUIPMENT_BY_ID.get(u.equipment)!;
  let h: number, why: string, route: readonly LatLon[] | undefined, byAir: string | undefined;
  // Hours before it leaves, and hours to set up at the other end.
  let prepH: number = RULES.roadSetupH / 2, setH: number = RULES.roadSetupH / 2;
  if (u.cls === "aircraft") {
    prepH = RULES.aircraftPrepH; setH = 0;
    const speed = Math.min(RULES.ferryMaxKmh, e.kind === "aircraft" || e.kind === "drone" ? e.cruiseSpeedKmh.value : 600);
    h = RULES.aircraftPrepH + dist / 1000 / speed;
    why = `${km(dist)} km flying at ${Math.round(speed)} km/h, plus ${RULES.aircraftPrepH} h to get ready`;
    const f = ferryNeed(u, dist);
    if (f && f.stops > 0 && !f.airRefuel) {
      h += f.stops * RULES.ferryStopH;
      why += `; it reaches about ${km(f.rangeM)} km on one tank and cannot refuel in the air, so it lands ${f.stops} time${f.stops > 1 ? "s" : ""} on the way to refuel (${RULES.ferryStopH} h each)`;
    } else if (f && f.stops > 0) {
      why += `; it reaches about ${km(f.rangeM)} km on one tank, so tankers fly with it and refuel it ${f.stops} time${f.stops > 1 ? "s" : ""} in the air`;
    }
  } else if (u.cls === "ship") {
    const kn = tripKn(u);
    const kmh = kn * 1.852;
    const sea = seaRoute(a, b);
    if (!sea) return { ok: false, reason: `${u.name} cannot reach ${to.name} by sea.` };
    route = sea.points;
    prepH = isFlotilla(u) ? RULES.boatPrepH : RULES.shipPrepH; setH = 0;
    h = prepH + sea.lengthM / 1000 / kmh;
    why = `about ${km(sea.lengthM)} km by sea${passagesText(sea.passages)} at ${Math.round(kn)} knots, plus ${prepH} h to sail`;
  } else if (u.cls === "ground") {
    const gap = roadGap(d, u.country, a, b, [from, to].flatMap((x) => (x.occupied ? [x.hostMapId] : [])), sideOf);
    if (gap) return { ok: false, reason: `${u.name} goes by road or rail, and ${gap} in the way to ${to.name}. Tanks and artillery are too heavy to fly in any number.` };
    h = RULES.roadSetupH + (dist * RULES.roadFactor) / 1000 / RULES.roadKmh;
    why = `about ${km(dist * RULES.roadFactor)} km by road and rail at ${RULES.roadKmh} km/h, plus ${RULES.roadSetupH} h to pack up and set up`;
  } else {
    const roadH = (m: number) => RULES.roadSetupH + (m * RULES.roadFactor) / 1000 / RULES.roadKmh;
    const setupH = e.kind === "launcher" ? RULES.airliftSetupLauncherH : RULES.airliftSetupH;
    let airH = setupH + dist / 1000 / RULES.airliftKmh;
    const owner = d.countries[u.country];
    // By road inside one country, and also through allied countries when there is no airlift or it is slower.
    const inside = from.hostMapId === to.hostMapId || !!from.occupied || !!to.occupied;
    const road: RoadRoute | string = inside || !owner?.airlift || roadH(dist) < airH ? roadRoute(d, u.country, from, to, sideOf) : "";
    if (typeof road !== "string" && (inside || !owner?.airlift || roadH(road.lengthM) < airH)) {
      h = roadH(road.lengthM);
      if (road.points.length > 2) route = road.points;
      why = `about ${km(road.lengthM * RULES.roadFactor)} km by road${inside ? "" : " through allied countries"} at ${RULES.roadKmh} km/h, plus ${RULES.roadSetupH} h to pack up and set up`;
    } else if (owner?.airlift) {
      byAir = airlifter(d, u, a, sideOf);
      // The aircraft cannot defend itself: it flies round enemy countries when a turn over a friendly base makes that possible.
      const side = sideOf(d.countries[u.country]!.mapId), via = side && wayRound({ deployment: d }, side, a, b, sideOf);
      const flyM = via ? distanceM(a, via) + distanceM(via, b) : dist;
      if (via) route = [a, via, b];
      h = airH = setupH + flyM / 1000 / RULES.airliftKmh;
      prepH = setupH - setH;
      why = `${km(flyM)} km by transport aircraft (${EQUIPMENT_BY_ID.get(byAir)?.name ?? byAir})${via ? ", round enemy countries" : ""}, plus ${setupH} h to arrange the flights and set up`;
    } else {
      return { ok: false, reason: `${owner?.name ?? u.country} has no transport aircraft, so its ground units go by road, and ${typeof road === "string" ? road : "something is"} in the way to ${to.name}.` };
    }
  }
  const arriveS = d.timeS + Math.round(h * H);
  return {
    ok: true,
    value: { from: from.id, to: to.id, fromPos: a, toPos: b, departS: d.timeS, arriveS, leaveS: d.timeS + prepH * H, reachS: arriveS - setH * H, ...(byAir ? { byAir } : {}), ...(route ? { route } : {}) },
    why: `Takes ${hours(h)}: ${why}.`,
  };
}

const lifters = new WeakMap<Deployment["units"], readonly DUnit[]>();
/**
 * The type of cargo aircraft that flies a battery or launcher: of its own country, or else of a partner. Those
 * that can lift it and stand nearest come. It says what is drawn and named; the aircraft themselves stay free for cargo flights.
 */
function airlifter(d: Deployment, x: DUnit, from: LatLon, sideOf: SideOf): string {
  const country = x.country, type = EQUIPMENT_BY_ID.get(x.equipment), needKg = type?.kind === "launcher" ? type.weightT.value * 1000 : RULES.airliftPayloadKg;
  const lifts = (u: DUnit) => { const e = EQUIPMENT_BY_ID.get(u.equipment); return e?.kind === "aircraft" ? e.payloadKg?.value ?? 0 : 0; };
  let all = lifters.get(d.units);
  if (!all) lifters.set(d.units, all = Object.values(d.units).filter((u) => {
    const e = u.cls === "aircraft" && u.count > 0 ? EQUIPMENT_BY_ID.get(u.equipment) : undefined;
    return e?.kind === "aircraft" && e.role === "transport";
  }));
  const side = sideOf(d.countries[country]?.mapId ?? "");
  let best: { u: DUnit; own: boolean; m: number } | undefined;
  for (const u of all) {
    const own = u.country === country, b = d.bases[u.base];
    if (!b || lifts(u) < needKg || (!own && (!side || sideOf(u.mapId) !== side))) continue;
    const m = distanceM(posOf(b), from);
    if (!best || (own !== best.own ? own : m < best.m || (m === best.m && u.id < best.u.id))) best = { u, own, m };
  }
  return best?.u.equipment ?? RULES.airliftOther;
}

/** What stops an army on the straight way between two places: the sea, or land that is not on its side (`held`: countries it holds a part of). Null when it can drive. */
export function roadGap(d: Deployment, country: string, a: LatLon, b: LatLon, held: readonly string[], sideOf: SideOf): string | null {
  const mine = sideOf(d.countries[country]?.mapId ?? "");
  const steps = Math.max(2, Math.ceil(distanceM(a, b) / 1000 / ROAD_STEP_KM));
  const step = distanceM(a, b) / 1000 / steps;
  let sea = 0, foreign = 0, name = "";
  for (let k = 1; k < steps; k++) {
    const p = intermediate(a, b, k / steps);
    const c = countryAt(p.lat, p.lon);
    if (!c) sea += step;
    else if (sideOf(c.id) !== mine && !held.includes(c.id)) { foreign += step; name = c.name; }
  }
  return sea > RULES.roadGapKm ? "the sea is" : foreign > RULES.roadGapKm ? `${name} is` : null;
}
const ROAD_STEP_KM = 15;

const ROOM_LABEL = { aircraft: "aircraft", launchers: "launchers", airDefence: "air defence batteries", ships: "ships" } as const;

/**
 * Whether a unit fits in the room left at a base. The room is a soft limit: the player may confirm
 * and send the unit anyway, and the base is then over its limit.
 */
export function roomProblem(d: Deployment, u: DUnit, to: DBase): string | null {
  const k = capKey(u.cls);
  if (!k) return null;
  const used = roomUsed(d, to.id)[k];
  if (used + roomFor(u) <= to.capacity[k]) return null;
  return `${to.name} has room for ${to.capacity[k]} ${ROOM_LABEL[k]} and already has ${used} there or on the way. ${u.name} has ${roomFor(u)}.`;
}

/** Room that would be used past the limit at a base, in words, or null if all fits. */
export function overRoomText(d: Deployment, baseId: string): string | null {
  const b = d.bases[baseId];
  if (!b) return null;
  const used = roomUsed(d, baseId);
  const over = (Object.keys(ROOM_LABEL) as (keyof Capacity)[]).filter((k) => used[k] > b.capacity[k]);
  if (over.length === 0) return null;
  return `${b.name} has room for ${over.map((k) => `${b.capacity[k]} ${ROOM_LABEL[k]}`).join(" and ")}; with this move it would have ${over.map((k) => `${used[k]}`).join(" and ")}.`;
}

/**
 * Fuel on a ferry flight: how far the aircraft reaches on one tank, and how many refuellings (in the
 * air with tankers, or landing on the way) a flight of `distM` needs. Null for anything but aircraft.
 */
export function ferryNeed(u: DUnit, distM: number): { rangeM: number; stops: number; airRefuel: boolean; tankers: number } | null {
  const e = EQUIPMENT_BY_ID.get(u.equipment);
  if (u.cls !== "aircraft" || e?.kind !== "aircraft") return null;
  const rangeM = (e.ferryRangeKm?.value ?? e.combatRadiusKm.value * RULES.ferryRangeFactor) * 1000;
  const stops = Math.max(0, Math.ceil(distM / rangeM) - 1);
  // Tankers, cargo and sea patrol aircraft have the range to hop between airfields; fighters and bombers take tankers along.
  const airRefuel = e.airRefuel && e.role !== "tanker" && e.role !== "transport" && e.role !== "maritime";
  const tankers = stops > 0 && airRefuel ? Math.ceil(u.count / RULES.ferryReceiversPerTanker) : 0;
  return { rangeM, stops, airRefuel, tankers };
}

/**
 * Splits `count` off a unit as a new detachment at the same base (for moving part of a squadron).
 * The rest keeps the unit's id, so missions already flying from it are not affected.
 */
export function splitUnit(d: Deployment, unitId: string, count: number): Outcome<{ deployment: Deployment; id: string }> {
  const u = d.units[unitId];
  if (!u) return { ok: false, reason: "Unknown unit." };
  if (!Number.isInteger(count) || count < 1) return { ok: false, reason: "Choose at least 1." };
  if (count >= u.count) return { ok: true, why: "", value: { deployment: d, id: unitId } };
  if (u.move) return { ok: false, reason: `${u.name} is on the move. Wait until it arrives.` };
  let n = 1;
  while (d.units[`${unitId}.d${n}`]) n++;
  const id = `${unitId}.d${n}`;
  const part: DUnit = { ...u, id, count, name: `${u.name.replace(/ \(detachment \d+\)$/, "")} (detachment ${n})` };
  return { ok: true, why: "", value: { deployment: { ...d, units: { ...d.units, [unitId]: { ...u, count: u.count - count }, [id]: part } }, id } };
}

/** Orders a unit, or `count` of it, to move. Returns the new deployment, or the reason it was refused. */
export function orderMove(d: Deployment, unitId: string, toBaseId: string, sideOf: SideOf, count?: number, overRoom = false): Outcome<Deployment> {
  const whole = d.units[unitId]?.count ?? 0;
  if (count !== undefined && count < whole) {
    const s = splitUnit(d, unitId, count);
    if (!s.ok) return s;
    return orderMove(s.value.deployment, s.value.id, toBaseId, sideOf, undefined, overRoom);
  }
  const plan = planMove(d, unitId, toBaseId, sideOf, overRoom);
  if (!plan.ok) return plan;
  const u = d.units[unitId]!;
  const move: UnitMove = { ...plan.value, why: plan.why };
  return { ok: true, why: plan.why, value: { ...d, units: { ...d.units, [unitId]: { ...u, move } } } };
}

/** Sails a group at sea (a carrier strike group) to a point at sea. */
export function orderGroupMove(d: Deployment, baseId: string, to: LatLon, sideOf: SideOf): Outcome<Deployment> {
  const b = d.bases[baseId];
  if (!b) return { ok: false, reason: "Unknown base." };
  if (!b.atSea) return { ok: false, reason: `${b.name} is a fixed base and cannot move.` };
  if (b.move) return { ok: false, reason: `${b.name} is already sailing.` };
  if (b.readyAtS > d.timeS) return { ok: false, reason: `${b.name} is in port or in repair and cannot sail yet. It is ready in ${hours((b.readyAtS - d.timeS) / H)}.` };
  const me = d.countries[b.country];
  if (!me || !sideOf(me.mapId)) return { ok: false, reason: `${me?.name ?? b.country} is not in the war. Put it in a coalition first.` };
  if (countryAt(to.lat, to.lon)) return { ok: false, reason: "That point is on land. Choose a point at sea." };
  const ships = Object.values(d.units).filter((u) => u.base === baseId && !u.move && u.cls === "ship");
  if (ships.length === 0) return { ok: false, reason: `${b.name} has no ships left.` };
  let kn = Infinity;
  for (const s of ships) kn = Math.min(kn, tripKn(s));
  const from = { lat: b.lat, lon: b.lon };
  const sea = seaRoute(from, to);
  if (!sea) return { ok: false, reason: `${b.name} cannot reach that point by sea. Choose a point it can sail to.` };
  const kmh = kn * 1.852;
  const h = RULES.shipPrepH + sea.lengthM / 1000 / kmh;
  const why = `Takes ${hours(h)}: about ${km(sea.lengthM)} km by sea${passagesText(sea.passages)} at ${Math.round(kn)} knots${ships.length > 1 ? " (the slowest ship sets the pace)" : ""}, plus ${RULES.shipPrepH} h to sail.`;
  const move: GroupMove = { from, to: { lat: to.lat, lon: to.lon }, departS: d.timeS, arriveS: d.timeS + Math.round(h * H), why, route: sea.points };
  return { ok: true, why, value: { ...d, bases: { ...d.bases, [baseId]: { ...b, move } } } };
}

/**
 * Moves ships out of where they are (a group at sea or a port) into a new group at sea at the same
 * place, which can then sail on its own. Deterministic ids: "ISO3:sea-N", the first free N.
 */
export function formGroup(d: Deployment, unitIds: readonly string[], from: DBase, name: string): { d: Deployment; id: string } {
  const country = d.units[unitIds[0]!]!.country;
  let n = 1;
  while (d.bases[`${country}:sea-${n}`]) n++;
  const id = `${country}:sea-${n}`;
  const units: Record<string, DUnit> = { ...d.units };
  for (const uid of unitIds) units[uid] = { ...units[uid]!, base: id };
  const base: DBase = {
    id, country, hostMapId: d.countries[country]?.mapId ?? from.hostMapId, name, lat: from.lat, lon: from.lon,
    kind: "naval", atSea: true, built: false, readyAtS: from.atSea ? from.readyAtS : 0,
    capacity: { aircraft: carrierRoom(units, id), launchers: 0, airDefence: 0, ships: RULES.groupShips }, move: null,
  };
  return { d: { ...d, units, bases: { ...d.bases, [id]: base } }, id };
}

/**
 * Sails one ship to a point at sea, apart from the others.
 * - A ship in a group leaves it and sails as a group of its own.
 * - A carrier or assault ship keeps its group, because its aircraft live there; the other ships
 *   stay where they are as a group of their own. (To take them along, sail the whole group.)
 * - A ship in port leaves as a group of its own.
 * - A ship that is already alone just sails.
 */
export function sailShipAlone(d: Deployment, unitId: string, to: LatLon, sideOf: SideOf): Outcome<Deployment> {
  const u = d.units[unitId];
  if (!u) return { ok: false, reason: "Unknown unit." };
  if (u.cls !== "ship") return { ok: false, reason: `${u.name} is not a ship.` };
  if (isFlotilla(u)) return { ok: false, reason: `${u.name} carries little fuel and cannot stay at sea. Send it to attack ships: it goes out, fires and comes back.` };
  if (u.count < 1) return { ok: false, reason: `${u.name} is lost.` };
  if (u.move) return { ok: false, reason: `${u.name} is already on its way to ${d.bases[u.move.to]?.name}. Wait until it arrives.` };
  const from = d.bases[u.base];
  if (!from) return { ok: false, reason: "The ship's base no longer exists." };
  if (from.move) return { ok: false, reason: `${from.name} is sailing. Wait until it arrives.` };
  const others = Object.values(d.units).filter((x) => x.base === from.id && !x.move && x.id !== u.id && x.count >= 1);
  let dd = d, groupId: string, note = "";
  if (from.atSea && isCarrier(u)) {
    groupId = from.id;
    const stay = others.filter((x) => x.cls === "ship");
    if (stay.length > 0) {
      dd = formGroup(d, stay.map((x) => x.id), from, `Ships from ${from.name}`).d;
      note = ` Its aircraft go with it; ${stay.length === 1 ? stay[0]!.name : `the other ${stay.length} ships`} stay${stay.length === 1 ? "s" : ""} here.`;
    }
  } else if (from.atSea && others.length === 0) {
    groupId = from.id;
  } else {
    const f = formGroup(d, [u.id], from, u.name);
    dd = f.d;
    groupId = f.id;
    note = from.atSea ? ` It leaves ${from.name}.` : ` It leaves port at ${from.name}.`;
  }
  const r = orderGroupMove(dd, groupId, to, sideOf);
  if (!r.ok) return { ok: false, reason: r.reason.split(dd.bases[groupId]!.name).join(u.name) };
  return { ok: true, why: r.why + note, value: r.value };
}

/** What each kind of base a player can build is called, in the middle of a sentence. */
export const BUILD_NAME: Record<BuildKind, string> = {
  air: "air base", naval: "naval base", army: "ground forces base", artillery: "artillery base", missile: "missile base", "air-defence": "air defence site",
};

/** "24 aircraft, 20 launchers and 4 air defence batteries": what fits at a base that can be built. */
export function roomText(kind: BuildKind): string {
  const r: Capacity = RULES.build[kind].room;
  const list = [
    ...(kind === "army" ? ["any number of tanks, guns and infantry"] : kind === "artillery" ? ["any number of guns"] : []),
    ...(r.aircraft ? [`${r.aircraft} aircraft`] : []), ...(r.ships ? [`${r.ships} ships`] : []),
    ...(r.launchers ? [`${r.launchers} launchers`] : []), ...(r.airDefence ? [`${r.airDefence} air defence batteries`] : []),
  ];
  return list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0] ?? "";
}

/**
 * Builds a new base of a kind for a country, at a point on land of its own side; a naval base goes to the shore nearest
 * to the point. Ready after the hours in RULES.build. `heldLand`: the region's land held by another country.
 */
export function orderBuildBase(d: Deployment, country: string, at: LatLon, sideOf: SideOf, heldLand?: readonly HeldLand[], kind: BuildKind = "air"): Outcome<Deployment> {
  const me = d.countries[country];
  if (!me) return { ok: false, reason: "Unknown country." };
  if (!BUILD_KINDS.includes(kind)) return { ok: false, reason: "Unknown kind of base." }; // from a link of another version
  const what = BUILD_NAME[kind], rule = RULES.build[kind];
  const mySide = sideOf(me.mapId);
  if (!mySide) return { ok: false, reason: `${me.name} is not in the war. Put it in a coalition first.` };
  let spot = at;
  if (kind === "naval") {
    const shore = shoreNear(at, RULES.shoreKm);
    if (!shore) return { ok: false, reason: `There is no coast within ${RULES.shoreKm} km of that point. A naval base needs the sea: choose a point on the coast.` };
    if (!opensToSea(shore)) return { ok: false, reason: "Ships cannot reach the open sea from there. Choose another point on the coast." };
    spot = shore;
  }
  const host = countryAt(spot.lat, spot.lon);
  if (!host) return { ok: false, reason: "That point is at sea. Bases are built on land." };
  // Behind a front line the land belongs to one country and is held by another: only the holder can build there.
  const held = heldAt(heldLand, spot.lat, spot.lon);
  const holder = held && Object.values(d.countries).find((c) => c.mapId === held.by);
  if (held && held.by !== me.mapId) return { ok: false, reason: `${holder?.name ?? "The enemy"} holds this part of ${host.name}. Choose a point on your side of the front line.` };
  if (!held && sideOf(host.id) !== mySide) return { ok: false, reason: `${host.name} is not on your side, so it will not let ${me.name} build a base there.` };
  const built = Object.values(d.bases).filter((b) => b.built && b.country === country);
  if (built.length >= RULES.maxBuiltPerCountry) return { ok: false, reason: `${me.name} has already built ${built.length} bases, the most allowed.` };
  for (const b of Object.values(d.bases)) {
    if (b.atSea) continue;
    const m = distanceM(b, spot);
    if (m < rule.spacingKm * 1000) return { ok: false, reason: `Too close to ${b.name} (${km(m)} km). A new ${what} must be at least ${rule.spacingKm} km from any other base.` };
  }
  let n = 1;
  while (d.bases[`${country}:built-${n}`]) n++;
  const id = `${country}:built-${n}`;
  const where = `(${held ? "occupied " : ""}${host.name})`, name = (k: number) => `${me.name} ${what} ${k}`;
  let k = 1;
  while (built.some((b) => b.name.startsWith(`${name(k)} (`))) k++;
  const base: DBase = {
    id, country, hostMapId: host.id, name: `${name(k)} ${where}`,
    lat: spot.lat, lon: spot.lon, kind, atSea: false, ...(held ? { occupied: true as const } : {}), built: true,
    readyAtS: d.timeS + rule.hours * H, capacity: { ...rule.room }, move: null,
  };
  const why = `${name(k)}: ready in ${hours(rule.hours)}. Room for ${roomText(kind)}.`;
  return { ok: true, why, value: { ...d, bases: { ...d.bases, [id]: base } } };
}

/** Gives up a base that is still being built: nothing can be there yet, so it is simply gone. */
export function orderStopBuilding(d: Deployment, baseId: string): Outcome<Deployment> {
  const b = d.bases[baseId];
  if (!b?.built) return { ok: false, reason: "Only a base that is being built can be given up." };
  if (b.readyAtS <= d.timeS) return { ok: false, reason: `${b.name} is ready. It can no longer be given up.` };
  const { [baseId]: _gone, ...bases } = d.bases;
  return { ok: true, why: `${b.name} is not built.`, value: { ...d, bases } };
}

/** Moves the clock forward, finishing moves that arrive by then, in order of arrival. */
export function advance(d: Deployment, seconds: number): Deployment {
  if (!(seconds >= 0)) throw new RangeError("seconds must be zero or more");
  const timeS = d.timeS + seconds;
  let bases = d.bases, units = d.units;
  for (const b of Object.values(d.bases)) {
    if (b.move && b.move.arriveS <= timeS) {
      bases = { ...bases, [b.id]: { ...b, lat: b.move.to.lat, lon: b.move.to.lon, move: null } };
    }
  }
  for (const u of Object.values(d.units)) {
    if (u.move && u.move.arriveS <= timeS) units = { ...units, [u.id]: { ...u, base: u.move.to, move: null } };
  }
  return { ...d, timeS, bases, units };
}

/**
 * Where a moving thing is at a time, as a share of its trip (0 at the start, 1 on arrival). A unit
 * stays at its old base while it packs up, and is at the new one while it sets up.
 */
export function progress(m: { departS: number; arriveS: number; leaveS?: number; reachS?: number }, timeS: number): number {
  const from = m.leaveS ?? m.departS, to = m.reachS ?? m.arriveS;
  if (to <= from) return timeS >= to ? 1 : 0;
  return Math.min(1, Math.max(0, (timeS - from) / (to - from)));
}
