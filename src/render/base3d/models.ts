import * as THREE from "three";
import { designOf, type Design, type P, type Part } from "../icons";
import { box, loft, merge, plate, tube, upright, type Cut, type V3 } from "./shapes";

/**
 * 3D models of the equipment. Aircraft, missiles, drones and ships are raised from the same drawings in
 * metres as the map's icons (../icons.ts), so every type has its own real length, span and shape. Trucks,
 * launchers and tanks are put together from boxes and tubes.
 */
export interface Model {
  geometry: THREE.BufferGeometry;
  /** Metres: nose to tail, side to side, and how high the middle of the body is above the wheels. */
  length: number; span: number; sits: number;
  /** Where the engines blow out behind: [x, y, z, radius]. */
  nozzles: readonly (readonly [number, number, number, number])[];
}
export type Paint = "grey" | "sand" | "green" | "white" | "navy";
const BODY: Record<Paint, number> = { grey: 0x8d969d, sand: 0xb09c78, green: 0x58624a, white: 0xd7dadb, navy: 0x7f8b94 };
const DARK = 0x24282c, GLASS = 0x1a2630, RUBBER = 0x1c1d1e, STEEL = 0x5b6167;

/** Big aircraft have a round body; the bodies of the others are flatter than they are wide. */
const ROUND = new Set(["kc135", "rc135", "e3", "p8", "p1", "p3", "kq200", "kc46", "a330", "bizjet", "globaleye", "eitam", "c17", "c5", "e2", "b52", "h6", "mq9", "rq4", "twinboom", "u2"]);
const HIGH_WING = new Set(["c17", "c5", "b52", "e2", "twinboom", "kq200", "h6"]);
const SHIPS = new Set(["carrier", "ford", "lha", "lpd", "destroyer", "corvette", "frigate", "missileboat", "speedboat"]);
const SUBS = new Set(["submarine", "ssgn"]);
const ROCKETS = new Set(["ballistic", "rocket", "cruise", "jassm", "bomb", "arm", "interceptor", "torpedo"]);

const cache = new Map<string, Model>();
export function modelFor(id: string, coat: Paint = "grey", flying = false): Model {
  const { key, design } = designOf(id, flying);
  const parked = !flying, k = `${key}|${coat}|${parked}`;
  let m = cache.get(k);
  if (!m) cache.set(k, (m = make(key, design, coat, parked)));
  return m;
}
export function modelOfKey(key: string, design: Design, coat: Paint, parked: boolean): Model { return make(key, design, coat, parked); }
export const isShipModel = (id: string): boolean => { const k = designOf(id).key; return SHIPS.has(k) || SUBS.has(k); };
/** Trucks and launchers of the ground: everything that is not drawn from an aircraft, missile or ship. */
export const isVehicleModel = (id: string): boolean => designOf(id).key in VEHICLES;

function make(key: string, d: Design, coat: Paint, parked: boolean): Model {
  const v = VEHICLES[key];
  if (v) return { geometry: merge(v(BODY[coat], coat)), length: d.len, span: d.span, sits: 0, nozzles: [] };
  if (SHIPS.has(key)) return ship(key, d);
  if (SUBS.has(key)) return submarine(d);
  if (ROCKETS.has(key)) return rocket(key, d, coat);
  return craft(key, d, coat, parked);
}

const spread = (pts: readonly P[], i: 0 | 1) => { const v = pts.map((p) => p[i]); return [Math.min(...v), Math.max(...v)] as const; };
/** Both sides of a shape drawn on the right: right is -x. */
const sides = (pts: readonly P[], z: (y: number) => number): [number, number][][] => [pts.map(([x, y]) => [-x, z(y)]), pts.map(([x, y]) => [x, z(y)])];

