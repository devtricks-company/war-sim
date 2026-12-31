import { BLACK, Kit, STEEL, WHITE, smooth, type Cut, type Rib, type Spot3 } from "./kit";

/**
 * How an aircraft is put together from its measures. The shapes themselves are in airframes.ts (fighters and
 * bombers), bigplanes.ts (airliners, transports, patrol aircraft) and drones.ts, in metres from the nose back.
 */
export interface State { flying: boolean; /** Launchers: missiles up, ready to fire. */ raised?: boolean; /** The missile on the rail has left. */ empty?: boolean }
export interface Airframe {
  len: number; span: number;
  body: readonly Cut[];
  /** Wings and tails, right side; the left side is their mirror image. */
  wings?: readonly (readonly Rib[])[];
  tails?: readonly (readonly Rib[])[];
  /** Fins: on the middle line, or a pair when they stand to the side. */
  fins?: readonly (readonly Rib[])[];
  /** Bubble over the crew: from, to, half width, height of its edge, height of the glass, seats. */
  cockpit?: readonly [y0: number, y1: number, w: number, z: number, h: number, seats: number];
  /** Where the nose cone of the radar ends, and its shade. */
  nose?: readonly [to: number, shade: number];
  scoops?: readonly { cuts: readonly Cut[]; rake?: number; lip?: number }[];
  /** Jet exhausts: side, start, height, radius at both ends, length. */
  nozzles?: readonly (readonly [number, number, number, number, number, number])[];
  /** Wheels: nose leg, main legs (back and to the side), ground below the middle of the body, wheel sizes, wheels on a main leg. */
  gear?: readonly [nose: number, main: number, side: number, ground: number, rNose: number, rMain: number, wheels: 1 | 2 | 4 | 6];
  /** Where weapons hang: side, middle of the weapon, underside of the wing or body. */
  pylons?: readonly Spot3[];
  /** Flaps and ailerons: share of the wing where their gap is. */
  hinge?: number;
  sides?: number;
  /** Height of the middle of the body on the ground, when `more` draws the wheels itself. */
  stands?: number;
  more?(k: Kit, s: State): void;
}
export interface Made { kit: Kit; frame: Airframe; /** Height of the middle of the body above the ground when it stands on its wheels. */ stands: number }

export function makeAircraft(f: Airframe, s: State): Made {
  const k = new Kit(f.len);
  k.hull("paint", f.body, { sides: f.sides ?? 40, steps: 6 });
  if (f.nose) k.patch("paint", f.body, 0.02, f.nose[0], 0, 360, { color: f.nose[1], rows: 10, cols: 36, lift: 0.006 });
  const hinge = f.hinge ?? 0.77;
  for (const w of f.wings ?? []) k.blade("paint", w, { both: true, ...(w.length && Math.abs(w[w.length - 1]![0]) > 0.3 * f.span ? { hinge: [[0.1, 0.5, hinge], [0.54, 0.93, hinge]] as const } : {}) });
  for (const t of f.tails ?? []) k.blade("paint", t, { both: true });
  for (const v of f.fins ?? []) k.blade("paint", v, { both: v[0]![0] !== 0, hinge: v[v.length - 1]![1] - v[0]![1] > 0.09 * f.len ? [[0.12, 0.88, 0.72]] : [] });
  for (const c of f.scoops ?? []) k.scoop(c.cuts, { both: (c.cuts[0]![6] ?? 0) !== 0, rake: c.rake ?? 0.2, lip: c.lip ?? 0.03 });
  for (const [x, y, z, a, b, l] of f.nozzles ?? []) k.nozzle(x, y, z, a, b, l, { hot: s.flying });
  if (f.cockpit) cockpit(k, f.cockpit);
  let stands = f.stands ?? 0;
  if (f.gear) {
    stands = -f.gear[3];
    if (!s.flying) wheels(k, f);
  }
  f.more?.(k, s);
  lamps(k, f);
  return { kit: k, frame: f, stands };
}

/** Red light on the left wing tip, green on the right, white at the tail. The pilot's left is +x on the screen. */
function lamps(k: Kit, f: Airframe) {
  const tip = f.wings?.[0]?.at(-1);
  if (!tip || f.span < 8) return;
  const r = 0.03 + f.span * 0.0012;
  k.ball("light", [tip[0], tip[2] + 0.1, tip[1]], r, { color: 0xff3a2e }).ball("light", [-tip[0], tip[2] + 0.1, tip[1]], r, { color: 0x35e07a });
}

