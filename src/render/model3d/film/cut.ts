import type { SoundKind } from "../../base3d/stage";
import type { Puff, Trail } from "../../base3d/fx";
import { lookOf, type Look, type Wish } from "../catalog";
import type { Spot } from "../scene";
import { propLook } from "./props";

/**
 * A film shows one item at work: an aircraft that drops its bombs, a battery that shoots down a missile. It is a row
 * of cuts, as in a real film: each has its own place, its own actors and its own camera, because in a real war the
 * launcher and the target are hundreds of kilometres apart. Everything in a cut is a function of time, so that it can
 * be stopped, moved to any moment and played again. Metres and seconds; y is up, a nose points to +z, +x is the left side.
 * This file draws nothing.
 */
export type P3 = [number, number, number];
export type Path = (t: number) => P3;
export interface Actor {
  id: string; wish: Wish;
  from: number; to: number;
  at: Path;
  /** Which way its nose points; left out: the way it moves. */
  nose?: Path | undefined;
  /** Leans to the right, radians. */
  roll?: ((t: number) => number) | undefined;
  /** Burnt out from this moment. */
  burnt?: number | undefined;
  /** A ship that leaves foam behind it. */
  wake?: boolean | undefined;
  /** Metres long, for the camera and the checks. */
  len: number;
}
/** A bar between two moving points: the boom of a tanker, a laser, a radio link (dash). */
export interface Line { from: Path; to: Path; t0: number; t1: number; r: number; color: number; kind: "solid" | "glow" | "dash" }
/** Waves that spread (shell), a radar beam that turns (sweep), or what a camera sees (cone). `half`: half its angle in degrees. */
export interface Wave { kind: "shell" | "sweep" | "cone"; at: Path; dir: Path; t0: number; t1: number; reach: number; color: number; half: number; /** Seconds between two shells, or for one turn. */ every: number }
export interface Cam { eye: P3; look: P3; fov: number }
export interface FilmSound { t: number; kind: SoundKind; at: P3; size: number }
export interface Cut {
  name: string;
  length: number;
  place: Spot & { /** How far the ground or the sky is worked out around the middle, metres. */ size: number; /** How fast the water passes. */ flow: number };
  /** Low bushes and stones on open ground: how far from the middle, and how much is kept free. */
  bushes: { out: number; clear: number; ahead: number } | null;
  actors: Actor[]; puffs: Puff[]; trails: Trail[]; lines: Line[]; waves: Wave[]; sounds: FilmSound[];
  flashes: { t: number; at: P3; power: number }[];
  cam: (t: number) => Cam;
  /** What happens here, in one line. */
  text: string;
  /** Seen through the camera of an aircraft, drone or satellite: grey, with a cross in the middle. */
  sensor: string | null;
}
export interface Film { cuts: Cut[]; /** Starts again by itself. */ loop: boolean }

// ------------------------------------------------------------------ small sums
export const add = (a: Readonly<P3>, b: Readonly<P3>, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: Readonly<P3>, b: Readonly<P3>): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Readonly<P3>, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
export const len = (a: Readonly<P3>): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Readonly<P3>): P3 => mul(a, 1 / (len(a) || 1));
export const mix = (a: Readonly<P3>, b: Readonly<P3>, f: number): P3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
/** From 0 to 1 between two moments, softly at both ends. */
export const ease = (t: number, a: number, b: number): number => { const f = clamp((t - a) / (b - a || 1)); return f * f * (3 - 2 * f); };
/** The way a path goes at a moment. */
export const heading = (p: Path, t: number, d = 0.02): P3 => { const v = sub(p(t + d), p(t - d)); return len(v) > 1e-6 ? unit(v) : [0, 0, 1]; };
/** A place around a point: turn (0 is in front of the nose, positive to its left), height angle (degrees), distance. */
export const around = (c: Readonly<P3>, turn: number, up: number, d: number): P3 => { const a = (turn * Math.PI) / 180, e = (up * Math.PI) / 180; return [c[0] + Math.sin(a) * Math.cos(e) * d, c[1] + Math.sin(e) * d, c[2] + Math.cos(a) * Math.cos(e) * d]; };

/** Models that were made already: one film uses the same one in several cuts, and the shapes take a moment to work out. */
export class Wardrobe {
  private made = new Map<string, Look>();
  static key(id: string, w: Wish): string { return [id, w.pose, w.weapon ?? "", w.country, w.cold ? "c" : "", w.empty ? "e" : ""].join("|"); }
  get(id: string, w: Wish): Look {
    const k = Wardrobe.key(id, w);
    let l = this.made.get(k);
    if (!l) { l = propLook(id, w.country) ?? lookOf(id, w); this.made.set(k, l); }
    return l;
  }
  get size(): number { return this.made.size; }
  dispose(): void { for (const l of this.made.values()) { for (const g of l.built.values()) g.dispose(); l.deck?.dispose(); } this.made.clear(); }
}

type PlaceKind = "sky" | "field" | "apron" | "sea" | "deep" | "space";
export function newCut(name: string, length: number, kind: PlaceKind, o: { sand?: boolean; size?: number; flow?: number; text?: string } = {}): Cut {
  return {
    name, length, text: (o.text ?? "").replace(/^[a-z]/, (c) => c.toUpperCase()), sensor: null, bushes: null,
    place: { scene: kind, sand: o.sand ?? false, floor: 0, len: 0, span: 0, size: o.size ?? 100, flow: o.flow ?? 0 },
    actors: [], puffs: [], trails: [], lines: [], waves: [], sounds: [], flashes: [],
    cam: () => ({ eye: [0, 10, 40], look: [0, 0, 0], fov: 32 }),
  };
}
