import * as THREE from "three";
import { EQUIPMENT_BY_ID, podsFor } from "../../data";
import { threatOffset, type Clip, type ClipThreat } from "./clip";
import { airBlast, fire, groundBlast, seeded, type Puff, type Rnd, type Trail } from "./fx";
import type { Land } from "./land";
import { deckTop } from "./decks";
import { modelFor, type Paint } from "./models";
import type { Hit, Place, Spot } from "./place";

/**
 * Puts a clip on a base: which launcher fires, the path of every missile, where each one lands, the smoke,
 * what is heard, and where the cameras stand. All of it is worked out before the clip starts, as functions
 * of time, so that it can be paused, slowed down and played again.
 */
type XYZ = [number, number, number];
export interface Actor {
  id: string;
  side: "threat" | "ours" | "plane";
  geometry: THREE.BufferGeometry;
  from: number; to: number;
  at(t: number): XYZ;
  /** Its motor burns until then; 0: it has no flame to see. */
  flame: number;
  /** Metres long, for the cameras. */
  length: number;
  /** Turns level and not along its path (aircraft on the runway). */
  level?: boolean;
  /** How high its middle is above its wheels, for one that stands on them. */
  sits?: number;
}
export interface Cut { from: number; to: number; name: string; at(t: number): { eye: XYZ; look: XYZ; fov: number } }
export type SoundKind = "blast" | "airblast" | "launch" | "gun" | "laser" | "jet" | "missile" | "drone" | "siren" | "splash" | "prop";
export interface StageSound { t: number; kind: SoundKind; at: XYZ; size: number }
export interface Beam { from: XYZ; to: XYZ; t0: number; t1: number }
export interface Stage {
  length: number;
  actors: Actor[];
  puffs: Puff[];
  trails: Trail[];
  hits: Hit[];
  cuts: Cut[];
  sounds: StageSound[];
  beams: Beam[];
  /** Explosions that light up the ground at night: when, where, how bright. */
  flashes: { t: number; at: XYZ; power: number }[];
}

const mix = (a: XYZ, b: XYZ, f: number): XYZ => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
const dist = (a: XYZ, b: XYZ) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sub = (a: XYZ, b: XYZ): XYZ => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a: XYZ): XYZ => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const empty = (length: number): Stage => ({ length, actors: [], puffs: [], trails: [], hits: [], cuts: [], sounds: [], beams: [], flashes: [] });
const bezier = (a: XYZ, b: XYZ, c: XYZ, u: number): XYZ => { const v = 1 - u; return [0, 1, 2].map((i) => v * v * a[i]! + 2 * u * v * b[i]! + u * u * c[i]!) as XYZ; };

/** The blast of a motor on the ground at launch. */
function liftOff(o: Puff[], r: Rnd, t: number, [x, y, z]: XYZ, s: number, dust: number) {
  o.push({ kind: "flash", t, life: 0.3, at: [x, y + s * 0.2, z], size: [s * 3, s * 2] }, { kind: "glow", t, life: 0.9, at: [x, y + s * 0.4, z], size: [s * 5, s * 3], shade: 0.5 });
  for (let i = 0; i < 20; i++) { const a = r() * 6.283, v = s * (0.7 + 1.5 * r()); o.push({ kind: "smoke", t: t + r() * 0.5, life: 5 + 5 * r(), at: [x, Math.max(1, y * 0.4), z], v: [Math.sin(a) * v, 1 + r() * 3, Math.cos(a) * v], size: [s * 0.35, s * (1.1 + r())], shade: 0.72, dust: dust * (0.3 + 0.5 * r()), drag: 1, opacity: 0.6 }); }
}

