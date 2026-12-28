import { antennas, propeller, type Airframe, type State } from "./aircraft";
import type { Cut, Kit, Rib } from "./kit";

/** Drones: the long-winged ones that watch and strike, and the small ones that fly into their target. */
interface Male {
  len: number; span: number; r: number;
  wing: readonly [front: number, chord: number, tip: number, tipChord: number, rise: number];
  /** v: tails leaning out; a: leaning in and joined on top; booms: two booms with a tail between them; t: like an airliner. */
  tail: "v" | "down" | "booms" | "boomsV" | "t";
  tailSize: number; prop?: number; blades?: number; pull?: boolean; sat?: boolean; gear: NonNullable<Airframe["gear"]>;
  engines?: readonly (readonly [x: number, y: number, r: number])[];
  high?: boolean; end?: number;
  more?(k: Kit, s: State): void;
}
/** The ball with cameras under the nose. */
const eyes = (k: Kit, y: number, z: number, r: number) => { k.bar("paint", [0, y, z + r * 1.3], [0, y, z + r * 0.4], r * 0.75, { color: 0xbfc3c5 }).ball("plain", [0, y, z], r, { color: 0x4d5256 }).ball("glass", [0, y - r * 0.55, z - r * 0.05], [r * 0.55, r * 0.55, r * 0.5], { color: 0x11161a }); };
function male(o: Male): Airframe {
  const { len: L, r } = o, E = o.end ?? L * 0.94, hump = o.sat ? 1.5 : 1.05;
  const body: Cut[] = [[0, 0.02, 0.02, 0.02, 2, 0.05 * r], [L * 0.03, r * 0.62, r * (o.sat ? 0.85 : 0.6), r * 0.55, 2.1], [L * 0.1, r * 0.98, r * hump, r * 0.92, 2.2], [L * 0.24, r, r * hump * 0.98, r, 2.3], [L * 0.45, r * 0.92, r * 1.0, r * 0.95, 2.3], [E * 0.8, r * 0.8, r * 0.86, r * 0.78, 2.1], [E, r * 0.5, r * 0.55, r * 0.5]];
  const [wf, wc, tf, tc, rise] = o.wing, wz = o.high ? r * 0.82 : -r * 0.15, half = o.span / 2, s = o.tailSize;
  const wing: Rib[] = [[r * 0.4, wz, wf, wf + wc, wc * 0.16], [half * 0.98, wz + rise, tf, tf + tc, tc * 0.13], [half, wz + rise, tf + tc * 0.4, tf + tc, 0.02]];
  const c = s * 0.5, back = o.tail === "booms" || o.tail === "boomsV" ? L : E;
  const boomX = o.span * 0.085;
  return {
    len: L, span: o.span, body, wings: [wing], hinge: 0.76, sides: 32,
    tails: o.tail === "v" ? [[[r * 0.3, r * 0.3, back - c * 1.35, back - c * 0.2, c * 0.12], [s * 0.78, s * 0.72, back - c * 0.75, back, 0.03]]]
      : o.tail === "down" ? [[[r * 0.3, -r * 0.2, back - c * 1.35, back - c * 0.2, c * 0.12], [s * 0.8, -s * 0.6, back - c * 0.75, back, 0.03]]]
      : o.tail === "booms" ? [[[0, wz + s * 0.62, back - c * 0.95, back - c * 0.1, c * 0.1], [boomX, wz + s * 0.62, back - c * 0.95, back - c * 0.1, c * 0.1]]]
      : o.tail === "boomsV" ? [[[0.01, wz + s * 0.82, back - c * 0.95, back - c * 0.1, c * 0.1], [boomX, wz, back - c * 0.95, back - c * 0.1, c * 0.1]]]
      : [[[r * 0.2, r * 0.4, back - c * 1.2, back - c * 0.2, c * 0.1], [s, r * 0.5, back - c * 0.8, back, 0.03]]],
    fins: o.tail === "booms" ? [[[boomX, wz - s * 0.15, back - c * 1.15, back - c * 0.1, c * 0.1], [boomX, wz + s * 0.75, back - c * 0.8, back, 0.03]]] : o.tail === "t" ? [[[0, r * 0.4, back - c * 1.7, back - c * 0.2, c * 0.12], [0, s * 0.85, back - c * 0.8, back, 0.03]]]
      : o.tail === "v" ? [[[0, -r * 0.4, back - c * 1.1, back - c * 0.25, c * 0.1], [0, -s * 0.42, back - c * 0.7, back - c * 0.15, 0.03]]] : [],
    gear: o.gear, pylons: [[half * 0.24, (wf + tf) / 2 + wc * 0.45, wz - wc * 0.09], [half * 0.38, (wf + tf) / 2 + wc * 0.45, wz - wc * 0.07]],
    more: (k, st) => {
      if (o.tail === "booms" || o.tail === "boomsV") k.hull("paint", [[wf + wc * 0.1, 0.02, 0.02, 0.02, 2, wz, boomX], [wf + wc * 0.5, r * 0.22, r * 0.22, r * 0.22, 2, wz, boomX], [back - 0.05, r * 0.15, r * 0.15, r * 0.15, 2, wz, boomX]], { both: true, sides: 16 });
      if (o.prop) propeller(k, 0, o.pull ? 0.12 : E, 0, o.prop, o.blades ?? 3, st, { push: !o.pull, spin: 0.16 });
      for (const [x, y, er] of o.engines ?? []) { const z = wz + (rise * x) / half; k.hull("paint", [[y, er * 0.7, er * 0.7, er * 0.7, 2, z, x], [y + er * 1.5, er, er, er, 2.2, z, x], [y + er * 5, er * 0.8, er * 0.8, er * 0.8, 2.2, z, x], [y + er * 7, 0.03, 0.03, 0.03, 2, z, x]], { both: true, sides: 20 }); propeller(k, x, y, z, er * 3.1, o.blades ?? 4, st); }
      eyes(k, L * 0.13, -r * 1.35, Math.min(0.3, r * 0.5));
      if (o.prop && !o.pull) k.box("plain", [r * 0.7, L * 0.012, r * 0.3], [0, E * 0.74, r * 0.85], { color: 0x101214 });
      antennas(k, [[L * 0.4, r * 0.92, r * 0.4], [L * 0.5, -r * 0.85, -r * 0.4]]);
      o.more?.(k, st);
    },
  };
}
/** A flying triangle with an engine behind (Shahed). */
function delta(o: { len: number; span: number; jet?: boolean; nose?: number }): Airframe {
  const { len: L, span } = o, h = span / 2, r = L * 0.055, b = L * 0.93;
  return {
    len: L, span, sides: 24, body: [[0, 0.01, 0.01, 0.01], [L * 0.06, r * 0.7, r * 0.7, r * 0.7], [L * 0.2, r, r, r], [L * 0.7, r, r * 1.05, r], [b, r * 0.8, r * 0.85, r * 0.8], [L * 0.97, r * 0.6, r * 0.6, r * 0.6]],
    wings: [[[0, 0, L * 0.2, b, L * 0.045], [h * 0.3, 0, L * 0.42, b, L * 0.05], [h * 0.97, 0, L * 0.8, b, L * 0.018]]], hinge: 0.88,
    fins: [[[h * 0.97, 0, L * 0.7, b * 1.01, 0.02], [h * 0.99, L * 0.085, L * 0.8, b * 1.01, 0.015]], [[h * 0.97, 0, L * 0.7, b * 1.01, 0.02], [h * 0.99, -L * 0.085, L * 0.8, b * 1.01, 0.015]]],
    more: (k, s) => {
      if (o.jet) { k.scoop([[L * 0.56, r * 0.6, r * 0.5, r * 0.5, 2.2, r * 1.3], [L * 0.72, r * 0.66, r * 0.6, r * 0.6, 2, r * 1.0], [L * 0.94, r * 0.5, r * 0.5, r * 0.5, 2, r * 0.3]], { lip: 0.01, rake: 0.2 }); k.nozzle(0, L * 0.95, 0, r * 0.62, r * 0.5, L * 0.05, { hot: s.flying, petals: 10 }); }
      else {
        k.bar("metal", [0, L * 0.94, 0], [0, L * 0.985, 0], r * 0.42, { color: 0x55595c });
        for (const [x, z] of [[1, 0.15], [-1, 0.15], [0.35, 1], [-0.35, 1]] as const) k.bar("metal", [x * r * 0.3, L * 0.965, z * r * 0.3], [x * r * 1.25, L * 0.965, z * r * 1.25], r * 0.26, { color: 0x7b8084 }).bar("plain", [x * r * 0.9, L * 0.965, z * r * 0.9], [x * r * 1.3, L * 0.965, z * r * 1.3], r * 0.34, { color: 0x2c3033 });
        propeller(k, 0, L * 0.988, 0, L * 0.095, 2, s, { push: true, spin: 0.2, color: 0x6b4a2c });
      }
      k.box("plain", [0.02, 0.02, 0.02], [0, L * 0.07, r * 0.7], { color: 0x202326, edge: 0 });
    },
  };
}
/** A small aircraft that flies into its target, with a propeller in front or behind. */
function kamikaze(o: { len: number; span: number; r: number; wingY: number; chord: number; tail: "t" | "v" | "booms"; push?: boolean; box?: number; sweep?: number; high?: boolean; jet?: boolean }): Airframe {
  const { len: L, r } = o, h = o.span / 2, z = o.high ? r : -r * 0.1, n = o.box ?? 2.4, sw = o.sweep ?? 0.02 * o.span, bx = o.span * 0.12, t = o.span * 0.16;
  return {
    len: L, span: o.span, sides: 24, hinge: 0.76,
    body: [[0, 0.01, 0.01, 0.01], [L * 0.05, r * 0.66, r * 0.66, r * 0.66, n], [L * 0.16, r, r, r, n], [L * 0.6, r, r, r, n], [L * (o.tail === "booms" ? 0.68 : 0.82), r * 0.7, r * 0.75, r * 0.6, n], [L * (o.tail === "booms" ? 0.72 : 0.97), r * 0.3, r * 0.34, r * 0.3, 2]],
    wings: [[[0, z, o.wingY, o.wingY + o.chord, o.chord * 0.14], [h, z + 0.03 * h, o.wingY + sw, o.wingY + sw + o.chord * 0.72, o.chord * 0.09]]],
    tails: o.tail === "v" ? [[[r * 0.1, r * 0.2, L * 0.84, L * 0.97, 0.03], [t, t * 0.8, L * 0.9, L, 0.015]]] : o.tail === "booms" ? [[[0, z + t * 0.55, L * 0.9, L * 0.99, 0.03], [bx, z + t * 0.55, L * 0.9, L * 0.99, 0.03]]] : [[[0, r * 0.2, L * 0.84, L * 0.97, 0.04], [t * 1.3, r * 0.2, L * 0.87, L * 0.97, 0.02]]],
    fins: o.tail === "t" ? [[[0, r * 0.2, L * 0.8, L * 0.97, 0.04], [0, t * 1.1, L * 0.89, L * 0.99, 0.02]]] : o.tail === "booms" ? [[[bx, z, L * 0.88, L * 0.99, 0.03], [bx, z + t * 0.7, L * 0.91, L, 0.02]]] : [],
    more: (k, s) => {
      if (o.tail === "booms") k.bar("paint", [bx, o.wingY + o.chord * 0.3, z], [bx, L * 0.97, z], r * 0.12, { both: true });
      const y = o.push ? L * (o.tail === "booms" ? 0.73 : 0.985) : 0;
      if (o.jet) { k.turned("paint", [[L * 0.62, r * 0.42], [L * 0.6, r * 0.5], [L * 0.7, r * 0.56], [L * 0.88, r * 0.4]], { z: r * 1.4, soft: true }); k.turned("plain", [[L * 0.61, r * 0.42], [L * 0.64, 0]], { z: r * 1.4, color: 0x101214 }); }
      else propeller(k, 0, y, 0, Math.min(0.9, o.span * 0.09), 2, s, { push: !!o.push, spin: 0.14, color: 0x5a4028 });
      if (!s.flying && !o.jet) for (const yy of [L * 0.22, o.wingY + o.chord * 0.7]) k.bar("plain", [0, yy, -r * 0.8], [o.span * 0.05, yy, -r - L * 0.06], 0.02, { both: true, color: 0x8b8f92 }).wheel(o.span * 0.05, yy, -r - L * 0.085, L * 0.025, 0.05, { both: true });
    },
  };
}
const mq9 = male({ len: 11, span: 20.1, r: 0.56, wing: [4.2, 1.75, 4.8, 0.75, 0.5], tail: "v", tailSize: 2.9, prop: 1.4, blades: 4, sat: true, gear: [2.6, 5.7, 1.2, -1.55, 0.2, 0.27, 1] });

