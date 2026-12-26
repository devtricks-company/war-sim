import { CUB } from "../countries/cub";
import { W } from "../countries/sources";
import { USA_CARIBBEAN } from "../countries/usa-caribbean";
import { VEN } from "../countries/ven";
import { n } from "../sourced";
import { checked, type Region } from "./region";

const D = "2026-12-26";
const HAVANA = W("Havana"), CARACAS = W("Caracas"), MIAMI = W("Climate_of_Miami");
const guess = (note: string) => ({ estimate: true as const, date: D, note });

/**
 * The Caribbean: Cuba, Venezuela and the US bases around them (Jay asked on 26 Dec 2026). So far it has no war of its
 * own, so it is not on the start screen: its countries are there in free play. To make it a war, add a campaign here
 * and the line in index.ts, as for the other regions.
 */
export const CARIBBEAN: Region = {
  id: "caribbean",
  name: "The Caribbean",
  about: "Cuba and Venezuela, with the US bases in Florida, Puerto Rico and at Guantánamo Bay: old Soviet and Russian air defence close to the United States.",
  view: { lat: 18.5, lon: -74, altitude: 0.85 },
  forces: [USA_CARIBBEAN, checked(CUB), checked(VEN)],
  /** Late December is the dry season: scattered cloud. Estimates from the hours of sunshine. */
  clouds: [
    { fromLat: -90, chance: n(0.35, CARACAS, guess("Venezuela: Caracas has 214 hours of sunshine in December, about 60% of what a clear sky would give")) },
    { fromLat: 15, chance: n(0.35, HAVANA, guess("The islands and Cuba: Havana has 195 hours of sunshine in December, about 60% of what a clear sky would give")) },
    { fromLat: 25, chance: n(0.4, MIAMI, guess("Florida: now and then a cold front with cloud and rain")) },
    { fromLat: 31, chance: n(0.55, MIAMI, guess("The United States north of Florida in winter: a game value")) },
  ],
  /** At 19 degrees north at the end of December. */
  daylight: [6.5, 17.5],
  dated: "26 Dec 2026",
  sinceHeading: "What has happened so far",
  campaigns: [],
};