export function stageClip(clip: Clip, place: Place, land: Land, atSea: boolean, sun: XYZ): Stage {
  const S = empty(clip.length), r = seeded([...clip.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 3)), ground = (x: number, z: number) => land.height(x, z);
  const everything = [...place.parts.values()].flat(), used = new Map<string, number>();
  const pick = (part: string | null): Spot => {
    const l = (part && place.parts.get(part)) || everything, k = part ?? "*", n = used.get(k) ?? 0;
    used.set(k, n + 1);
    return l.length ? l[(n * 7 + 3) % l.length]! : { x: (r() - 0.5) * 200, y: 0, z: (r() - 0.5) * 200, r: 20 };
  };

  // ------------------------------------------------ what comes in
  const aims: XYZ[] = [], paths: ((t: number) => XYZ)[] = [];
  clip.threats.forEach((h, i) => {
    const s = h.fate === "hit" ? pick(h.part) : everything.length ? everything[Math.floor(r() * everything.length)]! : pick(null);
    let x = s.x + (r() - 0.5) * s.r * 0.7, z = s.z + (r() - 0.5) * s.r * 0.7, y = s.y;
    if (h.fate === "miss") { const a = r() * 6.283, d = s.r + 45 + r() * 150; x = s.x + Math.sin(a) * d; z = s.z + Math.cos(a) * d; y = 0; }
    if (h.look === "skimmer" && h.fate === "hit") y = Math.max(3, s.y * 0.6);
    const aim: XYZ = [x, y + (land.wet(x, z) ? 0 : ground(x, z)), z], b = h.bearing;
    // A torpedo runs along the water; everything else comes down on its aim point.
    const path = (t: number): XYZ => { const o = threatOffset(h.look, b, Math.max(0, h.t - t)); return [aim[0] + o[0], aim[1] + o[1], aim[2] - o[2]]; };
    aims.push(aim); paths.push(path);
    const m = modelFor(h.equipment, "grey", true), last = h.fate === "down" ? h.downAt : h.t;
    const seen = h.look === "drone" ? 34 : h.look === "torpedo" ? 26 : 24;
    if (h.look !== "torpedo") S.actors.push({ id: h.equipment, side: "threat", geometry: m.geometry, from: Math.max(0, last - seen), to: last, at: path, length: m.length, flame: h.look === "bomb" ? 0 : last });
    if (h.look === "ballistic" || h.look === "hypersonic") S.trails.push({ at: path, from: Math.max(0, last - 14), to: last, size: [5, 9], life: 2.4, shade: 0.95, opacity: 0.5 });
    if (h.look === "rocket" || h.look === "arm") S.trails.push({ at: path, from: Math.max(0, last - 7), to: last, size: [1.4, 5], life: 3, shade: 0.85, opacity: 0.55 });
    if (h.look === "torpedo") S.trails.push({ at: (t) => { const p = path(t); return [p[0], 0.6, p[2]]; }, from: Math.max(0, last - 20), to: last, size: [2, 6], life: 7, shade: 1, opacity: 0.6 });
    if (h.look === "drone" && i % 6 === 0) S.sounds.push({ t: Math.max(0.2, last - 11), kind: "drone", at: path(last - 3), size: 1 });
    if ((h.look === "cruise" || h.look === "skimmer") && i % 4 === 0) S.sounds.push({ t: Math.max(0.2, last - 5), kind: "missile", at: path(last - 1.5), size: 1 });
    if (h.fate === "down") {
      const p = path(h.downAt), q = path(h.downAt - 0.05), v: XYZ = [(p[0] - q[0]) * 20, (p[1] - q[1]) * 20, (p[2] - q[2]) * 20], big = Math.max(5, h.blast * 0.62);
      airBlast(S.puffs, r, h.downAt, p, big, v, p[1] < 9000);
      S.sounds.push({ t: h.downAt, kind: "airblast", at: p, size: big });
      S.flashes.push({ t: h.downAt, at: p, power: 0.35 });
      if (h.look === "drone" || h.look === "cruise") { const gx = p[0] + v[0] * 1.6, gz = p[2] + v[2] * 1.6; if (p[1] < 400) groundBlast(S.puffs, r, h.downAt + 1.9, [gx, land.wet(gx, gz) ? 0 : ground(gx, gz), gz], 5, land.wet(gx, gz)); }
    } else {
      const wet = land.wet(x, z) && h.fate === "miss", s0 = h.blast * (h.look === "torpedo" ? 1.4 : 1);
      groundBlast(S.puffs, r, h.t, aim, s0, wet || h.look === "torpedo");
      S.sounds.push({ t: h.t, kind: wet ? "splash" : "blast", at: aim, size: s0 });
      S.flashes.push({ t: h.t, at: [x, aim[1] + s0 * 0.7, z], power: 1 });
      if (!wet) S.hits.push({ t: h.t, x, y: aim[1], z, size: h.fate === "hit" ? s0 : s0 * 0.8 });
    }
  });
  const burning = S.hits.filter((_, i) => clip.threats.filter((h) => h.fate === "hit").length === 0 || i < 40);
  let fires = 0;
  clip.threats.forEach((h, i) => {
    if (h.fate !== "hit" || fires++ > 12) return;
    const fuel = /fuel|storage tanks|plant|weapons|ammunition|stores/i.test(h.part ?? ""), at = aims[i]!;
    fire(S.puffs, r, h.t + 0.6, clip.length + 1, at, h.blast * (fuel ? 0.9 : 0.55));
    // Stores and fuel go up in more explosions.
    if (fuel) for (let k = 0; k < 3; k++) { const t = h.t + 0.9 + k * 0.9 + r(), p: XYZ = [at[0] + (r() - 0.5) * 30, at[1], at[2] + (r() - 0.5) * 30]; groundBlast(S.puffs, r, t, p, h.blast * 0.7); S.sounds.push({ t, kind: "blast", at: p, size: h.blast * 0.6 }); S.flashes.push({ t, at: [p[0], p[1] + 14, p[2]], power: 0.8 }); }
  });

  // ------------------------------------------------ what is fired at it
  const turnOf = new Map<string, number>(), watch: { launch: number; meet: number; at: (t: number) => XYZ; from: XYZ; hit: boolean; here: boolean }[] = [];
  const own = new Map<string, { x: number; y: number; z: number; turn: number; lift: number }[]>();
  for (const b of place.batteries) own.set(b.equipment, [...(own.get(b.equipment) ?? []), ...b.launchers]);
  const decks = place.ships.map((s) => ({ x: s.at.x, y: deckTop(s.equipment), z: s.at.z, turn: s.turn, lift: 88 }));
  clip.shots.forEach((s) => {
    const goal = paths[s.threat]!, meet = goal(s.meet), key = s.equipment, n = turnOf.get(key) ?? 0;
    turnOf.set(key, n + 1);
    let from: XYZ, lift = 62, turn = Math.atan2(meet[0], meet[2]), here = false;
    const l = own.get(key) ?? (s.from === null ? (decks.length && atSea ? decks : [...own.values()][0]) : undefined);
    if (s.how === "fighter") {
      const a = turn + (r() - 0.5) * 1.2, h = Math.max(3500, Math.min(9000, meet[1])), back = 7000; // it fires from the side the attack comes from
      from = [meet[0] - Math.sin(a) * back, h, meet[2] - Math.cos(a) * back];
      if (n % 4 === 0) {
        const f = modelFor(s.equipment, "grey", true), v = unit(sub(meet, from)), t0 = s.launch;
        for (const k of [0, 1]) S.actors.push({ id: s.equipment, side: "plane", geometry: f.geometry, from: Math.max(0, t0 - 9), to: Math.min(clip.length, t0 + 14), length: f.length, flame: 0, at: (t) => { const d = (t - t0) * 260, bend = Math.max(0, t - t0 - 1) ** 2 * 9; return [from[0] + v[0] * d + v[2] * (bend + k * 90), from[1] + k * 25, from[2] + v[2] * d - v[0] * (bend + k * 90)]; } });
      }
    } else if (l?.length) { const p = l[n % l.length]!; from = [p.x, p.y, p.z]; lift = p.lift; here = true; } else if (s.from && Math.hypot(...s.from) > 600) { const [e, nn] = s.from, x = e + ((n % 5) - 2) * 60, z = -nn + ((n % 3) - 1) * 60; from = [x, ground(x, z) + 3, z]; } else { const a = r() * 6.283; from = [Math.sin(a) * 700, 3, Math.cos(a) * 700]; here = true; }
    if (s.how === "gun") {
      const v = unit(sub(meet, from)), d = dist(meet, from);
      for (let k = 0; k < 46; k++) { const t = s.meet - 1.3 + k * 0.03; S.puffs.push({ kind: "spark", t, life: Math.min(1.2, d / 950), at: from, v: [v[0] * 950 + (r() - 0.5) * 16, v[1] * 950 + (r() - 0.5) * 16, v[2] * 950 + (r() - 0.5) * 16], size: [1.1, 0.8] }); }
      S.sounds.push({ t: s.meet - 1.3, kind: "gun", at: from, size: 6 });
      return;
    }
    if (s.how === "laser") { S.beams.push({ from, to: meet, t0: s.launch, t1: s.meet }); S.sounds.push({ t: s.launch, kind: "laser", at: from, size: 3 }); return; }
    const far = dist(from, meet), up: XYZ = [Math.sin(turn) * Math.cos((lift * Math.PI) / 180), Math.sin((lift * Math.PI) / 180), Math.cos(turn) * Math.cos((lift * Math.PI) / 180)], reach = Math.min(far * 0.42, 3800) * (meet[1] < 600 ? 0.55 : 1);
    const ctrl: XYZ = s.how === "fighter" ? mix(from, meet, 0.5) : [from[0] + up[0] * reach, from[1] + up[1] * reach, from[2] + up[2] * reach];
    // One that misses goes past, and destroys itself.
    const off: XYZ = s.hit ? [0, 0, 0] : [(r() - 0.5) * 160, 50 + r() * 70, (r() - 0.5) * 160], end: XYZ = [meet[0] + off[0], meet[1] + off[1], meet[2] + off[2]], span = s.meet - s.launch;
    const at = (t: number): XYZ => { const u = Math.min(1.03, Math.max(0, (t - s.launch) / span)); return bezier(from, ctrl, end, 0.35 * u + 0.65 * u * u); };
    const m = modelFor("__interceptor", "white", true), size = Math.min(1.8, 0.8 + far / 14000), burn = s.launch + span * (far > 9000 ? 0.62 : 0.9);
    S.actors.push({ id: s.equipment, side: "ours", geometry: m.geometry, from: s.launch, to: s.meet, at, flame: burn, length: m.length });
    S.trails.push({ at, from: s.launch, to: burn, size: [2.6 * size, 20 * size], life: 16, shade: 0.92, opacity: 0.85 });
    if (s.how !== "fighter") { liftOff(S.puffs, r, s.launch, from, 7 * size, land.wet(from[0], from[2]) ? 0 : 1); S.sounds.push({ t: s.launch, kind: "launch", at: from, size: 8 * size }); S.flashes.push({ t: s.launch, at: [from[0], from[1] + 6, from[2]], power: 0.25 }); }
    if (!s.hit) { airBlast(S.puffs, r, s.meet, end, 5, [0, 0, 0], false); S.sounds.push({ t: s.meet, kind: "airblast", at: end, size: 4 }); }
    watch.push({ launch: s.launch, meet: s.meet, at, from, hit: s.hit, here });
  });

  // ------------------------------------------------ bombers far above
  for (const f of clip.flyers) {
    const m = modelFor(f.equipment, "grey", true), b = (f.bearing * Math.PI) / 180, d: XYZ = [-Math.sin(b), 0, Math.cos(b)], v = 235;
    for (let k = 0; k < f.count; k++) {
      const side = (k - (f.count - 1) / 2) * 170, back = Math.abs(k - (f.count - 1) / 2) * 90, at = (t: number): XYZ => { const s = (t - f.t) * v - back; return [d[0] * s + d[2] * side, 6200, d[2] * s - d[0] * side]; };
      S.actors.push({ id: f.equipment, side: "plane", geometry: m.geometry, from: 0, to: clip.length, at, flame: 0, length: m.length });
      S.trails.push({ at, from: 0, to: clip.length, size: [6, 34], life: 18, shade: 1, opacity: 0.6 });
    }
    S.sounds.push({ t: Math.max(0.1, f.t - 6), kind: "jet", at: [0, 6200, 0], size: 14 });
  }
  if (!clip.own && clip.threats.length) S.sounds.push({ t: 0.6, kind: "siren", at: [place.heart[0] + 200, 12, place.heart[1]], size: 20 });
  S.cuts = direct(clip, place, land, aims, paths, watch, burning, sun);
  return S;
}