function craft(key: string, d: Design, coat: Paint, parked: boolean): Model {
  const col = BODY[coat], round = ROUND.has(key), L = d.len, parts: THREE.BufferGeometry[] = [], nozzles: [number, number, number, number][] = [];
  const Z = (y: number) => L / 2 - y;
  const body = d.parts.find((p): p is Part & { k: "half" } => p.k === "half" && p.s === "fill" && p.t !== "fin")!;
  const flat = key === "b2" || key.startsWith("shahed");
  const most = flat ? 0.055 * L : 0.05 * L;
  const heightAt = (w: number) => (round ? w : Math.min(w, most));
  const at = (y: number): Cut => {
    const ps = body.pts, j = ps.findIndex((p) => p[1] >= y);
    if (j <= 0) return { z: Z(y), w: ps[Math.max(0, j)]![0], h: heightAt(ps[Math.max(0, j)]![0]) };
    const a = ps[j - 1]!, b = ps[j]!, f = b[1] === a[1] ? 1 : (y - a[1]) / (b[1] - a[1]), w = a[0] + (b[0] - a[0]) * f;
    return { z: Z(y), w, h: heightAt(w) };
  };
  const tall = Math.max(...body.pts.map((p) => heightAt(p[0])));
  // A flying wing is thick only in the middle: it is a plate with a hump on it.
  if (flat) {
    parts.push(...[plate([...body.pts.map(([x, y]) => [x, Z(y)] as [number, number]), ...body.pts.map(([x, y]) => [-x, Z(y)] as [number, number]).reverse()], -0.012 * L, 0.012 * L, col)]);
    parts.push(loft([{ z: L * 0.47, w: 0.02 * L, h: 0.01 * L }, { z: L * 0.28, w: 0.09 * L, h: most * 0.8 }, { z: 0, w: 0.13 * L, h: most }, { z: -L * 0.3, w: 0.09 * L, h: most * 0.6 }, { z: -L * 0.45, w: 0.03 * L, h: 0.012 * L }], col));
  } else parts.push(loft(body.pts.map(([x, y], i) => ({ z: Z(y) - i * 1e-4, w: Math.max(0.02, x), h: Math.max(0.02, heightAt(x)) })), col, round ? 14 : 12));

  const wingY = round ? (HIGH_WING.has(key) ? tall * 0.72 : -tall * 0.42) : 0, thick = Math.min(0.45, Math.max(0.05, 0.008 * d.span));
  for (const p of d.parts) {
    if (p === body) continue;
    if (p.k === "half" && p.t === "fin") {
      const [y0, y1] = spread(p.pts, 1), h = (round ? 0.17 : 0.15) * L;
      parts.push(upright(0, at((y0 + y1) / 2).h * 0.7, Z(y0), Z(y1), h, col, 0, 0.62, 0.012 * L));
    } else if (p.k === "pair" && p.t === "prop") {
      const [x0, x1] = spread(p.pts, 0), y = spread(p.pts, 1)[0], r = (x1 - x0) / 2;
      for (const s of [1, -1]) parts.push(tube(r, 0.06, [s * (x0 + r), wingY - r * 0.12, Z(y)], 0x4a4f54, "z", 0, r, 16));
    } else if (p.k === "pair") {
      const [x0, x1] = spread(p.pts, 0), [y0, y1] = spread(p.pts, 1), dx = x1 - x0, dy = y1 - y0, mid = (y0 + y1) / 2;
      const long = p.t === "pod" || (p.s === "fill" && (p.pts.length >= 8 || (dx >= 1.5 && dx < 0.35 * dy))) || (key === "twinboom" && dy > 0.5 * L);
      if (long) {
        const r = dx / 2, x = (x0 + x1) / 2, y = wingY - (HIGH_WING.has(key) || !round ? r * 1.15 : r * 1.1), up = key === "twinboom" ? wingY : y;
        for (const s of [1, -1]) parts.push(loft([{ z: Z(y0), w: r * 0.72, h: r * 0.72 }, { z: Z(y0 + dy * 0.1), w: r, h: r }, { z: Z(y0 + dy * 0.75), w: r * 0.95, h: r * 0.95 }, { z: Z(y1), w: r * 0.5, h: r * 0.5 }].map((c) => ({ ...c, x: s * x, y: up })), col, 10));
        if (p.t === "pod") { nozzles.push([x, y, Z(y1), r * 0.5], [-x, y, Z(y1), r * 0.5]); if (round && Math.abs(y - wingY) > 0.2) for (const s of [1, -1]) parts.push(box([0.25, r * 0.9, dy * 0.5], [s * x, y + r * 0.4, Z(mid + dy * 0.1)], col)); }
      } else if (dx < 0.4 * dy && mid > 0.55 * L && x1 < 0.32 * d.span && !(p.s === "dark" && dx > 0.6)) {
        // Narrow and far back: a tail fin, seen from above. Its width there is how far it leans out.
        const h = (key === "e2" ? 0.16 : key.startsWith("shahed") ? 0.12 : 0.155) * L, lean = p.s === "dark" ? 0 : Math.max(0, dx - 0.25);
        for (const s of [1, -1]) parts.push(upright(s * (x0 + 0.1), key.startsWith("shahed") ? -h / 2 : at(mid).h * 0.4, Z(y0), Z(y1), h, col, s * lean, 0.5, 0.007 * L));
      } else if (p.s === "fill") {
        const big = mid < 0.72 * L, t = big ? thick : thick * 0.7;
        const y = key === "c17" || key === "c5" ? (big ? wingY : at(mid).h * 0.5 + 0.17 * L) : big ? wingY : key === "e2" || !round ? 0 : tall * 0.3;
        for (const poly of sides(p.pts, Z)) parts.push(plate(poly, y - t, y + t, col));
      } else if (p.s === "dark" && mid > 0.8 * L && Math.max(dx, dy) < 0.12 * L) nozzle((x0 + x1) / 2, y1, dx / 2, dy);
      else if (p.s === "dark" && key.startsWith("shahed")) for (const s of [1, -1]) parts.push(upright(s * x0, -0.06 * L, Z(y0), Z(y1), 0.13 * L, col, 0, 0.3, 0.01));
    } else if (p.k === "poly" && p.s === "dark") {
      const [x0, x1] = spread(p.pts, 0), [y0, y1] = spread(p.pts, 1);
      if (y0 > 0.8 * L && x1 - x0 < 0.12 * L) nozzle(0, y1, (x1 - x0) / 2, y1 - y0);
    } else if (p.k === "poly" && p.s === "fill" && key === "twinboom") parts.push(plate(p.pts.map(([x, y]) => [-x, Z(y)] as [number, number]), 0.13 * L, 0.14 * L, col));
    else if (p.k === "ell" && p.s === "glass") {
      const c = at(p.y), g = new THREE.SphereGeometry(1, 12, 8).scale(p.rx * 1.05, Math.max(p.rx * 1.25, 0.35), p.ry * 1.1);
      parts.push(tint(g.translate(0, c.h * 0.62, Z(p.y)), GLASS));
    } else if (p.k === "ell" && p.s === "fill" && p.rx > 2 && p.rx / p.ry > 0.8) {
      const up = tall + 0.075 * L;
      parts.push(tube(p.rx, 0.035 * L, [0, up, Z(p.y)], col, "y", 0, p.rx * 0.9, 24), box([0.35, up - tall * 0.6, 1.2], [1.1, tall * 0.6, Z(p.y)], col), box([0.35, up - tall * 0.6, 1.2], [-1.1, tall * 0.6, Z(p.y)], col));
    } else if (p.k === "ell" && p.s === "fill" && key === "rq4") parts.push(loft([{ z: Z(p.y - p.ry), w: p.rx * 0.6, h: p.rx * 0.5 }, { z: Z(p.y), w: p.rx, h: p.rx }, { z: Z(p.y + p.ry), w: p.rx * 0.4, h: p.rx * 0.4 }].map((c) => ({ ...c, y: tall * 1.05 })), col));
  }
  function nozzle(x: number, yEnd: number, r: number, len: number) {
    const y = 0, rr = Math.min(r, most);
    for (const s of x ? [1, -1] : [1]) { parts.push(tube(rr * 0.72, len + 0.5, [s * x, y, Z(yEnd - len / 2 - 0.25)], 0x3a3d40, "z", 0, rr)); nozzles.push([s * x, y, Z(yEnd), rr * 0.75]); }
  }
  if (round && L > 25) parts.push(...[1, -1].map((s) => box([0.02, tall * 0.28, 1.1], [s * at(2.4).w * 0.75, at(2.4).h * 0.3, Z(2.6)], GLASS, 0, s * 35))); // cockpit windows
  let sits = 0;
  if (parked && !flat || key === "b2" && parked) {
    const leg = round ? Math.max(0.7, L * 0.035) : L * 0.045; sits = tall + leg;
    if (key.startsWith("shahed")) sits = tall + 0.3;
    else for (const [x, z] of [[0, L * 0.33], [Math.min(d.span * 0.11, tall * 1.6), -L * 0.05], [-Math.min(d.span * 0.11, tall * 1.6), -L * 0.05]] as const) {
      parts.push(box([0.14, leg + tall * 0.6, 0.14], [x, -tall - leg, z], STEEL), tube(Math.max(0.28, L * 0.013), 0.3, [x, -tall - leg + Math.max(0.28, L * 0.013), z], RUBBER, "x"));
    }
  }
  return { geometry: merge(parts), length: L, span: d.span, sits, nozzles };
}
const tint = (g: THREE.BufferGeometry, color: number) => merge([(() => { const x = g.toNonIndexed(); x.deleteAttribute("uv"); const c = new THREE.Color(color), n = x.getAttribute("position").count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); x.setAttribute("color", new THREE.BufferAttribute(a, 3)); return x; })()]);

