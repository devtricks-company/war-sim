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

/** Production and deliveries (read 24 Dec 2026), for the `supply` lists. */
export const MADE = {
  pac3: "https://theaviationist.com/2026/01/06/lockheed-martin-pac-3-mse-production-2000-year/",
  thaad: "https://www.militarytimes.com/industry/techwatch/2026/06/25/lockheed-martin-wins-over-35-billion-contract-to-quadruple-thaad-production/",
  rtx: "https://www.rtx.com/news/news-center/2026/02/04/rtxs-raytheon-partners-with-department-of-war-on-five-landmark-agreements-to-exp",
  qatarPatriot: "https://interestingengineering.com/military/us-patriot-interceptors-to-qatar",
  arrow: "https://breakingdefense.com/2026/04/israel-to-ramp-up-production-of-arrow-interceptors/",
  iranMissiles: "https://www.israelhayom.com/2026/11/11/iran-still-builds-50-ballistic-missiles-monthly",
  gmlrs: "https://defence-industry.eu/lockheed-martin-raises-gmlrs-capacity-to-14000-rockets-a-year-prepares-extended-range-rounds-for-fielding/",
  shahed: "https://www.19fortyfive.com/2026/08/iran-attacked-with-4400-kamikaze-drones-they-cost-as-little-as-20000-each-and-tehrans-factories-might-have-pumped-out-10000-a-month/",
} as const;
/** The day the pages about HIMARS, M270 and their missiles were read (added at Jay's request). */
export const HIMARS_READ = "2026-12-30";
/** The day the supply figures were read. */
export const SUPPLY_READ = "2026-12-24";