/** The glass bubble, its frame, and the crew in their seats. */
export function cockpit(k: Kit, [y0, y1, w, z, h, seats]: NonNullable<Airframe["cockpit"]>, o: { peak?: number; frames?: readonly number[] } = {}) {
  const L = y1 - y0, peak = o.peak ?? 0.42, up = (u: number) => { const v = u < peak ? u / peak : 1 - (u - peak) / (1 - peak); return u < peak ? Math.sin((v * Math.PI) / 2) ** 0.85 : (v * v * (3 - 2 * v)) ** 0.8; };
  const at = (u: number, grow = 1): Cut => { const p = up(u); return [y0 + L * u, Math.max(0.01, w * Math.min(1, 0.12 + p * 1.05) * grow), Math.max(0.01, h * p * grow), 0.02, 2.3, z]; };
  const us = Array.from({ length: 15 }, (_, i) => i / 14);
  // The tub: dark, with the instrument panel in front.
  k.hull("plain", us.map((u) => { const c = at(u, 0.93); return [c[0], c[1], Math.max(0.01, Math.min(h * 0.34, c[2])), 0.02, 3, z]; }), { color: 0x15181b, steps: 2 });
  for (let i = 0; i < seats; i++) {
    const u = seats === 1 ? 0.5 : i ? 0.6 : 0.33, y = y0 + L * u, top = z + h * up(Math.min(1, u + 0.09)) * 0.93, s = Math.min(1, h / 0.62);
    k.box("plain", [0.44 * s, 0.13, 0.66 * s], [0, y + 0.3 * s, top - 0.74 * s], { color: 0x2b2f2c, up: 12, edge: 0.04 });
    k.ball("plain", [0, y + 0.12 * s, top - 0.14 * s], [0.135 * s, 0.16 * s, 0.15 * s], { color: 0xc9cbc6 }).ball("plain", [0, y + 0.015 * s, top - 0.15 * s], [0.115 * s, 0.09 * s, 0.09 * s], { color: 0x101214 });
    k.ball("plain", [0, y + 0.16 * s, top - 0.5 * s], [0.25 * s, 0.16 * s, 0.24 * s], { color: 0x4c5440 });
    k.box("plain", [0.5 * s, 0.16, 0.16], [0, y - 0.42 * s, z + h * 0.26], { color: 0x202427, edge: 0.05 });
  }
  k.hull("glass", us.map((u) => at(u)), { steps: 3, sides: 40, color: 0xffffff });
  for (const u of o.frames ?? [0.2, ...(seats > 1 ? [0.55] : [0.8])]) {
    const c = at(u, 1.012), pts = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [Math.cos(a) * c[1], c[0], z + Math.sin(a) ** 0.87 * c[2]] as Spot3; });
    pts.slice(1).forEach((p, i) => k.bar("paint", pts[i]!, p, 0.022 * Math.min(1.3, 0.6 + h), { color: 0x9a9c9e }));
  }
}

/** Legs, wheels and the open doors. */
function wheels(k: Kit, f: Airframe) {
  const [ny, my, mx, g, rn, rm, n] = f.gear!, rows = smooth(f.body, 6), belly = (y: number) => { let b = rows[0]!; for (const r of rows) if (Math.abs(r[0] - y) < Math.abs(b[0] - y)) b = r; return b[5] - b[3]; };
  const leg = (x: number, y: number, top: number, r: number, count: number, thick: number) => {
    const both = x !== 0, axle = g + r;
    k.bar("plain", [x * 0.82, y - 0.1, top], [x, y, axle + r * 0.9], thick, { color: WHITE, both }).bar("metal", [x, y, axle + r * 1.1], [x, y, axle], thick * 0.7, { color: 0xc9cdd0, both });
    k.bar("plain", [x * 0.85, y - r * 2.4, top], [x, y - 0.05, axle + r * 1.1], thick * 0.45, { color: 0xc4c7c6, both });
    const w = r * 0.55;
    if (count === 1) k.wheel(x + (x ? w * 0.75 : 0), y, g, r, w, { both });
    else {
      const rowsOf = count >= 4 ? count / 2 : 1;
      for (let i = 0; i < rowsOf; i++) for (const s of [-1, 1]) { const yy = y + (i - (rowsOf - 1) / 2) * r * 2.3; k.wheel(x + s * w * 0.95, yy, g, r, w, { both }); }
      k.bar("plain", [x - w, y, axle], [x + w, y, axle], thick * 0.6, { color: STEEL, both });
      if (rowsOf > 1) k.bar("plain", [x, y - (rowsOf - 1) * r * 1.15, axle], [x, y + (rowsOf - 1) * r * 1.15, axle], thick * 0.8, { color: STEEL, both });
    }
  };
  const t = Math.max(0.05, rm * 0.17), nt = belly(ny) + 0.15, wide = rows.reduce((b, r) => (Math.abs(r[0] - my) < Math.abs(b[0] - my) ? r : b), rows[0]!)[1];
  // Legs that stand outside the body come out of the wing or an engine.
  const w0 = f.wings?.[0]?.[0], w1 = f.wings?.[0]?.at(-1), mt = mx > wide * 1.25 && w0 && w1 ? w0[1] + ((w1[1] - w0[1]) * (mx - w0[0])) / (w1[0] - w0[0]) - 0.05 : belly(my) + (mx > 0.5 ? 0.3 : 0.15);
  leg(0, ny, nt, rn, f.len > 14 && n > 1 ? 2 : 1, t * 0.8);
  leg(mx, my, mt, rm, n, t);
  // Doors, and the light on the nose leg.
  const dw = Math.min(0.5, rm * 0.9);
  k.box("paint", [0.03, rn * 3.4, dw * 0.8], [rn * 1.0, ny - rn * 1.4, belly(ny) - dw * 0.72], { both: true, color: 0xe9e9e9, edge: 0.01, roll: -8 });
  k.box("paint", [0.035, rm * 3.2, dw * 1.3], [mx + rm * 0.95, my - rm * 0.2, mt - 0.3 - dw * 1.2], { both: true, color: 0xe9e9e9, edge: 0.012, roll: 6 });
  k.ball("light", [0, ny - 0.09, g + rn * 3.1], 0.06, { color: 0xfff6dd });
}

