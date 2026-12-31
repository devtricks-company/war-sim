import type { State } from "./aircraft";
import { Kit, at, type Col } from "./kit";
import { FRAME, GLASS, legs, onRail, raise, side, soldier, tracks, truck, tubes, type Truck, type Tubes } from "./parts";
import { shotOf } from "./weapons";

/** Launchers on trucks, trailers and tracks: missiles, rockets and air defence. Every one can be driving or ready to fire. */
export interface Machine { kit: Kit; len: number; span: number }
type Make = (s: State) => Machine;
const done = (k: Kit, len: number, span = 2.6): Machine => ({ kit: k, len, span });

// Truck types that carry most launchers. The lengths are those of the real trucks.
const MAZ543: Truck = { len: 11.7, w: 1.53, r: 0.75, ww: 0.55, cab: "split", axles: [1.95, 4.15, 7.45, 9.65], deck: 1.75, plain: true };
const MZKT: Truck = { len: 12.7, w: 1.55, r: 0.75, ww: 0.55, cab: "maz", axles: [1.75, 3.95, 7.95, 10.15], deck: 1.75, plain: true };
const ASTROLOG: Truck = { len: 11.8, w: 1.55, r: 0.75, ww: 0.55, cab: "maz", axles: [1.75, 3.95, 7.2, 9.4], deck: 1.7, plain: true }; // Iskander
const WS: Truck = { len: 12, w: 1.55, r: 0.75, ww: 0.55, cab: "low", axles: [1.7, 3.8, 7.6, 9.7], deck: 1.7, plain: true };
const WS10: Truck = { len: 14, w: 1.55, r: 0.75, ww: 0.55, cab: "low", axles: [1.7, 3.6, 7.0, 8.9, 10.8], deck: 1.7, plain: true };
const WS12: Truck = { len: 16.5, w: 1.6, r: 0.75, ww: 0.55, cab: "low", axles: [1.7, 3.5, 6.6, 8.4, 11.8, 13.6], deck: 1.7, plain: true };
const T8: Truck = { len: 10.4, w: 1.25, cab: "tall", axles: [1.45, 3.2, 7.1, 8.5] };
const T6: Truck = { len: 9.2, w: 1.25, cab: "tall", axles: [1.45, 6.0, 7.4] };
const T6C: Truck = { ...T6, len: 10.0, cab: "crew", axles: [1.5, 6.8, 8.2] };
const CIVIL: Truck = { len: 9.6, w: 1.25, cab: "civil", axles: [1.45, 6.4, 7.75] };
const HEMTT: Truck = { len: 10.3, w: 1.24, r: 0.64, ww: 0.42, cab: "hemtt", axles: [1.35, 2.85, 7.35, 8.85] };
const URAL: Truck = { len: 7.4, w: 1.25, r: 0.6, ww: 0.38, cab: "nose", axles: [1.3, 4.9, 6.25] };
const FMTV: Truck = { len: 7.0, w: 1.22, r: 0.56, cab: "tall", axles: [1.35, 4.6, 5.95] };

/** The load bed of a heavy launch vehicle: low boxes along both sides, open in the middle where the missile lies. */
function cradle(k: Kit, t: Truck, from: number): void {
  const w = t.w ?? 1.25, d = t.deck ?? 1.7, e = t.len;
  k.block("paint", 0.34, from, e - 0.5, d - 0.42, d + 0.08, { x: w - 0.36, both: true, in: [0.04, 0.05, 0.05], cut: 0.04 }).box("paint", [w * 1.2, e - from - 0.6, 0.16], [0, (from + e) / 2, d - 0.42], { edge: 0.02 });
  for (let y = from + 0.7; y < e - 0.9; y += 1.25) k.box("plain", [0.012, 0.02, 0.36], [w - 0.02, y, d - 0.36], { both: true, color: FRAME, edge: 0 }).box("plain", [0.03, 0.18, 0.04], [w - 0.02, y + 0.6, d - 0.14], { both: true, color: FRAME, edge: 0.01 });
  k.box("plain", [w * 1.9, 0.14, 0.2], [0, e - 0.05, 0.95], { color: FRAME });
}
/** A ballistic missile on a heavy vehicle: lying along it, or standing on its launch table. */
const tel = (id: string, t: Truck, o: { lift?: number; up?: number; tail?: number } = {}): Make => (s) => {
  const k = new Kit(t.len), b = truck(k, t), d = t.deck ?? 1.7, up = s.raised ? o.up ?? 89 : 0, r = onRail(id, { lift: 0.1, empty: s.empty }), py = t.len + (o.tail ?? 0);
  if (t.plain) cradle(k, t, b);
  raise(k, r.built, r.len, 0, py, s.raised ? Math.max(0.75, d - 0.6) : d + (o.lift ?? 0), up);
  if (s.raised) { const h = r.len * 0.42; k.bar("metal", [0.5, t.len * 0.66, d], [0.32, py - 0.12, d + h], 0.11, { both: true, color: 0xa4a9ab }).bar("paint", [0.5, t.len * 0.66, d], [0.42, (t.len * 0.66 + py) / 2, d + h / 2], 0.16, { both: true }); }
  legs(k, t.w ?? 1.25, [b + 0.5, t.len - 0.5], 1.1, !!s.raised);
  return done(k, t.len);
};
/** Tubes or boxes with missiles on a truck. */
const boxed = (t: Truck, b: Tubes, o: { up: number; y?: number; z?: number; rest?: number; turn?: number; swivel?: boolean; two?: number; ready?: number; more?(k: Kit, s: State): void }): Make => (s) => {
  const k = new Kit(t.len), front = truck(k, t), d = (t.deck ?? (t.r ?? 0.58) * 2 + 0.3) + (o.z ?? 0.28), py = o.y ?? t.len - 0.1, up = s.raised ? o.up : o.rest ?? 0, tt = tubes(b);
  if (t.plain) cradle(k, t, front);
  if (o.swivel) k.bar("paint", [0, py - b.len * 0.3, d - 0.32], [0, py - b.len * 0.3, d - 0.02], 0.85).box("paint", [0.18, 1.6, 0.5], [0.62, py - b.len * 0.25, d - 0.1], { both: true });
  if (o.two) { raise(k, tt, b.len, o.two, py, d, up); raise(k, tt, b.len, -o.two, py, d, up); } else raise(k, tt, b.len, 0, py, d, up);
  if (s.raised && up > 20) { const a = (up * Math.PI) / 180, f = b.len * 0.45, y = py - Math.cos(a) * f, z = d + Math.sin(a) * f - 0.1; k.bar("metal", [0.35, Math.min(py - b.len * 0.5, y - 0.6), d - 0.2], [0.35, y, z], 0.08, { both: true, color: 0xa4a9ab }); }
  legs(k, t.w ?? 1.25, [Math.max(front + 0.4, py - b.len - 0.2), t.len - 0.35], 0.95, !!s.raised);
  o.more?.(k, s);
  return done(k, t.len);
};
/** Tubes on a trailer or a stand without a truck. */
function trailer(k: Kit, len: number, w: number, z: number, axles: readonly number[], r = 0.5, bar = true): void {
  k.box("paint", [w * 2, len, 0.22], [0, len / 2, z - 0.22], { edge: 0.03 }).box("plain", [0.16, len, 0.24], [w * 0.5, len / 2, z - 0.44], { both: true, color: FRAME });
  for (const y of axles) k.wheel(w - 0.1, y, 0, r, 0.34, { both: true, rim: 0x5d6359 }).box("plain", [w * 1.6, 0.14, 0.14], [0, y, r - 0.07], { color: FRAME });
  if (bar) k.bar("paint", [w * 0.7, 0.1, z - 0.3], [0, -1.5, z - 0.4], 0.07, { both: true });
}
const generator = (k: Kit, y: number, z: number, w = 1.0, l = 1.3, h = 1.1) => { k.box("paint", [w * 2, l, h], [0, y, z], { edge: 0.05 }); for (let i = 0; i < 6; i++) k.box("plain", [0.015, l * 0.6, 0.05], [w + 0.004, y, z + h * 0.35 + i * 0.09], { both: true, color: 0x1d2021, edge: 0 }); };