// ------------------------------------------------------------------ the cameras
/** A place for the camera around a point from which nothing stands in the way, if there is one. */
function clearView(place: Place, land: Land, to: XYZ, R: number, h: number, want: number): XYZ {
  let best: XYZ = [to[0], h, to[2] + R], least = Infinity;
  for (let k = 0; k < 16; k++) {
    const a = want + ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * 6.283) / 16, x = to[0] + Math.sin(a) * R, z = to[2] + Math.cos(a) * R, y = Math.max(land.wet(x, z) ? 0 : land.height(x, z), 0) + h;
    let cost = k * 0.12;
    for (const b of place.tall) {
      if (Math.hypot(b.x - x, b.z - z) < b.r + 8 && b.h > y - 2) cost += 30;
      const dx = to[0] - x, dz = to[2] - z, l2 = dx * dx + dz * dz, u = ((b.x - x) * dx + (b.z - z) * dz) / l2;
      if (u > 0.03 && u < 0.88 && Math.hypot(x + dx * u - b.x, z + dz * u - b.z) < b.r + 3 && b.h > y + (to[1] + 8 - y) * u) cost += 4;
    }
    if (cost < least) { least = cost; best = [x, y, z]; }
  }
  return best;
}
const L0 = <T>(l: readonly T[]): T | undefined => l[0];