function rocket(key: string, d: Design, coat: Paint): Model {
  const L = d.len, Z = (y: number) => L / 2 - y, parts: THREE.BufferGeometry[] = [];
  const col = key === "interceptor" ? 0xdfe2e3 : key === "bomb" ? 0x6b7268 : key === "ballistic" ? (coat === "sand" ? 0xc9bd9c : 0xb9beb8) : 0xa9afb1;
  for (const p of d.parts) {
    if (p.k === "half" && p.s === "fill" && p.t !== "fin") parts.push(loft(p.pts.map(([x, y], i) => ({ z: Z(y) - i * 1e-4, w: Math.max(0.01, x), h: Math.max(0.01, x) })), col, 12));
    else if (p.k === "pair" && p.s === "fill") {
      const [, y1] = spread(p.pts, 1);
      for (const turn of y1 > 0.8 * L || key === "interceptor" || key === "arm" ? [Math.PI / 4, -Math.PI / 4] : [0])
        for (const poly of sides(p.pts, Z)) parts.push(plate(poly, -0.02, 0.02, STEEL).rotateZ(turn));
    }
  }
  const r = Math.max(...d.parts.flatMap((p) => (p.k === "half" ? p.pts.map((q) => q[0]) : [])));
  return { geometry: merge(parts), length: L, span: d.span, sits: r, nozzles: [[0, 0, -L / 2, r * 0.8]] };
}