/** A jet engine in its pod under a wing or beside the body: lip, fan, body, core. `hang`: where its pylon ends on the wing. */
export function engine(k: Kit, x: number, y: number, z: number, len: number, r: number, o: { hang?: Spot3; hot?: boolean; side?: boolean; long?: boolean } = {}) {
  const b = { x, z, both: true };
  k.turned("paint", [[y + 0.02 * len, r * 0.86], [y, r * 0.93], [y + 0.04 * len, r * 0.99], [y + 0.25 * len, r * 1.05], [y + 0.55 * len, r], [y + (o.long ? 0.92 : 0.74) * len, r * (o.long ? 0.66 : 0.84)]], { ...b, sides: 40, soft: true });
  k.turned("metal", [[y + 0.05 * len, r * 0.84], [y + 0.004 * len, r * 0.885], [y - 0.006 * len, r * 0.93], [y + 0.035 * len, r * 0.995]], { ...b, color: 0xc5c9cc, sides: 40, soft: true });
  k.turned("plain", [[y + 0.04 * len, r * 0.85], [y + 0.24 * len, r * 0.8], [y + 0.25 * len, 0]], { ...b, color: 0x121416, sides: 32 });
  k.turned("metal", [[y + 0.1 * len, 0], [y + 0.15 * len, r * 0.14], [y + 0.22 * len, r * 0.24]], { ...b, color: 0x53585c, sides: 20, soft: true });
  const n = 22;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), t = ((i + 0.55) / n) * Math.PI * 2; k.bar("metal", [x + c * r * 0.2, y + 0.2 * len, z + s * r * 0.2], [x + Math.cos(t) * r * 0.8, y + 0.225 * len, z + Math.sin(t) * r * 0.8], r * 0.035, { color: 0x43484c, both: true, sides: 4 }); }
  if (!o.long) {
    k.turned("plain", [[y + 0.735 * len, r * 0.82], [y + 0.7 * len, r * 0.6]], { ...b, color: BLACK, sides: 32 });
    k.turned("metal", [[y + 0.6 * len, r * 0.66], [y + 0.86 * len, r * 0.55], [y + 0.95 * len, r * 0.42]], { ...b, color: 0x77736d, sides: 32 });
  }
  k.turned("metal", [[y + 0.84 * len, r * 0.3], [y + len * 1.04, 0.01]], { ...b, color: 0x5a5651, sides: 20, soft: true });
  k.turned("plain", [[y + 0.93 * len, r * (o.long ? 0.63 : 0.4)], [y + 0.88 * len, 0]], { ...b, color: 0x120f0d, sides: 24 });
  if (o.hang) {
    const [hx, hy, hz] = o.hang;
    if (o.side) k.blade("paint", [[hx, hz, y + 0.2 * len, y + 0.8 * len, r * 0.35], [x - r * 0.8, z, y + 0.2 * len, y + 0.8 * len, r * 0.35]], { both: true });
    else k.blade("paint", [[x, z + r * 0.8, y + 0.12 * len, y + 0.9 * len, r * 0.32], [hx, hz, hy, hy + len * 0.75, r * 0.32]], { both: true });
  }
}

