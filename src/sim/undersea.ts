/**
 * What the war under and on the sea has in common (step 14): the record of submarines and of hunts for
 * them, torpedoes, and how far sound carries. The rules themselves are in submarines.ts (what submarines
 * do), asw.ts (how they are hunted) and surface.ts (warships against warships).
 *
 * No radar, satellite or camera sees a submarine under water, so it is never in the picture of recon.ts.
 * The side that hunts it has marks of its own for "something under water" (SubContact), with a circle of
 * doubt around them that grows while nobody hears it.
 */
import { EQUIPMENT_BY_ID, shallowAt, type Torpedo } from "../data";
import { DEG, dcos, dsin } from "./detmath";
import type { DUnit, LatLon, Side } from "./deployment";
import type { Mission, World } from "./missions";
import type { Contact } from "./recon";
import { overSea } from "./seapatrol";

/** attack: goes after enemy warships near its station by itself. hold: only listens. */
export type SubMode = "attack" | "hold";
/** post: waits at its station. sail: on the way there. stalk: closing in on ships. evade: getting away. home: on the way to a port. */
export type SubPhase = "post" | "sail" | "stalk" | "evade" | "home";

/** What one submarine is doing. Kept from its first order or its first look around. */
export interface SubState {
  mode: SubMode;
  phase: SubPhase;
  /** The station it was told to hold. */
  post: LatLon;
  /** Torpedoes left on board. */
  torpedoes: number;
  /** The ships it goes after: contact id, and what its side calls them. */
  target?: { id: string; name: string };
  /** Until when it gets away from a place where it was heard or attacked, and until when it is easier to hear. */
  evadeS?: number;
  loudS?: number;
  /** The port it goes to. */
  port?: string;
  /** What it did, as its own side knows it, newest last. */
  log: readonly { s: number; text: string }[];
}

/** "Something under water", as one side knows it. `unit` is the truth: never show it. */
export interface SubContact {
  id: string;
  unit: string;
  lat: number;
  lon: number;
  errorKm: number;
  firstS: number;
  seenS: number;
  /** What heard it last. */
  by: string;
  /** Heard more than once, or attacked: no doubt any more that it is a submarine. */
  sure: boolean;
  /** After torpedoes the water is full of noise: until then this side hears nothing of it. */
  deafS?: number;
  /** Nobody has heard it for too long. */
  goneS: number | null;
  sunkS: number | null;
  history: readonly { s: number; by: string; errorKm: number }[];
}

/** Warships on their way to attack other ships. */
export interface Chase { target: string; name: string; orderedS: number }

export interface SeaState {
  /** By unit id. */
  subs: Readonly<Record<string, SubState>>;
  contacts: Readonly<Record<Side, Readonly<Record<string, SubContact>>>>;
  nextContact: number;
  /** Groups of warships that do not fire at ships by themselves, by base id. */
  holdFire: Readonly<Record<string, true>>;
  chases: Readonly<Record<string, Chase>>;
  /** Coastal batteries that do not fire at ships by themselves, by unit id (coast.ts). */
  coastHold: Readonly<Record<string, true>>;
  /** Missiles against ships fired from launchers on deck, by unit id. */
  deckShots: Readonly<Record<string, number>>;
}
const EMPTY: SeaState = { subs: {}, contacts: { A: {}, B: {} }, nextContact: 1, holdFire: {}, chases: {}, coastHold: {}, deckShots: {} };

export const seaState = (w: World): SeaState => w.sea ?? EMPTY;
export const withSea = (w: World, x: Partial<SeaState>): World => ({ ...w, sea: { ...seaState(w), ...x } });

/** The marks of submarines a side has on its map now: not those lost again, nor those sunk. */
export const subContacts = (w: World, side: Side): SubContact[] =>
  Object.values(seaState(w).contacts[side]).filter((c) => c.goneS === null && c.sunkS === null).sort((a, b) => b.seenS - a.seenS || a.id.localeCompare(b.id));