// ------------------------------------------------------------------ radar parts
/** A flat radar face on a mast or a turret: size, tilt (degrees back from upright). */
function face(k: Kit, w: number, h: number, x: number, y: number, z: number, tilt: number, o: { thick?: number; front?: Col; turn?: number } = {}): void {
  const p = new Kit(0), t = o.thick ?? 0.28;
  p.box("paint", [w, t, h], [0, t / 2, 0], { edge: 0.05 }).box("plain", [w * 0.92, 0.02, h * 0.92], [0, -0.012, h * 0.04], { color: o.front ?? 0x8b917e, edge: 0.01 });
  for (let i = 1; i < 4; i++) p.box("paint", [w * 0.96, 0.06, 0.05], [0, t + 0.02, (h * i) / 4], { edge: 0.01 });
  k.put(p.build(), at(x, y, z, k.len, tilt, o.turn ?? 0));
}
const dish = (k: Kit, x: number, y: number, z: number, r: number, o: { up?: number; turn?: number } = {}) => { const p = new Kit(0); p.turned("paint", [[-r * 0.35, r], [-r * 0.1, r * 0.72], [0.02, r * 0.34], [0.05, 0]], { soft: true }).turned("plain", [[-r * 0.352, r], [-r * 0.36, r * 0.97]], { color: FRAME }).bar("plain", [0, 0, 0], [0, -r * 0.8, 0], 0.03, { color: FRAME }).ball("plain", [0, -r * 0.8, 0], 0.07, { color: 0x3a3d3e }); k.put(p.build(), at(x, y, z, k.len, o.up ?? 0, o.turn ?? 0)); };

// ------------------------------------------------------------------ tracked carriers
/** The low hull of a tracked launcher (Buk, Tor, Kub, S-300V). */
export function carrier(k: Kit, len: number, w: number, top: number, wheels: number, r: number, o: { nose?: number; tw?: number } = {}): void {
  const tw = o.tw ?? 0.44, n = o.nose ?? 1.1, a = r + 0.55, b = len - r - 0.7;
  tracks(k, { w: tw, x: w - tw / 2, front: [0.55, 0.66, 0.27], back: [len - 0.55, 0.66, 0.28], wheels: Array.from({ length: wheels }, (_, i) => a + 0.35 + ((b - a - 0.2) * i) / (wheels - 1)), r });
  side(k, "paint", [[0.3, 0.55], [0.0, 0.95], [n, top], [len - 0.1, top], [len, top - 0.15], [len - 0.05, 0.6], [len - 0.5, 0.42], [0.7, 0.42]], -(w - tw - 0.03), w - tw - 0.03, { edge: 0.03 });
  side(k, "paint", [[0.05, 0.98], [n, top], [len - 0.1, top], [len, top - 0.12], [len, 1.0]], -w, w, { edge: 0.03 });
  k.box("plain", [w * 1.1, 0.02, 0.01], [0, n - 0.25, top + 0.005], { color: FRAME });
  for (const s of [1, -1]) k.ball("plain", [s * (w - 0.25), 0.32, 1.12], [0.09, 0.05, 0.09], { color: 0xdfe3e2 }).box("metal", [0.42, 0.04, 0.16], [s * 0.5, n * 0.72, top - 0.27], { color: GLASS, up: 40 });
}
const tracked = (len: number, w: number, top: number, wheels: number, load: (k: Kit, s: State) => void, r = 0.33): Make => (s) => { const k = new Kit(len); carrier(k, len, w, top, wheels, r); load(k, s); return done(k, len, w * 2); };
const buk = (id: string, tube = false): Make => tracked(9.3, 1.63, 1.75, 7, (k, s) => {
  const up = s.raised ? 38 : 4, y = 7.6;
  k.bar("paint", [0, 4.9, 1.75], [0, 4.9, 2.05], 1.25).block("paint", 1.0, 3.6, 6.6, 2.05, 2.75, { in: [0.12, 0.3, 0.2], cut: 0.12 });
  if (tube) { const t = tubes({ n: 3, rows: 2, r: 0.3, len: 5.7, gap: 0.68, row: 0.66 }); raise(k, t, 5.7, 0, 6.1, 2.9, up, 0.32); return; }
  k.hull("plain", [[2.55, 0.5, 0.42, 0.42, 3, 2.55], [2.8, 0.85, 0.55, 0.5, 3, 2.55], [3.3, 0.95, 0.6, 0.55, 3, 2.55], [3.7, 0.9, 0.55, 0.5, 3, 2.5]], { color: 0xd3d2c4 });
  const m = onRail(id, { beam: 0.6 });
  for (const x of [-0.95, -0.32, 0.32, 0.95]) raise(k, m.built, m.len, x, y, 2.95, up);
  k.bar("paint", [0.5, 5.6, 2.6], [0.5, 7.2, 3.05], 0.12, { both: true });
});
const kubBody = (id: string, n: number): Make => tracked(7.4, 1.6, 1.62, 6, (k, s) => {
  const up = s.raised ? 30 : 0; k.bar("paint", [0, 4.3, 1.62], [0, 4.3, 1.95], 0.85).box("paint", [1.4, 0.7, 0.5], [0, 4.9, 1.95], { edge: 0.08 });
  const m = onRail(id, { beam: 0.5 }); for (let i = 0; i < n; i++) raise(k, m.built, m.len, (i - (n - 1) / 2) * 0.86, 4.6, 2.85, up, 0.36);
  k.box("paint", [(n - 1) * 0.86 + 0.3, 0.3, 0.3], [0, 4.6, 2.5], { edge: 0.05 }).box("paint", [0.3, 0.5, 0.7], [0.5, 4.7, 2.0], { both: true });
}, 0.4);
const tor = (wheel = false): Make => (s) => {
  const L = 7.5, k = new Kit(L); if (wheel) truckTor(k); else carrier(k, L, 1.65, 1.75, 6, 0.34);
  k.bar("paint", [0, 4.1, 1.75], [0, 4.1, 1.95], 1.2).block("paint", 1.12, 2.9, 5.6, 1.95, 3.05, { in: [0.1, 0.25, 0.1], cut: 0.18 });
  k.box("plain", [0.86, 0.9, 0.03], [0, 4.55, 3.05], { color: 0x55584b }); for (let i = 0; i < 8; i++) k.box("plain", [0.3, 0.17, 0.02], [i % 2 ? 0.2 : -0.2, 4.25 + Math.floor(i / 2) * 0.2, 3.08], { color: 0x2d2f2a, edge: 0 });
  k.turned("paint", [[2.42, 0.0], [2.44, 0.62], [2.62, 0.62], [2.75, 0.4]], { z: 2.55, sides: 32 }).turned("plain", [[2.41, 0], [2.42, 0.56]], { z: 2.55, color: 0xb9baa8, sides: 32 });
  const up = s.raised ? 0 : 82; const p = new Kit(0); p.box("paint", [2.6, 0.22, 0.75], [0, 0, 0.1], { edge: 0.06 }); for (let i = 0; i < 12; i++) p.box("plain", [0.05, 0.03, 0.62], [-1.15 + i * 0.21, -0.12, 0.16], { color: 0x6c705f, edge: 0 }); k.box("paint", [0.35, 0.4, 0.3], [0, 5.15, 3.05]).put(p.build(), at(0, 5.15, 3.32, L, up)); k.ball("glass", [0.85, 2.95, 3.12], 0.14, {}).box("paint", [0.3, 0.3, 0.16], [0.85, 3.0, 2.98]);
  return done(k, L, 3.3);
};
function truckTor(k: Kit): void { for (const y of [1.2, 3.0, 4.9, 6.4]) k.wheel(1.35, y, 0, 0.6, 0.42, { both: true, rim: 0x5d6359 }); side(k, "paint", [[0.0, 0.9], [0.1, 1.3], [0.7, 1.75], [7.4, 1.75], [7.5, 0.9], [7.0, 0.65], [0.5, 0.65]], -1.4, 1.4, { edge: 0.04 }); k.box("metal", [2.2, 0.04, 0.42], [0, 0.34, 1.32], { color: GLASS, up: 44 }); }

