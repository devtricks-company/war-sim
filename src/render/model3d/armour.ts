import type { State } from "./aircraft";
import { Kit, at, type Col } from "./kit";
import { FRAME, GLASS, gun, mudguard, side, soldier, tracks, truck, type Side } from "./parts";
import type { Machine } from "./launchers";

/** Tanks, armoured carriers, guns and soldiers on foot. `len`: the hull without its gun. */
type Make = (s: State) => Machine;

// -------------------------------------------------------------------- hulls on tracks
interface Hull {
  len: number; /** Half width, height of the deck, room under the belly. */ w: number; top: number; belly?: number;
  wheels: number; r: number; tw?: number;
  /** Front: where the upper plate ends, height of the sharp edge, and the lower plate's end. */
  nose: readonly [upper: number, edge: number, lower: number];
  /** Side skirts: how far down they reach, or none; and a pattern of plates. */
  skirt?: number; plates?: number; /** Blocks of extra armour on the front plate. */ blocks?: readonly [cols: number, rows: number];
  /** Rear drive wheel (Soviet and Western tanks) or front (carriers, Merkava). */ drive?: "front" | "rear"; rear?: number; from?: number; to?: number; step?: readonly [at: number, up: number];
}
function hull(k: Kit, h: Hull): void {
  const tw = h.tw ?? 0.58, L = h.len, b = h.belly ?? 0.45, [un, ez, ln] = h.nose, inner = h.w - tw - 0.03, sill = h.top - 0.36, a = h.from ?? h.r + 0.95, e = h.to ?? L - h.r - 0.95;
  const end: Side = [[L - 0.02, h.top - 0.02], [L, h.top - 0.12], [L - (h.rear ?? 0.25), b + 0.05], [L - 0.7, b]];
  const deck: [number, number][] = h.step ? [[un, h.top], [h.step[0], h.top], [h.step[0] + 0.25, h.top + h.step[1]], [L - 0.05, h.top + h.step[1]]] : [[un, h.top]];
  side(k, "paint", [[0, ez], ...deck, ...end, [ln, b]], -inner, inner, { edge: 0.02 });
  // Shelves over the tracks, with boxes on them.
  side(k, "paint", [[0.12, ez + 0.04], [0.12, ez - 0.05], [0.3, sill - 0.06], [L - 0.1, sill - 0.06], [L, sill], [L - 0.05, h.top - 0.05], [Math.max(un, 0.9), h.top - 0.02], [Math.max(0.5, un * 0.6), Math.min(h.top - 0.06, ez + (h.top - ez) * 0.62)]], inner - 0.02, h.w, { both: true, edge: 0.02 });
  const sz = [0.27, 0.32] as const, drive = h.drive === "front";
  tracks(k, { w: tw, x: h.w - tw / 2 - 0.02, front: [0.52, 0.78, drive ? sz[1] : sz[0]], back: [L - 0.55, 0.76, drive ? sz[0] : sz[1]], wheels: Array.from({ length: h.wheels }, (_, i) => a + ((e - a) * i) / (h.wheels - 1)), r: h.r });
  if (h.skirt !== undefined) {
    const n = h.plates ?? 6, y0 = 0.75, y1 = L - 0.45, s = (y1 - y0) / n;
    for (let i = 0; i < n; i++) k.box("paint", [0.05, s - 0.025, sill - h.skirt + 0.1], [h.w + 0.02, y0 + s * (i + 0.5), h.skirt], { both: true, edge: 0.012 });
  }
  if (h.blocks) { const [c, r] = h.blocks, up = (Math.atan2(h.top - ez, un) * 180) / Math.PI, len = Math.hypot(un, h.top - ez), wide = (inner * 1.7) / c; for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) { const f = (j + 0.6) / (r + 0.25); k.box("paint", [wide - 0.03, (len / r) * 0.84, 0.09], [(i - (c - 1) / 2) * wide, un * f, ez + (h.top - ez) * f + 0.0], { up: -up, edge: 0.015 }); } }
  // Lamps, tow hooks, exhaust grille.
  for (const s of [1, -1]) k.ball("plain", [s * (inner - 0.15), un * 0.42, ez + (h.top - ez) * 0.42 + 0.09], [0.08, 0.06, 0.08], { color: 0x6b7174 }).box("plain", [0.1, 0.12, 0.1], [s * inner * 0.6, 0.12, ez - 0.16], { color: FRAME });
  if (!drive) for (let i = 0; i < 7; i++) k.box("plain", [inner * 1.5, 0.09, 0.03], [0, L - 1.5 + i * 0.17, h.top - 0.012], { color: 0x272a26, edge: 0 });
  k.ball("paint", [0, un + 0.25, h.top], [0.3, 0.32, 0.05]);
  for (const s of [1, -1]) k.box("plain", [0.16, 0.03, 0.1], [s * (inner - 0.1), L + 0.005, h.top - 0.34], { color: 0x7e2a22, edge: 0.01 });
}
/** Things on a turret's roof: hatches, sights, machine gun, smoke launchers, aerials. */
function roof(k: Kit, z: number, y: number, o: { x?: number; mg?: "crew" | "remote"; sight?: readonly [x: number, y: number]; smoke?: readonly [x: number, y: number, z: number]; tall?: number } = {}): void {
  const x = o.x ?? 0.45;
  for (const s of [1, -1]) k.bar("paint", [s * x, y, z - 0.02], [s * x, y, z + 0.09], 0.32, { sides: 24 }).bar("paint", [s * x, y, z + 0.09], [s * x, y, z + 0.13], 0.25, { sides: 24, color: 0xdcdcdc });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; k.box("metal", [0.12, 0.06, 0.07], [-x + Math.cos(a) * 0.27, y + Math.sin(a) * 0.27, z + 0.09], { color: GLASS, turn: (-a * 180) / Math.PI + 90 }); }
  if (o.sight) k.box("paint", [0.36, 0.4, 0.34], [o.sight[0], o.sight[1], z - 0.02], { edge: 0.04 }).box("metal", [0.26, 0.02, 0.16], [o.sight[0], o.sight[1] - 0.205, z + 0.1], { color: GLASS });
  if (o.mg) { const m = o.mg === "remote" ? 0.36 : 0.24, gx = -x; k.box("paint", [0.26, 0.4, m], [gx, y + 0.1, z + 0.08], { edge: 0.04 }).box("plain", [0.1, 0.62, 0.12], [gx, y - 0.15, z + 0.12 + m], { color: 0x2b2d2e, edge: 0.02 }).bar("plain", [gx, y - 0.4, z + 0.18 + m], [gx, y - 1.45, z + 0.24 + m], 0.022, { color: 0x232526 }).box("paint", [0.16, 0.28, 0.2], [gx + 0.18, y - 0.1, z + 0.1 + m], { edge: 0.02 }); }
  if (o.smoke) for (let i = 0; i < 4; i++) { const [sx, sy, sz] = o.smoke; k.bar("plain", [sx, sy + i * 0.13, sz], [sx + 0.16, sy + i * 0.13 - 0.1, sz + 0.13], 0.045, { both: true, color: 0x3b3e38 }); }
  k.bar("plain", [x + 0.25, y + 1.0, z - 0.1], [x + 0.25, y + 1.25, z + (o.tall ?? 1.7)], 0.011, { color: 0x1c1e1f, r2: 0.004 });
}