export const DRONES: Readonly<Record<string, Airframe>> = {
  mq9,
  hermes900: male({ len: 8.3, span: 15, r: 0.42, wing: [3.4, 1.0, 3.7, 0.5, 0.2], tail: "v", tailSize: 1.9, prop: 0.85, blades: 3, high: true, gear: [1.7, 4.6, 0.8, -1.15, 0.15, 0.2, 1] }),
  wingloong: male({ len: 11, span: 20.5, r: 0.55, wing: [4.3, 1.6, 4.8, 0.7, 0.4], tail: "v", tailSize: 2.8, prop: 1.3, blades: 3, sat: true, gear: [2.6, 5.7, 1.2, -1.5, 0.2, 0.27, 1] }),
  shahed129: male({ len: 8, span: 16, r: 0.42, wing: [3.3, 1.1, 3.6, 0.55, 0.2], tail: "v", tailSize: 2.0, prop: 0.9, blades: 3, sat: true, gear: [1.8, 4.3, 0.85, -1.15, 0.15, 0.2, 1] }),
  orion: male({ len: 8, span: 16, r: 0.44, wing: [3.0, 1.1, 3.3, 0.55, 0.3], tail: "v", tailSize: 2.1, prop: 0.95, blades: 2, high: true, gear: [1.7, 4.2, 0.85, -1.2, 0.16, 0.22, 1] }),
  akinci: male({ len: 12.2, span: 20, r: 0.72, wing: [4.6, 2.4, 6.4, 0.8, 1.6], tail: "v", tailSize: 3.2, sat: true, end: 11.4, blades: 5, engines: [[2.9, 3.2, 0.42]], gear: [2.6, 6.5, 1.5, -1.9, 0.24, 0.32, 1] }),
  rq4: {
    len: 14.5, span: 39.9, nose: [2.3, 0xd2d5d7], hinge: 0.78,
    body: [[0, 0.05, 0.05, 0.05, 2, -0.1], [0.5, 0.52, 0.62, 0.46, 2.1], [1.7, 0.74, 1.05, 0.66, 2.1], [3.6, 0.78, 1.0, 0.76, 2.3], [7, 0.76, 0.7, 0.76, 2.4], [11, 0.6, 0.55, 0.6, 2.2, 0.05], [14.0, 0.32, 0.34, 0.3, 2, 0.15]],
    wings: [[[0.4, -0.25, 6.0, 8.2, 0.38], [19.95, 0.45, 7.3, 8.1, 0.12]]], tails: [[[0.2, 0.3, 12.4, 13.9, 0.16], [2.2, 2.2, 13.4, 14.4, 0.06]]],
    gear: [3.2, 7.6, 1.6, -1.75, 0.24, 0.34, 1], pylons: [],
    more: (k, s) => { k.scoop([[8.0, 0.52, 0.34, 0.28, 2.3, 1.05], [9.2, 0.66, 0.5, 0.5, 2.1, 1.0], [11.6, 0.64, 0.56, 0.5, 2, 0.95], [13.2, 0.44, 0.42, 0.42, 2, 0.9]], { rake: 0.3, lip: 0.04 }); k.nozzle(0, 13.1, 0.9, 0.42, 0.36, 0.6, { hot: s.flying }); eyes(k, 1.6, -0.75, 0.26); k.hull("paint", [[3.4, 0.1, 0.1, 0.05, 2.4, -0.72], [4.4, 0.46, 0.1, 0.3, 2.6, -0.72], [5.8, 0.46, 0.1, 0.3, 2.6, -0.72], [6.8, 0.1, 0.1, 0.05, 2.4, -0.72]], { color: 0xc9cdcf }); },
  },
  /** The WZ-7: its back wing meets its front wing and holds it. */
  wz7: {
    len: 14.3, span: 24, nose: [1.8, 0xd2d5d7], body: [[0, 0.04, 0.04, 0.04], [0.6, 0.5, 0.55, 0.42, 2.1], [1.8, 0.7, 0.86, 0.62, 2.1], [4, 0.72, 0.84, 0.7, 2.2], [9, 0.62, 0.62, 0.6, 2.1], [13.4, 0.34, 0.36, 0.34]],
    wings: [[[0.4, 0.0, 4.6, 6.6, 0.3], [7.2, 0.1, 7.9, 9.3, 0.2], [12, 0.15, 10.2, 11.0, 0.08]]], tails: [[[0.1, 1.9, 12.6, 14.0, 0.16], [3.6, 1.0, 11.2, 12.3, 0.13], [7.1, 0.16, 8.5, 9.4, 0.1]]], fins: [[[0, 0.3, 11.2, 13.8, 0.2], [0, 2.4, 13.0, 14.3, 0.08]]],
    gear: [2.9, 6.8, 1.3, -1.6, 0.22, 0.3, 1], pylons: [],
    more: (k, s) => { k.scoop([[8.2, 0.4, 0.28, 0.2, 2.2, 0.85], [9.4, 0.5, 0.4, 0.4, 2, 0.75], [12.8, 0.38, 0.38, 0.38, 2, 0.3]], { rake: 0.3 }); k.nozzle(0, 13.3, 0.02, 0.35, 0.3, 0.5, { hot: s.flying }); eyes(k, 1.6, -0.75, 0.22); },
  },
  herontp: male({ len: 14, span: 26, r: 0.78, wing: [4.6, 1.9, 5.0, 0.9, 0.3], tail: "booms", tailSize: 2.8, prop: 1.3, blades: 4, sat: true, end: 10.2, gear: [2.6, 6.4, 1.6, -1.9, 0.24, 0.32, 1] }),
  heron: male({ len: 8.5, span: 16.6, r: 0.42, wing: [2.9, 1.1, 3.1, 0.6, 0.2], tail: "booms", tailSize: 1.8, prop: 0.8, blades: 3, end: 6.0, gear: [1.6, 3.9, 0.9, -1.15, 0.15, 0.2, 1] }),
  mohajer: male({ len: 7.5, span: 10, r: 0.36, wing: [2.9, 0.95, 3.1, 0.7, 0.1], tail: "booms", tailSize: 1.5, prop: 0.72, blades: 2, high: true, end: 5.0, gear: [1.4, 3.6, 0.75, -1.0, 0.14, 0.18, 1] }),
  tb2: male({ len: 6.5, span: 12, r: 0.36, wing: [2.5, 0.9, 2.8, 0.45, 0.1], tail: "boomsV", tailSize: 1.7, prop: 0.7, blades: 2, end: 4.5, gear: [1.3, 3.2, 0.8, -1.05, 0.14, 0.18, 1] }),
  bzk005: male({ len: 10.0, span: 18, r: 0.55, wing: [3.4, 1.5, 4.2, 0.7, 0.3], tail: "booms", tailSize: 2.0, prop: 0.95, blades: 3, end: 6.6, gear: [2.0, 4.8, 1.1, -1.4, 0.18, 0.24, 1] }),
  tb001: male({ len: 10, span: 20, r: 0.46, wing: [3.6, 1.35, 4.0, 0.6, 0.3], tail: "booms", tailSize: 2.2, high: true, end: 7.0, blades: 3, engines: [[1.75, 2.8, 0.3]], gear: [1.9, 4.8, 1.75, -1.4, 0.18, 0.24, 1] }),
  shahed136: delta({ len: 3.5, span: 2.5 }),
  shahed238: delta({ len: 3.5, span: 3.0, jet: true }),
  samad: kamikaze({ len: 2.8, span: 4.5, r: 0.16, wingY: 0.95, chord: 0.5, tail: "v", push: true, high: true }),
  fp1: kamikaze({ len: 4.6, span: 6.2, r: 0.24, wingY: 1.5, chord: 0.75, tail: "booms", push: true, box: 5, high: true }),
  liutyi: kamikaze({ len: 4.4, span: 6.7, r: 0.24, wingY: 1.4, chord: 0.72, tail: "booms", push: true, box: 3, high: true }),
  geran5: kamikaze({ len: 6.0, span: 5.5, r: 0.3, wingY: 2.2, chord: 0.8, tail: "t", jet: true }),
  yiha: kamikaze({ len: 2.6, span: 3.6, r: 0.15, wingY: 0.9, chord: 0.42, tail: "t", push: true }),
  skystriker: kamikaze({ len: 2.6, span: 3.4, r: 0.14, wingY: 0.95, chord: 0.36, tail: "v", push: true }),
  raybird: kamikaze({ len: 1.9, span: 3.0, r: 0.1, wingY: 0.62, chord: 0.3, tail: "v", push: true, high: true }),
  orlan: kamikaze({ len: 2.0, span: 3.1, r: 0.11, wingY: 0.62, chord: 0.32, tail: "t", high: true, box: 3 }),
  /** Harop: a cranked triangle with small wings in front. */
  harop: {
    len: 2.5, span: 3.0, sides: 24, hinge: 0.86, body: [[0, 0.02, 0.02, 0.02], [0.12, 0.1, 0.1, 0.1], [0.4, 0.14, 0.14, 0.14], [1.8, 0.16, 0.17, 0.15], [2.3, 0.1, 0.1, 0.1]],
    wings: [[[0, 0, 0.75, 2.25, 0.12], [0.7, 0, 1.5, 2.25, 0.08], [1.5, 0, 1.85, 2.2, 0.03]]], tails: [[[0.08, 0, 0.25, 0.5, 0.02], [0.4, 0, 0.4, 0.55, 0.01]]], fins: [[[0.72, 0, 1.75, 2.3, 0.02], [0.72, 0.3, 1.95, 2.35, 0.01]]],
    more: (k, s) => { k.ball("glass", [0, 0.08, 0], 0.09, { color: 0x15191c }); propeller(k, 0, 2.3, 0, 0.3, 2, s, { push: true }); },
  },
};
