import type { Campaign } from "../campaigns";
import { CountrySchema, type CheckedForces, type CountryForces } from "../countries/schema";
import type { FrontSector } from "../fronts";
import type { HeldLand } from "../held";
import type { CloudBand } from "../weather";

/**
 * A part of the world where a war can be played, as data (step 12): which country files fight there, the
 * sky above it, where the map opens and the wars themselves. Adding a region means adding a file like
 * gulf.ts and a line in index.ts. The engine never names a region: it looks up the one its world is in.
 */
export interface Region {
  /** Stored in every world and share link: never change it. */
  id: string;
  /** For the choice on the start screen: "The Persian Gulf". */
  name: string;
  /** One sentence: who fights whom, and what is different here. */
  about: string;
  /** Where the map opens. Altitude in Earth radii. */
  view: { lat: number; lon: number; altitude: number };
  /** The country files that fight here. A country can have another version in another region (see `inPlay`). */
  forces: readonly CheckedForces[];
  /** How often the sky is cloudy, by latitude. */
  clouds: readonly CloudBand[];
  /** Daylight in local sun time, [sunrise, sunset] in hours, in the season of its wars. Left out: 6.9 to 17.1. */
  daylight?: readonly [number, number];
  /** The date and the situation the numbers describe, inside a sentence: "20 Dec 2026, ten months into the war". */
  dated: string;
  /** Heading over `sinceThen` on the capability sheets. */
  sinceHeading: string;
  /** Land one country holds inside another, drawn on the map with the front line. Only its holder may build a base there. */
  held?: readonly HeldLand[];
  /** Where armies face each other on land (step 14). Left out: no ground war here. */
  fronts?: readonly FrontSector[];
  /** Made of these regions (the whole world, for free play): the sky over a place is that of the nearest one, see `skyOver`. */
  parts?: readonly Region[];
  /** The wars that can be played here, the shortest first. */
  campaigns: readonly Campaign[];
}

/** A country file, checked against the schema. */
export const checked = (c: CountryForces | CheckedForces): CheckedForces => CountrySchema.parse(c);

/**
 * A country file with only the bases that matter in a region, and the units there: a war in Asia does not
 * need the forces of a world power on other continents. `changes` replaces whole fields that differ in this
 * war (its network and command post, politics, playbook, stocks, texts).
 */
export function inPlay(c: CountryForces | CheckedForces, bases: readonly string[], changes: Partial<CountryForces> = {}): CheckedForces {
  const keep = new Set(bases);
  for (const id of bases) if (!c.bases.some((b) => b.id === id)) throw new Error(`${c.id} has no base ${id}`);
  return checked({ ...c, bases: c.bases.filter((b) => keep.has(b.id)), units: c.units.filter((u) => keep.has(u.base)), ...changes });
}