function ship(key: string, d: Design): Model {
  const L = d.len, Z = (y: number) => L / 2 - y, parts: THREE.BufferGeometry[] = [], hull = 0x7d868c, up = 0x99a2a8;
  const flatTop = key === "carrier" || key === "ford" || key === "lha", small = L < 40;
  const deck = flatTop ? 0.056 * L : small ? 0.075 * L : 0.045 * L, outline = d.parts.find((p) => (p.k === "half" || p.k === "poly") && p.s === "fill") as Part & { pts: readonly P[] };
  const ring = (p: Part & { pts: readonly P[] }): P[] => (p.k === "half" ? [...p.pts, ...p.pts.map(([x, y]) => [-x, y] as P).reverse().filter(([x]) => x !== 0)] : [...p.pts]);
  const top = ring(outline), widest = Math.max(...top.map((p) => Math.abs(p[0])));
  // The hull is narrower at the water, and its bow leans forward.
  const foot = top.map(([x, y]) => [-Math.sign(x) * Math.min(Math.abs(x) * 0.86, flatTop ? widest * 0.5 : widest), Z(Math.min(L * 0.985, y + Math.max(0, 0.16 * L - y) * 0.28))] as [number, number]);
  parts.push(plate(top.map(([x, y]) => [-x, Z(y)] as [number, number]), -2.5, deck, hull, foot));
  parts.push(plate(top.map(([x, y]) => [-x * 0.985, Z(y * 0.99 + 0.005 * L)] as [number, number]), deck, deck + 0.3, flatTop ? 0x43494d : 0x5f666b));
  const houses = d.parts.filter((p): p is Part & { k: "poly" | "half"; pts: readonly P[] } => (p.k === "poly" || p.k === "half") && (p.s === "shade" || (small && p.s === "fill" && p !== outline)));
  const on = (x: number, y: number) => houses.find((h) => { const [y0, y1] = spread(h.pts, 1), [x0, x1] = spread(h.pts, 0); return y >= y0 && y <= y1 && Math.abs(x) <= Math.max(Math.abs(x0), Math.abs(x1)); });
  const tall = (flatTop ? 0.065 : small ? 0.07 : 0.06) * L;
  houses.forEach((h, i) => {
    const r = ring(h), h0 = small ? deck + i * 0.02 * L : deck, h1 = h0 + (small && i === 0 ? 0.02 * L : tall), [y0, y1] = spread(h.pts, 1), mid = (y0 + y1) / 2;
    parts.push(plate(r.map(([x, y]) => [-x, Z(y)] as [number, number]), h0, h1, up));
    if (!small) { // a second, smaller floor with the bridge windows
      const cx = r.reduce((n, p) => n + p[0], 0) / r.length, f = (k: number, m: number) => r.map(([x, y]) => [-(cx + (x - cx) * k), Z(mid + (y - mid) * m - (y1 - y0) * 0.12)] as [number, number]);
      parts.push(plate(f(0.78, 0.55), h1, h1 + tall * 0.5, up), plate(f(0.8, 0.56), h1 + tall * 0.24, h1 + tall * 0.36, GLASS));
      parts.push(tube(0.012 * L, tall * 1.5, [-cx, h1 + tall * 1.1, Z(mid - (y1 - y0) * 0.05)], hull, "y", 0, 0.004 * L, 8), box([0.07 * L, 0.5, 0.6], [-cx, h1 + tall * 1.4, Z(mid - (y1 - y0) * 0.05)], hull));
    }
  });
  for (const p of d.parts) {
    if (p === outline || houses.includes(p as (typeof houses)[number])) continue;
    if (p.k === "poly" && p.s === "dark") {
      const [y0, y1] = spread(p.pts, 1), [x0, x1] = spread(p.pts, 0), raised = on((x0 + x1) / 2, (y0 + y1) / 2) && !small;
      parts.push(plate(p.pts.map(([x, y]) => [-x, Z(y)] as [number, number]), raised ? deck + tall : deck, raised ? deck + tall * 1.45 : deck + 0.6, raised ? 0x4c5358 : 0x474d52));
    } else if (p.k === "ell") {
      const x = -p.x, z = Z(p.y);
      if (p.s === "shade" || p.rx > 0.02 * L && p.y > 0.8 * L) parts.push(tube(p.rx, 0.12, [x, deck + 0.3, z], 0x50575c, "y", 0, p.rx, 20));
      else if (p.s === "dark" && !small) parts.push(tube(p.rx, 2.4, [x, deck + 1.2, z], up, "y", 0, p.rx * 0.8, 10), tube(0.16, 0.05 * L, [x, deck + 2, z + 0.03 * L], STEEL, "z", 6));
      else if (small) for (const s of p.pair ? [1, -1] : [1]) parts.push(tube(p.rx, 0.9, [s * x, deck + 0.02 * L + 0.4, z], DARK, "y"));
    } else if (p.k === "line" && flatTop) for (const s of p.pair ? [1, -1] : [1]) for (let i = 0; i + 1 < p.pts.length; i++) {
      const [ax, ay] = p.pts[i]!, [bx, by] = p.pts[i + 1]!, len = Math.hypot(bx - ax, by - ay);
      parts.push(box([0.7, 0.05, len], [(-s * (ax + bx)) / 2, deck + 0.33, Z((ay + by) / 2)], 0xc9cdcf, 0, (Math.atan2(-s * (bx - ax), -(by - ay)) * 180) / Math.PI));
    } else if (p.k === "pair" && small && p.s === "fill") for (const poly of sides(p.pts, Z)) parts.push(plate(poly, deck + 0.02 * L, deck + 0.075 * L, 0x6c747a));
  }
  return { geometry: merge(parts), length: L, span: d.span, sits: 0, nozzles: [] };
}
/** How high a ship's flight deck is above the water. */
export const deckHeight = (id: string): number => { const { key, design } = designOf(id); return (key === "carrier" || key === "ford" || key === "lha" ? 0.056 : 0.045) * design.len; };