// -------------------------------------------------------------------- turrets
/** Flat-sided turret of a Western tank. foot and top outline are half outlines from the front middle, mirrored. */
const both = (h: readonly (readonly [number, number])[]): [number, number][] => [...h.map(([x, y]) => [x, y] as [number, number]), ...[...h].reverse().map(([x, y]) => [-x, y] as [number, number])];
function plateTurret(k: Kit, foot: readonly (readonly [number, number])[], top: readonly (readonly [number, number])[], z0: number, z1: number, mid?: { at: number; out: readonly (readonly [number, number])[] }): void {
  if (mid) k.slab("paint", both(foot), z0, mid.at, { top: both(mid.out) }).slab("paint", both(mid.out), mid.at, z1, { top: both(top) }); else k.slab("paint", both(foot), z0, z1, { top: both(top) });
  k.bar("paint", [0, foot[0]![1] + 1.6, z0 - 0.08], [0, foot[0]![1] + 1.6, z0 + 0.03], 1.05);
}
/** The low round turret of Soviet tanks, with blocks of extra armour around its front. */
function dome(k: Kit, y: number, z: number, r: number, h: number, blocks: number, o: { rows?: number; box?: boolean } = {}): void {
  const g = new Kit(k.len); g.ball("paint", [0, y, z], [r, r * 1.02, h], { top: true }); k.put(g.build(), at(0, k.len / 2, 0, k.len));
  k.bar("paint", [0, y, z - 0.08], [0, y, z + 0.04], r * 1.0, { sides: 40 });
  for (let j = 0; j < (o.rows ?? 1); j++) for (let i = 0; i < blocks; i++) { const a = (18 + (64 * i) / (blocks - 1)) * (Math.PI / 180), R = r * (1.0 - j * 0.14), x = Math.sin(a) * R, yy = y - Math.cos(a) * R; k.box("paint", [0.34, 0.24, h * 0.42], [x, yy, z + h * (0.1 + j * 0.42)], { both: true, edge: 0.02, turn: (-a * 180) / Math.PI, up: 24 + j * 14, color: 0xeeeeee }); }
  if (o.box !== false) for (const [yy, l, x] of [[y + r * 0.78, 0.6, 0.55], [y + r * 0.35, 0.7, 1.02]] as const) k.box("paint", [0.34, l, 0.32], [x, yy, z + 0.12], { both: true, edge: 0.04, turn: -25, color: 0xe6e6e6 });
}
const mantlet = (k: Kit, y: number, z: number, w: number, h: number, l = 0.45) => k.box("paint", [w, l, h], [0, y, z - h / 2], { edge: 0.07 });
/** Bars and nets around the back of a turret. */
const basket = (k: Kit, w: number, y0: number, y1: number, z0: number, z1: number) => { for (const z of [z0, (z0 + z1) / 2, z1]) k.bar("plain", [w, y0, z], [w, y1, z], 0.014, { both: true, color: 0x4a4d44 }).bar("plain", [-w, y1, z], [w, y1, z], 0.014, { color: 0x4a4d44 }); for (let i = 0; i <= 6; i++) { const x = -w + (w * i) / 3; k.bar("plain", [x, y1, z0], [x, y1, z1], 0.012, { color: 0x4a4d44 }); } k.box("plain", [w * 1.7, (y1 - y0) * 0.8, (z1 - z0) * 0.8], [0, (y0 + y1) / 2, z0], { color: 0x5d5a46, edge: 0.08 }); };
const drums = (k: Kit, L: number, z: number) => { for (const x of [0.62]) k.bar("paint", [x - 0.42, L + 0.24, z], [x + 0.42, L + 0.24, z], 0.27, { both: true }); k.bar("plain", [-0.95, L + 0.05, z - 0.42], [0.95, L + 0.05, z - 0.42], 0.11, { color: 0x6a563f }); };
const tank = (h: Hull, gunLen: number, load: (k: Kit, s: State) => void): Make => (s) => { const k = new Kit(h.len); hull(k, h); load(k, s); return { kit: k, len: h.len + gunLen, span: h.w * 2 }; };

