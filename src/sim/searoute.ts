/**
 * Sea routes: how ships get from one point at sea (or a port) to another without crossing land.
 *
 * A straight line is used when it stays on water. Otherwise the ship joins the sea lanes in src/data/sealanes.ts at
 * the nearest points it can reach in a straight line, follows the shortest chain of lanes, and leaves them near its
 * destination. Ports sit on the coast, so the stretch closest to each end may touch the coastline drawing.
 * Pure and deterministic: own trig (detmath), no randomness, ties broken by name.
 */
import { COUNTRIES, SEA_LEGS, SEA_POINTS, countryAt, type SeaPointId } from "../data";
import { DEG, dcos, distanceM, dsin, intermediate } from "./detmath";

type LatLon = { lat: number; lon: number };

export const ROUTE_RULES = {
  /** Spacing of the points checked for land along a straight stretch, km. */
  sampleKm: 2,
  /** Near a port or a ship's start or end, the coastline drawing is ignored this far out, km. */
  portSkipKm: 30,
  /** How many of the nearest lane points are tried when joining or leaving the lanes. */
  joinTry: 10,
  /** How many reachable lane points are kept as ways in or out. */
  joinKeep: 4,
} as const;

export interface SeaRoute {
  /** From start to end, both included. */
  readonly points: readonly LatLon[];
  readonly lengthM: number;
  /** Straits and canals on the way, in order ("the Suez Canal"). */
  readonly passages: readonly string[];
}

const KM = 1000;
const POINT_IDS = (Object.keys(SEA_POINTS) as SeaPointId[]).sort();
const NEIGHBOURS = new Map<SeaPointId, { to: SeaPointId; m: number }[]>();
for (const id of POINT_IDS) NEIGHBOURS.set(id, []);
for (const [a, b] of SEA_LEGS) {
  const m = distanceM(SEA_POINTS[a], SEA_POINTS[b]);
  NEIGHBOURS.get(a)!.push({ to: b, m });
  NEIGHBOURS.get(b)!.push({ to: a, m });
}
for (const list of NEIGHBOURS.values()) list.sort((x, y) => (x.to < y.to ? -1 : 1));

// A grid of half-degree cells marks where a coastline is near. Away from coasts a whole cell is land or sea, so one
// look at its centre answers for every point in it; near coasts each point is checked against the outlines.
const CELL = 0.5, COLS = 720, ROWS = 360;
let coastNear: Uint8Array | null = null;
const cellIsLand = new Map<number, boolean>();
const cellOf = (lat: number, lon: number) => {
  const x = ((Math.floor((lon + 180) / CELL) % COLS) + COLS) % COLS;
  const y = Math.min(ROWS - 1, Math.max(0, Math.floor((lat + 90) / CELL)));
  return y * COLS + x;
};
function buildCoastGrid(): Uint8Array {
  const g = new Uint8Array(COLS * ROWS);
  const mark = (lat: number, lon: number) => {
    const c = cellOf(lat, lon), x = c % COLS, y = (c - x) / COLS;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= ROWS) continue;
      for (let dx = -1; dx <= 1; dx++) g[yy * COLS + ((x + dx + COLS) % COLS)] = 1;
    }
  };
  for (const c of COUNTRIES) for (const poly of c.polygons) for (const ring of poly) {
    for (let i = 0; i < ring.length; i++) {
      const [lon1, lat1] = ring[i]!, [lon2, lat2] = ring[(i + 1) % ring.length]!;
      if (Math.abs(lon2 - lon1) > 180) { mark(lat1, lon1); continue; }
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(lon2 - lon1), Math.abs(lat2 - lat1)) / (CELL / 2)));
      for (let k = 0; k <= steps; k++) mark(lat1 + ((lat2 - lat1) * k) / steps, lon1 + ((lon2 - lon1) * k) / steps);
    }
  }
  return g;
}
/** Is this point on land? Same answer as countryAt, but quick in open water. */
export function isLand(p: LatLon): boolean {
  coastNear ??= buildCoastGrid();
  const c = cellOf(p.lat, p.lon);
  if (coastNear[c]) return !!countryAt(p.lat, p.lon);
  let v = cellIsLand.get(c);
  if (v === undefined) {
    const x = c % COLS, y = (c - x) / COLS;
    v = !!countryAt(-90 + (y + 0.5) * CELL, -180 + (x + 0.5) * CELL);
    cellIsLand.set(c, v);
  }
  return v;
}

