import * as THREE from "three";
import { at, Kit, type Built, type Col, type Mat, type Spot3 } from "./kit";
import { shotOf, shotBuilt } from "./weapons";

/** Parts for everything that stands on the ground: cabs, wheels, tracks, tubes, people. `z` is the height above the ground, `y` still runs from the front back. */
export type Side = readonly (readonly [y: number, z: number])[];
export const GLASS = 0x27323a, FRAME = 0x2c2f31;

/** A shape seen from the side, pulled out across the vehicle from x0 to x1, with softly broken edges. */
export function side(k: Kit, mat: Mat, pts: Side, x0: number, x1: number, o: { color?: Col; both?: boolean; edge?: number; hole?: Side } = {}): Kit {
  const to = (p: Side) => p.map(([y, z]) => new THREE.Vector2(-k.Z(y), z)), e = o.edge ?? 0, s = new THREE.Shape(to(pts));
  if (o.hole) s.holes.push(new THREE.Path(to(o.hole)));
  const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0 - 2 * e, bevelEnabled: e > 0, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 1, curveSegments: 1 });
  return k.add(mat, g.rotateY(Math.PI / 2).translate(x0 + e, 0, 0), o.color, o.both);
}
/** Another small model turned around its rear end, or around a point farther forward (share of its length): tubes and rails that lie flat or point up. */
export function raise(k: Kit, sub: Built, len: number, x: number, y: number, z: number, up: number, share = 0): Kit {
  const a = (up * Math.PI) / 180, l = len * (0.5 - share), m = at(x, y - Math.cos(a) * l, z + Math.sin(a) * l, k.len, up);
  k.opens("missile", m, (CELLS.get(sub) ?? middle(sub)).map(([cx, cz]) => [cx, cz, len / 2] as const));
  return k.put(sub, m);
}