const T72: Hull = { len: 6.86, w: 1.79, top: 1.45, wheels: 6, r: 0.375, nose: [1.35, 1.0, 0.85], skirt: 0.75, plates: 7, blocks: [7, 3], from: 1.35, to: 5.65 };
const T80: Hull = { ...T72, len: 6.98, r: 0.335, from: 1.5, to: 5.6 };
const soviet = (h: Hull, o: { r?: number; blocks?: number; rows?: number; gun?: number; bore?: number; sleeve?: number; mg?: "crew" | "remote"; lamp?: boolean; welded?: boolean; drums?: boolean; cage?: boolean }): Make => tank(h, 2.7, (k) => {
  const z = h.top + 0.03, y = 3.15, l = o.gun ?? 5.2;
  if (o.welded) { plateTurret(k, [[0.42, 1.55], [1.42, 2.75], [1.5, 3.5], [1.15, 4.45]], [[0.36, 2.15], [1.08, 2.9], [1.16, 3.5], [0.95, 4.35]], z, z + 0.72); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const f = i / 3, x = 0.55 + 0.75 * f, yy = 1.68 + 0.92 * f; k.box("paint", [0.36, 0.2, 0.3], [x, yy + j * 0.2, z + 0.06 + j * 0.31], { both: true, turn: -39, up: 30, edge: 0.02, color: 0xeeeeee }); } if (o.mg === "remote") basket(k, 1.0, 4.4, 5.2, z + 0.12, z + 0.6); else for (const x of [0.6]) k.box("paint", [0.9, 0.5, 0.42], [x, 4.6, z + 0.12], { both: true, edge: 0.04 }); }
  else dome(k, y, z, o.r ?? 1.32, 0.8, o.blocks ?? 5, { rows: o.rows ?? 1 });
  mantlet(k, 1.95, z + 0.36, 0.5, 0.42, 0.6); gun(k, 0, 2.1, z + 0.38, l + 0.55, 0.095, { bore: o.bore ?? 0.6, sleeve: o.sleeve ?? 3 });
  if (o.lamp !== false && !o.welded) k.bar("plain", [0.62, 1.95, z + 0.5], [0.62, 1.7, z + 0.5], 0.17, { color: 0x3b2b2b }).bar("plain", [-0.62, 1.95, z + 0.5], [-0.62, 1.7, z + 0.5], 0.17, { color: 0x3b2b2b });
  roof(k, z + 0.72, y + 0.25, { x: 0.5, mg: o.mg ?? "crew", sight: [-0.55, y - 0.62], smoke: [1.05, 2.4, z + 0.35] });
  if (o.drums !== false) drums(k, h.len, h.top - 0.1);
});
const WEST: Hull = { len: 7.72, w: 1.87, top: 1.68, wheels: 7, r: 0.35, tw: 0.63, nose: [2.1, 1.22, 1.05], skirt: 0.72, plates: 7, belly: 0.5, from: 1.4, to: 6.35 };

const TANKS: Record<string, Make> = {
  "t-72": soviet({ ...T72, blocks: [7, 2] }, { rows: 1, blocks: 4 }), "t-72b3": soviet(T72, { rows: 2, blocks: 6, lamp: false }), "t-90s": soviet(T72, { welded: true, mg: "crew" }), "t-90m": soviet(T72, { welded: true, mg: "remote", gun: 5.4, drums: false }), "t-80bvm": soviet(T80, { rows: 2, blocks: 6, lamp: false }), "t-80ud": soviet(T80, { rows: 2, blocks: 5 }), "t-64": soviet({ ...T72, len: 6.54, w: 1.71, tw: 0.53, r: 0.28, from: 1.4, to: 5.4 }, { rows: 1, blocks: 6, r: 1.28 }), "al-zarrar": soviet({ ...T72, len: 6.2, w: 1.64, top: 1.5, wheels: 5, r: 0.405, from: 1.2, to: 5.0, blocks: [6, 2] }, { rows: 1, blocks: 5, r: 1.22, gun: 4.9 }),
  "al-khalid": soviet({ ...T72, len: 6.9, w: 1.75, r: 0.35 }, { welded: true, gun: 5.6, drums: false }), "vt-4": soviet({ ...T72, len: 7.1, w: 1.75, r: 0.35, plates: 6 }, { welded: true, mg: "remote", gun: 5.6, drums: false }),
  "leopard-2": tank(WEST, 3.0, (k) => { const z = 1.74; plateTurret(k, [[0.5, 1.0], [1.38, 2.3], [1.42, 5.2], [1.1, 5.9]], [[0.45, 2.3], [1.2, 2.75], [1.26, 5.1], [1.0, 5.85]], z, z + 0.86, { at: z + 0.42, out: [[0.42, 0.9], [1.42, 2.25], [1.46, 5.2], [1.15, 5.95]] }); mantlet(k, 2.0, z + 0.44, 0.76, 0.6, 0.7); gun(k, 0, 1.8, z + 0.44, 6.0, 0.09, { bore: 0.55, sleeve: 2 }); roof(k, z + 0.86, 3.9, { x: 0.52, mg: "crew", sight: [-0.5, 2.95], smoke: [1.36, 4.3, z + 0.5] }); basket(k, 1.0, 5.95, 6.35, z + 0.15, z + 0.65); }),
  abrams: tank({ ...WEST, len: 7.93, w: 1.83, r: 0.32, from: 1.35, to: 6.5, nose: [2.3, 1.18, 0.9] }, 1.9, (k) => { const z = 1.72; plateTurret(k, [[0.45, 1.6], [1.42, 2.3], [1.7, 4.6], [1.62, 6.4]], [[0.4, 1.95], [1.2, 2.6], [1.3, 4.6], [1.3, 6.35]], z, z + 0.72); mantlet(k, 1.75, z + 0.38, 0.78, 0.56, 0.6); gun(k, 0, 1.6, z + 0.38, 4.0, 0.095, { bore: 0.42, sleeve: 0 }); roof(k, z + 0.72, 3.9, { x: 0.52, mg: "crew", sight: [0.55, 2.9], smoke: [1.52, 3.2, z + 0.45] }); basket(k, 1.35, 6.4, 7.1, z + 0.12, z + 0.62); }),
  "challenger-2": tank({ ...WEST, len: 8.3, w: 1.76, wheels: 6, r: 0.4, from: 1.5, to: 6.7, nose: [2.4, 1.15, 0.95] }, 3.2, (k) => { const z = 1.72; plateTurret(k, [[0.45, 1.5], [0.95, 1.85], [1.5, 3.2], [1.45, 5.7], [1.1, 6.3]], [[0.4, 2.35], [0.8, 2.6], [1.22, 3.5], [1.2, 5.6], [0.95, 6.2]], z, z + 0.76); mantlet(k, 1.75, z + 0.4, 0.6, 0.5, 0.8); gun(k, 0, 1.8, z + 0.4, 5.7, 0.095, { bore: 0.55, sleeve: 3 }); roof(k, z + 0.76, 4.1, { x: 0.5, mg: "crew", sight: [-0.45, 3.1], smoke: [1.15, 2.7, z + 0.35] }); basket(k, 1.0, 6.3, 6.9, z + 0.1, z + 0.6); }),
  k2: tank({ ...WEST, len: 7.5, w: 1.8, wheels: 6, r: 0.34, from: 1.45, to: 6.1 }, 3.2, (k) => { const z = 1.72; plateTurret(k, [[0.48, 1.35], [1.45, 2.2], [1.5, 5.0], [1.3, 6.0]], [[0.42, 2.2], [1.18, 2.7], [1.24, 5.0], [1.1, 5.95]], z, z + 0.72); mantlet(k, 1.85, z + 0.38, 0.6, 0.5, 0.7); gun(k, 0, 1.8, z + 0.38, 5.9, 0.09, { bore: 0.52, sleeve: 3 }); roof(k, z + 0.72, 3.9, { x: 0.5, mg: "crew", sight: [-0.5, 2.95], smoke: [1.35, 3.0, z + 0.4] }); }),
  arjun: tank({ ...WEST, w: 1.93, nose: [2.0, 1.2, 1.0] }, 2.6, (k) => { const z = 1.72; plateTurret(k, [[0.5, 1.7], [1.45, 1.95], [1.62, 4.9], [1.4, 5.9]], [[0.45, 1.95], [1.25, 2.15], [1.4, 4.9], [1.25, 5.85]], z, z + 0.78); mantlet(k, 1.75, z + 0.42, 0.66, 0.56, 0.6); gun(k, 0, 1.7, z + 0.42, 5.2, 0.095, { bore: 0.5, sleeve: 3 }); roof(k, z + 0.78, 3.9, { x: 0.55, mg: "crew", sight: [-0.5, 2.8], smoke: [1.55, 3.6, z + 0.4] }); }),
  "merkava-4": tank({ ...WEST, len: 7.6, w: 1.86, top: 1.75, wheels: 6, r: 0.4, from: 1.45, to: 6.3, nose: [2.7, 1.12, 0.9], drive: "front", skirt: 0.62, plates: 9 }, 2.0, (k) => { const z = 1.8; plateTurret(k, [[0.4, 1.9], [1.55, 3.8], [1.62, 5.6], [1.2, 6.6]], [[0.3, 3.2], [1.0, 4.0], [1.15, 5.5], [0.95, 6.4]], z, z + 0.84, { at: z + 0.3, out: [[0.38, 1.9], [1.6, 3.8], [1.66, 5.6], [1.2, 6.65]] }); mantlet(k, 2.35, z + 0.42, 0.6, 0.46, 0.9); gun(k, 0, 2.6, z + 0.44, 5.0, 0.09, { bore: 0.52, sleeve: 3 }); roof(k, z + 0.84, 4.8, { x: 0.45, mg: "crew", sight: [0.5, 4.05], smoke: [1.2, 4.3, z + 0.5] }); basket(k, 1.1, 6.6, 7.3, z + 0.05, z + 0.5); for (let i = 0; i < 11; i++) k.ball("plain", [-1.0 + i * 0.2, 6.5, z - 0.12], 0.05, { color: 0x3a3c3a }); }),
};

