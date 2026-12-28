import { antennas, engine, portholes, propeller, windscreen, type Airframe, type State } from "./aircraft";
import type { Cut, Kit, Rib } from "./kit";
import { store } from "./airframes";

/**
 * Airliners and transports in uniform: tankers, radar planes, patrol aircraft and freighters. Most are made
 * from the measures of the real type by the two recipes below, and then get what makes them special: a
 * refuelling boom, a radar dish, propellers.
 */
interface Liner {
  len: number; span: number;
  /** Half width of the body, and how much taller than wide it is. */
  r: number; tall?: number; noseLen?: number;
  /** Wing: front edge at the body, its width there, front edge and width at the tip, height at the tip above the root. */
  wing: readonly [front: number, chord: number, tip: number, tipChord: number, rise: number];
  /** Where the bend of the back edge is, share of the wing. */
  kink?: number;
  high?: boolean;
  tail: { fin: readonly [front: number, back: number, height: number]; half: number; chord: number; t?: boolean; rise?: number };
  engines: readonly (readonly [x: number, y: number, len: number, r: number])[];
  /** Engines beside the back of the body (business jets). */
  rear?: boolean; long?: boolean;
  props?: { r: number; blades: number };
  gear: NonNullable<Airframe["gear"]>;
  windows?: readonly [from: number, to: number, step: number];
  more?(k: Kit, s: State, body: readonly Cut[], f: { wingZ: number; tipZ: number }): void;
}

