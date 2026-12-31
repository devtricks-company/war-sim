import { W } from "../countries/sources";
import { army } from "../countries/army";

/**
 * Israel's army and Hezbollah in southern Lebanon (step 14, land part), on both sides of the zone that Israel holds
 * there. Read 26 Dec 2026. No numbers are published for this strip: all of them are game estimates.
 */
const READ = "2026-12-26";
const ZONE = "https://www.jns.org/news/israel-news/idf-shares-updated-map-of-lebanon-security-zone";

export const ISR_ARMY = army(READ, [
  { id: "front-lebanon", name: "Israeli Northern Command, southern Lebanon", short: "Northern Command", at: [33.1, 35.42], host: "LBN", occupied: true, source: ZONE, note: "Holds a strip 6 to 10 km deep inside Lebanon.",
    troops: [["merkava-4", 90, 150], ["namer", 50, 90], ["m113", 60, 100], ["m109", 50, 80], ["spike-team", 150, 220]] },
]);
export const LBN_ARMY = army(READ, [
  { id: "front-south", name: "Hezbollah's Radwan Force, southern Lebanon", short: "Radwan Force", at: [33.33, 35.35], source: W("Radwan_Force"), note: "Fighters in small groups with anti-tank missiles, without tanks.",
    troops: [["kornet-team", 160, 260], ["fpv-team", 60, 120]] },
]);