// -------------------------------------------------------------------- carriers
/** A small turret with an automatic gun. */
function smallTurret(k: Kit, y: number, z: number, r: number, h: number, o: { gun?: number; cal?: number; box?: "tow" | "spike" | "konkurs"; square?: boolean; x?: number } = {}): void {
  const x = o.x ?? 0;
  if (o.square) k.block("paint", r * 0.95, y - r, y + r * 1.15, z, z + h, { x, in: [r * 0.16, r * 0.5, r * 0.12], cut: r * 0.2 }); else k.slab("paint", Array.from({ length: 20 }, (_, i) => [x + Math.cos((i / 20) * 6.283) * r, y + Math.sin((i / 20) * 6.283) * r] as const), z, z + h, { top: Array.from({ length: 20 }, (_, i) => [x + Math.cos((i / 20) * 6.283) * r * 0.72, y + Math.sin((i / 20) * 6.283) * r * 0.72] as const) });
  if (o.gun) { mantlet(k, y - r * 0.85, z + h * 0.52, 0.34, h * 0.6, 0.4); gun(k, x, y - r * 0.7, z + h * 0.52, o.gun, o.cal ?? 0.035, { brake: (o.cal ?? 0.035) < 0.05 }); }
  k.bar("paint", [x - r * 0.35, y + 0.12, z + h - 0.01], [x - r * 0.35, y + 0.12, z + h + 0.08], 0.26, { sides: 20 }).box("paint", [0.26, 0.3, 0.26], [x + r * 0.42, y - 0.15, z + h - 0.02], { edge: 0.03 }).box("metal", [0.18, 0.02, 0.12], [x + r * 0.42, y - 0.305, z + h + 0.06], { color: GLASS });
  if (o.box === "tow") k.box("paint", [0.42, 1.35, 0.46], [x + r + 0.24, y + 0.1, z + h * 0.35], { edge: 0.03 }).box("plain", [0.34, 0.02, 0.36], [x + r + 0.24, y - 0.585, z + h * 0.35 + 0.05], { color: 0x2b2d28 });
  if (o.box === "spike") k.box("paint", [0.4, 1.3, 0.34], [x + r + 0.2, y + 0.1, z + h * 0.4], { edge: 0.03 });
  if (o.box === "konkurs") k.bar("paint", [x + 0.12, y - 0.55, z + h + 0.26], [x + 0.12, y + 0.65, z + h + 0.26], 0.08).box("paint", [0.12, 0.3, 0.24], [x + 0.12, y, z + h], { edge: 0.02 });
  for (let i = 0; i < 3; i++) k.bar("plain", [x + r * 0.86, y - r * 0.35 + i * 0.13, z + h * 0.5], [x + r * 0.86 + 0.14, y - r * 0.35 + i * 0.13 - 0.1, z + h * 0.5 + 0.12], 0.04, { both: x === 0, color: 0x3b3e38 });
  k.bar("plain", [x - r * 0.6, y + r * 0.6, z + h * 0.6], [x - r * 0.6, y + r * 0.8, z + h + 1.6], 0.01, { color: 0x1c1e1f });
}
const ifv = (h: Hull, load: (k: Kit, s: State) => void): Make => (s) => { const k = new Kit(h.len); hull(k, { drive: "front", tw: 0.42, belly: 0.42, ...h }); k.box("plain", [h.w * 0.95, 0.03, h.top - 0.95], [0, h.len + 0.01, 0.72], { color: 0x3a3d36, edge: 0.02 }); load(k, s); return { kit: k, len: h.len, span: h.w * 2 }; };
const CARRIERS: Record<string, Make> = {
  "bmp-2": ifv({ len: 6.74, w: 1.57, top: 1.68, wheels: 6, r: 0.31, nose: [2.6, 1.2, 0.5], from: 1.3, to: 5.6 }, (k) => smallTurret(k, 3.5, 1.68, 0.98, 0.48, { gun: 2.3, cal: 0.03, box: "konkurs" })),
  "bmp-3": ifv({ len: 7.14, w: 1.62, top: 1.72, wheels: 6, r: 0.31, nose: [1.9, 1.15, 0.6], from: 1.4, to: 5.9 }, (k) => { smallTurret(k, 3.4, 1.72, 1.1, 0.6, { gun: 2.5, cal: 0.058 }); gun(k, 0.2, 2.7, 2.03, 2.0, 0.025, {}); }),
  bradley: ifv({ len: 6.55, w: 1.64, top: 2.05, wheels: 6, r: 0.3, nose: [1.5, 1.15, 0.5], skirt: 0.7, plates: 6, from: 1.3, to: 5.4 }, (k) => smallTurret(k, 3.5, 2.05, 0.95, 0.72, { gun: 1.7, cal: 0.03, box: "tow", square: true })),
  cv90: ifv({ len: 6.55, w: 1.55, top: 1.85, wheels: 7, r: 0.29, nose: [2.2, 1.15, 0.55], skirt: 0.75, plates: 6, from: 1.15, to: 5.5 }, (k) => smallTurret(k, 3.7, 1.85, 1.0, 0.72, { gun: 2.8, cal: 0.045, square: true })),
  puma: ifv({ len: 7.4, w: 1.85, top: 2.1, wheels: 5, r: 0.36, nose: [2.4, 1.25, 0.6], skirt: 0.62, plates: 5, from: 1.5, to: 5.9 }, (k) => smallTurret(k, 3.9, 2.1, 0.88, 0.78, { gun: 2.3, cal: 0.035, box: "spike", square: true })),
  cvrt: ifv({ len: 4.9, w: 1.1, top: 1.4, wheels: 5, r: 0.28, tw: 0.36, nose: [1.6, 0.95, 0.5], from: 1.05, to: 3.9, step: [2.4, 0.42] }, (k) => { k.bar("paint", [0.35, 3.0, 1.82], [0.35, 3.0, 1.98], 0.34); k.box("paint", [0.5, 1.4, 0.34], [-0.4, 3.1, 1.95], { edge: 0.04 }).box("plain", [0.18, 1.0, 0.16], [0.35, 2.7, 2.1], { color: 0x2b2d2e }).bar("plain", [0.35, 2.2, 2.2], [0.35, 1.5, 2.22], 0.02, { color: 0x232526 }); }),
  m113: ifv({ len: 4.86, w: 1.34, top: 1.85, wheels: 5, r: 0.3, tw: 0.38, nose: [0.95, 1.05, 0.5], from: 1.05, to: 3.9 }, (k) => { k.bar("paint", [0, 2.3, 1.85], [0, 2.3, 2.02], 0.4).box("plain", [0.12, 0.9, 0.14], [0, 1.95, 2.24], { color: 0x2b2d2e }).bar("plain", [0, 1.5, 2.31], [0, 0.65, 2.33], 0.022, { color: 0x232526 }).box("paint", [0.8, 0.04, 0.42], [0, 1.72, 1.98], { edge: 0.01 }); }),
  namer: ifv({ ...WEST, len: 7.5, w: 1.86, top: 1.75, wheels: 6, r: 0.4, tw: 0.63, from: 1.45, to: 6.2, nose: [2.7, 1.12, 0.9], skirt: 0.62, plates: 9, step: [2.9, 0.5] }, (k) => { k.box("paint", [0.5, 0.6, 0.4], [0.5, 3.9, 2.25], { edge: 0.05 }).box("plain", [0.13, 0.9, 0.15], [0.5, 3.5, 2.6], { color: 0x2b2d2e }).bar("plain", [0.5, 3.0, 2.67], [0.5, 2.1, 2.69], 0.022, { color: 0x232526 }).bar("paint", [-0.6, 4.4, 2.25], [-0.6, 4.4, 2.36], 0.34); }),
};
/** An armoured carrier on eight wheels. */
const wheels8 = (o: { len: number; w: number; top: number; r: number; at: readonly number[]; nose: Side; boat?: boolean }, load: (k: Kit) => void): Make => () => {
  const k = new Kit(o.len), b = 0.52;
  side(k, "paint", [...o.nose, [o.len - 0.15, o.top], [o.len, o.top - 0.35], [o.len - 0.1, 1.0], [o.len - 0.45, b], [0.9, b]], -(o.w - 0.46), o.w - 0.46, { edge: 0.03 });
  // Slanted upper sides over the wheels.
  const up: [number, number][] = [[o.nose[1]?.[0] ?? 0.3, 1.12], [o.len - 0.05, 1.12]];
  k.slab("paint", [[-o.w, up[0]![0]], [o.w, up[0]![0]], [o.w, up[1]![0]], [-o.w, up[1]![0]]], 1.1, 1.32).slab("paint", [[-o.w, up[0]![0] + 0.1], [o.w, up[0]![0] + 0.1], [o.w, up[1]![0]], [-o.w, up[1]![0]]], 1.32, o.top - 0.02, { top: [[-(o.w - 0.36), (o.nose[o.nose.length - 1]?.[0] ?? 1.6)], [o.w - 0.36, (o.nose[o.nose.length - 1]?.[0] ?? 1.6)], [o.w - 0.36, o.len - 0.2], [-(o.w - 0.36), o.len - 0.2]] });
  for (const y of o.at) { k.wheel(o.w - 0.2, y, 0, o.r, 0.4, { both: true, rim: 0x5d6359 }); mudguard(k, o.w, y, o.r); }
  for (const s of [1, -1]) k.ball("plain", [s * (o.w - 0.35), (o.nose[1]?.[0] ?? 0.3) + 0.02, 1.3], [0.07, 0.05, 0.055], { color: 0x6b7174 });
  for (let i = 0; i < 3; i++) k.box("metal", [0.02, 0.22, 0.12], [o.w - 0.2, o.len * 0.45 + i * 0.9, o.top - 0.42], { both: true, color: GLASS });
  load(k); return { kit: k, len: o.len, span: o.w * 2 };
};
const WHEELED: Record<string, Make> = {
  "btr-80": wheels8({ len: 7.65, w: 1.45, top: 1.95, r: 0.56, at: [1.15, 2.5, 4.35, 5.7], nose: [[0.7, 0.6], [0.0, 1.15], [1.9, 1.95]] }, (k) => { smallTurret(k, 3.0, 1.95, 0.62, 0.45, { gun: 2.1, cal: 0.03 }); k.quad("metal", [-0.95, 1.18, 1.68], [-0.15, 1.18, 1.68], [-0.15, 1.62, 1.86], [-0.95, 1.62, 1.86], { color: GLASS }).quad("metal", [0.15, 1.18, 1.68], [0.95, 1.18, 1.68], [0.95, 1.62, 1.86], [0.15, 1.62, 1.86], { color: GLASS }); }),
  stryker: wheels8({ len: 6.95, w: 1.36, top: 2.1, r: 0.55, at: [1.15, 2.35, 3.9, 5.1], nose: [[0.45, 0.7], [0.0, 1.35], [1.7, 2.1]] }, (k) => { k.box("paint", [0.42, 0.5, 0.42], [0.2, 2.8, 2.1], { edge: 0.05 }).box("plain", [0.13, 0.9, 0.15], [0.2, 2.45, 2.5], { color: 0x2b2d2e }).bar("plain", [0.2, 2.0, 2.57], [0.2, 1.15, 2.59], 0.022, { color: 0x232526 }).bar("paint", [-0.5, 3.6, 2.1], [-0.5, 3.6, 2.22], 0.32); for (const z of [0.9, 1.2, 1.5, 1.8]) k.bar("plain", [1.62, 0.4, z], [1.62, 6.6, z], 0.018, { both: true, color: 0x55584a }).bar("plain", [-1.62, -0.1, z], [1.62, -0.1, z], 0.018, { color: 0x55584a }); for (let y = 0.4; y < 6.7; y += 0.62) k.bar("plain", [1.62, y, 0.88], [1.62, y, 1.82], 0.016, { both: true, color: 0x55584a }); }),
  boxer: wheels8({ len: 7.88, w: 1.5, top: 2.3, r: 0.63, at: [1.35, 2.75, 4.75, 6.15], nose: [[0.6, 0.75], [0.05, 1.4], [1.6, 2.3]] }, (k) => smallTurret(k, 4.5, 2.3, 0.82, 0.72, { gun: 2.2, cal: 0.033, box: "spike", square: true })),
  rosomak: wheels8({ len: 7.7, w: 1.42, top: 2.1, r: 0.6, at: [1.3, 2.65, 4.6, 5.95], nose: [[0.6, 0.7], [0.0, 1.3], [1.9, 2.1]] }, (k) => smallTurret(k, 3.9, 2.1, 0.9, 0.62, { gun: 2.3, cal: 0.033, square: true })),
};