/** The middle of every tube of a bundle: across and up. */
const CELLS = new WeakMap<Built, (readonly [number, number])[]>();
function middle(b: Built): (readonly [number, number])[] {
  const box = new THREE.Box3();
  for (const g of b.values()) { g.computeBoundingBox(); box.union(g.boundingBox!); }
  return [[(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2]];
}
/** Tubes put on something without being raised. */
export function putTubes(k: Kit, b: Built, len: number, m: THREE.Matrix4): Kit { k.opens("missile", m, (CELLS.get(b) ?? middle(b)).map(([x, z]) => [x, z, len / 2] as const)); return k.put(b, m); }

// -------------------------------------------------------------------- trucks
export interface Cab {
  y: number; len: number; w: number; z: number; top: number;
  /** Bottom of the windows, how far the windscreen leans back (negative: forward at the top), a bonnet in front, and side windows. */
  sill: number; lean: number; hood?: readonly [len: number, top: number]; windows?: number; x?: number; both?: boolean; plain?: boolean;
}
export function cab(k: Kit, c: Cab): Kit {
  const { y, len, w, z, top, sill, lean } = c, x = c.x ?? 0, both = c.both ?? false, [hl, ht] = c.hood ?? [0, sill], f = y + hl, back = y + len, low = Math.max(0, -lean);
  const nose: [number, number][] = hl ? [[y + 0.06, z], [y, z + 0.12], [y + 0.03, ht - 0.14], [y + 0.14, ht - 0.02], [f - 0.02, ht + 0.08]] : [[y + 0.05, z], [y, z + 0.1], [y + low * 0.0, sill]];
  side(k, "paint", [...nose, [f + lean, top - 0.1], [f + lean + 0.14, top], [back - 0.05, top], [back, top - 0.06], [back, z]], x - w, x + w, { edge: 0.045, both });
  const P = (u: number, v: number, q: number): Spot3 => [x + u, f + lean * v - 0.012, (hl ? ht + 0.08 : sill) + (top - 0.1 - (hl ? ht + 0.08 : sill)) * v + q];
  const mid = 0.035, W = w - 0.13;
  if (w > 0.75) { k.quad("metal", P(-W, 0.1, 0), P(-mid, 0.1, 0), P(-mid, 0.92, 0), P(-W, 0.92, 0), { color: GLASS, both }).quad("metal", P(mid, 0.1, 0), P(W, 0.1, 0), P(W, 0.92, 0), P(mid, 0.92, 0), { color: GLASS, both }); }
  else k.quad("metal", P(-W, 0.1, 0), P(W, 0.1, 0), P(W, 0.92, 0), P(-W, 0.92, 0), { color: GLASS, both });
  // Side windows, doors with their gaps and handles.
  const n = c.windows ?? (len - hl > 2.2 ? 2 : 1), a0 = f + 0.16, each = (back - 0.18 - a0) / n, zs = (hl ? ht + 0.1 : sill) + 0.05, zt = top - 0.2;
  for (const s of both ? [1] : [1, -1]) for (const sx of both ? [1, -1] : [s]) {
    const X = x + sx * (w + 0.006);
    for (let i = 0; i < n; i++) {
      const p = a0 + each * i, q = p + each - 0.1, lp = i === 0 ? lean : 0;
      k.quad("metal", [X, p + (lp > 0 ? 0 : -0) + (lp < 0 ? 0 : 0), zs], [X, q, zs], [X, q, zt], [X, p + lp * 0.8, zt], { color: GLASS, both });
      for (const g of [p - 0.05, q + 0.05]) k.box("plain", [0.008, 0.018, zt - z - 0.1], [X, g, z + 0.08], { color: FRAME, edge: 0, both });
      k.box("plain", [0.03, 0.14, 0.03], [X, q - 0.12, zs - 0.18], { color: FRAME, edge: 0.008, both });
    }
    if (!c.plain) { const m = x + sx * (w + 0.24); if (sx > 0 || !both) k.bar("plain", [X, f + 0.1, zs + 0.55], [m, f - 0.05, zs + 0.55], 0.014, { color: FRAME, both }).box("plain", [0.2, 0.05, 0.42], [m, f - 0.05, zs + 0.06], { color: 0x1d2022, both }); }
  }
  // Front: grille, lamps, bumper.
  const gw = Math.min(w - 0.32, 0.62), gt = hl ? ht - 0.2 : sill - 0.16, gb = z + 0.32;
  if (gt - gb > 0.16) for (let i = 0, r = Math.floor((gt - gb) / 0.09); i < r; i++) k.box("plain", [gw * 2, 0.03, 0.05], [x, y - 0.005, gb + i * 0.09], { color: 0x1a1c1e, edge: 0, both });
  const lx = w - 0.19;
  for (const sx of [1, -1]) k.box("plain", [0.24, 0.05, 0.17], [x + sx * lx, y - 0.01, z + 0.14], { color: 0x202325, both }).ball("plain", [x + sx * lx, y - 0.03, z + 0.225], [0.07, 0.03, 0.07], { color: 0xe9ecec, both });
  k.box("plain", [w * 2 + 0.02, 0.16, 0.24], [x, y - 0.03, z - 0.2], { color: FRAME, both });
  return k;
}
export type CabKind = "tall" | "crew" | "low" | "split" | "hemtt" | "nose" | "civil" | "maz";
export function cabOf(k: Kit, kind: CabKind, w: number, r: number): number {
  const z = r * 1.15;
  if (kind === "tall") { cab(k, { y: 0, len: 1.95, w, z, top: 2.95, sill: 1.95, lean: 0.16 }); return 2.0; }
  if (kind === "civil") { cab(k, { y: 0, len: 2.25, w, z, top: 3.35, sill: 1.95, lean: 0.22 }); k.box("paint", [w * 1.7, 1.2, 0.34], [0, 1.4, 3.33], { edge: 0.14, up: 9 }); return 2.3; }
  if (kind === "crew") { cab(k, { y: 0, len: 3.0, w, z, top: 2.9, sill: 1.95, lean: 0.18, windows: 2 }); return 3.05; }
  if (kind === "low") { cab(k, { y: 0, len: 2.5, w, z: z - 0.1, top: 2.5, sill: 1.55, lean: 0.75, windows: 1 }); return 2.55; }
  if (kind === "maz") { cab(k, { y: 0, len: 2.6, w, z: z - 0.1, top: 2.62, sill: 1.72, lean: -0.16, windows: 2 }); return 2.65; }
  if (kind === "split") { const c = (w - 0.42) / 2; cab(k, { y: 0, len: 2.7, w: c, z: z - 0.1, top: 2.68, sill: 1.72, lean: -0.22, windows: 2, x: w - c, both: true }); k.box("paint", [0.86, 2.6, 0.55], [0, 1.45, 1.05], { edge: 0.04 }); k.box("plain", [0.72, 0.04, 0.34], [0, 0.14, 1.16], { color: 0x1a1c1e }); return 2.75; }
  if (kind === "hemtt") { cab(k, { y: 0, len: 1.95, w, z: z - 0.1, top: 2.6, sill: 1.65, lean: 0.05 }); k.block("paint", w - 0.12, 2.0, 3.7, 1.35, 2.35, { cut: 0.05 }); for (let i = 0; i < 5; i++) k.box("plain", [0.02, 1.2, 0.06], [w - 0.11, 2.85, 1.55 + i * 0.13], { color: 0x1a1c1e, both: true, edge: 0 }); k.bar("plain", [w - 0.25, 3.5, 2.3], [w - 0.25, 3.5, 2.95], 0.07, { color: 0x4d4f50 }); return 3.8; }
  cab(k, { y: 0, len: 3.35, w: w - 0.05, z, top: 2.62, sill: 1.75, lean: 0.12, hood: [1.65, 1.72], windows: 1 }); return 3.4;
}
export interface Truck { len: number; w?: number; r?: number; ww?: number; cab: CabKind; axles: readonly number[]; deck?: number; bed?: readonly [number, number]; plain?: boolean }
/** A truck without its load. Gives back where its bed begins. */
export function truck(k: Kit, t: Truck): number {
  const w = t.w ?? 1.25, r = t.r ?? 0.58, ww = t.ww ?? 0.4, deck = t.deck ?? r * 2 + 0.3, back = cabOf(k, t.cab, w, r), [b0, b1] = t.bed ?? [back, t.len];
  k.box("plain", [0.16, t.len - 0.5, 0.26], [0.42, t.len / 2 + 0.2, r + 0.1], { color: FRAME, both: true, edge: 0.01 });
  for (const y of t.axles) {
    k.wheel(w - ww / 2 + 0.01, y, 0, r, ww, { both: true, rim: 0x5d6359 }).box("plain", [w * 1.3, 0.2, 0.2], [0, y, r - 0.1], { color: FRAME });
    if (y > back - 0.2) mudguard(k, w, y, r);
  }
  // Tanks, boxes and steps in the gaps between the wheels.
  const all = [...t.axles].sort((a, b) => a - b);
  all.forEach((y, i) => { const p = y + r + 0.16, q = (all[i + 1] ?? t.len - 0.1 + r) - r - 0.16, a = Math.max(p, back); if (q - a > 0.5) { const m = (a + q) / 2, l = Math.min(q - a, 1.9); if (i % 2) k.bar("paint", [w - 0.34, m - l / 2, r + 0.15], [w - 0.34, m + l / 2, r + 0.15], 0.3, { both: true }); else k.box("paint", [0.5, l, 0.6], [w - 0.3, m, r - 0.15], { both: true, edge: 0.05 }); } });
  if (!t.plain) { k.box("paint", [w * 2, b1 - b0, 0.12], [0, (b0 + b1) / 2, deck - 0.12], { edge: 0.02 }); k.box("plain", [w * 1.9, 0.12, 0.18], [0, t.len - 0.05, r + 0.12], { color: FRAME }); for (const s of [1, -1]) k.box("plain", [0.2, 0.03, 0.12], [s * (w - 0.2), t.len + 0.02, r + 0.15], { color: 0x8d2a22, edge: 0.01 }); }
  return back;
}
export function mudguard(k: Kit, w: number, y: number, r: number): void {
  const R = r + 0.13, p: [number, number][] = [], q: [number, number][] = [];
  for (let i = 0; i <= 8; i++) { const a = ((12 + (156 * i) / 8) * Math.PI) / 180; p.push([y - Math.cos(a) * R, r + Math.sin(a) * R]); q.unshift([y - Math.cos(a) * (R - 0.035), r + Math.sin(a) * (R - 0.035)]); }
  side(k, "paint", [...p, ...q], w - 0.45, w + 0.01, { both: true });
}
/** Legs that keep a launcher steady while it fires. */
export function legs(k: Kit, w: number, ys: readonly number[], z: number, down: boolean): void {
  for (const y of ys) { const g = down ? 0.04 : 0.42; k.box("paint", [0.22, 0.24, 0.22], [w - 0.05, y, z - 0.1], { both: true }).bar("metal", [w - 0.02, y, z], [w - 0.02, y, g + 0.03], 0.07, { both: true, color: 0x9a9fa2 }).bar("plain", [w - 0.02, y, g + 0.05], [w - 0.02, y, g - 0.03], 0.24, { both: true, color: FRAME }); }
}

// -------------------------------------------------------------------- tubes, boxes and rails
export interface Tubes { n: number; rows: number; r: number; gap?: number; row?: number; len: number; square?: boolean; color?: Col; lid?: Col; rings?: number; frame?: boolean; mat?: Mat; sides?: number; open?: boolean }
/** A bundle of launch tubes along the vehicle; its floor is z = 0. */
export function tubes(t: Tubes): Built {
  const k = new Kit(t.len), gap = t.gap ?? t.r * 2 + 0.05, row = t.row ?? gap, mat = t.mat ?? "paint", col = t.color ?? 0xffffff;
  for (let j = 0; j < t.rows; j++) for (let i = 0; i < t.n; i++) {
    const x = (i - (t.n - 1) / 2) * gap, z = t.r + j * row;
    if (t.square) { k.box(mat, [t.r * 2, t.len, t.r * 2], [x, t.len / 2, z - t.r], { color: col, edge: 0.025 }); k.box("plain", [t.r * 1.8, 0.03, t.r * 1.8], [x, -0.005, z - t.r * 0.9], { color: t.lid ?? 0x6d7164, edge: 0.01 }); for (let q = 1; q <= (t.rings ?? 4); q++) k.box(mat, [t.r * 2 + 0.04, 0.05, t.r * 2 + 0.04], [x, (t.len * q) / ((t.rings ?? 4) + 1), z - t.r - 0.02], { color: 0xd2d2d2, edge: 0.01 }); }
    else {
      const s = t.sides ?? (t.r > 0.2 ? 28 : t.r > 0.1 ? 18 : 12);
      k.turned(mat, [[0, t.r * 0.86], [0, t.r], [t.len, t.r], [t.len, t.r * 0.7]], { x, z, color: col, sides: s });
      k.turned("plain", t.open ? [[0.12, t.r * 0.85], [0.12, 0]] : [[-t.r * 0.12, 0], [0.002, t.r * 0.88]], { x, z, color: t.lid ?? (t.open ? 0x0f1112 : 0x8b8f84), sides: s });
      if (t.open) k.turned("plain", [[0.0, t.r * 0.86], [0.13, t.r * 0.85]], { x, z, color: 0x17191a, sides: s });
      for (let q = 0; q < (t.rings ?? 4); q++) { const y = t.len * ((q + 0.6) / ((t.rings ?? 4) + 0.2)); k.turned(mat, [[y, t.r], [y, t.r * 1.05], [y + 0.07, t.r * 1.05], [y + 0.07, t.r]], { x, z, color: 0xcfcfcf, sides: s }); }
    }
  }
  if (t.frame !== false) { const w = (t.n - 1) * gap * 0.5 + t.r, h = (t.rows - 1) * row + t.r * 2; for (const y of [t.len * 0.22, t.len * 0.78]) k.box("paint", [w * 2 + 0.1, 0.1, 0.08], [0, y, -0.07], { edge: 0.01 }).box("paint", [0.05, 0.1, h + 0.1], [w + 0.035, y, -0.05], { both: true, edge: 0.01 }).box("paint", [w * 2 + 0.1, 0.1, 0.05], [0, y, h], { edge: 0.01 }); k.box("paint", [0.12, t.len * 0.8, 0.12], [w * 0.6, t.len / 2, -0.16], { both: true, edge: 0.01 }); }
  const b = k.build();
  CELLS.set(b, Array.from({ length: t.rows * t.n }, (_, i) => [((i % t.n) - (t.n - 1) / 2) * gap, t.r + Math.floor(i / t.n) * row] as const));
  return b;
}
/** A bare missile on its launch beam. */
export function onRail(id: string, o: { beam?: number; lift?: number; /** The missile has left. */ empty?: boolean | undefined } = {}): { built: Built; len: number } {
  const s = shotOf(id) ?? shotOf("__ballistic")!, k = new Kit(s.len), z = s.r + (o.lift ?? 0.12), l = s.len * (o.beam ?? 0.86);
  if (!o.empty) k.put(shotBuilt(s, { flying: false }), at(0, s.len / 2, z, s.len));
  k.box("paint", [Math.min(0.5, s.r * 1.3), l, 0.16], [0, s.len - l / 2, -0.12], { edge: 0.02 });
  for (const y of [s.len - l * 0.9, s.len - l * 0.5, s.len - l * 0.12]) { k.box("paint", [s.r * 2.3, 0.12, z - s.r * 0.55], [0, y, -0.04], { edge: 0.02 }); }
  return { built: k.build(), len: s.len };
}

// -------------------------------------------------------------------- tracks
export interface Tracks { w: number; x: number; front: Spot3; back: Spot3; wheels: readonly number[]; r: number; /** Small wheels that carry the upper run, and their height. */ top?: number; rim?: Col }
/** A pair of tracks. `front` and `back`: y, z and radius of the end wheels. `x`: middle of the track. */
export function tracks(k: Kit, t: Tracks): void {
  const th = 0.055, circles: Spot3[] = [t.front, t.back, [t.wheels[0]!, t.r + th, t.r], [t.wheels[t.wheels.length - 1]!, t.r + th, t.r]];
  const belt = (grow: number): [number, number][] => { const p: [number, number][] = []; for (const [y, z, r] of circles) for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; p.push([y + Math.cos(a) * (r + grow), z + Math.sin(a) * (r + grow)]); } return round(p); };
  const x0 = t.x - t.w / 2, x1 = t.x + t.w / 2, out = belt(th);
  side(k, "plain", out, x0, x1, { color: 0x3a3a38, both: true, hole: belt(0) });
  // The single links of the track.
  const line = [...out, out[0]!]; let left = 0;
  for (let i = 0; i + 1 < line.length; i++) { const [ay, az] = line[i]!, [by, bz] = line[i + 1]!, d = Math.hypot(by - ay, bz - az); while (left < d) { const f = left / d, y = ay + (by - ay) * f, z = az + (bz - az) * f; k.box("plain", [t.w + 0.02, 0.075, 0.034], [t.x, y, z - 0.017], { color: 0x4b4a47, both: true, edge: 0, up: (-Math.atan2(bz - az, by - ay) * 180) / Math.PI }); left += 0.155; } left -= d; }
  for (const y of t.wheels) k.wheel(t.x + 0.02, y, th, t.r, t.w * 0.86, { both: true, rim: t.rim ?? 0x777d70 });
  for (const [y, z, r] of [t.front, t.back]) k.wheel(t.x + 0.02, y, z - r * 0.96, r * 0.96, t.w * 0.7, { both: true, rim: t.rim ?? 0x777d70 });
}
function round(p: [number, number][]): [number, number][] { // the outer line around all points
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o: number[], a: number[], b: number[]) => (a[0]! - o[0]!) * (b[1]! - o[1]!) - (a[1]! - o[1]!) * (b[0]! - o[0]!), half = (q: [number, number][]) => { const h: [number, number][] = []; for (const v of q) { while (h.length > 1 && cr(h[h.length - 2]!, h[h.length - 1]!, v) <= 1e-9) h.pop(); h.push(v); } h.pop(); return h; };
  return [...half(s), ...half([...s].reverse())];
}
/** A gun barrel with its thicker parts: from the turret forward. */
export function gun(k: Kit, x: number, y0: number, z: number, len: number, r: number, o: { up?: number; brake?: boolean; bore?: number; sleeve?: number; color?: Col } = {}): void {
  const a = ((o.up ?? 0) * Math.PI) / 180, P = (d: number): Spot3 => [x, y0 - Math.cos(a) * d, z + Math.sin(a) * d], b = o.bore, c = o.color ?? 0xffffff;
  k.bar("paint", P(0), P(len), r * 1.12, { r2: r * 0.94, color: c, sides: 18 });
  if (b !== undefined) k.bar("paint", P(len * b), P(len * b + len * 0.11), r * 1.65, { color: c, sides: 18 });
  if (o.sleeve) for (let i = 1; i <= o.sleeve; i++) k.bar("paint", P((len * i) / (o.sleeve + 1)), P((len * i) / (o.sleeve + 1) + 0.06), r * 1.25, { color: 0xc8c8c8, sides: 18 });
  if (o.brake) for (const [d, l] of [[len - 0.05, 0.12], [len + 0.16, 0.12]] as const) k.bar("paint", P(d), P(d + l), r * 1.7, { color: 0xd8d8d8, sides: 14 });
  if (o.brake) k.bar("plain", P(len), P(len + 0.18), r * 0.95, { color: 0x303234, sides: 12 });
  const tip = P(len + (o.brake ? 0.3 : 0.02)); k.opens("gun", new THREE.Matrix4(), [[tip[0], tip[2], k.Z(tip[1])]], new THREE.Vector3(0, Math.sin(a), Math.cos(a)));
  const e = P(len + (o.brake ? 0.282 : 0.002)), g = P(len + (o.brake ? 0.286 : 0.006)); k.bar("plain", e, g, r * 0.6, { color: 0x0b0c0c, sides: 14 });
}