// ------------------------------------------------------------------ the list
const CANBOX = 0x9fa58a;
const s300 = (t: Truck, o: Partial<Tubes> = {}, radar = false): Make => boxed(t, { n: 2, rows: 2, r: 0.5, len: 7.9, gap: 1.08, row: 1.02, rings: 6, ...o }, { up: 90, y: t.len + 0.35, z: 0.12, more: (k, s) => { if (radar) face(k, 1.6, 1.4, 0, 3.6, 2.7, s.raised ? 25 : 90); k.box("paint", [2.4, 0.9, 1.0], [0, (t.cab === "maz" || t.cab === "low" ? 3.2 : 3.3), 1.55], { edge: 0.06 }); } });
const upright = (t: Truck, n: number, rows: number, r: number, len: number, o: Partial<Tubes> = {}): Make => boxed(t, { n, rows, r, len, ...o }, { up: 90, y: t.len + 0.1, z: 0.2, more: (k) => generator(k, (t.cab === "crew" ? 3.75 : 2.75), t.deck ?? 1.46, 1.05, 1.1, 1.0) });
const sea = (t: Truck, id: string, n: number, rows: number, up = 30, square = false): Make => { const z = shotOf(id)!, r = Math.max(z.r + 0.12, 0.26), len = z.len + 0.35; return boxed(t, { n, rows, r, len, square, gap: r * 2 + 0.1 }, { up, y: t.len - 0.15, z: 0.35, swivel: true }); };
const one = (id: string, t: Truck): Make => { const z = shotOf(id)!; return boxed(t, { n: 1, rows: 1, r: z.r + 0.22, len: Math.min(z.len + 0.6, t.len - 1), rings: 7 }, { up: 89, y: t.len + 0.3, z: 0.05 }); };
const cruiseTruck = (t: Truck, n: number, r: number, len: number, up: number, o: Partial<Tubes> = {}): Make => boxed(t, { n, rows: 1, r, len, ...o }, { up, y: t.len - 0.05, z: 0.25 });
const rockets = (t: Truck, b: Tubes, up = 45, two?: number, y?: number): Make => boxed(t, { open: true, rings: 2, ...b }, { up, y: y ?? t.len - 0.3, z: 0.42, swivel: true, ...(two ? { two } : {}) });
/** Four big boxes on a trailer behind a tractor. */
const patriot = (n: number): Make => (s) => {
  const L = 15.8, k = new Kit(L), t: Truck = { len: 7.4, w: 1.24, r: 0.64, ww: 0.42, cab: "hemtt", axles: [1.35, 2.85, 5.2, 6.65], deck: 1.5, bed: [5.0, 7.4] };
  truck(k, t); k.box("paint", [2.3, 9.2, 0.26], [0, 11.0, 1.42], { edge: 0.03 }).box("plain", [0.3, 8, 0.3], [0.5, 11.2, 1.14], { both: true, color: FRAME }); for (const y of [13.2, 14.6]) k.wheel(1.06, y, 0, 0.55, 0.42, { both: true, rim: 0x5d6359 });
  generator(k, 8.2, 1.68, 1.05, 1.6, 1.0); k.box("paint", [1.9, 1.2, 0.55], [0, 13.6, 1.68], { edge: 0.05 });
  const up = s.raised ? 38 : 0, l = 6.1, b = n === 4 ? tubes({ n: 2, rows: 2, r: 0.53, len: l, square: true, gap: 1.12, row: 1.1, rings: 5, lid: 0x9b9a84 }) : tubes({ n: 2, rows: 2, r: 0.53, len: l, square: true, gap: 1.12, row: 1.1, rings: 3, lid: 0x9b9a84 });
  raise(k, b, l, 0, 15.2, 2.05, up);
  if (n > 4) { const p = new Kit(l); for (let a = 0; a < 4; a++) for (let c = 0; c < 4; c++) p.disc("plain", [(a - 1.5) * 0.53 + (a > 1 ? 0.03 : -0.03), -0.04, 0.27 + c * 0.53 + (c > 1 ? 0.03 : 0)], 0.19, { color: 0x4f5146 }); raise(k, p.build(), l, 0, 15.2, 2.05, up); }
  if (s.raised) k.bar("metal", [0.6, 10.2, 1.7], [0.6, 12.2, 3.6], 0.09, { both: true, color: 0xa4a9ab }); legs(k, 1.35, [9.4, 15.2], 1.2, !!s.raised);
  return done(k, L);
};
const rail = (len: number, w: number, load: (k: Kit, s: State) => void): Make => (s) => { const k = new Kit(len); load(k, s); return done(k, len, w); };
const hawk: Make = rail(5.2, 2.6, (k, s) => { trailer(k, 3.6, 0.95, 0.95, [1.8], 0.42); const m = onRail("hawk", { beam: 0.55 }); k.bar("paint", [0, 2.0, 0.95], [0, 2.0, 1.5], 0.55); for (const x of [-0.9, 0, 0.9]) { raise(k, m.built, m.len, x, 2.0, x ? 1.85 : 2.3, s.raised ? 40 : 4, 0.4); k.bar("paint", [0, 2.0, 1.4], [x, 2.0, x ? 1.85 : 2.2], 0.12); } legs(k, 1.1, [0.5, 3.2], 0.7, true); });
const s75: Make = rail(10.8, 3.2, (k, s) => { k.bar("paint", [0, 7.2, 0.1], [0, 7.2, 1.0], 1.0, { r2: 0.7 }); for (const a of [35, 145, 215, 325]) { const x = Math.cos((a * Math.PI) / 180) * 2, y = Math.sin((a * Math.PI) / 180) * 2; k.bar("paint", [0, 7.2, 0.35], [x, 7.2 + y, 0.18], 0.13).bar("plain", [x, 7.2 + y, 0], [x, 7.2 + y, 0.12], 0.3, { color: FRAME }); } const m = onRail("s-75", { beam: 0.62, lift: 0.3 }); raise(k, m.built, m.len, 0, 8.0, 1.8, s.raised ? 45 : 3, 0.2); k.box("paint", [0.2, 0.9, 1.1], [0.42, 7.9, 0.9], { both: true }); side(k, "paint", [[8.9, 0.6], [6.0, 0.9], [6.4, 1.5], [9.6, 1.5]], -0.45, 0.45, { edge: 0.03 }); });
const s125: Make = rail(6.8, 4.4, (k, s) => { k.bar("paint", [0, 4.0, 0], [0, 4.0, 0.9], 1.15, { r2: 0.8 }).box("paint", [3.4, 0.6, 0.6], [0, 4.2, 0.9], { edge: 0.08 }); for (const a of [40, 140, 220, 320]) k.bar("plain", [Math.cos((a * Math.PI) / 180) * 1.0, 4.0 + Math.sin((a * Math.PI) / 180) * 1.0, 0.1], [Math.cos((a * Math.PI) / 180) * 2.1, 4.0 + Math.sin((a * Math.PI) / 180) * 2.1, 0.06], 0.1, { color: FRAME }); const m = onRail("s-125", { beam: 0.62, lift: 0.16 }); for (const x of [-1.62, -0.54, 0.54, 1.62]) { raise(k, m.built, m.len, x, 4.2, 2.0, s.raised ? 40 : 3, 0.38); k.box("paint", [0.2, 0.4, 0.6], [x, 4.2, 1.4]); } });
const pantsir: Make = (s) => {
  const t: Truck = { len: 9.3, w: 1.25, r: 0.6, cab: "tall", axles: [1.45, 3.3, 6.4, 7.8], deck: 1.55 }, k = new Kit(t.len); truck(k, t); k.box("paint", [2.4, 3.2, 1.0], [0, 4.0, 1.55], { edge: 0.05 });
  k.bar("paint", [0, 7.1, 1.55], [0, 7.1, 1.85], 0.95).block("paint", 0.85, 6.1, 8.3, 1.85, 3.0, { in: [0.12, 0.35, 0.15], cut: 0.12 }); const up = s.raised ? 35 : 3;
  const t6 = tubes({ n: 3, rows: 2, r: 0.095, len: 3.2, gap: 0.22, row: 0.24, rings: 3 }); raise(k, t6, 3.2, 1.35, 8.1, 2.45, up); raise(k, t6, 3.2, -1.35, 8.1, 2.45, up);
  for (const x of [0.95, 1.08]) for (const sx of [1, -1]) { const a = (up * Math.PI) / 180; k.bar("metal", [sx * x, 7.2, 2.2], [sx * x, 7.2 - Math.cos(a) * 2.6, 2.2 + Math.sin(a) * 2.6], 0.03, { color: 0x3a3c3d }); }
  k.box("paint", [1.5, 0.5, 0.4], [0, 7.1, 2.15], { edge: 0.05 }).hull("plain", [[5.55, 0.3, 0.3, 0.3, 2.4, 2.6], [5.75, 0.42, 0.42, 0.42, 2.4, 2.6], [6.4, 0.42, 0.42, 0.42, 2.4, 2.6]], { color: 0xc9c9ba }); face(k, 1.5, 0.7, 0, 7.9, 3.15, s.raised ? 15 : 85); k.box("paint", [0.3, 0.3, 0.3], [0, 7.9, 2.95]);
  legs(k, 1.25, [5.3, 8.8], 0.95, !!s.raised); return done(k, t.len);
};
const fm90: Make = (s) => {
  const L = 6.2, k = new Kit(L); for (const y of [1.2, 4.9]) k.wheel(1.15, y, 0, 0.6, 0.38, { both: true, rim: 0x5d6359 }); side(k, "paint", [[0, 0.8], [0.15, 1.3], [0.9, 1.75], [6.1, 1.75], [6.2, 0.9], [5.8, 0.6], [0.5, 0.6]], -1.33, 1.33, { edge: 0.04 }); k.box("metal", [2.0, 0.04, 0.42], [0, 0.52, 1.36], { color: GLASS, up: 58 });
  k.bar("paint", [0, 3.4, 1.75], [0, 3.4, 2.0], 0.8).box("paint", [0.8, 1.3, 0.8], [0, 3.5, 2.0], { edge: 0.08 }); dish(k, 0, 2.75, 2.55, 0.55, { up: s.raised ? 20 : 0 }); const t = tubes({ n: 2, rows: 2, r: 0.19, len: 3.1, gap: 0.42, row: 0.42, square: true, rings: 3 }); for (const x of [0.92, -0.92]) raise(k, t, 3.1, x, 4.9, 2.0, s.raised ? 25 : 2);
  return done(k, L);
};
const ironDome: Make = (s) => { const L = 5.2, k = new Kit(L); trailer(k, L, 1.2, 1.1, [2.2, 3.4], 0.48); generator(k, 0.75, 1.1, 1.0, 1.1, 0.9); const b = tubes({ n: 5, rows: 4, r: 0.17, len: 3.25, gap: 0.42, row: 0.42, square: true, rings: 2, lid: 0x5b5e52 }); raise(k, b, 3.25, 0, 4.9, 1.45, s.raised ? 72 : 12); k.bar("metal", [0.8, 2.3, 1.1], [0.8, 4.2, 2.2], 0.09, { both: true, color: 0xa4a9ab }); legs(k, 1.35, [0.4, 4.8], 0.95, !!s.raised); return done(k, L); };
const tower = (n: number, rows: number, r: number, len: number, square: boolean, L = 11): Make => (s) => { const k = new Kit(L); trailer(k, L, 1.25, 1.35, [L - 3.6, L - 2.3, L - 1.0], 0.52); generator(k, 1.2, 1.35, 1.1, 1.8, 1.3); raise(k, tubes({ n, rows, r, len, square, rings: 5 }), len, 0, L + 0.1, 1.7, s.raised ? 86 : 0); if (s.raised) k.bar("metal", [0.7, L * 0.55, 1.4], [0.7, L - 0.2, 1.7 + len * 0.45], 0.1, { both: true, color: 0xa4a9ab }); legs(k, 1.4, [2.6, L - 0.3], 1.1, !!s.raised); return done(k, L); };

