import { EQUIPMENT_BY_ID } from "../../../data";

/**
 * What can be shown in a film of the 3D view, in words and numbers only. Nothing here draws, so the panels can use it
 * without loading the models.
 */
export interface Who { id: string; country: string }
export interface Target { name: string; things: readonly Who[]; sea: boolean }
/** Weapons of one kind in an attack. Who fired them is not known of an enemy attack: then `who` is the weapon itself. */
export interface Volley { who: Who; /** Aircraft in the flight. */ n: number; weapon: string; fired: number; from: "air" | "ground" | "sea" | "under"; hits: number }
/** What one kind of air defence did against an attack. */
export interface Guard { who: Who; weapon: string; from: "ground" | "sea" | "air"; threat: Who; threats: number; fired: number; down: number; /** Fired at several kinds: `threat` is the one it shot down most of. */ mixed?: boolean }
export type Act =
  | { kind: "strike"; who: Who; /** Aircraft in this flight. */ n: number; weapon: string; fired: number; from: "air" | "ground" | "sea" | "under"; target: Target; stopped: number; by: Who | null; /** What shot them down, when that is not a missile of the catalogue. */ byName?: string; hits: number; missed: number; /** Failed on the way, by themselves. */ lost?: number; sunk?: boolean; /** Not there yet: the film stops while they are on their way. */ underway?: boolean }
  | { kind: "attack"; /** The enemy's attack on the own side: it is seen coming in, and the own air defence firing. */ theirs: boolean; /** Largest first. */ volleys: readonly Volley[]; /** Who shot down most, first. */ guards: readonly Guard[]; target: Target; fired: number; stopped: number; hits: number; missed: number; lost: number; sunk: boolean }
  | { kind: "defend"; who: Who; weapon: string; from: "ground" | "sea" | "air"; threat: Who; threats: number; fired: number; down: number; /** Part of a larger fight: shorter. */ brief?: boolean; mixed?: boolean }
  | { kind: "shotat"; who: Who; n: number; weapon: string | null; by: Who | null; byName: string; shots: number; lost: number }
  | { kind: "struck"; who: Who; weapon: Who; from: Who | null; hits: number; missed: number; gone: boolean; sea: boolean; place: string }
  | { kind: "refuel"; tanker: Who; taker: Who; n: number }
  | { kind: "jam"; who: Who; radar: Who | null }
  | { kind: "sweep"; who: Who; friend: Who | null; sees: Who | null }
  | { kind: "look"; who: Who; /** What it found; null when that is not known. */ target: Target | null; place: string; how: "camera" | "radar" | "listen"; /** Over water, when there is no target that says so. */ sea?: boolean }
  | { kind: "space"; who: Who; target: Target | null }
  | { kind: "torpedo"; who: Who; weapon: string; fired: number; hits: number; target: Target; sunk: boolean; from: "under" | "air" | "sea"; /** The ship its helicopter comes from. */ ship?: Who }
  | { kind: "guns"; who: Who; target: Target; shots: number; hits: number }
  | { kind: "fly"; who: Who; n: number; weapon: string | null; text: string; over?: "land" | "sea" | undefined }
  | { kind: "takeoff"; who: Who; weapon: string | null; text: string }
  | { kind: "drive"; who: Who; n: number; text: string }
  | { kind: "sail"; who: Who; under: boolean; mates: readonly Who[]; heli: boolean; text: string }
  | { kind: "cruise"; weapon: Who; n: number; over: "land" | "sea" | "space" | "deep"; text: string }
  | { kind: "stand"; who: Who; sweep: boolean; text: string }
  | { kind: "unload"; who: Who };

export const nameOf = (id: string): string => (id === "__interceptor" ? "air-to-air missile" : id === "@helicopter" ? "ship helicopter" : id === "@hellfire" ? "Hellfire missile" : id === "@missile" ? "light missile" : (EQUIPMENT_BY_ID.get(id)?.name ?? "target").replace(/ family$| \([^)]*family\)$/, ""));
/** "a" or "an", also before names that are spelled out: an F-16, an S-400, a Su-35. */
export const aOf = (id: string): string => { const n = nameOf(id); return `${/^(?!NASAMS|MALD|LORA|SAMP|HIMARS)[AEFHILMNORSX]([-\d]|[A-Z]+\b)/.test(n) || /^[aeio]/i.test(n) ? "an" : "a"} ${n}`; };
/** What a hit part of a base looks like, by the name the war gives it. */
const PART: readonly (readonly [RegExp, string])[] = [
  [/tunnel|underground|entrances/i, "@tunnel"], [/launch pad/i, "@pad"], [/aircraft shelters|aircraft parking/i, "@shelter"], [/runway/i, "@runway"], [/weapons store|ammunition|bunker/i, "@bunker"], [/fuel|storage tanks/i, "@tanks"], [/hangar|workshop/i, "@hangar"],
  [/pier|port|loading/i, "@pier"], [/processing|power/i, "@plant"], [/supply|stores/i, "@dump"], [/field command/i, "@post"], [/command|barracks/i, "@hq"], [/communication|radar/i, "@comms"], [/vehicle/i, "@truck"],
];
export const propOf = (part: string): string => PART.find(([r]) => r.test(part))?.[1] ?? "@hq";