function submarine(d: Design): Model {
  const L = d.len, Z = (y: number) => L / 2 - y, col = 0x23282c, body = d.parts.find((p) => p.k === "half" && p.s === "fill") as Part & { pts: readonly P[] };
  const sail = d.parts.find((p) => p.k === "half" && p.s === "dark") as Part & { pts: readonly P[] }, r = Math.max(...body.pts.map((p) => p[0]));
  const parts = [loft(body.pts.map(([x, y], i) => ({ z: Z(y) - i * 1e-3, w: Math.max(0.05, x), h: Math.max(0.05, x), y: -r * 0.55 })), col, 16)];
  const ring = [...sail.pts, ...sail.pts.map(([x, y]) => [-x, y] as P).reverse().filter(([x]) => x !== 0)];
  parts.push(plate(ring.map(([x, y]) => [-x, Z(y)] as [number, number]), 0, r * 1.45, col));
  const y = spread(sail.pts, 1)[0] + 3;
  parts.push(box([r * 2.4, 0.3, 2], [0, r * 0.9, Z(y + 2)], col), tube(0.15, r * 1.2, [0, r * 2, Z(y + 3)], STEEL, "y"), upright(0, -r * 0.3, Z(L * 0.9), Z(L * 0.97), r * 1.1, col));
  return { geometry: merge(parts), length: L, span: d.span, sits: 0, nozzles: [] };
}