// -------------------------------------------------------------------- people
export type Pose = "stand" | "kneel" | "lie" | "sit";
/** A soldier, 1.8 m tall. `turn` in degrees, 0 looks forward. */
export function soldier(k: Kit, x: number, y: number, z: number, pose: Pose, o: { turn?: number; cloth?: Col; helmet?: Col; vest?: Col; arms?: "hang" | "aim" | "hold"; rifle?: boolean } = {}): void {
  const p = new Kit(0), c = o.cloth ?? 0x6f7253, v = o.vest ?? 0x565a41, h = o.helmet ?? 0x5e6248, skin = 0xb98d6b, boot = 0x3a3129;
  const limb = (a: Spot3, b: Spot3, r: number, r2: number, col: Col) => p.bar("plain", a, b, r, { r2, color: col, sides: 10 }).ball("plain", b, r2 * 1.02, { color: col }).ball("plain", a, r, { color: col });
  const hip = pose === "stand" ? 0.93 : pose === "kneel" ? 0.55 : 0.47, lean = pose === "kneel" ? -0.1 : 0;
  // Chest, head, helmet
  p.hull("plain", [[-0.13 + lean, 0.12, 0.14, 0.2, 2.6, hip + 0.33], [-0.09 + lean, 0.19, 0.24, 0.33, 2.8, hip + 0.33], [0.08 + lean, 0.2, 0.25, 0.34, 2.8, hip + 0.33], [0.14 + lean, 0.13, 0.17, 0.24, 2.6, hip + 0.33]], { color: v, sides: 20 });
  p.ball("plain", [0, lean + 0.0, hip + 0.02], [0.17, 0.12, 0.13], { color: c }).bar("plain", [0, lean, hip + 0.54], [0, lean - 0.02, hip + 0.64], 0.06, { color: skin });
  p.ball("plain", [0, lean - 0.03, hip + 0.72], [0.085, 0.1, 0.12], { color: skin }).ball("plain", [0, lean - 0.015, hip + 0.745], [0.125, 0.145, 0.125], { color: h, top: true });
  // Legs
  if (pose === "stand") for (const s of [1, -1]) { const kn: Spot3 = [s * 0.12, -0.03, 0.5], ft: Spot3 = [s * 0.14, 0.02, 0.1]; limb([s * 0.09, 0, hip], kn, 0.09, 0.07, c); limb(kn, ft, 0.068, 0.05, c); p.ball("plain", [s * 0.14, -0.05, 0.05], [0.05, 0.14, 0.055], { color: boot }); }
  else if (pose === "kneel") { limb([0.1, lean, hip], [0.14, -0.42, 0.52], 0.09, 0.07, c); limb([0.14, -0.42, 0.52], [0.14, -0.38, 0.1], 0.068, 0.05, c); p.ball("plain", [0.14, -0.45, 0.05], [0.05, 0.14, 0.055], { color: boot }); limb([-0.1, lean, hip], [-0.12, -0.06, 0.1], 0.09, 0.075, c); limb([-0.12, -0.06, 0.1], [-0.12, 0.36, 0.09], 0.068, 0.05, c); p.ball("plain", [-0.12, 0.46, 0.09], [0.05, 0.06, 0.1], { color: boot }); }
  else for (const s of [1, -1]) { limb([s * 0.1, 0, hip], [s * 0.15, -0.42, 0.5], 0.09, 0.07, c); limb([s * 0.15, -0.42, 0.5], [s * 0.15, -0.5, 0.1], 0.068, 0.05, c); p.ball("plain", [s * 0.15, -0.58, 0.05], [0.05, 0.14, 0.055], { color: boot }); }
  // Arms
  const sh = hip + 0.5, aim = (o.arms ?? "hang") === "aim", hold = o.arms === "hold";
  for (const s of [1, -1]) { const S: Spot3 = [s * 0.21, lean, sh], E: Spot3 = aim ? [s * 0.25, lean - 0.2, sh - 0.14] : hold ? [s * 0.25, lean - 0.06, sh - 0.27] : [s * 0.27, lean + 0.02, sh - 0.28], H: Spot3 = aim ? [s * 0.1, lean - 0.4, sh + 0.03] : hold ? [s * 0.09, lean - 0.32, sh - 0.27] : [s * 0.26, lean - 0.06, sh - 0.54]; limb(S, E, 0.062, 0.05, c); limb(E, H, 0.05, 0.04, c); p.ball("plain", H, 0.05, { color: 0x2f2d28 }); }
  if (o.rifle) p.bar("plain", [-0.16, lean - 0.26, sh - 0.34], [0.2, lean - 0.3, sh - 0.12], 0.022, { color: 0x1d1f20 }).box("plain", [0.05, 0.05, 0.16], [0, lean - 0.28, sh - 0.4], { color: 0x1d1f20, edge: 0.01 });
  if (pose === "lie") { const g = p.build(), m = new THREE.Matrix4().makeTranslation(x, z, k.Z(y)).multiply(new THREE.Matrix4().makeRotationY(((o.turn ?? 0) * Math.PI) / 180)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)); k.put(g, m); }
  else k.put(p.build(), new THREE.Matrix4().makeTranslation(x, z, k.Z(y)).multiply(new THREE.Matrix4().makeRotationY(((o.turn ?? 0) * Math.PI) / 180)));
}