// -------------------------------------------------------------------- guns
const howitzer = (h: Hull, o: { y: number; w: number; l: number; h: number; barrel: number; r?: number; lean?: number; front?: number; brake?: boolean }): Make => (s) => {
  const k = new Kit(h.len), z = h.top + 0.04; hull(k, h); const up = s.raised ? 42 : 4;
  k.block("paint", o.w, o.y, o.y + o.l, z, z + o.h, { in: [o.lean ?? 0.16, o.front ?? 0.55, 0.1], cut: 0.12 }).bar("paint", [0, o.y + o.l * 0.5, z - 0.06], [0, o.y + o.l * 0.5, z + 0.03], o.w * 0.95);
  k.box("paint", [0.72, 0.9, 0.72], [0, o.y + 0.42, z + 0.12], { edge: 0.12, up: up * 0.4 }); gun(k, 0, o.y + 0.7, z + 0.5, o.barrel, o.r ?? 0.1, { up, bore: 0.5, brake: o.brake !== false });
  k.box("paint", [0.4, 0.5, 0.3], [-o.w * 0.45, o.y + 0.9, z + o.h - 0.03], { edge: 0.04 }).bar("paint", [o.w * 0.4, o.y + o.l * 0.45, z + o.h - 0.02], [o.w * 0.4, o.y + o.l * 0.45, z + o.h + 0.12], 0.34).box("plain", [0.12, 0.7, 0.14], [o.w * 0.4, o.y + o.l * 0.35, z + o.h + 0.2], { color: 0x2b2d2e }).bar("plain", [o.w * 0.4, o.y + o.l * 0.2, z + o.h + 0.27], [o.w * 0.4, o.y + o.l * 0.2 - 0.9, z + o.h + 0.3], 0.02, { color: 0x232526 });
  for (let i = 0; i < 3; i++) k.box("plain", [0.02, 0.7, 0.5], [o.w - (o.lean ?? 0.16) * 0.4 + 0.02, o.y + o.l * 0.35 + i * 0.95, z + 0.3], { both: true, color: 0x000000, edge: 0.01 }).box("paint", [0.06, 0.66, 0.46], [o.w - (o.lean ?? 0.16) * 0.4 + 0.03, o.y + o.l * 0.35 + i * 0.95, z + 0.32], { both: true, edge: 0.02 });
  return { kit: k, len: h.len, span: h.w * 2 };
};
const H: Hull = { len: 7.0, w: 1.68, top: 1.65, wheels: 6, r: 0.32, tw: 0.48, nose: [1.5, 1.1, 0.6], drive: "front", from: 1.35, to: 5.7 };
/** A howitzer on the back of a truck, with a spade that it digs in to fire. */
const truckGun = (t: Parameters<typeof truck>[1], barrel: number): Make => (s) => {
  const k = new Kit(t.len), b = truck(k, t), d = (t.r ?? 0.58) * 2 + 0.3, up = s.raised ? 45 : 5, y = t.len - 1.3;
  k.box("paint", [2.2, 1.5, 0.8], [0, b + 0.9, d], { edge: 0.06 }).block("paint", 0.62, y - 1.2, y + 0.9, d, d + 0.6, { in: [0.1, 0.2, 0.1], cut: 0.08 }).box("paint", [0.16, 1.1, 0.9], [0.42, y, d + 0.4], { both: true, edge: 0.05 }).box("paint", [0.62, 1.5, 0.5], [0, y + 0.3, d + 0.82], { edge: 0.08, up: 0 });
  gun(k, 0, y + 0.3, d + 1.08, barrel, 0.1, { up, bore: 0.3, brake: true }); k.bar("metal", [0.26, y + 0.2, d + 1.2], [0.26, y - Math.cos((up * Math.PI) / 180) * 1.9, d + 1.2 + Math.sin((up * Math.PI) / 180) * 1.9], 0.06, { both: true, color: 0x9ba0a2 });
  k.box("paint", [2.1, 0.12, 0.8], [0, t.len + (s.raised ? 0.75 : 0.25), s.raised ? 0.02 : 0.9], { edge: 0.03, up: s.raised ? 20 : -15 }).bar("paint", [0.7, t.len - 0.2, 0.95], [0.7, t.len + (s.raised ? 0.7 : 0.25), s.raised ? 0.5 : 1.3], 0.08, { both: true });
  return { kit: k, len: t.len, span: 2.6 };
};
const GUNS: Record<string, Make> = {
  k9: howitzer({ ...H, len: 7.44, w: 1.7, from: 1.4, to: 6.0 }, { y: 2.8, w: 1.5, l: 4.2, h: 1.0, barrel: 7.7 }), krab: howitzer({ ...H, len: 7.6, w: 1.8, wheels: 6, from: 1.4, to: 6.2 }, { y: 2.8, w: 1.45, l: 4.3, h: 1.25, barrel: 7.7 }), "pzh-2000": howitzer({ ...H, len: 7.9, w: 1.79, wheels: 7, tw: 0.55, from: 1.3, to: 6.6, skirt: 0.85, plates: 6 }, { y: 2.9, w: 1.6, l: 4.7, h: 1.3, barrel: 7.9, front: 0.7 }), m109: howitzer({ ...H, len: 6.2, w: 1.57, wheels: 7, r: 0.3, tw: 0.38, from: 1.1, to: 5.2 }, { y: 2.3, w: 1.45, l: 3.7, h: 1.15, barrel: 5.4, front: 0.35 }), "msta-s": howitzer({ ...H, len: 7.15, w: 1.69, from: 1.4, to: 5.8, drive: "rear" }, { y: 2.3, w: 1.5, l: 4.0, h: 1.25, barrel: 6.4, front: 0.6, lean: 0.24 }), akatsiya: howitzer({ ...H, len: 7.0, w: 1.62, from: 1.4, to: 5.6 }, { y: 3.3, w: 1.35, l: 3.2, h: 1.1, barrel: 4.4, front: 0.5, lean: 0.24 }),
  caesar: truckGun({ len: 8.6, w: 1.25, cab: "tall", axles: [1.45, 5.0, 6.35] }, 8.0), "sh-15": truckGun({ len: 7.6, w: 1.32, cab: "crew", r: 0.62, axles: [1.45, 4.9, 6.25] }, 7.9), bohdana: truckGun({ len: 9.2, w: 1.25, cab: "tall", axles: [1.45, 3.0, 5.9, 7.25] }, 8.0),
  m777: (s) => { // towed gun: four legs, two wheels, a long barrel
    const L = 7.6, k = new Kit(L), up = s.raised ? 45 : 8, y = 3.6; for (const [x, yy, l] of [[1.5, 1.9, 0], [1.75, 7.3, 1]] as const) k.bar("paint", [0.35, y, 0.55], [x, yy, 0.16], 0.12, { both: true }).box("paint", [0.6, l ? 0.2 : 0.7, l ? 0.5 : 0.1], [x, yy, 0], { both: true, edge: 0.03 });
    k.box("paint", [0.9, 1.4, 0.4], [0, y, 0.4], { edge: 0.06 }).wheel(1.15, 4.3, 0, 0.48, 0.28, { both: true, rim: 0x5d6359 }).bar("paint", [0.3, y + 0.2, 0.7], [0.3, y + 0.4, 1.5], 0.12, { both: true }).box("paint", [0.56, 1.9, 0.34], [0, y + 0.3, 1.0], { edge: 0.05, up }); gun(k, 0, y + 0.9, 1.25, 6.2, 0.1, { up, brake: true }); const a = (up * Math.PI) / 180; k.bar("metal", [0.3, y + 0.6, 1.3], [0.3, y + 0.6 - Math.cos(a) * 2.6, 1.3 + Math.sin(a) * 2.6], 0.07, { both: true, color: 0x9ba0a2 });
    soldier(k, -1.1, 4.7, 0, "stand", { arms: "hold", turn: -60 }); soldier(k, 1.2, 5.6, 0, "kneel", { arms: "hold", turn: 40 }); return { kit: k, len: L, span: 4 }; },
};