export const SOUND_RULES = {
  /** In a shallow sea sonar hears only this share as far (src/data/shallows.ts). */
  shallow: 0.5,
  /** Torpedoes miss when the target is this far from where they were sent, km. */
  seekKm: 8,
} as const;

/** Points at sea around a place, at a distance. */
export function seaAround(p: LatLon, km: number): LatLon[] {
  return Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * 2 * Math.PI;
    return { lat: p.lat + (km * dsin(a)) / 111.2, lon: p.lon + (km * dcos(a)) / (111.2 * dcos(p.lat * DEG)) };
  }).filter(overSea);
}

/** How far sound carries at a place, as a share of deep water. */
export const soundFactor = (p: LatLon): number => (shallowAt(p.lat, p.lon) ? SOUND_RULES.shallow : 1);

export function torpedoOf(id: string | null | undefined): Torpedo | undefined {
  const e = id ? EQUIPMENT_BY_ID.get(id) : undefined;
  return e?.kind === "torpedo" ? e : undefined;
}

/** Whether a mission is a torpedo on its way: it runs under water, so no radar sees it and no air defence fires at it. */
export const isTorpedo = (m: Pick<Mission, "kind" | "equipment">): boolean => m.kind === "missile" && !!torpedoOf(m.equipment);

/** A torpedo's running time over a distance, seconds. */
export const runS = (t: Torpedo, distanceM: number): number => Math.max(60, Math.round(distanceM / (t.speedKn.value * 1.852 / 3.6)));

export interface TorpedoShot {
  side: Side;
  /** Unit that fires, or the unit whose aircraft drops it, and that flight. */
  unit: DUnit;
  flight?: Mission;
  torpedo: string;
  count: number;
  from: LatLon;
  at: LatLon;
  distM: number;
  targetId: string;
  targetName: string;
  name: string;
  why: string;
}

/** Puts torpedoes in the water as a mission of their own. They come from on board, not from a country's store. */
export function addTorpedoes(w: World, x: TorpedoShot, t: number): World {
  const torpedo = torpedoOf(x.torpedo)!;
  const arrive = t + runS(torpedo, x.distM);
  const id = `M${w.nextId}`;
  const m: Mission = {
    id, kind: "missile", task: "launch", side: x.side, country: x.unit.country, unit: x.unit.id, count: x.count, equipment: x.torpedo, name: x.name,
    waypoints: [x.from, x.at], arriveS: [t, arrive], leaveS: [t, arrive], labels: ["Fired", "Target"], targetIndex: 1,
    orderedS: t, freeS: t, minFuel: null, fuel: null, busyUnits: 0, refuelAt: [], tanker: null, oneWay: true, why: x.why,
    lost: null, op: null, role: "strike", aim: { targetId: x.targetId, name: x.targetName, pos: x.at, weapon: x.torpedo, weapons: x.count },
    result: null, parent: null, defence: null, ...(x.flight ? { firedBy: x.flight.id } : {}),
  };
  return { ...w, missions: { ...w.missions, [id]: m }, nextId: w.nextId + 1 };
}

/** Torpedoes that reach their target at this tick. */
export const torpedoesArriving = (w: World, t: number): Mission[] =>
  Object.values(w.missions).filter((m) => m.result === null && m.arriveS[1]! <= t && isTorpedo(m)).sort((a, b) => a.arriveS[1]! - b.arriveS[1]! || Number(a.id.slice(1)) - Number(b.id.slice(1)));

/** Whether missiles or torpedoes of the side are on their way to a target, or arrived so lately that the result is not known yet. */
export const underFire = (w: World, side: Side, id: string, t: number, tickS: number): boolean =>
  Object.values(w.missions).some((m) => m.side === side && m.kind === "missile" && m.aim?.targetId === id && m.result === null && !m.lost && !m.cancelled && m.arriveS[m.targetIndex]! > t - tickS);

/** Warships in a contact, as far as the side knows; at least one. */
export const shipsIn = (c: Contact): number =>
  Math.max(1, (c.contents ?? []).filter((x) => EQUIPMENT_BY_ID.get(x.equipment)?.kind === "ship").reduce((n, x) => n + x.count, 0));
