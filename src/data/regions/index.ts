import type { Campaign } from "../campaigns";
import type { CheckedForces } from "../countries";
import { BALTIC } from "./baltic";
import { CARIBBEAN } from "./caribbean";
import { GULF } from "./gulf";
import type { Region } from "./region";
import { SOUTH_ASIA } from "./south-asia";
import { TAIWAN } from "./taiwan";
import { UKRAINE } from "./ukraine";
import { WORLD } from "./world";

export * from "./region";
export { BALTIC, CARIBBEAN, GULF, SOUTH_ASIA, TAIWAN, UKRAINE, WORLD };

/** Every region that can be played, in the order of the start screen. One line for each region file. */
export const REGIONS: readonly Region[] = [
  GULF,
  SOUTH_ASIA,
  TAIWAN,
  BALTIC,
  UKRAINE,
];
/** Those, the regions without a war of their own yet, and the whole world: where free play is. */
const PLACES: readonly Region[] = [...REGIONS, CARIBBEAN, WORLD];
export const REGION_BY_ID: ReadonlyMap<string, Region> = new Map(PLACES.map((r) => [r.id, r]));

/** Every war in every region. */
export const CAMPAIGNS: readonly Campaign[] = REGIONS.flatMap((r) => r.campaigns);
export const CAMPAIGN_BY_ID: ReadonlyMap<string, Campaign> = new Map(CAMPAIGNS.map((c) => [c.id, c]));

/** The region of a world (or a campaign), from its id. Worlds from before step 12 have none: the Persian Gulf. */
export function regionOf(w: { readonly region?: string }): Region {
  const r = REGION_BY_ID.get(w.region ?? GULF.id);
  if (!r) throw new Error(`unknown region ${w.region}`);
  return r;
}

/**
 * The region whose clouds and daylight a place has. The world of free play is made of regions, each with its
 * own sky: a place has that of the region whose middle is nearest (a degree of longitude counts for less than one of latitude).
 */
export function skyOver(w: { readonly region?: string }, lat: number, lon: number): Region {
  const r = regionOf(w);
  if (!r.parts) return r;
  let best = r.parts[0]!, least = Infinity;
  for (const p of r.parts) {
    const dLat = lat - p.view.lat, d = Math.abs(lon - p.view.lon), dLon = Math.min(d, 360 - d);
    const far = dLat * dLat + 0.5 * dLon * dLon;
    if (far < least) { least = far; best = p; }
  }
  return best;
}

const BY_ISO: ReadonlyMap<string, ReadonlyMap<string, CheckedForces>> = new Map(PLACES.map((r) => [r.id, new Map(r.forces.map((c) => [c.id, c]))]));
const BY_MAP_ID: ReadonlyMap<string, ReadonlyMap<string, CheckedForces>> = new Map(PLACES.map((r) => [r.id, new Map(r.forces.map((c) => [c.mapId, c]))]));

/** Where a world's country files are: those of its region, or its own when the war was made in the scenario builder (`files`, by ISO alpha-3). */
export interface FilesOf { readonly region?: string; readonly files?: Readonly<Record<string, CheckedForces>> }
/** A country's file as it is in this world, by ISO alpha-3. */
export const forceOf = (w: FilesOf, iso: string): CheckedForces | undefined => (w.files ? w.files[iso] : BY_ISO.get(w.region ?? GULF.id)?.get(iso));
/** The same by map id (ISO numeric). */
export const forceOnMap = (w: FilesOf, mapId: string): CheckedForces | undefined =>
  (w.files ? Object.values(w.files).find((c) => c.mapId === mapId) : BY_MAP_ID.get(w.region ?? GULF.id)?.get(mapId));
/** Every country file of this world. */
export const forcesOf = (w: FilesOf): readonly CheckedForces[] => (w.files ? Object.values(w.files) : regionOf(w).forces);
