/**
 * The way by road for batteries and trucks: around bays, and only through countries of their own side.
 *
 * Straight when nothing is in the way. Otherwise the shortest way over a grid of land cells (A*), pulled
 * straight where it can be. The map has no roads: times count the distance times RULES.roadFactor.
 * Tanks and artillery keep to the simple rule in deployment.ts (roadGap): they do not make such detours.
 */
import { countryAt } from "../data";
import { RULES, roadGap, type DBase, type Deployment, type LatLon, type SideOf } from "./deployment";
import { DEG, dcos, distanceM, intermediate } from "./detmath";

const GRID = {
  /** Size of a cell, degrees. */
  cell: 0.25,
  /** How far outside the box around both ends the way may go, degrees. */
  margin: 4,
  /** Farther apart than this nobody drives, km. */
  farthestKm: 3500,
  /** Step for checking a straight piece, km. */
  checkKm: 12,
} as const;

export interface RoadRoute {
  points: readonly LatLon[];
  /** Length as drawn, metres, before the winding of real roads. */
  lengthM: number;
}

/** The country in each cell, looked up once: the map does not change. "" for sea. */
const cells = new Map<number, string>();
const keyOf = (i: number, j: number) => (i + 400) * 4000 + (j + 1000);
const pos = (i: number, j: number): LatLon => ({ lat: (i + 0.5) * GRID.cell, lon: (j + 0.5) * GRID.cell });
const cellOf = (p: LatLon): [number, number] => [Math.floor(p.lat / GRID.cell), Math.floor(p.lon / GRID.cell)];
function countryIn(i: number, j: number): string {
  const k = keyOf(i, j);
  let c = cells.get(k);
  if (c === undefined) { const p = pos(i, j); cells.set(k, c = countryAt(p.lat, p.lon)?.id ?? ""); }
  return c;
}
/** Whose land this is, to a quarter of a degree; "" at sea. */
export const landId = (p: LatLon): string => countryIn(...cellOf(p));

/** The way by road between two bases for a country's units, or what is in the way ("the sea is", "Iraq is"). */
export function roadRoute(d: Deployment, country: string, from: DBase, to: DBase, sideOf: SideOf): RoadRoute | string {
  const a: LatLon = { lat: from.lat, lon: from.lon }, b: LatLon = { lat: to.lat, lon: to.lon };
  const straight = distanceM(a, b);
  const direct: RoadRoute = { points: [a, b], lengthM: straight };
  if (from.hostMapId === to.hostMapId || from.occupied || to.occupied) return direct;
  // Bases stand in neutral countries by agreement: their roads there may be used.
  const hosts = [from.hostMapId, to.hostMapId].filter((id) => sideOf(id) === undefined);
  const gap = roadGap(d, country, a, b, hosts, sideOf);
  if (!gap) return direct;
  if (straight > GRID.farthestKm * 1000) return gap;
  const mine = sideOf(d.countries[country]?.mapId ?? "");
  const ok = new Map<string, boolean>();
  const passes = (c: string) => {
    if (!c) return false;
    let x = ok.get(c);
    if (x === undefined) ok.set(c, x = hosts.includes(c) || sideOf(c) === mine);
    return x;
  };
  // Bridges and causeways, and rough edges of the map: the first and last stretch may cross anything.
  const near = RULES.roadGapKm * 1000;
  const open = (i: number, j: number) => { const p = pos(i, j); return passes(countryIn(i, j)) || distanceM(p, a) < near || distanceM(p, b) < near; };
  const found = search(a, b, open);
  if (!found) return gap;
  const points = pull([a, ...found, b], (p) => open(...cellOf(p)));
  let lengthM = 0;
  for (let k = 1; k < points.length; k++) lengthM += distanceM(points[k - 1]!, points[k]!);
  return { points, lengthM };
}

/** A* over the grid. Ties go to the lower cell number, so the answer is the same everywhere. */
function search(a: LatLon, b: LatLon, open: (i: number, j: number) => boolean): LatLon[] | null {
  const [ai, aj] = cellOf(a), [bi, bj] = cellOf(b);
  const m = GRID.margin / GRID.cell;
  const lo = [Math.min(ai, bi) - m, Math.min(aj, bj) - m] as const, hi = [Math.max(ai, bi) + m, Math.max(aj, bj) + m] as const;
  const ky = GRID.cell * 111.2;
  const row = new Map<number, number>();
  const kx = (i: number) => { let x = row.get(i); if (x === undefined) row.set(i, x = ky * dcos(pos(i, 0).lat * DEG)); return x; };
  const narrow = Math.min(kx(lo[0]), kx(hi[0]));
  const guess = (i: number, j: number) => Math.sqrt(((i - bi) * ky) ** 2 + ((j - bj) * narrow) ** 2);
  const cost = new Map<number, number>([[keyOf(ai, aj), 0]]);
  const came = new Map<number, [number, number]>();
  const done = new Set<number>();
  const heap: [number, number, number, number][] = [[guess(ai, aj), keyOf(ai, aj), ai, aj]];
  const less = (x: readonly number[], y: readonly number[]) => x[0]! < y[0]! || (x[0] === y[0] && x[1]! < y[1]!);
  const push = (x: [number, number, number, number]) => {
    let k = heap.push(x) - 1;
    while (k > 0) { const up = (k - 1) >> 1; if (!less(heap[k]!, heap[up]!)) break; [heap[k], heap[up]] = [heap[up]!, heap[k]!]; k = up; }
  };
  const pop = () => {
    const top = heap[0]!, last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = 2 * k + 1, r = l + 1;
        let s = k;
        if (l < heap.length && less(heap[l]!, heap[s]!)) s = l;
        if (r < heap.length && less(heap[r]!, heap[s]!)) s = r;
        if (s === k) break;
        [heap[k], heap[s]] = [heap[s]!, heap[k]!]; k = s;
      }
    }
    return top;
  };
  while (heap.length) {
    const [, key, i, j] = pop();
    if (done.has(key)) continue;
    done.add(key);
    if (i === bi && j === bj) {
      const out: LatLon[] = [];
      for (let at: [number, number] | undefined = [i, j]; at; at = came.get(keyOf(at[0], at[1]))) out.push(pos(at[0], at[1]));
      return out.reverse().slice(1, -1);
    }
    const c = cost.get(key)!;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (ni < lo[0] || nj < lo[1] || ni > hi[0] || nj > hi[1]) continue;
      const nk = keyOf(ni, nj);
      if (done.has(nk) || !open(ni, nj)) continue;
      const nc = c + Math.sqrt((di * ky) ** 2 + (dj * kx(i)) ** 2);
      if (nc >= (cost.get(nk) ?? Infinity)) continue;
      cost.set(nk, nc); came.set(nk, [i, j]);
      push([nc + guess(ni, nj), nk, ni, nj]);
    }
  }
  return null;
}

/** Leaves out the points that a straight piece over open land can skip. */
function pull(points: readonly LatLon[], open: (p: LatLon) => boolean): LatLon[] {
  const free = (p: LatLon, q: LatLon) => {
    const n = Math.ceil(distanceM(p, q) / 1000 / GRID.checkKm);
    for (let k = 1; k < n; k++) if (!open(intermediate(p, q, k / n))) return false;
    return true;
  };
  const out = [points[0]!];
  for (let k = 0; k < points.length - 1;) {
    let next = k + 1;
    for (let far = points.length - 1; far > k + 1; far--) if (free(points[k]!, points[far]!)) { next = far; break; }
    out.push(points[next]!);
    k = next;
  }
  return out;
}