const clearCache = new Map<string, boolean>();
const routeCache = new Map<string, SeaRoute | null>();
const key = (p: LatLon) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;

/**
 * True when the straight (great circle) line from a to b stays on water. With skipA or skipB, the first or last
 * ROUTE_RULES.portSkipKm are not checked, for ports and for ships that start close to the shore.
 */
export function clearAtSea(a: LatLon, b: LatLon, skipA = false, skipB = false): boolean {
  const k = `${key(a)}|${key(b)}|${skipA ? 1 : 0}${skipB ? 1 : 0}`;
  const hit = clearCache.get(k);
  if (hit !== undefined) return hit;
  const d = distanceM(a, b);
  const n = Math.max(1, Math.ceil(d / (ROUTE_RULES.sampleKm * KM)));
  const skip = ROUTE_RULES.portSkipKm * KM;
  let ok = true;
  for (let i = 0; i <= n && ok; i++) {
    const along = (d * i) / n;
    if (skipA && along < skip) continue;
    if (skipB && d - along < skip) continue;
    const p = intermediate(a, b, i / n);
    if (isLand(p)) ok = false;
  }
  if (clearCache.size > 50_000) clearCache.clear();
  clearCache.set(k, ok);
  return ok;
}

/**
 * A point on land beside the nearest shore, for a port near `p`: found from a point on land or at sea, at most
 * `withinKm` away. Null when there is no shore that near. A lake or a sea without a way out counts too: see `opensToSea`.
 */
export function shoreNear(p: LatLon, withinKm: number): LatLon | null {
  const start = isLand(p), WAYS = 32, STEP = 1;
  const out = (way: number, km: number): LatLon => ({ lat: p.lat + (km * dcos((way * 360 / WAYS) * DEG)) / 111.2, lon: p.lon + (km * dsin((way * 360 / WAYS) * DEG)) / (111.2 * Math.max(0.05, dcos(p.lat * DEG))) });
  for (let km = STEP; km <= withinKm; km += STEP) {
    for (let way = 0; way < WAYS; way++) {
      if (isLand(out(way, km)) === start) continue;
      // The shore lies between the last two points: halve the stretch until it is a few metres long, and stay on land.
      let near = km - STEP, far = km;
      for (let i = 0; i < 8; i++) { const mid = (near + far) / 2; if (isLand(out(way, mid)) === start) near = mid; else far = mid; }
      // Then a little further from the water, where there is room for it, so that rounding never puts a port in the sea.
      const edge = start ? near : far, back = start ? Math.max(0, near - 0.15) : far + 0.15;
      return out(way, isLand(out(way, back)) ? back : edge);
    }
  }
  return null;
}

/** Whether ships can get from a port at p to the sea lanes: not from a lake, or from the Caspian Sea. */
export const opensToSea = (p: LatLon): boolean => joins(p, true).length > 0;

/** Lane points a ship at p can sail to in a straight line, nearest first. */
function joins(p: LatLon, atStart: boolean): { id: SeaPointId; m: number }[] {
  const near = POINT_IDS.map((id) => ({ id, m: distanceM(p, SEA_POINTS[id]) }))
    .sort((x, y) => x.m - y.m || (x.id < y.id ? -1 : 1))
    .slice(0, ROUTE_RULES.joinTry);
  const out: { id: SeaPointId; m: number }[] = [];
  for (const c of near) {
    const q = SEA_POINTS[c.id];
    if (atStart ? clearAtSea(p, q, true, false) : clearAtSea(q, p, false, true)) out.push(c);
    if (out.length >= ROUTE_RULES.joinKeep) break;
  }
  return out;
}

const lengthOf = (pts: readonly LatLon[]) => {
  let m = 0;
  for (let i = 1; i < pts.length; i++) m += distanceM(pts[i - 1]!, pts[i]!);
  return m;
};

/** The way by sea from one point to another, or null when there is none (an inland sea, or a point on land). */
export function seaRoute(from: LatLon, to: LatLon): SeaRoute | null {
  const k = `${key(from)}>${key(to)}`;
  if (routeCache.has(k)) return routeCache.get(k)!;
  const r = findRoute(from, to);
  if (routeCache.size > 5_000) routeCache.clear();
  routeCache.set(k, r);
  return r;
}