/** A propeller with its spinner; when it turns, a thin disc instead of standing blades. `push`: behind the engine. */
export function propeller(k: Kit, x: number, y: number, z: number, r: number, blades: number, s: State, o: { push?: boolean; color?: number; spin?: number; both?: boolean } = {}) {
  const both = o.both ?? x !== 0, d = o.push ? 1 : -1, n = r * (o.spin ?? 0.17);
  k.turned("plain", o.push ? [[y - n * 0.3, n], [y + n * 0.8, n * 0.8], [y + n * 1.9, 0]] : [[y - n * 1.9, 0], [y - n * 0.8, n * 0.8], [y + n * 0.3, n]], { x, z, color: 0x3d4246, both, soft: true });
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + 0.35, c = Math.cos(a), q = Math.sin(a), w = r * (blades > 5 ? 0.13 : 0.1), rib = (f: number, wide: number, twist: number): Spot3[] => {
      const t = twist, px = -q * Math.cos(t) * wide, pz = c * Math.cos(t) * wide, py = Math.sin(t) * wide;
      return [[x + c * f * r - px, y + d * n * 0.5 - py, z + q * f * r - pz], [x + c * f * r + px, y + d * n * 0.5 + py, z + q * f * r + pz]];
    };
    const ribs = [rib(0.12, w * 0.45, 1.1), rib(0.35, w * 0.95, 0.85), rib(0.7, w, 0.5), rib(0.97, w * 0.7, 0.3)];
    for (let j = 0; j + 1 < ribs.length; j++) {
      const [a0, a1] = ribs[j]!, [b0, b1] = ribs[j + 1]!;
      k.quad(s.flying ? "blur" : "plain", a0!, a1!, b1!, b0!, { color: j === 2 && !s.flying ? 0x53585b : o.color ?? 0x24272a, both });
    }
  }
  if (s.flying) k.disc("blur", [x, y + d * n * 0.5, z], r, { both, color: 0x2a2d30 });
}

/** Rows of cabin windows along a body. */
export function portholes(k: Kit, body: readonly Cut[], y0: number, y1: number, step: number, angle: number, size = 0.24) {
  for (let y = y0; y < y1; y += step) k.patch("glass", body, y, y + size, angle - 5, angle + 5, { both: true, rows: 1, cols: 2, color: 0x20262b, lift: 0.01 });
}
/** The windows of a flight deck: a band of dark panes around the nose, with posts between them. */
export function windscreen(k: Kit, body: readonly Cut[], y0: number, y1: number, low: number, panes = 3, lean = 0.3) {
  const w = (90 - low) / panes;
  for (let i = 0; i < panes; i++) k.patch("glass", body, y0 + (i === panes - 1 ? 0 : (panes - 1 - i) * lean * 0.5), y1 + (panes - 1 - i) * lean, low + i * w + 1.2, i === panes - 1 ? 88.8 : low + (i + 1) * w - 1.2, { both: true, rows: 3, cols: 5, color: 0x1a2026, lift: 0.02 });
}
/** Small things on the skin: blade antennas along the middle line. */
export function antennas(k: Kit, spots: readonly (readonly [y: number, z: number, h: number])[], x = 0) {
  for (const [y, z, h] of spots) k.blade("paint", [[x, z, y, y + Math.abs(h) * 1.3, 0.05], [x, z + h, y + Math.abs(h) * 0.7, y + Math.abs(h) * 1.4, 0.03]], { both: x !== 0, color: 0xd8d8d8 });
}
/** Flat, square engine exhausts (F-22, stealthy drones). */
export function slot(k: Kit, x: number, y: number, z: number, w: number, h: number, len: number, hot: boolean) {
  const both = x !== 0;
  k.hull("metal", [[y, w, h, h, 9, z, x], [y + len, w * 0.94, h * 0.62, h * 0.62, 9, z, x]], { both, color: 0x625e59, steps: 1, open: true });
  k.hull("plain", [[y + len * 0.4, w * 0.9, h * 0.55, h * 0.55, 9, z, x], [y + len * 0.41, w * 0.9, h * 0.55, h * 0.55, 9, z, x]], { both, color: hot ? 0x2a1711 : BLACK, steps: 1 });
  if (hot) k.hull("light", [[y + len * 0.36, w * 0.6, h * 0.3, h * 0.3, 6, z, x], [y + len * 0.43, w * 0.6, h * 0.3, h * 0.3, 6, z, x]], { both, color: 0xb9532a, steps: 1 });
}
