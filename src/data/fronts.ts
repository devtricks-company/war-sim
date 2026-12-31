/**
 * Fronts on land (step 14): the places where two armies face each other, as data in a region file. A front is cut
 * into sectors. In each one stands one army group on either side, a base of kind "front" in a country file, and
 * the line between them moves when one pushes the other back (src/sim/land.ts).
 *
 * The strength of the ground and the greatest pace are game values, and `why` says what they rest on.
 */
import { COUNTRY_BY_ID } from "./world";

type Point = readonly [number, number];

export interface FrontSector {
  /** Kept in every world: never change it. */
  readonly id: string;
  readonly name: string;
  /**
   * The two groups that face each other, as "ISO:base". The second one pushes in the direction `push`
   * (compass degrees), the first one the other way.
   */
  readonly groups: readonly [string, string];
  readonly push: number;
  /**
   * The line at the start, [lat, lon] from one end to the other: its own points, or a stretch of the border of a
   * country (map id) between the points of its outline that are nearest to `from` and `to`.
   */
  readonly line: readonly Point[] | { readonly border: string; readonly from: Point; readonly to: Point };
  /** How many times harder it is to attack here than to defend, and the most the line can move in a day, km. Game values. */
  readonly defence: number;
  readonly pace: number;
  readonly why: string;
}

const cache = new WeakMap<FrontSector, readonly Point[]>();
const flat = (p: Point, q: Point) => { const dx = (p[1] - q[1]) * Math.cos((p[0] * Math.PI) / 180), dy = p[0] - q[0]; return Math.sqrt(dx * dx + dy * dy); };

/** The line of a sector at the start, [lat, lon]. */
export function sectorLine(s: FrontSector): readonly Point[] {
  const known = cache.get(s);
  if (known) return known;
  const l = s.line;
  let out: readonly Point[];
  if ("border" in l) {
    // The outline with the points nearest to both ends: islands and exclaves are outlines of their own.
    const rings = (COUNTRY_BY_ID.get(l.border)?.polygons ?? []).map((p) => p[0]!.slice(0, -1).map(([lon, lat]) => [lat, lon] as const));
    const nearest = (ring: readonly Point[], p: Point) => ring.reduce((best, q, i) => (flat(p, q) < flat(p, ring[best]!) ? i : best), 0);
    const far = (ring: readonly Point[]) => flat(l.from, ring[nearest(ring, l.from)]!) + flat(l.to, ring[nearest(ring, l.to)]!);
    const ring = rings.reduce((a, b) => (far(b) < far(a) ? b : a));
    const from = nearest(ring, l.from), to = nearest(ring, l.to);
    const walk = (step: 1 | -1) => {
      const pts: Point[] = [];
      for (let i = from; ; i = (i + step + ring.length) % ring.length) { pts.push(ring[i]!); if (i === to) return pts; }
    };
    const length = (pts: readonly Point[]) => pts.reduce((sum, p, i) => (i ? sum + flat(p, pts[i - 1]!) : 0), 0);
    const [one, two] = [walk(1), walk(-1)];
    out = length(one) <= length(two) ? one : two;
  } else out = l;
  if (out.length < 2) throw new Error(`the front sector ${s.id} has no line`);
  cache.set(s, out);
  return out;
}