export function liner(o: Liner): Airframe {
  const { len: L, r } = o, h = r * (o.tall ?? 1.06), n = o.noseLen ?? r * 2.6, end = o.high ? 0.62 : 0.66;
  const body: Cut[] = [[0, 0.05, 0.05, 0.05, 2, -h * 0.28], [n * 0.12, r * 0.42, h * 0.38, h * 0.36, 2, -h * 0.25], [n * 0.38, r * 0.74, h * 0.72, h * 0.66, 2, -h * 0.14], [n * 0.72, r * 0.95, h * 0.95, h * 0.92, 2.05, -h * 0.03], [n, r, h, h, 2.1], [L * 0.3, r, h, h, 2.1], [L * end, r, h, h, 2.1],
    [L * (end + (o.high ? 0.14 : 0.16)), r * 0.84, h * 0.86, h * 0.68, 2.05, h * 0.14], [L * 0.93, r * 0.42, h * 0.45, h * 0.34, 2, h * 0.52], [L * 0.995, r * 0.1, h * 0.14, h * 0.1, 2, h * 0.74]];
  const [wf, wc, tf, tc, rise] = o.wing, wz = o.high ? h * 0.86 : -h * 0.62, tz = wz + rise, half = o.span / 2, k = o.kink ?? 0.36, at = (u: number, f: number, b: number, t: number): Rib => [r * 0.5 + (half - r * 0.5) * u, wz + rise * u, f, b, t];
  const fk = wf + (tf - wf) * k, bk = wf + wc + (tf + tc - wf - wc) * k * (o.props ? 1 : 0.35), T = wc * 0.115;
  const wing: Rib[] = [at(0, wf, wf + wc, T), at(k, fk, bk, T * 0.66), at(0.97, tf - (tf - wf) * 0.03, tf + tc, tc * 0.11), at(1, tf + tc * 0.35, tf + tc * 1.02, 0.03)];
  const [ff, fb, fh] = o.tail.fin, t = o.tail, root = h * 0.9, tz0 = t.t ? root + fh * 0.98 : h * 0.55, tb = t.t ? fb + (L - fb) * 0.2 + t.chord * 0.25 : fb;
  const finTip = ff + (fb - ff) * (t.t ? 0.42 : 0.68);
  return {
    len: L, span: o.span, body, hinge: 0.78, nose: [n * 0.3, 0xd9dcdd],
    wings: [wing], tails: [[[r * 0.15, tz0, tb - t.chord, tb, t.chord * 0.1], [t.half, tz0 + (t.rise ?? (t.t ? -0.2 : 0.5)), tb - t.chord * 0.32, tb + t.chord * 0.22, 0.1]]],
    fins: [[[0, root * 0.5, ff - (fb - ff) * 0.2, fb, (fb - ff) * 0.09], [0, root + fh * 0.12, ff + (fb - ff) * 0.12, fb, (fb - ff) * 0.09], [0, root + fh, finTip, fb + (fb - ff) * (t.t ? 0.05 : 0.14), (fb - ff) * 0.045]]],
    gear: o.gear, pylons: [[half * 0.42, (wf + wc * 0.5 + tf) / 2, wz + rise * 0.4 - 0.2]],
    more: (kit, s) => {
      windscreen(kit, body, n * 0.4, n * 0.55, 34, 3, n * 0.055);
      if (o.windows) portholes(kit, body, o.windows[0], o.windows[1], o.windows[2], 14);
      if (!o.high) kit.hull("paint", [[wf - wc * 0.25, r * 0.4, 0.1, h * 0.3, 2.4, -h * 0.7], [wf + wc * 0.15, r * 1.04, 0.3, h * 0.46, 3, -h * 0.7], [wf + wc * 0.8, r * 1.04, 0.3, h * 0.46, 3, -h * 0.7], [wf + wc * 1.35, r * 0.4, 0.1, h * 0.26, 2.4, -h * 0.68]]);
      for (const [x, y, len, er] of o.engines) {
        const u = (x - r * 0.5) / (half - r * 0.5), wy = wf + (tf - wf) * u, z = wz + rise * u;
        if (o.props) {
          kit.hull("paint", [[y, er * 0.62, er * 0.62, er * 0.62, 2, z + (o.high ? -er * 0.35 : er * 0.1), x], [y + len * 0.12, er * 0.95, er * 0.95, er * 1.05, 2.4, z + (o.high ? -er * 0.35 : er * 0.1), x], [y + len * 0.6, er * 0.9, er * 0.9, er, 2.4, z, x], [y + len, er * 0.25, er * 0.25, er * 0.3, 2, z, x]], { both: true });
          kit.box("plain", [er * 0.7, 0.3, er * 0.34], [x, y + 0.12, z - er * 1.25], { both: true, color: 0x0e1012 });
          propeller(kit, x, y - er * 0.1, z + (o.high ? -er * 0.35 : er * 0.1), o.props.r, o.props.blades, s);
        } else if (o.rear) engine(kit, x, y, h * 0.42, len, er, { hang: [r * 0.6, y, h * 0.3], side: true, hot: s.flying, long: true });
        else engine(kit, x, y, z - er * (o.high ? 1.55 : 1.45), len, er, { hang: [x, wy + 0.4, z], hot: s.flying, ...(o.long ? { long: true } : {}) });
      }
      if (o.high) kit.hull("paint", [[o.gear[1] - 4.2, r * 0.5, h * 0.2, h * 0.2, 2.6, -h * 0.72], [o.gear[1] - 2.2, r * 1.2, h * 0.34, h * 0.34, 3, -h * 0.72], [o.gear[1] + 2.2, r * 1.2, h * 0.34, h * 0.34, 3, -h * 0.72], [o.gear[1] + 4.6, r * 0.5, h * 0.2, h * 0.2, 2.6, -h * 0.7]]);
      antennas(kit, [[L * 0.24, h, 0.4], [L * 0.44, h, 0.4], [L * 0.3, -h * 1.02, -0.4]]);
      o.more?.(kit, s, body, { wingZ: wz, tipZ: tz });
    },
  };
}
/** A radar dish on two struts above the body. */
const dish = (k: Kit, y: number, z: number, r: number, thick: number, foot: number) => {
  for (const s of [1]) k.blade("paint", [[r * 0.28 * s, foot, y - r * 0.32, y + r * 0.3, 0.3], [r * 0.16 * s, z - thick * 0.3, y - r * 0.2, y + r * 0.26, 0.26]], { both: true });
  k.ball("paint", [0, y, z], [r, r, thick / 2]).box("plain", [r * 1.96, 0.36, thick * 0.66], [0, y, z - thick * 0.33], { color: 0x3b4044, edge: 0.1 });
};
/** The refuelling boom under the tail, with its two small wings. */
const boom = (k: Kit, y: number, z: number, len: number, s: State) => {
  const drop = s.flying ? 0.32 : 0.02, y1 = y + len * Math.cos(drop), z1 = z - len * Math.sin(drop);
  k.bar("paint", [0, y, z], [0, y1, z1], 0.2, { r2: 0.13 }).bar("metal", [0, y1, z1], [0, y1 + 0.9, z1 - 0.9 * Math.sin(drop)], 0.07);
  k.blade("paint", [[0.05, z1 + len * 0.1 * Math.sin(drop) + 0.05, y1 - len * 0.2, y1 - len * 0.1, 0.06], [1.1, z1 + 0.7, y1 - len * 0.16, y1 - len * 0.08, 0.03]], { both: true });
};
/** A long flat radar on top of the body, like a plank (Erieye). */
const plank = (k: Kit, y0: number, y1: number, z: number, h: number, foot: number) => {
  k.hull("paint", [[y0, 0.05, h * 0.2, h * 0.2, 4, z], [y0 + 0.5, 0.34, h * 0.5, h * 0.5, 5, z], [y1 - 0.5, 0.34, h * 0.5, h * 0.5, 5, z], [y1, 0.05, h * 0.2, h * 0.2, 4, z]]);
  for (let i = 0; i < 3; i++) { const y = y0 + (y1 - y0) * (0.2 + 0.3 * i); for (const x of [0.22]) k.bar("paint", [x * 2, y, foot], [x, y + 0.1, z - h * 0.4], 0.07, { both: true }); }
};
const B707 = { r: 1.88, tall: 1.12, kink: 0.36, wing: [13.2, 9.4, 26.0, 2.6, 1.9] as const, tail: { fin: [32, 39.6, 7.2] as const, half: 6.4, chord: 4.4, rise: 0.6 }, gear: [6.6, 20.6, 3.4, -3.5, 0.45, 0.6, 4] as NonNullable<Airframe["gear"]> };
const HERC: Liner = { len: 29.8, span: 40.4, r: 2.15, tall: 1.05, noseLen: 4.6, high: true, wing: [10.6, 5.0, 11.6, 2.4, 0.9], tail: { fin: [22.4, 28, 7.0], half: 8, chord: 4.2 }, engines: [[5.0, 8.2, 5.6, 0.72], [10.2, 8.7, 5.4, 0.72]], props: { r: 2.05, blades: 6 }, gear: [4.4, 14.4, 2.2, -2.85, 0.5, 0.7, 2] };
const AN12: Liner = { ...HERC, len: 33.1, span: 38, r: 2.05, wing: [11.2, 5.2, 12.8, 2.4, 0.2], tail: { fin: [25.2, 31.6, 6.6], half: 6.1, chord: 4.0 }, engines: [[4.9, 8.6, 5.6, 0.72], [9.9, 9.2, 5.4, 0.72]], props: { r: 2.2, blades: 4 }, gear: [4.8, 15.6, 2.1, -2.75, 0.5, 0.6, 4] };
const IL76: Liner = { len: 46.6, span: 50.5, r: 2.4, tall: 1.04, noseLen: 6.4, high: true, kink: 0.4, wing: [14.4, 9.6, 25.4, 2.8, -1.4], tail: { fin: [36.4, 44, 8.0], half: 8.7, chord: 4.8, t: true, rise: -0.3 }, engines: [[6.4, 12.2, 6.4, 0.98], [10.8, 14.6, 6.4, 0.98]], long: true, gear: [8.4, 21.4, 2.6, -3.2, 0.5, 0.62, 4], more: (k, _s, body) => { k.patch("glass", body, 0.9, 2.4, -58, -8, { both: true, color: 0x20262b, lift: 0.02 }); k.hull("paint", [[3.4, 0.3, 0.1, 0.2, 2, -2.4], [4.4, 1.3, 0.2, 0.7, 2.2, -2.3], [6, 1.2, 0.2, 0.6, 2.2, -2.3], [7.4, 0.2, 0.1, 0.1, 2, -2.4]], { color: 0x9a9d9f }); } };
const G550: Liner = { len: 29.4, span: 28.5, r: 1.2, tall: 1.02, noseLen: 4.6, kink: 0.4, wing: [10.8, 5.6, 17.2, 1.3, 1.1], tail: { fin: [23.4, 27.6, 3.9], half: 5, chord: 2.7, t: true, rise: 0.05 }, engines: [[2.15, 19.0, 4.6, 0.74]], rear: true, gear: [4.6, 15.6, 2.1, -2.0, 0.28, 0.42, 2] };
const IL18: Liner = { len: 35.9, span: 37.4, r: 1.75, kink: 0.3, wing: [12.2, 5.8, 15.4, 2.2, 1.2], tail: { fin: [27.6, 33.2, 6.2], half: 5.9, chord: 3.6 }, engines: [[4.6, 9.4, 6.4, 0.66], [9.6, 10.8, 5.4, 0.62]], props: { r: 2.25, blades: 4 }, gear: [5.4, 16.2, 4.5, -3.1, 0.42, 0.5, 4], windows: [7, 25, 1.5] };