function direct(clip: Clip, place: Place, land: Land, aims: XYZ[], paths: ((t: number) => XYZ)[], watch: { launch: number; meet: number; at: (t: number) => XYZ; from: XYZ; hit: boolean; here: boolean }[], hits: readonly Hit[], sun: XYZ): Cut[] {
  const cuts: Cut[] = [], end = clip.length, sunward = Math.atan2(sun[0], sun[2]);
  const middle: XYZ = hits.length ? [hits.reduce((n, h) => n + h.x, 0) / hits.length, 5, hits.reduce((n, h) => n + h.z, 0) / hits.length] : [place.heart[0], 5, place.heart[1]];
  const wide = Math.min(1500, Math.max(520, ...hits.map((h) => Math.hypot(h.x - middle[0], h.z - middle[2]) * 1.7 + 250)));
  const first = clip.threats[0], comes = first ? Math.atan2(Math.sin((first.bearing * Math.PI) / 180), -Math.cos((first.bearing * Math.PI) / 180)) : 0;
  const orbit = (from: number, to: number, look: XYZ, R: number, h: number, a0: number, speed = 0.035, name = "Base"): Cut => ({ from, to, name, at: (t) => { const a = a0 + (t - from) * speed, x = look[0] + Math.sin(a) * R, z = look[2] + Math.cos(a) * R; return { eye: [x, Math.max(land.height(x, z) + 12, h), z], look, fov: 46 }; } });
  /** Smooth following: looks a little behind the thing it follows, so quick moves do not jerk. */
  const follow = (at: (t: number) => XYZ, t: number, from: number): XYZ => { let x: XYZ = [0, 0, 0], w = 0; for (let k = 0; k < 6; k++) { const p = at(Math.max(from, t - k * 0.09)), g = 1 - k * 0.15; x = [x[0] + p[0] * g, x[1] + p[1] * g, x[2] + p[2] * g]; w += g; } return [x[0] / w, x[1] / w, x[2] / w]; };

  let t = 0;
  const upTo = (to: number, cut: (from: number, to: number) => Cut) => { if (to - t < 0.9) return; cuts.push(cut(t, to)); t = to; };
  // Behind the base, looking to where it comes from.
  const opening = (from: number, to: number): Cut => orbit(from, to, [middle[0], 40, middle[2]], wide, wide * 0.3, comes + Math.PI + 0.5, 0.03);
  const shown = watch.filter((w) => w.here).sort((a, b) => a.launch - b.launch), kills = watch.filter((w) => w.hit).sort((a, b) => a.meet - b.meet);
  const struck = clip.threats.map((h, i) => ({ h, i })).filter(({ h }) => h.fate === "hit"), landed = struck.length ? struck : clip.threats.map((h, i) => ({ h, i })).filter(({ h }) => h.fate === "miss");
  const strike = landed[0];
  const impactAt = strike ? strike.h.t : Infinity;

  // From behind the base towards the attack, with the ground at the bottom of the picture: the trails go up from it.
  const toThem: XYZ = [Math.sin(comes), 0, Math.cos(comes)], steep = first && (first.look === "ballistic" || first.look === "hypersonic" || first.look === "bomb"), up = Math.tan(((steep ? 22 : 8) * Math.PI) / 180) * 1000;
  const base = L0(shown)?.from ?? [place.heart[0], 0, place.heart[1]], skyEye = clearView(place, land, base, 420, 13, comes + Math.PI + 0.25);
  const sky = (from: number, to: number): Cut => ({ from, to, name: "Sky", at: (x) => { const s = (x - from) * 2.2; return { eye: [skyEye[0] + toThem[2] * s, skyEye[1], skyEye[2] - toThem[0] * s], look: [skyEye[0] + toThem[0] * 1000, skyEye[1] + up, skyEye[2] + toThem[2] * 1000], fov: steep ? 70 : 52 }; } });

  const L = shown[0];
  if (L && L.launch < impactAt - 3.4) {
    upTo(Math.max(1.6, L.launch - 1), opening);
    const side = Math.atan2(L.at(L.launch + 1)[0] - L.from[0], L.at(L.launch + 1)[2] - L.from[2]) + 2.2, ship = place.ships.find((x) => Math.hypot(x.at.x - L.from[0], x.at.z - L.from[2]) < 60), long = ship ? modelFor(ship.equipment, "navy").length : 0, eye = clearView(place, land, L.from, ship ? long * 0.62 + 40 : 58, ship ? 9 + long * 0.05 : 7, side);
    upTo(Math.min(L.meet + 1.2, impactAt - 2.6, L.launch + 2.3), (a, b) => ({ from: a, to: b, name: "Battery", at: (x) => { const p = follow(L.at, x, L.launch); return { eye, look: x < L.launch ? [L.from[0], L.from[1] + 6, L.from[2]] : [p[0], p[1] + 2, p[2]], fov: 58 }; } }));
  } else upTo(Math.min(impactAt - 6.5, end - 9), clip.shots.length ? sky : opening);
  // Closer looks at some that are shot down, and the whole sky in between.
  let looks = 0;
  for (const k of kills) {
    if (looks >= 3 || k.meet < t + (looks ? 3.4 : 1.5) || k.meet > impactAt - 2.8) continue;
    const M = k.at(k.meet), chase = dist(k.from, M) < 5000 && M[1] < 4000, lead = chase ? Math.min(2.4, k.meet - k.launch - 0.25) : 1.7;
    if (k.meet - lead > t + 0.9) upTo(k.meet - lead, sky);
    looks++;
    if (chase) upTo(Math.min(k.meet + 1.7, impactAt - 2.4), (a, b) => ({ from: a, to: b, name: "Interceptor", at: (x) => { const p = k.at(Math.min(x, k.meet)), q = k.at(Math.min(x, k.meet) - 0.05), d = unit(sub(p, q)), hold = x > k.meet ? (x - k.meet) * 6 : 0, back = 26 + hold; return { eye: [p[0] - d[0] * back + d[2] * 7, Math.max(6, p[1] - d[1] * back + 6), p[2] - d[2] * back - d[0] * 7], look: x > k.meet ? M : [p[0] + d[0] * 60, p[1] + d[1] * 60, p[2] + d[2] * 60], fov: 60 }; } }));
    else { const eye = clearView(place, land, [place.heart[0], 0, place.heart[1]], 260, 5, Math.atan2(M[0], M[2]) + Math.PI); upTo(Math.min(k.meet + 1.9, impactAt - 2.4), (a, b) => ({ from: a, to: b, name: "Interceptor", at: (x) => { const p = follow(k.at, Math.min(x, k.meet), a); return { eye, look: p, fov: Math.min(44, Math.max(5.5, (2 * Math.atan(480 / dist(p, eye)) * 180) / Math.PI)) }; } })); }
  }
  if (strike) {
    const look = strike.h.look, rides = look === "cruise" || look === "skimmer" || look === "drone" || look === "bomb" || look === "arm";
    // Along with the weapon itself for its last seconds.
    if (rides && impactAt - t > 4.5) {
      if (impactAt - t > 8.5) upTo(impactAt - 6.5, clip.shots.length ? sky : opening);
      const p = paths[strike.i]!, len = Math.max(3, modelFor(strike.h.equipment, "grey", true).length), up = look === "bomb" || look === "arm" ? 0.5 : 0.8;
      upTo(impactAt - 2.1, (a, b) => ({ from: a, to: b, name: "Weapon", at: (x) => { const at = p(x), d = unit(sub(p(x + 0.05), at)); return { eye: [at[0] - d[0] * len * 3.4 + d[2] * len * 0.9, Math.max(3, at[1] - d[1] * len * 3.4 + len * up), at[2] - d[2] * len * 3.4 - d[0] * len * 0.9], look: [at[0] + d[0] * 40, at[1] + d[1] * 40 + 1, at[2] + d[2] * 40], fov: 56 }; } }));
    } else if (impactAt - t > 2.6) upTo(impactAt - 2.1, clip.shots.length ? sky : opening);
    let seen = strike, guard = 0;
    while (guard++ < 5) {
      const to = aims[seen.i]!, R = Math.min(380, 95 + seen.h.blast * 8), eye = clearView(place, land, to, R, 14 + seen.h.blast * 1.3, sunward + (guard % 2 ? 0.7 : -0.9)), at: XYZ = [to[0], to[1] + seen.h.blast * 0.9, to[2]];
      const next = landed.find((l) => l.h.t > seen.h.t + 3.4 && dist(aims[l.i]!, to) > 90), until = next ? Math.min(seen.h.t + 4.6, next.h.t - 1.9) : seen.h.t + 4.8;
      upTo(Math.min(end, Math.max(until, seen.h.t + 1.4)), (a, b) => ({ from: a, to: b, name: "Impact", at: (x) => { const k = (x - a) * 0.006; return { eye: mix(eye, at, k), look: at, fov: 48 }; } }));
      if (!next || t > end - 4) break;
      seen = next;
    }
  }
  if (!strike && t < end - 6) upTo(end - 6, clip.shots.length ? sky : opening);
  if (t < end) { const from = t; t = end; cuts.push(orbit(from, end, [middle[0], 25, middle[2]], wide * 0.8, wide * 0.26, comes + 2.2, 0.05)); }
  return cuts;
}