// -------------------------------------------------------------------- soldiers
const CLOTH: Record<string, readonly [Col, Col, Col]> = { us: [0x8a8468, 0x7b7558, 0x857f62], il: [0x6e7350, 0x5b6144, 0x646a4a], ru: [0x5d6549, 0x4b533c, 0x565f45], pk: [0x8b8460, 0x6f6a4c, 0x7b7555], ua: [0x6a7050, 0x565c41, 0x626849] };
const group = (cloth: string, L: number, load: (k: Kit, s: State, c: { cloth: Col; vest: Col; helmet: Col }) => void): Make => (s) => { const [a, b, c] = CLOTH[cloth]!, k = new Kit(L); load(k, s, { cloth: a, vest: b, helmet: c }); return { kit: k, len: L, span: 3 }; };
const TEAMS: Record<string, Make> = {
  "javelin-team": group("us", 3.2, (k, _s, c) => { soldier(k, 0.1, 1.4, 0, "kneel", { ...c, arms: "aim" }); const t = new Kit(1.2); t.turned("plain", [[0, 0.1], [0.1, 0.075], [1.05, 0.07], [1.2, 0.1], [1.2, 0]], { color: 0x4d5140 }).turned("plain", [[-0.01, 0], [0.0, 0.09]], { color: 0x16181a }).box("plain", [0.26, 0.3, 0.24], [0.17, 0.42, -0.16], { color: 0x3a3e33 }).box("metal", [0.12, 0.02, 0.12], [0.17, 0.265, -0.08], { color: GLASS }); k.put(t.build(), at(-0.13, 1.3, 1.18, k.len, 8)); soldier(k, -0.95, 2.3, 0, "stand", { ...c, rifle: true, arms: "hold", turn: 12 }); soldier(k, 1.1, 2.4, 0, "kneel", { ...c, rifle: true, arms: "hold", turn: -10 }); k.bar("plain", [0.8, 1.4, 0.1], [0.8, 2.6, 0.1], 0.09, { color: 0x4d5140 }); }),
  "spike-team": group("il", 3.2, (k, _s, c) => { tripod(k, 0, 0.9, 0.62); const t = new Kit(1.2); t.turned("plain", [[0, 0.11], [0.1, 0.085], [1.1, 0.085], [1.2, 0.11], [1.2, 0]], { color: 0x5b6048 }).turned("plain", [[0, 0], [0.01, 0.1]], { color: 0x15171a }).box("plain", [0.2, 0.3, 0.26], [0.2, 0.7, -0.18], { color: 0x3a3e33 }); k.put(t.build(), at(0, 0.95, 0.72, k.len, 4)); soldier(k, 0.28, 1.95, 0, "sit", { ...c, arms: "aim" }); soldier(k, -0.9, 2.1, 0, "kneel", { ...c, rifle: true, arms: "hold" }); k.bar("plain", [-0.5, 1.2, 0.1], [-0.5, 2.4, 0.1], 0.1, { color: 0x5b6048 }); }),
  "kornet-team": group("ru", 3.4, (k, _s, c) => { tripod(k, 0, 0.95, 0.6); const t = new Kit(1.21); t.turned("plain", [[0, 0.09], [0.06, 0.076], [1.15, 0.076], [1.21, 0.09], [1.21, 0]], { color: 0x4f573f }).turned("plain", [[0, 0], [0.004, 0.08]], { color: 0x2b2e28 }).box("plain", [0.24, 0.42, 0.24], [0, 0.6, -0.36], { color: 0x3c4233 }).box("metal", [0.1, 0.02, 0.1], [0.05, 0.385, -0.28], { color: GLASS }); k.put(t.build(), at(0, 1.0, 0.86, k.len, 3)); soldier(k, 0.05, 2.1, 0, "sit", { ...c, arms: "aim" }); soldier(k, -1.0, 2.2, 0, "kneel", { ...c, rifle: true, arms: "hold" }); soldier(k, 1.1, 2.5, 0, "stand", { ...c, rifle: true, arms: "hold", turn: -14 }); }),
  "hj-8-team": group("pk", 3.4, (k, _s, c) => { tripod(k, 0, 0.95, 0.66); const t = new Kit(1.57); t.turned("plain", [[0, 0.07], [0.05, 0.062], [1.5, 0.062], [1.57, 0.075], [1.57, 0]], { color: 0x5c6246 }).turned("plain", [[0, 0], [0.004, 0.064]], { color: 0x2b2e28 }).box("plain", [0.2, 0.36, 0.3], [0.2, 0.75, -0.24], { color: 0x3c4233 }).box("metal", [0.12, 0.02, 0.1], [0.2, 0.565, -0.06], { color: GLASS }); k.put(t.build(), at(0, 1.05, 0.88, k.len, 3)); soldier(k, 0.25, 2.1, 0, "sit", { ...c, arms: "aim" }); soldier(k, -0.95, 2.2, 0, "kneel", { ...c, rifle: true, arms: "hold" }); }),
  "fpv-team": group("ua", 3.6, (k, s, c) => {
    const quad = () => { const d = new Kit(0.36); d.box("plain", [0.07, 0.2, 0.05], [0, 0.18, 0], { color: 0x25282a }); for (const a of [45, 135, 225, 315]) { const x = Math.cos((a * Math.PI) / 180) * 0.17, y = 0.18 + Math.sin((a * Math.PI) / 180) * 0.17; d.bar("plain", [0, 0.18, 0.02], [x, y, 0.02], 0.011, { color: 0x1a1c1d }).bar("metal", [x, y, 0.02], [x, y, 0.06], 0.017, { color: 0x8a4a35 }); if (s.flying) d.disc("blur", [x, y, 0.068], 0.09, { flat: true, color: 0x15171a }); else d.box("plain", [0.18, 0.018, 0.004], [x, y, 0.062], { color: 0x15171a, edge: 0, turn: a }); } d.box("plain", [0.055, 0.13, 0.05], [0, 0.19, 0.05], { color: 0xc9a83c }).turned("plain", [[-0.02, 0.0], [0.04, 0.03], [0.24, 0.032], [0.3, 0.02], [0.3, 0]], { z: -0.05, color: 0x5c6246 }).ball("metal", [0, 0.07, 0.03], 0.02, { color: GLASS }); return d.build(); };
    if (s.flying) { k.put(quad(), at(0, k.len / 2, 0, k.len)); return; }
    for (const [x, y] of [[-0.5, 0.5], [0.15, 0.35]] as const) k.box("plain", [0.44, 0.44, 0.1], [x, y, 0], { color: 0x5b5a48 }).put(quad(), at(x, y, 0.2, k.len));
    k.box("paint", [0.75, 0.5, 0.42], [1.15, 1.5, 0], { edge: 0.04 }).box("plain", [0.44, 0.03, 0.3], [1.15, 1.45, 0.5], { color: 0x1a2024, up: 14 }); soldier(k, 0.1, 1.9, 0, "sit", { ...c, arms: "hold" }); k.box("plain", [0.7, 0.4, 0.4], [0.1, 2.0, 0], { color: 0x6b5a3f }); k.box("plain", [0.17, 0.12, 0.1], [0.1, 1.74, 1.16], { color: 0x17191a, edge: 0.03 }); soldier(k, -1.0, 2.2, 0, "stand", { ...c, rifle: true, arms: "hold", turn: 10 }); k.bar("plain", [1.3, 2.6, 0], [1.3, 2.6, 2.6], 0.02, { color: 0x3a3c3d }).bar("plain", [1.12, 2.6, 2.5], [1.48, 2.6, 2.5], 0.015, { color: 0x3a3c3d }); }),
};
function tripod(k: Kit, x: number, y: number, z: number): void { for (const a of [90, 210, 330]) k.bar("plain", [x, y, z], [x + Math.cos((a * Math.PI) / 180) * 0.5, y - Math.sin((a * Math.PI) / 180) * 0.5, 0.02], 0.02, { color: 0x2f332c }); k.bar("plain", [x, y, z - 0.06], [x, y, z + 0.08], 0.05, { color: 0x2f332c }); }

export const ARMOUR: Readonly<Record<string, Make>> = { ...TANKS, ...CARRIERS, ...WHEELED, ...GUNS, ...TEAMS };