/** One pod with six tubes for HIMARS and M270. Pods with ATACMS or PrSM look much the same from outside. */
const POD: Tubes = { n: 3, rows: 2, r: 0.15, len: 4.1, gap: 0.33, row: 0.4, rings: 2, frame: true, color: 0xe6e6e6 };
/** The box of a HIMARS or M270 launcher: armour plates beside the pods, and a roof. It turns with the pods, but nothing leaves through it. */
function shell(k: Kit, plates: readonly number[], w: number, y: number, z: number, up: number): void {
  const a = (up * Math.PI) / 180, turn = (x: number) => at(x, y - Math.cos(a) * 2.1, z + Math.sin(a) * 2.1, k.len, up), side = new Kit(4.2), roof = new Kit(4.2);
  side.box("paint", [0.09, 4.2, 0.92], [0, 2.1, -0.04], { edge: 0.02 });
  roof.box("paint", [w, 4.2, 0.07], [0, 2.1, 0.88], { edge: 0.02 }).box("paint", [w, 0.12, 0.1], [0, 0.1, -0.1], { edge: 0.02 }).box("paint", [w, 0.12, 0.1], [0, 4.1, -0.1], { edge: 0.02 });
  const plate = side.build();
  for (const x of plates) k.put(plate, turn(x));
  k.put(roof.build(), turn(0));
}
/** One pod in an armoured box that turns, on a truck with an armoured cab. It fires without legs on the ground. */
const himars: Make = (s) => {
  const t: Truck = { ...FMTV, len: 7.0 }, k = new Kit(t.len), up = s.raised ? 48 : 0, z = 1.84, y = 6.85;
  truck(k, t);
  k.bar("paint", [0, 5.5, 1.42], [0, 5.5, z - 0.16], 0.85).box("paint", [1.6, 2.2, 0.16], [0, 5.6, z - 0.2], { edge: 0.03 });
  raise(k, tubes(POD), 4.1, 0, y, z, up);
  shell(k, [0.6, -0.6], 1.3, y, z, up);
  // Spare wheel and boxes between the cab and the pod.
  k.box("paint", [1.9, 0.5, 0.75], [0, 2.35, 1.42], { edge: 0.04 });
  if (up) k.bar("metal", [0.4, 5.0, z - 0.1], [0.4, 5.5, z + 1.3], 0.08, { both: true, color: 0xa4a9ab });
  return done(k, t.len);
};
/** Two pods side by side in an armoured box that turns, on the tracks of an infantry fighting vehicle, with a cab for three in front. */
const m270: Make = (s) => {
  const L = 6.97, k = new Kit(L), up = s.raised ? 48 : 0, z = 1.78;
  carrier(k, L, 1.48, 1.3, 6, 0.31, { nose: 0.75 });
  k.block("paint", 1.22, 0.3, 2.1, 1.3, 2.52, { in: [0.08, 0.28, 0.1], cut: 0.08 });
  for (const x of [-0.72, 0, 0.72]) k.box("metal", [0.56, 0.04, 0.42], [x, 0.4, 1.86], { color: GLASS, up: 16 }).box("paint", [0.62, 0.1, 0.05], [x, 0.38, 2.3], { edge: 0.01 });
  k.box("paint", [0.5, 0.06, 0.8], [1.2, 1.25, 1.5], { both: true, edge: 0.02 });
  k.bar("paint", [0, 5.0, 1.3], [0, 5.0, z - 0.06], 1.0).box("paint", [2.6, 2.6, 0.16], [0, 5.3, z - 0.16], { edge: 0.03 });
  const pod = tubes(POD);
  for (const x of [0.6, -0.6]) raise(k, pod, 4.1, x, 6.85, z, up);
  shell(k, [1.24, 0, -1.24], 2.56, 6.85, z, up);
  if (up) k.bar("metal", [0.35, 5.0, z - 0.1], [0.35, 5.5, z + 1.3], 0.09, { both: true, color: 0xa4a9ab });
  return done(k, L, 2.97);
};