function findRoute(from: LatLon, to: LatLon): SeaRoute | null {
  const a = { lat: from.lat, lon: from.lon }, b = { lat: to.lat, lon: to.lon };
  if (distanceM(a, b) < 1 || clearAtSea(a, b, true, true)) {
    const points = [a, b];
    return { points, lengthM: lengthOf(points), passages: [] };
  }
  const ins = joins(a, true), outs = joins(b, false);
  if (ins.length === 0 || outs.length === 0) return null;

  // Shortest path (Dijkstra) from the start, through the lanes, to the end. "end" is a virtual point.
  type Node = SeaPointId | "end";
  const dist = new Map<Node, number>();
  const prev = new Map<Node, SeaPointId | "start">();
  const done = new Set<Node>();
  for (const j of ins) { dist.set(j.id, j.m); prev.set(j.id, "start"); }
  const exitM = new Map(outs.map((o) => [o.id, o.m] as const));
  for (;;) {
    let best: Node | null = null, bestM = Infinity;
    for (const [n, m] of dist) {
      if (done.has(n)) continue;
      if (m < bestM || (m === bestM && best !== null && n < best)) { best = n; bestM = m; }
    }
    if (best === null || best === "end") break;
    done.add(best);
    const edges = [...NEIGHBOURS.get(best)!.map((e) => ({ to: e.to as Node, m: e.m }))];
    const ex = exitM.get(best);
    if (ex !== undefined) edges.push({ to: "end", m: ex });
    for (const e of edges) {
      const m = bestM + e.m;
      if (m < (dist.get(e.to) ?? Infinity)) { dist.set(e.to, m); prev.set(e.to, best); }
    }
  }
  if (!dist.has("end")) return null;
  const chain: SeaPointId[] = [];
  for (let n = prev.get("end")!; n !== "start"; n = prev.get(n)!) chain.unshift(n);

  const passages: string[] = [];
  for (const id of chain) {
    const p = (SEA_POINTS[id] as { passage?: string }).passage;
    if (p && !passages.includes(p)) passages.push(p);
  }
  // Cut corners where a straight line a few points ahead stays on water, but always pass through straits and canals.
  const raw: LatLon[] = [a, ...chain.map((id) => ({ lat: SEA_POINTS[id].lat, lon: SEA_POINTS[id].lon })), b];
  const keep = [false, ...chain.map((id) => !!(SEA_POINTS[id] as { passage?: string }).passage), false];
  const points: LatLon[] = [raw[0]!];
  let i = 0;
  const last = raw.length - 1;
  while (i < last) {
    let j = i + 1;
    while (j < Math.min(last, i + 3) && !keep[j]) j++;
    while (j > i + 1 && !clearAtSea(raw[i]!, raw[j]!, i === 0, j === last)) j--;
    points.push(raw[j]!);
    i = j;
  }
  return { points, lengthM: lengthOf(points), passages };
}

/** Where a ship is after a share (0 to 1) of its route, and the next turning point ahead of it. */
export function alongRoute(points: readonly LatLon[], share: number): { at: LatLon; ahead: LatLon } {
  const first = points[0]!, lastP = points[points.length - 1]!;
  if (points.length < 2 || share <= 0) return { at: { lat: first.lat, lon: first.lon }, ahead: points[1] ?? first };
  if (share >= 1) return { at: { lat: lastP.lat, lon: lastP.lon }, ahead: lastP };
  let left = lengthOf(points) * share;
  for (let i = 1; i < points.length; i++) {
    const leg = distanceM(points[i - 1]!, points[i]!);
    if (left <= leg || i === points.length - 1) {
      return { at: intermediate(points[i - 1]!, points[i]!, leg > 0 ? Math.min(1, left / leg) : 1), ahead: points[i]! };
    }
    left -= leg;
  }
  return { at: { lat: lastP.lat, lon: lastP.lon }, ahead: lastP };
}

/** "through the Strait of Hormuz and Bab el-Mandeb", or "" for open water. */
export function passagesText(passages: readonly string[]): string {
  if (passages.length === 0) return "";
  const list = passages.length === 1 ? passages[0]! : `${passages.slice(0, -1).join(", ")} and ${passages[passages.length - 1]}`;
  return ` through ${list}`;
}
