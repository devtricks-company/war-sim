/**
 * Land that one country holds inside another while the front stands still (step 12, the war between Russia
 * and Ukraine). The map draws the country as it is in law, and lays the held part and the front line over it.
 * As data in a region file: who holds it, whose it is, and the points of the front line.
 */
import { pointInPolygon, ringArea } from "../shared/polygon";
import { COUNTRY_BY_ID } from "./world";

export interface HeldLand {
  /** Map ids (ISO numeric): who holds it, and whose land it is. */
  readonly by: string;
  readonly of: string;
  /** The label on the map, and where it stands. */
  readonly name: string;
  readonly labelAt: { readonly lat: number; readonly lon: number };
  /**
   * The front line, [lat, lon] from one side of the country to the other. Its first and last points are joined
   * to the nearest points of the country's outline, and the held part is the side that holds `inside`.
   */
  readonly front: readonly (readonly [number, number])[];
  readonly inside: { readonly lat: number; readonly lon: number };
  /** The day it shows, where it comes from, and how exact it is. */
  readonly date: string;
  readonly sources: readonly { readonly title: string; readonly url: string }[];
  readonly note: string;
}

type Ring = readonly (readonly [number, number])[];
const cache = new WeakMap<HeldLand, Ring>();

/** The outline of the held land, [lon, lat], made of the front line and the country's own outline. */
export function heldOutline(h: HeldLand): Ring {
  const known = cache.get(h);
  if (known) return known;
  const country = COUNTRY_BY_ID.get(h.of);
  const outer = country?.polygons.map((p) => p[0]!).reduce((a, b) => (Math.abs(ringArea(a)) >= Math.abs(ringArea(b)) ? a : b));
  if (!outer || h.front.length < 2) throw new Error(`no outline for the land held in ${h.of}`);
  const ring = outer.slice(0, -1); // the last point repeats the first
  const front = h.front.map(([lat, lon]) => [lon, lat] as const);
  const nearest = ([lon, lat]: readonly [number, number]) => {
    let best = 0, d = Infinity;
    ring.forEach(([x, y], i) => {
      const dx = (x - lon) * Math.cos((lat * Math.PI) / 180), dy = y - lat;
      if (dx * dx + dy * dy < d) { d = dx * dx + dy * dy; best = i; }
    });
    return best;
  };
  const from = nearest(front[front.length - 1]!), to = nearest(front[0]!);
  const walk = (step: 1 | -1) => {
    const out: (readonly [number, number])[] = [];
    for (let i = from; ; i = (i + step + ring.length) % ring.length) { out.push(ring[i]!); if (i === to) return out; }
  };
  for (const step of [1, -1] as const) {
    const open = [...front, ...walk(step)];
    const closed = [...open, open[0]!];
    if (pointInPolygon(h.inside.lon, h.inside.lat, [closed])) { cache.set(h, closed); return closed; }
  }
  throw new Error(`the front line does not close around ${h.inside.lat}, ${h.inside.lon}`);
}

/** The held land a point lies in, if any. */
export function heldAt(held: readonly HeldLand[] | undefined, lat: number, lon: number): HeldLand | undefined {
  return held?.find((h) => pointInPolygon(lon, lat, [heldOutline(h)]));
}