export const LAUNCHERS: Readonly<Record<string, Make>> = {
  // Iran, Yemen: ordinary-looking trucks carry the short missiles, heavy ones and trailers the long ones.
  "fateh-110": tel("fateh-110", { ...CIVIL, len: 9.9 }, { up: 55, lift: 0.2 }), zolfaghar: tel("zolfaghar", { ...CIVIL, len: 11.2, axles: [1.45, 7.9, 9.25] }, { up: 55, lift: 0.2 }), dezful: tel("dezful", { ...CIVIL, len: 11.2, axles: [1.45, 7.9, 9.25] }, { up: 55, lift: 0.2 }), "fattah-1": tel("fattah-1", { ...CIVIL, len: 12.6, axles: [1.45, 7.9, 9.25, 10.6] }, { up: 60, lift: 0.2 }), "kheibar-shekan": tel("kheibar-shekan", { ...CIVIL, len: 11.6, axles: [1.45, 8.3, 9.65] }, { up: 60, lift: 0.2 }), "palestine-2": tel("palestine-2", { ...CIVIL, len: 11.8, axles: [1.45, 8.3, 9.65] }, { up: 60, lift: 0.2 }),
  "qiam-1": tel("qiam-1", { ...CIVIL, len: 12.4, axles: [1.45, 8.6, 9.95, 11.3] }), "burkan-3": tel("burkan-3", { ...CIVIL, len: 12.6, axles: [1.45, 8.6, 9.95, 11.3] }), ...Object.fromEntries(["shahab-3", "ghadr", "emad", "toufan", "sejjil", "khorramshahr"].map((id) => { const l = shotOf(id)!.len; return [id, tel(id, { ...CIVIL, len: l + 2.4, w: 1.28, axles: [1.45, 5.0, 6.3, l - 0.9, l + 0.45, l + 1.8] }, { lift: 0.1 })]; })),
  hoveyzeh: cruiseTruck({ ...CIVIL, len: 10.4, axles: [1.45, 6.6, 7.95] }, 1, 0.5, 7.6, 35, { square: true }), paveh: cruiseTruck({ ...CIVIL, len: 10.4, axles: [1.45, 6.6, 7.95] }, 3, 0.36, 7.2, 35, { square: true }), "quds-4": cruiseTruck({ ...CIVIL, len: 10.2, axles: [1.45, 6.6, 7.95] }, 1, 0.5, 7.0, 35, { square: true }), "abu-mahdi": cruiseTruck({ ...CIVIL, len: 10.4, axles: [1.45, 6.6, 7.95] }, 2, 0.42, 7.3, 35, { square: true }), noor: sea(T6C, "noor", 3, 1),
  "fajr-5": rockets({ ...CIVIL, len: 10.2, axles: [1.45, 6.6, 7.95] }, { n: 2, rows: 2, r: 0.2, len: 6.6, gap: 0.5, row: 0.48 }), grad: rockets(URAL, { n: 10, rows: 4, r: 0.067, len: 3.0, gap: 0.165, row: 0.165 }, 45), smerch: rockets({ ...MAZ543, len: 12.1 }, { n: 4, rows: 3, r: 0.17, len: 7.8, gap: 0.42, row: 0.42 }, 45), pinaka: rockets({ ...T8, len: 9.6 }, { n: 2, rows: 3, r: 0.13, len: 5.0, gap: 0.34, row: 0.32 }, 45, 0.62), "fatah-1": rockets({ ...T8, len: 10.6 }, { n: 2, rows: 2, r: 0.19, len: 7.0, gap: 0.45, row: 0.45 }, 45, 0.55), "a-100": rockets(WS, { n: 5, rows: 2, r: 0.18, len: 7.5, gap: 0.45, row: 0.45 }, 45), "phl-16": boxed(WS, { n: 2, rows: 2, r: 0.27, len: 8.2, gap: 0.58, row: 0.58, rings: 5 }, { up: 50, y: 11.8, z: 0.35, two: 0.66, swivel: true }), polonez: boxed(MZKT, { n: 2, rows: 2, r: 0.25, len: 7.6, gap: 0.56, row: 0.56, square: true, rings: 4 }, { up: 50, y: 12.3, z: 0.35, two: 0.62, swivel: true }),
  himars, m270, "ctm-290": boxed({ ...T8, len: 9.8 }, { n: 1, rows: 1, r: 0.5, len: 5.6, square: true, rings: 4 }, { up: 50, y: 9.6, z: 0.35, two: 0.62, swivel: true }), "fatah-2": boxed({ ...T8, len: 10.8 }, { n: 1, rows: 1, r: 0.45, len: 7.8, square: true, rings: 5 }, { up: 60, y: 10.8, z: 0.25, two: 0.6 }), "fp-7": tel("fp-7", { ...T6, len: 9.6 }, { up: 60, lift: 0.25 }), sapsan: tel("sapsan", { ...ASTROLOG, cab: "tall" }, { lift: 0.1 }),
  "iskander-m": tel("iskander-m", ASTROLOG, { lift: 0.0 }), "iskander-k": boxed(ASTROLOG, { n: 1, rows: 1, r: 0.36, len: 7.2, rings: 6 }, { up: 90, y: 11.9, z: 0.1, two: 0.5 }), "kn-23": tel("kn-23", { ...ASTROLOG, len: 12.6 }, { lift: 0.0 }), "df-11a": tel("df-11a", WS), "df-15b": tel("df-15b", WS), "df-16": tel("df-16", { ...WS10, len: 13.6 }), "df-17": tel("df-17", { ...WS10, len: 15 }), "df-21d": one("df-21d", { ...WS10, len: 14.8 }), "df-26": tel("df-26", WS12),
  "cj-10": cruiseTruck(WS, 3, 0.4, 8.0, 40), oniks: cruiseTruck(MZKT, 2, 0.48, 8.9, 88), "kh-35": boxed(MZKT, { n: 4, rows: 2, r: 0.3, len: 5.0, gap: 0.68, row: 0.68 }, { up: 32, y: 12.2, z: 0.3, swivel: true }), nsm: sea({ ...T6, cab: "tall" }, "nsm", 2, 2, 30, true), "rbs-15-coast": sea({ ...T8, len: 9.6 }, "rbs-15", 2, 2, 25, true), "blue-spear": sea(T8, "blue-spear", 2, 2, 25, true), "yj-12b": cruiseTruck(WS, 3, 0.46, 7.6, 32, { square: true }), "hsiung-feng-2e": cruiseTruck({ ...T8, len: 11 }, 4, 0.33, 6.6, 35, { square: true }), "hsiung-feng-3": cruiseTruck({ ...T8, len: 11 }, 2, 0.45, 7.0, 25, { square: true }), "type-12": boxed(T8, { n: 3, rows: 2, r: 0.27, len: 5.3, gap: 0.62, row: 0.6, square: true }, { up: 40, z: 0.3, swivel: true }), brahmos: cruiseTruck({ ...T8, len: 11.5, axles: [1.45, 3.2, 8.2, 9.6] }, 3, 0.4, 8.9, 88), "brahmos-land": cruiseTruck({ ...T8, len: 11.5, axles: [1.45, 3.2, 8.2, 9.6] }, 3, 0.4, 8.9, 88), typhon: boxed({ ...HEMTT, len: 13, axles: [1.35, 2.85, 9.6, 11.0] }, { n: 2, rows: 2, r: 0.36, len: 7.0, gap: 0.78, row: 0.78, square: true, rings: 4 }, { up: 88, y: 13, z: 0.25 }), "fatah-4": cruiseTruck(T8, 3, 0.36, 7.4, 40, { square: true }), zarb: sea(T8, "zarb", 3, 1, 25, true), neptune: sea({ ...T8, len: 9.8 }, "neptune", 2, 2, 20, true), "neptune-long": sea({ ...T8, len: 10.4 }, "neptune-long", 2, 2, 20, true), "harpoon-coast": sea({ ...T6 }, "harpoon-coast", 2, 1, 35, true), "p-15m": cruiseTruck({ ...T8, len: 9.8 }, 1, 0.8, 7.0, 15, { square: true }),
  flamingo: rail(13.5, 6, (k, s) => { trailer(k, 13.2, 1.1, 0.95, [9.6, 10.9], 0.42); const m = onRail("flamingo", { beam: 0.7, lift: 0.3 }); raise(k, m.built, m.len, 0, 12.9, 1.3, s.raised ? 13 : 2); if (s.raised) k.bar("metal", [0.5, 5.0, 0.95], [0.5, 5.2, 2.9], 0.08, { both: true, color: 0xa4a9ab }); legs(k, 1.2, [0.8, 12.6], 0.75, true); }),
  // Air defence
  "arrow-2": tower(3, 2, 0.46, 7.4, true), "arrow-3": tower(3, 2, 0.46, 7.6, true), "davids-sling": tower(6, 2, 0.2, 5.3, false, 9.5), "barak-8": tower(4, 2, 0.24, 4.9, true, 8.6), "iron-dome": ironDome, "patriot-pac3": patriot(16), "patriot-pac2": patriot(4),
  thaad: boxed({ ...HEMTT, len: 12, axles: [1.35, 2.85, 8.2, 9.6] }, { n: 4, rows: 2, r: 0.24, len: 6.6, gap: 0.56, row: 0.6, color: CANBOX, rings: 5 }, { up: 80, y: 11.9, z: 0.3 }), nasams: boxed({ ...T6, len: 8.6, axles: [1.45, 5.6, 7.0] }, { n: 3, rows: 2, r: 0.24, len: 3.9, gap: 0.6, row: 0.6, square: true, rings: 2 }, { up: 30, y: 8.0, z: 0.55, swivel: true }), spyder: boxed(T8, { n: 4, rows: 1, r: 0.19, len: 4.1, gap: 0.5, rings: 3 }, { up: 30, z: 0.6, swivel: true }), "iris-t-slm": upright(T8, 4, 2, 0.19, 4.2), camm: upright({ ...T8, len: 9.8 }, 4, 2, 0.17, 3.7, { square: true }), "km-sam": upright(T8, 4, 2, 0.24, 5.2), "type-03": upright({ ...T8, w: 1.3, r: 0.68, cab: "low", len: 10.6 }, 3, 2, 0.32, 5.4, { square: true }), "samp-t": upright(T8, 4, 2, 0.25, 5.3, { square: true }), mrsam: upright(T8, 4, 2, 0.23, 4.9, { square: true }), "sky-bow-3": upright({ ...T8, len: 11 }, 2, 2, 0.36, 6.1, { square: true }),
  "s-400": s300(MZKT), "s-300pmu2": s300(MAZ543), "s-300ps": s300(MAZ543), "hq-9b": s300({ ...WS, len: 11.6 }, { r: 0.42, len: 7.4, gap: 0.94, row: 0.9 }), "hq-9p": s300({ ...WS, len: 11.6 }, { r: 0.42, len: 7.4, gap: 0.94, row: 0.9 }), "hq-22": s300({ ...WS, len: 11.6 }, { r: 0.42, len: 7.2, gap: 0.94, row: 0.9, square: true }), "hq-16": upright({ ...T8, len: 10.2 }, 3, 2, 0.3, 6.0), "bavar-373": s300({ ...WS10, cab: "tall", len: 12.6, axles: [1.6, 3.4, 6.8, 8.6, 10.4] }, { r: 0.46, len: 7.4, gap: 1.0, row: 0.98, square: true }),
  "khordad-3": (s) => { const t: Truck = { ...WS, cab: "tall", len: 10.6, axles: [1.6, 3.6, 7.2, 9.0] }, k = new Kit(t.len); truck(k, t); k.bar("paint", [0, 6.4, 1.6], [0, 6.4, 1.95], 1.1).block("paint", 0.95, 5.2, 7.6, 1.95, 2.6, { in: [0.1, 0.25, 0.15], cut: 0.1 }); face(k, 1.7, 0.95, 0, 4.85, 1.95, s.raised ? 18 : 4); const m = onRail("khordad-3", { beam: 0.6 }); for (const x of [-0.8, 0, 0.8]) { raise(k, m.built, m.len, x, 6.7, 3.2, s.raised ? 40 : 4, 0.4); k.box("paint", [0.2, 0.5, 0.7], [x, 6.7, 2.55]); } legs(k, 1.5, [4.6, 10.2], 1.1, !!s.raised); return done(k, t.len); },
  "s-300vm": tracked(12.4, 1.7, 1.9, 7, (k, s) => { raise(k, tubes({ n: 2, rows: 1, r: 0.55, len: 9.6, gap: 1.2, rings: 7 }), 9.6, 0, 12.3, 2.0, s.raised ? 90 : 0); k.box("paint", [2.8, 1.6, 0.9], [0, 2.4, 1.9], { edge: 0.1 }); dish(k, 0, 3.0, s.raised ? 4.6 : 3.2, 0.7, { up: 10 }); if (s.raised) k.bar("paint", [0, 3.2, 2.7], [0, 3.2, 4.4], 0.14); }, 0.4),
  "buk-m1": buk("buk-m1"), "buk-m3": buk("buk-m3", true), kub: kubBody("kub", 3), akash: kubBody("akash", 3), hawk, "s-75": s75, "s-125": s125, "pechora-2m": (s) => { const t: Truck = { ...T8, len: 9.8, cab: "maz", w: 1.45, r: 0.66 }, k = new Kit(t.len); truck(k, t); k.bar("paint", [0, 6.8, 1.6], [0, 6.8, 2.1], 0.9).box("paint", [2.2, 0.6, 0.5], [0, 7.0, 2.1], { edge: 0.08 }); const m = onRail("s-125", { beam: 0.62, lift: 0.16 }); for (const x of [-0.95, 0.95]) { raise(k, m.built, m.len, x, 7.0, 3.05, s.raised ? 40 : 3, 0.38); k.box("paint", [0.2, 0.4, 0.6], [x, 7.0, 2.5]); } legs(k, 1.45, [4.5, 9.4], 1.1, !!s.raised); return done(k, t.len); },
  "tor-m1": tor(), "tor-m2": tor(), "hq-17": tor(true), "pantsir-s1": pantsir, "fm-90": fm90,
  "interceptor-drones": (s) => {
    const L = 3.4, k = new Kit(L), drone = (kk: Kit, x: number, y: number, z: number, up: number) => { const d = new Kit(0.4); d.turned("plain", [[0, 0.004], [0.05, 0.045], [0.14, 0.062], [0.3, 0.055], [0.4, 0.03]], { color: 0x3d4347, soft: true }); for (const a of [45, 135, 225, 315]) { const c = Math.cos((a * Math.PI) / 180), q = Math.sin((a * Math.PI) / 180); d.blade("plain", [[c * 0.05, q * 0.05, 0.2, 0.3, 0.012], [c * 0.16, q * 0.16, 0.24, 0.31, 0.01]], { color: 0x565d61 }).bar("metal", [c * 0.165, 0.2, q * 0.165], [c * 0.165, 0.29, q * 0.165], 0.016).turned(s.flying ? "blur" : "plain", s.flying ? [[0.19, 0.09], [0.191, 0]] : [[0.19, 0.0], [0.191, 0.012]], { x: c * 0.165, z: q * 0.165, color: 0x15171a }); if (!s.flying) d.box("plain", [0.18, 0.006, 0.02], [c * 0.165, 0.19, q * 0.165 - 0.01], { color: 0x15171a, edge: 0 }); } d.ball("glass", [0, 0.01, 0], 0.03); kk.put(d.build(), at(x, y, z, kk.len, up)); };
    if (s.flying) { const f = new Kit(0.4); drone(f, 0, 0.2, 0, 0); return done(f, 0.4, 0.45); }
    for (const [x, y] of [[-0.7, 0.8], [0, 0.6], [0.7, 0.8]] as const) { k.box("plain", [0.34, 0.34, 0.05], [x, y, 0], { color: 0x4a4f45 }); drone(k, x, y, 0.27, 90); }
    k.box("paint", [0.8, 0.5, 0.45], [1.2, 2.2, 0], { edge: 0.04 }).box("plain", [0.5, 0.04, 0.32], [1.2, 2.1, 0.5], { color: 0x1a2024, up: 15 }); soldier(k, 0.35, 2.5, 0, "stand", { arms: "hold" }); soldier(k, -0.7, 2.7, 0, "kneel", { arms: "hold", turn: -12 }); return done(k, L, 2.8);
  },
  // Radars
  "tpy-2": (s) => { const L = 12.8, k = new Kit(L); trailer(k, L, 1.3, 1.35, [9.6, 10.8, 12.0], 0.52); generator(k, 10.4, 1.35, 1.2, 4.2, 1.9); const p = new Kit(0); p.box("paint", [2.55, 0.9, 5.2], [0, 0.45, 0], { edge: 0.08 }).box("plain", [2.2, 0.03, 4.4], [0, -0.01, 0.4], { color: 0xb9b19a, edge: 0.01 }); k.put(p.build(), at(0, s.raised ? 4.6 : 7.4, s.raised ? 1.4 : 2.6, L, s.raised ? 35 : 88)); k.bar("metal", [0.9, 7.6, 1.4], [0.9, s.raised ? 6.8 : 7.4, s.raised ? 4.2 : 1.8], 0.12, { both: true, color: 0xa4a9ab }); legs(k, 1.45, [0.8, 5.2, 12.4], 1.1, true); return done(k, L); },
  "green-pine": (s) => { const L = 13, k = new Kit(L); trailer(k, L, 1.3, 1.35, [9.8, 11.0, 12.2], 0.52); k.bar("paint", [0, 5.6, 1.35], [0, 5.6, 2.2], 1.1); const p = new Kit(0); p.box("paint", [9.2, 0.7, 3.0], [0, 0.35, 0], { edge: 0.06 }).box("plain", [8.8, 0.03, 2.7], [0, -0.01, 0.15], { color: 0xa9a68f, edge: 0.01 }); for (let i = 1; i < 12; i++) p.box("plain", [0.03, 0.03, 2.7], [-4.4 + i * 0.733, -0.025, 0.15], { color: 0x6f6d5c, edge: 0 }); for (const x of [3.1, 1.0]) p.box("paint", [0.2, 0.5, 2.8], [x, 0.9, 0.1], { both: true, edge: 0.02 }); k.put(p.build(), at(0, 5.0, 2.2, L, s.raised ? 25 : 8)); generator(k, 11.2, 1.35, 1.2, 2.8, 2.0); legs(k, 1.45, [0.6, 9.0, 12.6], 1.1, true); return done(k, L, 9.2); },
  "voronezh-dm": () => { const L = 34, k = new Kit(L); side(k, "plain", [[0, 0], [10.5, 33], [15, 33], [15, 12], [33, 12], [33, 0]], -18, 18, { color: 0xd9dcdc, edge: 0.1 }); const tilt = Math.atan2(10.5, 33); for (let a = 0; a < 6; a++) for (let c = 0; c < 6; c++) { const h = 3 + c * 4.9, p = new Kit(0); p.box("plain", [5.2, 0.2, 4.5], [0, -0.1, 0], { color: 0xaeb7bc, edge: 0.05 }); k.put(p.build(), at((a - 2.5) * 5.6, (h / 33) * 10.5 - 0.12, h, L, (tilt * 180) / Math.PI)); } building(k, 15.5, 33, 17.9, 0, 12, 5); k.box("plain", [14, 9, 4], [0, 42, 0], { color: 0xc3c7c6 }); fence(k, 30, -14, 50); return done(k, L, 60); },
  "leshan-radar": () => paws(0xd6d3c8), "china-lpar": () => paws(0xc9cfd2, 1.15),
  "aegis-ashore": () => { const L = 30, k = new Kit(L); k.box("plain", [30, 30, 6], [0, 15, 0], { color: 0xc9cbc7, edge: 0.05 }); building(k, 0, 30, 15, 0, 6, 1); const foot = (r: number, c: number): [number, number][] => [[-r + c, 15 - r], [r - c, 15 - r], [r, 15 - r + c], [r, 15 + r - c], [r - c, 15 + r], [-r + c, 15 + r], [-r, 15 + r - c], [-r, 15 - r + c]]; k.slab("plain", foot(9.5, 5.2), 6, 19, { color: 0xd8dad7, top: foot(7.4, 4.2) }); for (const a of [45, 135, 225, 315]) { const p = new Kit(0); p.turned("plain", [[0, 0], [0, 2.1], [0.2, 2.15]], { color: 0x7c8488, sides: 8 }); const r = 10.2, x = Math.sin((a * Math.PI) / 180) * r, y = 15 - Math.cos((a * Math.PI) / 180) * r; k.put(p.build(), at(x, y, 12.8, L, 12, a)); } k.bar("plain", [0, 15, 19], [0, 15, 27], 0.5, { color: 0xb9bdbc, r2: 0.2 }); for (const x of [-3.2, 3.2]) dish(k, x, 13, 20.6, 1.2, { up: 20 }); fence(k, 34, -18, 48); return done(k, L, 60); },
};
function building(k: Kit, y0: number, y1: number, w: number, z0: number, z1: number, floors: number): void {
  for (let f = 0; f < floors; f++) for (let y = y0 + 1.6; y < y1 - 1; y += 2.6) k.box("metal", [0.06, 1.2, Math.min(1.3, ((z1 - z0) / floors) * 0.5)], [w + 0.02, y, z0 + ((z1 - z0) * (f + 0.36)) / floors], { both: true, color: GLASS, edge: 0 });
}
function fence(k: Kit, w: number, y0: number, y1: number): void {
  for (let y = y0; y <= y1; y += 4) k.bar("metal", [w, y, 0], [w, y, 2.4], 0.05, { both: true, color: 0x8f9496 });
  for (let x = -w; x <= w; x += 4) for (const y of [y0, y1]) k.bar("metal", [x, y, 0], [x, y, 2.4], 0.05, { color: 0x8f9496 });
  for (const z of [0.9, 1.7, 2.35]) { k.bar("metal", [w, y0, z], [w, y1, z], 0.025, { both: true, color: 0x8f9496 }); for (const y of [y0, y1]) k.bar("metal", [-w, y, z], [w, y, z], 0.025, { color: 0x8f9496 }); }
}
/** A large early-warning radar in a building with a slanted front. */
function paws(color: number, size = 1): Machine {
  const L = 32 * size, k = new Kit(L), t = 8.5 * size, h = 32 * size; side(k, "plain", [[0, 0], [t, h], [t + 9 * size, h], [L, 10 * size], [L, 0]], -15 * size, 15 * size, { color, edge: 0.1 });
  const p = new Kit(0), tilt = (Math.atan2(t, h) * 180) / Math.PI; p.turned("plain", [[-0.4, 0], [-0.4, 12.2 * size], [0.1, 12.6 * size]], { color: 0x5f676b, sides: 8 }).turned("plain", [[-0.45, 0], [-0.45, 11.2 * size]], { color: 0x848d90, sides: 40 }); for (let a = -7; a <= 7; a++) for (let c = -7; c <= 7; c++) if (Math.hypot(a, c) < 7.4) p.box("plain", [0.7 * size, 0.1, 0.7 * size], [a * 1.42 * size, -0.5, c * 1.42 * size - 0.35 * size], { color: 0x6a7276, edge: 0 });
  k.put(p.build(), at(0, t * 0.53, h * 0.53, L, tilt)); building(k, 12 * size, L, 15 * size, 0, 9 * size, 3); k.box("plain", [10, 7, 4], [22 * size, 20 * size, 0], { color: 0xbfc3c2 }); fence(k, 32 * size, -14 * size, 44 * size);
  return { kit: k, len: L, span: 64 * size };
}
