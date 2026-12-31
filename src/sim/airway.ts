/**
 * The way through the air for aircraft that cannot fight or hide: cargo aircraft, batteries that are
 * flown to another base, and drones that search the sea. They fly round enemy countries when they can,
 * with one turning point over a base of their own side.
 */
import { COUNTRIES } from "../data";
import type { LatLon, Side, SideOf } from "./deployment";
import { distanceM, intermediate } from "./detmath";
import type { World } from "./missions";
import { landId } from "./roadroute";

export const WAY_RULES = {
  /** Its route keeps out of enemy countries, and this far from their bases, if a turn over a base of its own side makes that possible, km. */
  keepOffKm: 150,
  /** Such a turn may make the way at most this many times as long. */
  detour: 1.5,
} as const;

const KM = 1000;

/** Ways round already worked out, by who fights whom, where from and where to: a plan is tried many times with other hours over the point. */
const ways = new Map<string, LatLon | null>();

/** The turning point that keeps such an aircraft out of enemy countries on its way to a point: over a base of its own side. Undefined when the straight way is as good. */
export function wayRound(w: Pick<World, "deployment">, side: Side, from: LatLon, to: LatLon, sideOf: SideOf): LatLon | undefined {
  const who = Object.values(w.deployment.countries).map((c) => `${c.mapId}${sideOf(c.mapId) ?? "-"}`).join("");
  const key = [side, who, from.lat, from.lon, to.lat, to.lon].join("|");
  const known = ways.get(key);
  if (known !== undefined) return known ?? undefined;
  if (ways.size > 2000) ways.clear();
  const via = findWay(w, side, from, to, sideOf);
  ways.set(key, via ?? null);
  return via;
}

function findWay(w: Pick<World, "deployment">, side: Side, from: LatLon, to: LatLon, sideOf: SideOf): LatLon | undefined {
  const owner = (b: { country: string }) => sideOf(w.deployment.countries[b.country]?.mapId ?? "");
  const bases = Object.values(w.deployment.bases).filter((b) => !b.atSea && !b.built).sort((a, b) => a.id.localeCompare(b.id));
  // A port does not reach a drone this high; airfields and air defence sites may.
  const theirs = bases.filter((b) => { const o = owner(b); return !!o && o !== side && b.kind !== "naval"; });
  // Only near these boxes can a point be over enemy land (a cell of landId is a quarter of a degree wide).
  const boxes = COUNTRIES.filter((c) => { const o = sideOf(c.id); return !!o && o !== side; }).map((c) => c.bbox);
  const enemyLand = (p: LatLon) => {
    if (!boxes.some(([west, s, e, n]) => p.lon > west - 0.25 && p.lon < e + 0.25 && p.lat > s - 0.25 && p.lat < n + 0.25)) return false;
    const o = sideOf(landId(p));
    return !!o && o !== side;
  };
  /** Farther north or south than this, a base is not near: quicker than the full distance. */
  const latOff = WAY_RULES.keepOffKm / 110;
  /** How much of a leg is over enemy land or near an enemy base, in steps of about 50 km. Counts no further than `most`. */
  const danger = (a: LatLon, b: LatLon, most = Infinity) => {
    const steps = Math.max(1, Math.round(distanceM(a, b) / (50 * KM)));
    let n = 0;
    for (let i = 0; i < steps && n < most; i++) {
      const p = intermediate(a, b, i / steps);
      if (enemyLand(p) || theirs.some((x) => Math.abs(x.lat - p.lat) < latOff && distanceM(x, p) < WAY_RULES.keepOffKm * KM)) n++;
    }
    return n;
  };
  let best = { via: undefined as LatLon | undefined, danger: danger(from, to), m: distanceM(from, to) };
  if (best.danger === 0) return undefined;
  const most = best.m * WAY_RULES.detour;
  const turns = bases.filter((b) => b.kind === "air" && owner(b) === side).map((b) => ({ via: { lat: b.lat, lon: b.lon }, m: distanceM(from, b) + distanceM(b, to) })).sort((a, b) => a.m - b.m);
  // The shortest way first, until one is safe all along.
  for (const { via, m } of turns) {
    if (m > most || best.danger === 0) break;
    if (distanceM(from, via) < 100 * KM || distanceM(via, to) < 100 * KM) continue;
    const first = danger(from, via, best.danger);
    const d = first < best.danger ? first + danger(via, to, best.danger - first) : first;
    if (d < best.danger) best = { via, danger: d, m };
  }
  return best.via;
}