// ------------------------------------------------------------------ on wheels and tracks
type Vehicle = (col: number, coat: Paint) => THREE.BufferGeometry[];
/** A heavy truck: its bed from the cab back, with wheels under it. */
const truck = (len: number, axles: readonly number[], col: number): THREE.BufferGeometry[] => [
  box([2.7, 0.45, len], [0, 1.05, 0], col), box([2.6, 1.75, 2.1], [0, 1.35, len / 2 - 1.05], col), box([2.45, 0.7, 0.06], [0, 2.15, len / 2 + 0.01], GLASS),
  box([0.05, 0.6, 1.1], [1.31, 2.2, len / 2 - 0.9], GLASS), box([0.05, 0.6, 1.1], [-1.31, 2.2, len / 2 - 0.9], GLASS),
  ...axles.flatMap((z) => [tube(0.62, 0.5, [1.25, 0.62, len / 2 - z], RUBBER, "x"), tube(0.62, 0.5, [-1.25, 0.62, len / 2 - z], RUBBER, "x")]),
];
const tracks = (len: number, w: number, col: number): THREE.BufferGeometry[] => [
  box([w * 0.62, 0.75, len], [0, 0.55, 0], col), ...[1, -1].flatMap((s) => [box([w * 0.17, 0.9, len * 0.97], [s * w * 0.41, 0.08, 0], RUBBER), box([w * 0.19, 0.12, len], [s * w * 0.41, 1.0, 0], col)]),
];
/** A row of launch tubes or boxes lying back at an angle: how many across and up. */
const tubes = (nx: number, ny: number, size: number, len: number, [x, y, z]: V3, lift: number, col: number, square = true): THREE.BufferGeometry[] => {
  const out: THREE.BufferGeometry[] = [], a = (lift * Math.PI) / 180;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const px = x + (i - (nx - 1) / 2) * size * 1.06, h = (j + 0.5) * size * 1.06, py = y + h * Math.cos(a) + (len / 2) * Math.sin(a), pz = z - h * Math.sin(a) + (len / 2) * Math.cos(a);
    out.push(square ? box([size, size, len], [px, py - size / 2, pz], col, lift) : tube(size / 2, len, [px, py, pz], col, "z", lift));
    const e = len / 2 + 0.02;
    out.push(square ? box([size * 0.86, size * 0.86, 0.05], [px, py + e * Math.sin(a) - size * 0.43, pz + e * Math.cos(a)], DARK, lift) : tube(size * 0.42, 0.05, [px, py + e * Math.sin(a), pz + e * Math.cos(a)], DARK, "z", lift));
  }
  return out;
};
const MISSILE = 0xc4bda6;
const longRocket = (len: number, r: number, [x, y, z]: V3, lift: number): THREE.BufferGeometry => {
  const g = loft([{ z: len / 2, w: 0.02, h: 0.02 }, { z: len / 2 - r * 3, w: r * 0.8, h: r * 0.8 }, { z: len / 2 - r * 5, w: r, h: r }, { z: -len / 2, w: r, h: r }], MISSILE);
  const fins = [0, 1].map((k) => box([r * 4.4, 0.05, r * 2], [0, -0.025, -len / 2 + r], STEEL).rotateZ((k * Math.PI) / 2 + Math.PI / 4));
  return merge([g, ...fins]).rotateX((-lift * Math.PI) / 180).translate(x, y, z);
};
const VEHICLES: Readonly<Record<string, Vehicle>> = {
  tel: (c) => [...truck(13, [1.6, 3.4, 8.8, 10.6], c), box([1.6, 0.5, 8], [0, 1.5, -1.6], c), longRocket(11.5, 0.45, [0, 2.6, -0.8], 0)],
  /** With its missile stood up, ready to fire. */
  tel_up: (c) => [...truck(13, [1.6, 3.4, 8.8, 10.6], c), box([1.2, 7.5, 0.5], [0, 1.2, -5.7], c), box([2.2, 0.25, 1.8], [0, 0.6, -7], STEEL), longRocket(11.5, 0.45, [0, 6.7, -6.8], 90)],
  tel_box: (c) => [...truck(11.5, [1.6, 7.2, 8.9], c), ...tubes(2, 1, 1.25, 7.8, [0, 1.8, -5], 18, c)],
  mlrs: (c) => [...truck(8.6, [1.6, 5.6, 7], c), box([1.6, 0.6, 1.8], [0, 1.5, -2.6], c), ...tubes(4, 3, 0.52, 4.6, [0, 2.1, -3.8], 32, 0x4d5348, false)],
  himars: (c) => [...truck(7, [1.3, 4.6, 5.9], c), box([1.6, 0.5, 1.6], [0, 1.5, -1.9], c), ...tubes(3, 2, 0.42, 4.1, [0, 2.0, -2.9], 32, 0x4d5348, false)],
  /** Two pods in a box on tracks, with the cab for the crew in front. */
  m270: (c) => [...tracks(6.9, 2.97, c), box([2.5, 1.2, 1.5], [0, 1.25, 2.4], c), box([2.3, 0.4, 0.06], [0, 1.85, 3.16], GLASS), box([1.8, 0.4, 2], [0, 1.25, -1.6], c), ...tubes(6, 2, 0.4, 4.1, [0, 1.7, -2.6], 32, 0x4d5348, false)],
  sam: (c) => [...truck(11, [1.2, 7.2, 8.7], c), box([2.2, 0.7, 2.4], [0, 1.5, -3.6], c), ...tubes(2, 2, 1.05, 5.8, [0, 2.0, -4.8], 38, c)],
  sam_tubes: (c) => [...truck(12.5, [1.6, 3.3, 8.4, 10.1], c), box([2.6, 1.1, 1.4], [0, 1.5, 2.4], c), ...[[-0.6, -5.6], [0.6, -5.6], [-0.6, -6.8], [0.6, -6.8]].flatMap(([x, z]) => [tube(0.5, 7.4, [x!, 4.7, z!], c, "y"), tube(0.52, 0.2, [x!, 8.4, z!], DARK, "y")])],
  sam_turret: (c) => [...tracks(7.4, 3.3, c), box([2.3, 1.5, 3.2], [0, 1.3, -0.4], c), ...tubes(2, 2, 0.5, 2.8, [1.45, 1.9, -1.4], 28, c, false), ...tubes(2, 2, 0.5, 2.8, [-1.45, 1.9, -1.4], 28, c, false), tube(0.8, 0.15, [0, 2.6, 1.35], 0x6d7377, "z"), box([2.2, 0.9, 0.2], [0, 3.2, -1.4], 0x6d7377)],
  hawk: (c) => [box([2.4, 0.6, 3.4], [0, 0.7, 0], c), tube(0.5, 0.45, [1.3, 0.5, -0.4], RUBBER, "x"), tube(0.5, 0.45, [-1.3, 0.5, -0.4], RUBBER, "x"), box([0.7, 0.9, 0.7], [0, 1.3, -0.4], c), ...[-1.05, 0, 1.05].map((x) => longRocket(5.2, 0.19, [x, 2.9, 0.2], 32))],
  radar: (c) => [...truck(9.5, [1.4, 6.2, 7.6], c), box([2.2, 1.5, 2.4], [0, 1.5, 0.8], c), box([0.7, 1.6, 0.7], [0, 1.5, -2.8], STEEL), box([4.0, 3.6, 0.45], [0, 3.0, -2.8], 0x7a8272, 14), box([3.6, 3.2, 0.06], [0, 3.3, -2.5], 0x3b4240, 14)],
  tank: (c) => [...tracks(7.2, 3.6, c), box([2.5, 0.75, 3.4], [0, 1.35, -0.3], c), box([1.9, 0.3, 1.6], [0, 2.1, -0.6], c), tube(0.09, 5.4, [0, 1.8, 3.9], c, "z"), box([0.7, 0.28, 0.7], [0.5, 2.35, -0.4], DARK)],
  ifv: (c) => [...tracks(6.6, 3.1, c), box([2.4, 0.7, 5.6], [0, 1.2, -0.3], c), box([1.6, 0.65, 1.9], [0, 1.9, 0.2], c), tube(0.05, 2.4, [0, 2.25, 2.2], DARK, "z")],
  wheeled: (c) => [box([2.6, 1.3, 7.2], [0, 0.85, 0], c), ...[2.5, 1.0, -1.0, -2.5].flatMap((z) => [tube(0.58, 0.4, [1.25, 0.58, z], RUBBER, "x"), tube(0.58, 0.4, [-1.25, 0.58, z], RUBBER, "x")]), box([1.5, 0.6, 1.8], [0, 2.15, 0.3], c), tube(0.05, 2.2, [0, 2.45, 2], DARK, "z")],
  howitzer: (c) => [...tracks(6.8, 3.3, c), box([2.8, 1.5, 4.2], [0, 1.3, -1.1], c), tube(0.12, 6.4, [0, 3.3, 3.2], c, "z", 22)],
  truckgun: (c) => [...truck(9.8, [1.6, 5.8, 7.2], c), box([1.4, 0.8, 2.2], [0, 1.5, -3], c), tube(0.12, 7.6, [0, 3.6, -0.6], c, "z", 28)],
  towedgun: (c) => [box([1.6, 0.6, 2], [0, 0.6, 0], c), tube(0.6, 0.35, [1, 0.6, 0], RUBBER, "x"), tube(0.6, 0.35, [-1, 0.6, 0], RUBBER, "x"), tube(0.12, 5.6, [0, 2.1, 1.9], c, "z", 25), box([0.25, 0.25, 4.6], [1.1, 0.2, -2.8], c, 0, 18), box([0.25, 0.25, 4.6], [-1.1, 0.2, -2.8], c, 0, -18)],
  infantry: () => [[0, 1], [-1.4, -0.6], [1.4, -0.6]].flatMap(([x, z]) => [box([0.42, 1.35, 0.3], [x!, 0, z!], 0x4d5340), tube(0.14, 0.26, [x!, 1.5, z!], 0x3e4434, "y"), box([0.07, 0.07, 1.0], [x! + 0.2, 1.05, z! + 0.3], DARK)]),
  quad: () => [box([0.3, 0.12, 0.45], [0, 0, 0], DARK), box([1, 0.04, 0.06], [0, 0.1, 0], DARK, 0, 45), box([1, 0.04, 0.06], [0, 0.1, 0], DARK, 0, -45)],
};
/** Vehicles that the catalogue has no drawing for: a launcher with its missile raised, plain trucks. */
export function extraModel(name: "tel_up", coat: Paint): Model {
  const k = `+${name}|${coat}`;
  let m = cache.get(k);
  if (!m) cache.set(k, (m = { geometry: merge(VEHICLES[name]!(BODY[coat], coat)), length: 13, span: 3, sits: 0, nozzles: [] }));
  return m;
}