// ------------------------------------------------------------------ aircraft taking off, missiles leaving
/** Aircraft of one flight take off from the runway, or from the deck of a carrier. */
export function stageTakeoff(place: Place, land: Land, equipment: string, count: number, coat: Paint, seed: number): Stage | null {
  const n = Math.min(4, Math.max(1, count)), r = seeded(seed), m = modelFor(equipment, coat, true), sits = modelFor(equipment, coat).sits, ship = place.ships.find((s) => modelFor(s.equipment, "navy").length > 200);
  const e = EQUIPMENT_BY_ID.get(equipment), jet = e?.kind === "aircraft" && m.length < 24, slow = e?.kind === "drone";
  if (!place.runway && !ship) return null;
  const gap = 6.5, S = empty(0), deck = !place.runway && ship ? ship : null;
  const turn = deck ? deck.turn : place.runway!.turn, d: XYZ = [Math.sin(turn), 0, Math.cos(turn)], a = deck ? 26 : slow ? 3 : jet ? 6.4 : 4.6, vr = slow ? 42 : deck ? 72 : 78, roll = (vr * vr) / (2 * a), tr = vr / a;
  const L = deck ? modelFor(deck.equipment, "navy").length : 0, start: XYZ = deck ? [deck.at.x + d[0] * -L * 0.05, deckTop(deck.equipment) + sits, deck.at.z + d[2] * -L * 0.05] : [place.runway!.x - d[0] * Math.min(place.runway!.length * 0.42, 1500), sits + 0.35, place.runway!.z - d[2] * Math.min(place.runway!.length * 0.42, 1500)];
  S.length = tr + 9 + gap * (n - 1) + 2;
  for (let i = 0; i < n; i++) {
    const t0 = 1.5 + i * gap, at = (t: number): XYZ => {
      // The others wait in a row behind the first and roll up, one place each time one leaves.
      if (t < t0) { const back = (Math.max(0, t0 - t - 1) / gap) * m.length * 1.7; return [start[0] - d[0] * back, start[1], start[2] - d[2] * back]; }
      const x = Math.max(0, t - t0), s = x < tr ? 0.5 * a * x * x : roll + vr * (x - tr) + 2.2 * (x - tr) ** 2, up = x < tr ? 0 : Math.min(1, (x - tr) / 3) * (x - tr) * vr * 0.17;
      return [start[0] + d[0] * s, start[1] + up, start[2] + d[2] * s];
    };
    S.actors.push({ id: equipment, side: "plane", geometry: m.geometry, from: 0, to: S.length, at, flame: jet && !slow ? S.length : 0, length: m.length, level: true, sits });
    S.sounds.push({ t: t0, kind: slow ? "prop" : "jet", at: start, size: jet ? 16 : 12 });
    if (!slow) for (let k = 0; k < 14; k++) S.puffs.push({ kind: "smoke", t: t0 + k * 0.12, life: 2.5, at: [start[0] - d[0] * m.length * 0.6, 1.5, start[2] - d[2] * m.length * 0.6], v: [-d[0] * 22 + (r() - 0.5) * 6, 1, -d[2] * 22 + (r() - 0.5) * 6], size: [2, 9], shade: 0.6, dust: 0.5, opacity: 0.16, drag: 0.8 });
  }
  const mid: XYZ = [start[0] + d[0] * roll * 0.8, 3, start[2] + d[2] * roll * 0.8], side: XYZ = [d[2], 0, -d[0]], near = S.actors[0]!;
  const eye: XYZ = deck ? [mid[0] + side[0] * 85, start[1] + 24, mid[2] + side[2] * 85] : [mid[0] + side[0] * 62, land.height(mid[0] + side[0] * 62, mid[2] + side[2] * 62) + 4.5, mid[2] + side[2] * 62];
  const cut = 1.5 + tr * (deck ? 0.35 : 0.7);
  S.cuts.push({ from: 0, to: cut, name: "Aircraft", at: (t) => { const p = near.at(t), k = m.length; return { eye: [p[0] - d[0] * k * 1.5 + side[0] * k * 1.1, p[1] + k * 0.38, p[2] - d[2] * k * 1.5 + side[2] * k * 1.1], look: [p[0] + d[0] * k * 0.7, p[1], p[2] + d[2] * k * 0.7], fov: 52 }; } });
  S.cuts.push({ from: cut, to: S.length, name: "Runway", at: (t) => { const i = Math.min(n - 1, Math.max(0, Math.floor((t - 1.5 - tr - 3.5) / gap) + 1)), p = S.actors[i]!.at(t); return { eye, look: p, fov: Math.min(52, Math.max(7, (Math.atan((near.length * 1.7) / dist(p, eye)) * 360) / Math.PI)) }; } });
  return S;
}