export const BIG: Readonly<Record<string, Airframe>> = {
  kc135: liner({ ...B707, len: 41.5, span: 39.9, engines: [[8.2, 13.2, 4.9, 1.06], [14.3, 17.6, 4.9, 1.06]], more: (k, s) => boom(k, 34.6, -0.9, 8.2, s) }),
  rc135: liner({ ...B707, len: 41.5, span: 39.9, engines: [[8.2, 13.2, 4.9, 1.06], [14.3, 17.6, 4.9, 1.06]], more: (k, _s, body) => { k.hull("paint", [[-0.6, 0.05, 0.05, 0.05, 2, -0.7], [0.1, 0.62, 0.55, 0.6, 2, -0.68], [1.5, 1.0, 0.8, 0.95, 2, -0.55], [2.4, 0.4, 0.3, 0.6, 2, -0.6]], { color: 0x3a3d40 }); k.hull("paint", [[5.4, 0.1, 0.5, 0.5, 4, 0, 1.75], [6.2, 0.34, 0.86, 0.86, 4, 0, 1.78], [12.4, 0.34, 0.86, 0.86, 4, 0, 1.78], [13.4, 0.1, 0.5, 0.5, 4, 0, 1.75]], { both: true, color: 0xeeeeee }); antennas(k, [[15, -2.1, -0.7], [17, -2.1, -0.7], [19, -2.1, -0.7], [23, -2.1, -0.7], [26, -2.1, -0.7]]); void body; } }),
  e3: liner({ ...B707, len: 46.6, span: 44.4, wing: [14.6, 9.8, 28.4, 2.7, 2.0], tail: { fin: [36.4, 44.4, 7.6], half: 7.2, chord: 4.6, rise: 0.6 }, engines: [[8.8, 14.6, 5.0, 0.98], [15.6, 19.4, 5.0, 0.98]], gear: [7.2, 22.6, 3.4, -3.5, 0.45, 0.6, 4], more: (k) => dish(k, 29.5, 5.4, 4.57, 1.83, 1.6) }),
  a50: liner({ ...IL76, more: (k, s, body, f) => { IL76.more!(k, s, body, f); dish(k, 27.8, 6.6, 5.2, 2.0, 2.2); } }),
  il76: liner(IL76),
  il78: liner({ ...IL76, more: (k, s, body, f) => { IL76.more!(k, s, body, f); store(k, 16.4, 21.8, 0.2, 4.4, 0.36, { hang: 0.9 }); store(k, 2.9, 38.4, 1.6, 4.0, 0.36); } }),
  kc46: liner({ len: 50.5, span: 48.1, r: 2.5, kink: 0.34, wing: [17, 10.4, 30.2, 2.4, 2.4], tail: { fin: [38.6, 47.6, 8.6], half: 9.3, chord: 5.2, rise: 0.9 }, engines: [[8.2, 14.6, 6.8, 1.42]], gear: [6.6, 25.2, 4.65, -4.95, 0.47, 0.6, 4], more: (k, s) => { boom(k, 41, -0.6, 10, s); store(k, 19.6, 30, -0.9, 3.8, 0.33, { hang: 0.7 }); } }),
  e767: liner({ len: 48.5, span: 47.6, r: 2.5, kink: 0.34, wing: [16.4, 10.4, 29.2, 2.4, 2.4], tail: { fin: [36.6, 45.6, 8.6], half: 9.3, chord: 5.2, rise: 0.9 }, engines: [[8.2, 14.0, 6.8, 1.42]], gear: [6.6, 24.6, 4.65, -4.95, 0.47, 0.6, 4], more: (k) => dish(k, 30, 6.0, 4.57, 1.83, 2.1) }),
  a330: liner({ len: 58.8, span: 60.3, r: 2.82, kink: 0.33, wing: [18.6, 12.2, 35.2, 2.4, 3.2], tail: { fin: [45.6, 55.6, 9.2], half: 9.7, chord: 6, rise: 1.0 }, engines: [[9.6, 17.4, 7.4, 1.62]], gear: [6.7, 28.4, 5.3, -5.5, 0.53, 0.7, 4], windows: [9, 48, 1.1], more: (k, s, _b, f) => { boom(k, 48.5, -0.5, 10.6, s); store(k, 21, 32.4, -0.9, 4, 0.36, { hang: 0.8 }); k.blade("paint", [[30.05, f.tipZ, 35.8, 38.2, 0.12], [30.6, f.tipZ + 1.6, 37.6, 38.8, 0.05]], { both: true }); } }),
  p8: liner({ len: 39.47, span: 37.64, r: 1.88, tall: 1.08, kink: 0.32, wing: [12.8, 7.8, 24.0, 1.5, 1.9], tail: { fin: [29.8, 36.6, 7.4], half: 7.15, chord: 4, rise: 0.8 }, engines: [[4.83, 11.0, 4.8, 1.06]], gear: [4.6, 19.8, 2.86, -3.9, 0.34, 0.54, 2], more: (k, _s, body) => { k.box("plain", [1.3, 4.6, 0.04], [0, 25.2, -2.06], { color: 0x5b6064 }); antennas(k, [[9, -2.05, -0.5], [11, 2.0, 0.5], [28, 2.0, 0.4]]); k.ball("glass", [0, 4.6, -2.0], [0.36, 0.36, 0.36], { color: 0x23282c }); void body; } }),
  e7: liner({ len: 33.6, span: 35.8, r: 1.88, tall: 1.08, kink: 0.32, wing: [10.6, 7.8, 21.0, 1.5, 1.9], tail: { fin: [24.8, 31.4, 7.4], half: 7.15, chord: 4, rise: 0.8 }, engines: [[4.83, 9.0, 4.8, 1.06]], gear: [4.2, 16.8, 2.86, -3.9, 0.34, 0.54, 2], more: (k) => { k.hull("paint", [[16.6, 0.06, 0.1, 0.8, 3, 3.3], [18, 0.34, 0.34, 1.4, 5, 3.6], [26, 0.34, 0.34, 1.4, 5, 3.6], [27.2, 0.06, 0.1, 0.9, 3, 3.3]]); k.hull("paint", [[16.4, 0.3, 0.06, 0.06, 5, 3.96], [17.4, 1.45, 0.1, 0.1, 6, 4.02], [26.2, 1.45, 0.1, 0.1, 6, 4.02], [27.4, 0.3, 0.06, 0.06, 5, 3.96]]); } }),
  p1: liner({ len: 38, span: 35.4, r: 2.0, kink: 0.34, wing: [13.4, 6.4, 19.4, 1.8, 1.0], tail: { fin: [27.6, 33.8, 6.6], half: 6.4, chord: 3.8, rise: 0.5 }, engines: [[4.8, 11.8, 4.2, 0.86], [9.2, 13.4, 4.2, 0.86]], gear: [4.8, 18.4, 2.6, -3.4, 0.36, 0.52, 4], more: (k) => { k.bar("paint", [0, 33.6, 1.2], [0, 38, 1.3], 0.24, { r2: 0.12 }); k.box("plain", [1.2, 3.4, 0.04], [0, 9.2, -2.16], { color: 0x5b6064 }); } }),
  p3: liner({ len: 32.4, span: 30.4, r: 1.72, kink: 0.3, wing: [11.6, 5.4, 13.6, 2.0, 1.4], tail: { fin: [24.6, 30.2, 5.8], half: 6.5, chord: 3.4, rise: 0.4 }, engines: [[4.4, 8.6, 6.2, 0.6], [9.0, 9.8, 5.2, 0.58]], props: { r: 2.05, blades: 4 }, gear: [4.4, 14.6, 4.4, -3.0, 0.36, 0.5, 2], windows: [6, 20, 4.4], more: (k) => { k.bar("paint", [0, 30.8, 0.9], [0, 35.6, 1.0], 0.2, { r2: 0.1 }); k.box("plain", [1.6, 4, 0.04], [0, 8.4, -1.86], { color: 0x5b6064 }); } }),
  il18: liner({ ...IL18, more: (k) => { k.hull("paint", [[6.6, 0.1, 0.1, 0.1, 2, -2.1], [7.6, 0.56, 0.3, 0.5, 2.2, -2.1], [15.4, 0.56, 0.3, 0.5, 2.2, -2.1], [16.8, 0.1, 0.1, 0.1, 2, -2.1]], { color: 0xb4b8ba }); store(k, 1.85, 6.8, 0.3, 4.4, 0.36); } }),
  c17: liner({ len: 53.04, span: 51.75, r: 3.4, tall: 1.0, noseLen: 7.2, high: true, kink: 0.42, wing: [17.6, 11.2, 28.4, 3.0, -1.6], tail: { fin: [40.6, 49.8, 7.6], half: 9.9, chord: 5.2, t: true, rise: -0.4 }, engines: [[7.6, 14.8, 6.8, 1.32], [14.2, 18.4, 6.8, 1.32]], long: true, gear: [8.2, 25.4, 3.9, -4.0, 0.55, 0.66, 6], more: (k, _s, _b, f) => { k.blade("paint", [[25.7, f.tipZ, 29.2, 31.6, 0.16], [26.3, f.tipZ + 2.6, 31.0, 32.2, 0.05]], { both: true }); } }),
  y20: liner({ len: 47, span: 50, r: 2.75, tall: 1.04, noseLen: 5.8, high: true, kink: 0.4, wing: [15.0, 9.8, 25.2, 2.8, -1.4], tail: { fin: [36.6, 44.6, 8.0], half: 9, chord: 4.8, t: true, rise: -0.3 }, engines: [[6.8, 12.4, 6.4, 1.02], [12.6, 15.8, 6.4, 1.02]], long: true, gear: [7.2, 22, 3.0, -3.5, 0.5, 0.62, 6] }),
  y20tanker: liner({ len: 47, span: 50, r: 2.75, tall: 1.04, noseLen: 5.8, high: true, kink: 0.4, wing: [15.0, 9.8, 25.2, 2.8, -1.4], tail: { fin: [36.6, 44.6, 8.0], half: 9, chord: 4.8, t: true, rise: -0.3 }, engines: [[6.8, 12.4, 6.4, 1.02], [12.6, 15.8, 6.4, 1.02]], long: true, gear: [7.2, 22, 3.0, -3.5, 0.5, 0.62, 6], more: (k) => { store(k, 18.4, 23.2, 0.5, 4.2, 0.36, { hang: 0.9 }); store(k, 3.2, 30, -2.0, 4.0, 0.34); } }),
  c5: liner({ len: 75.31, span: 67.89, r: 3.5, tall: 1.28, noseLen: 9.4, high: true, kink: 0.38, wing: [24.4, 14.4, 40.2, 4.2, -1.9], tail: { fin: [57.6, 69.6, 9.6], half: 10.5, chord: 6.4, t: true, rise: -0.4 }, engines: [[11.6, 22.2, 7.8, 1.5], [18.8, 27.0, 7.8, 1.5]], gear: [11.4, 34.6, 3.9, -5.2, 0.6, 0.66, 6] }),
  c130: liner(HERC),
  an12: liner(AN12),
  an26: liner({ len: 23.8, span: 29.2, r: 1.45, tall: 1.02, noseLen: 3.4, high: true, wing: [8.6, 3.6, 9.4, 1.4, -0.3], tail: { fin: [18.2, 22.4, 5.4], half: 5, chord: 2.6, rise: 0.8 }, engines: [[3.95, 6.0, 5.6, 0.62]], props: { r: 1.95, blades: 4 }, gear: [3.4, 11.0, 3.95, -2.3, 0.35, 0.5, 2], windows: [5, 15, 1.4] }),
  /** The KJ-500: a Y-9 freighter with a round radar that does not turn. */
  kj500: liner({ ...AN12, len: 34, props: { r: 2.0, blades: 6 }, more: (k) => { dish(k, 19.4, 4.9, 3.9, 1.5, 1.8); k.hull("paint", [[7, 0.05, 0.5, 0.5, 3, 0, 2.0], [8, 0.24, 0.7, 0.7, 4, 0, 2.05], [13, 0.24, 0.7, 0.7, 4, 0, 2.05], [14, 0.05, 0.5, 0.5, 3, 0, 2.0]], { both: true }); } }),
  /** The KQ-200: the same freighter with a radar under its chin and a long sensor boom behind. */
  kq200: liner({ ...AN12, len: 34, props: { r: 2.0, blades: 6 }, more: (k) => { k.hull("paint", [[0.7, 0.3, 0.1, 0.2, 2, -1.5], [1.6, 1.35, 0.4, 0.95, 2.1, -1.5], [3.4, 1.35, 0.4, 0.95, 2.1, -1.5], [4.6, 0.3, 0.1, 0.2, 2, -1.7]], { color: 0xb9bdbf }); k.bar("paint", [0, 33, 1.2], [0, 40, 1.3], 0.3, { r2: 0.13 }); } }),
  y9jz: liner({ ...AN12, len: 34, props: { r: 2.0, blades: 6 }, gear: [4.8, 15.6, 2.1, -3.35, 0.5, 0.6, 4], more: (k) => { k.hull("paint", [[7, 0.05, 0.5, 0.5, 3, 0, 2.0], [8, 0.3, 0.9, 0.9, 4, 0, 2.05], [13.4, 0.3, 0.9, 0.9, 4, 0, 2.05], [14.6, 0.05, 0.5, 0.5, 3, 0, 2.0]], { both: true }); k.ball("paint", [0, 31.6, 7.6], [0.42, 1.3, 0.42]); k.ball("paint", [0, 12, -2.4], [0.8, 1.6, 0.6], { color: 0xb9bdbf }); } }),
  globaleye: liner({ len: 30.3, span: 28.7, r: 1.35, tall: 1.0, noseLen: 4.4, kink: 0.4, wing: [10.8, 5.6, 17.4, 1.3, 1.1], tail: { fin: [24.2, 28.4, 3.9], half: 5, chord: 2.7, t: true, rise: 0.05 }, engines: [[2.35, 19.4, 4.5, 0.76]], rear: true, gear: [4.6, 15.6, 2.1, -2.1, 0.28, 0.42, 2], more: (k) => { plank(k, 9.2, 18.8, 2.3, 0.95, 1.2); k.hull("paint", [[7, 0.1, 0.1, 0.1, 2, -1.3], [8, 0.62, 0.2, 0.6, 2.2, -1.3], [10.4, 0.62, 0.2, 0.6, 2.2, -1.3], [11.6, 0.1, 0.1, 0.1, 2, -1.3]], { color: 0xc4c8ca }); } }),
  erj145: liner({ len: 29.9, span: 21, r: 1.14, noseLen: 3.8, kink: 0.36, wing: [12.0, 4.6, 16.4, 1.1, 0.9], tail: { fin: [23.6, 27.8, 3.6], half: 3.8, chord: 2.3, t: true, rise: 0.05 }, engines: [[1.98, 19.8, 4.4, 0.66]], rear: true, gear: [3.6, 16.2, 2.05, -1.8, 0.24, 0.38, 2], more: (k) => plank(k, 9.6, 18, 2.05, 0.85, 1.0) }),
  saab2000: liner({ len: 27.3, span: 24.8, r: 1.16, noseLen: 3.6, kink: 0.4, wing: [11.0, 3.2, 12.4, 1.2, 1.2], tail: { fin: [21.4, 25.4, 4.6], half: 5.2, chord: 2.2, rise: 0.7 }, engines: [[4.1, 8.2, 4.8, 0.62]], props: { r: 1.9, blades: 6 }, gear: [3.2, 12.8, 4.1, -2.55, 0.26, 0.4, 2], more: (k) => plank(k, 8.4, 17, 2.1, 0.85, 1.0) }),
  saab340: liner({ len: 20.6, span: 21.4, r: 1.16, noseLen: 3.4, kink: 0.4, wing: [7.8, 2.9, 9.0, 1.1, 1.2], tail: { fin: [15.4, 19.0, 4.4], half: 4.6, chord: 2.0, rise: 0.7 }, engines: [[3.4, 5.4, 4.4, 0.6]], props: { r: 1.68, blades: 4 }, gear: [2.6, 9.4, 3.4, -1.95, 0.24, 0.38, 2], more: (k) => plank(k, 5.2, 13.8, 2.1, 0.85, 1.0) }),
  g550: liner({ ...G550, more: (k) => { k.hull("paint", [[6, 0.05, 0.3, 0.3, 3, -0.1, 1.1], [7, 0.42, 0.9, 0.9, 4, -0.2, 1.1], [12.6, 0.42, 0.9, 0.9, 4, -0.2, 1.1], [14, 0.05, 0.3, 0.3, 3, -0.1, 1.1]], { both: true }); k.hull("paint", [[27.6, 0.4, 0.4, 0.4, 2, 0.5], [28.6, 0.62, 0.62, 0.62, 2, 0.4], [30, 0.4, 0.4, 0.4, 2, 0.4], [30.4, 0.05, 0.05, 0.05, 2, 0.4]], { color: 0xc4c8ca }); } }),
  e2: {
    len: 17.6, span: 24.56, hinge: 0.76, nose: [1.0, 0xd0d4d6],
    body: [[0, 0.1, 0.1, 0.1, 2, -0.4], [0.7, 0.6, 0.56, 0.6, 2, -0.36], [1.9, 0.98, 1.05, 0.98, 2.1, -0.1], [3.6, 1.1, 1.3, 1.12, 2.3], [10.6, 1.1, 1.3, 1.1, 2.3], [14.6, 0.62, 0.8, 0.5, 2, 0.35], [17.2, 0.12, 0.16, 0.12, 2, 0.75]],
    wings: [[[0.6, 1.2, 6.2, 9.6, 0.5], [3.8, 1.3, 6.4, 9.5, 0.44], [12.28, 1.75, 7.3, 8.9, 0.18]]], tails: [[[0.2, 0.95, 14.8, 17.0, 0.24], [3.95, 1.7, 15.2, 16.9, 0.14]]],
    fins: [[[3.95, 0.55, 14.8, 17.2, 0.14], [3.95, 2.1, 15.0, 17.4, 0.16], [3.95, 3.7, 15.6, 17.4, 0.1]], [[1.5, 1.15, 14.9, 16.9, 0.12], [1.5, 3.0, 15.5, 17.1, 0.08]]],
    gear: [3.4, 9.2, 3.0, -2.2, 0.28, 0.44, 1], pylons: [],
    more: (k, s) => { windscreen(k, BIG["e2"]!.body, 1.25, 1.7, 26, 3, 0.22); for (const x of [3.8]) { k.hull("paint", [[3.6, 0.42, 0.42, 0.42, 2, 0.95, x], [4.4, 0.6, 0.6, 0.72, 2.3, 0.9, x], [8, 0.56, 0.5, 0.72, 2.3, 0.85, x], [11.6, 0.16, 0.2, 0.2, 2, 0.9, x]], { both: true }); k.box("plain", [0.5, 0.2, 0.24], [x, 3.9, 0.2], { both: true, color: 0x0e1012 }); propeller(k, x, 3.5, 0.95, 2.05, 8, s); } dish(k, 9.4, 3.3, 3.66, 0.76, 1.1); },
  },
  u2: {
    len: 19.2, span: 31.4, nose: [1.4, 0xd6d8d9], hinge: 0.76,
    body: [[0, 0.03, 0.03, 0.03, 2, -0.2], [0.8, 0.3, 0.3, 0.3, 2, -0.17], [2.4, 0.56, 0.56, 0.56, 2, -0.05], [4.4, 0.68, 0.74, 0.72], [7, 0.74, 0.8, 0.76], [12, 0.72, 0.76, 0.72], [16, 0.6, 0.62, 0.58, 2, 0.05], [18.9, 0.46, 0.46, 0.46, 2, 0.1]],
    scoops: [{ cuts: [[6.0, 0.24, 0.46, 0.46, 2.2, 0.02, 0.86], [7.4, 0.34, 0.6, 0.58, 2.2, 0, 0.8], [10.5, 0.2, 0.4, 0.4, 2.2, 0, 0.62]], rake: 0.1 }],
    wings: [[[0.6, -0.1, 7.6, 11.4, 0.5], [15.6, 0.35, 9.4, 10.4, 0.14]]], tails: [[[0.35, 0.2, 16.4, 18.5, 0.2], [3.1, 0.2, 17.4, 18.5, 0.08]]], fins: [[[0, 0.4, 14.6, 18.6, 0.3], [0, 3.0, 17.2, 19.2, 0.12]]],
    cockpit: [3.3, 6.0, 0.48, 0.44, 0.62, 1], nozzles: [[0, 18.75, 0.1, 0.46, 0.4, 0.5]], stands: 1.75,
    more: (k, s) => {
      k.hull("paint", [[5.0, 0.05, 0.05, 0.05, 2, 0.02, 5.1], [6.4, 0.36, 0.36, 0.42, 2, 0.02, 5.1], [10.5, 0.36, 0.36, 0.42, 2, 0.02, 5.1], [12.6, 0.05, 0.05, 0.05, 2, 0.05, 5.1]], { both: true });
      k.hull("paint", [[8.4, 0.05, 0.05, 0.1, 2, 0.8], [9.4, 0.4, 0.5, 0.2, 2, 0.9], [12, 0.42, 0.52, 0.2, 2, 0.88], [14, 0.05, 0.05, 0.1, 2, 0.75]]);
      // It lands on two wheels in line, and stands with small wheels under its wings that drop off at take-off.
      if (!s.flying) { for (const [y, r] of [[8.4, 0.36], [17.0, 0.16]] as const) k.bar("plain", [0, y, -0.4], [0, y, -1.75 + r], 0.07, { color: 0xc4c7c6 }).wheel(0.16, y, -1.75, r, 0.2, { both: true }); k.bar("plain", [9.2, 9.8, 0], [9.2, 9.8, -1.6], 0.03, { both: true, color: 0xb8bbbe }).wheel(9.2, 9.8, -1.75, 0.16, 0.1, { both: true }); }
    },
  },
};
