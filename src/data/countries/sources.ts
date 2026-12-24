/** Sources used by the country files. */
export { W, CSIS } from "../equipment/sources";
/** OurAirports (public domain): runway positions of air bases. */
export const OA = (icao: string) => `https://ourairports.com/airports/${icao}/`;
/** Natural Earth populated places (public domain): city positions, used where a base sits in or next to a city. */
export const NE = "https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/";
/** Pre-war date the forces describe: the day before the 2026 Iran war began. */
export const PRE_WAR = "2026-02-27";
/**
 * The date the forces describe now. Jay chose on 20 Dec 2026 to move every country from the eve of
 * the war (PRE_WAR) to today, ten months into it.
 */
export const TODAY = "2026-12-20";
/** FlightGlobal World Air Forces 2026, as quoted by Wikipedia. */
export const WAF = "FlightGlobal World Air Forces 2026, via Wikipedia";