/** Missiles or one-way drones leave their launchers. `bearing`: where they fly to. */
export function stageLaunch(place: Place, land: Land, equipment: string, count: number, coat: Paint, bearing: number, seed: number): Stage | null {
  const n = Math.min(8, Math.max(1, count)), r = seeded(seed), S = empty(0), e = EQUIPMENT_BY_ID.get(equipment), m = modelFor(equipment, coat === "sand" ? "sand" : "grey", true);
  const mine = place.batteries.filter((b) => b.equipment === equipment || podsFor(b.equipment, equipment) > 0), all = (mine.length ? mine : place.batteries.filter((b) => EQUIPMENT_BY_ID.get(b.equipment)?.kind === "missile")).flatMap((b) => b.launchers);
  const from = all.length ? all.map((l) => [l.x, l.y, l.z] as XYZ) : place.ships.length ? place.ships.map((s) => [s.at.x, deckTop(s.equipment) + 2, s.at.z] as XYZ) : (place.parts.get("Launch pads") ?? []).map((s) => [s.x, 3, s.z] as XYZ);
  if (!from.length) return null;
  const drone = e?.kind === "drone", low = drone || (e?.kind === "missile" && e.threat === "cruise"), gap = 1.7, b = (bearing * Math.PI) / 180, h: XYZ = [Math.sin(b), 0, -Math.cos(b)];
  S.length = 12 + gap * (n - 1);
  for (let i = 0; i < n; i++) {
    const p0 = from[i % from.length]!, t0 = 2 + i * gap, end = S.length + 1;
    const at = (t: number): XYZ => {
      const x = Math.max(0, t - t0);
      if (drone) { const s = 8 * x + 9 * x * Math.min(1, x / 3) * 2.2; return [p0[0] + h[0] * s, p0[1] + Math.min(220, s * 0.3), p0[2] + h[2] * s]; }
      const s = 0.5 * (low ? 34 : 26) * x * x, bend = low ? Math.min(1, x / 3.2) : Math.min(0.8, x / 11), top = low ? Math.min(s * (1 - bend * 0.55), 300 + s * 0.05) : s * Math.cos(bend * 1.1);
      return [p0[0] + h[0] * s * Math.sin(bend * 1.1) * 0.8, p0[1] + top, p0[2] + h[2] * s * Math.sin(bend * 1.1) * 0.8];
    };
    S.actors.push({ id: equipment, side: "ours", geometry: m.geometry, from: t0, to: end, at, flame: low ? t0 + 4 : end, length: m.length });
    S.trails.push({ at, from: t0, to: low ? t0 + 4 : end, size: drone ? [0.8, 5] : [Math.max(2, m.length * 0.3), Math.max(12, m.length * 2.2)], life: 14, shade: 0.9, opacity: drone ? 0.4 : 0.9 });
    if (!drone) liftOff(S.puffs, r, t0, p0, Math.max(8, m.length * 1.3), land.wet(p0[0], p0[2]) ? 0 : 1);
    S.sounds.push({ t: t0, kind: drone ? "drone" : "launch", at: p0, size: drone ? 1 : Math.max(9, m.length * 1.6) });
    S.flashes.push({ t: t0, at: [p0[0], p0[1] + 5, p0[2]], power: 0.4 });
  }
  const f = S.actors[0]!, p0 = from[0]!, wide = mine.length || !place.ships.length ? 0 : Math.max(...place.ships.map((s) => modelFor(s.equipment, "navy").length)) * 0.62, eye = clearView(place, land, p0, Math.max(95, wide), wide ? 6 + wide * 0.08 : 6, b + 2.4), view = clearView(place, land, p0, Math.max(330, wide), 26, b + 2);
  S.cuts.push({ from: 0, to: 6, name: "Launcher", at: (t) => { const p = f.at(t); return { eye, look: [p[0], p[1] + 5, p[2]], fov: 56 }; } });
  S.cuts.push({ from: 6, to: S.length, name: "Base", at: (t) => { const p = f.at(Math.min(t, 9)); return { eye: view, look: mix(p0, [p[0], Math.min(p[1], 260), p[2]], 0.6), fov: 60 }; } });
  return S;
}
export type { ClipThreat };
