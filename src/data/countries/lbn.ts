import { r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, PRE_WAR, W } from "./sources";

/**
 * Lebanon: Hezbollah's armed wing. Not the Lebanese Armed Forces, which stay out. Read 16 Dec 2026.
 * Before 2024 estimates of its rockets ran from 40,000 to 150,000; the 2024 war with Israel
 * destroyed a large part. Pre-2026 numbers below are our estimates of what was left.
 */
const HAS = W("Hezbollah_armed_strength");
const EST = "Game estimate of what was left after the 2024 war";

export const LBN: CountryForces = {
  id: "LBN",
  mapId: "422",
  name: "Lebanon (Hezbollah)",
  forces: "Hezbollah military wing; not the Lebanese Armed Forces",
  asOf: PRE_WAR,
  airlift: false,
  summary:
    "Once the best-armed non-state force in the world, with tens of thousands of rockets aimed at " +
    "Israel. The 2024 war killed most of its leaders and destroyed much of its arsenal, but it still " +
    "has rockets, drones and some precision missiles within easy reach of northern Israel.",
  bases: [
    { id: "south", name: "South Lebanon launch areas", lat: 33.377, lon: 35.484, kind: "missile", source: NE, note: "Nabatieh area; approximate." },
    { id: "beirut", name: "Dahieh, Beirut (leadership)", lat: 33.85, lon: 35.51, kind: "command", source: NE, note: "Approximate." },
    { id: "bekaa", name: "Bekaa Valley depots (Baalbek)", lat: 34.006, lon: 36.207, kind: "missile", source: NE, note: "Approximate." },
  ],
  units: [
    { id: "rockets", name: "Rocket units", equipment: "grad", base: "south", count: r(100, 300, HAS, { estimate: true, note: `${EST}; launchers` }) },
    { id: "heavy-rockets", name: "Heavy rocket units", equipment: "fajr-5", base: "south", count: r(20, 60, HAS, { estimate: true, note: `${EST}; launchers` }) },
    { id: "precision", name: "Precision missile units (Fateh-110 / M-600)", equipment: "fateh-110", base: "bekaa", count: r(5, 20, HAS, { estimate: true, note: `${EST}; launchers` }) },
    { id: "drones", name: "Drone units", equipment: "shahed-136", base: "bekaa", count: r(5, 20, HAS, { estimate: true, note: `${EST}; launch teams` }) },
  ],
  stocks: [
    { equipment: "grad", count: r(10000, 30000, HAS, { estimate: true, note: `${EST}; 40,000-150,000 before 2024` }) },
    { equipment: "fajr-5", count: r(500, 2000, HAS, { estimate: true, note: EST }) },
    { equipment: "fateh-110", count: r(50, 200, HAS, { estimate: true, note: EST }) },
    { equipment: "shahed-136", count: r(100, 500, HAS, { estimate: true, note: EST }) },
  ],
  strengths: [
    "Thousands of short-range rockets: enough to saturate Iron Dome near the border.",
    "Fighters and launchers hidden in villages and tunnels.",
  ],
  weaknesses: [
    "Lost most of its leaders and much of its arsenal in 2024.",
    "Supply route through Syria was cut after the fall of Assad in December 2024.",
    "No air force or air defence.",
  ],
  doctrine: [
    "Fires at northern Israel when Iran is attacked, mostly rockets with some drones.",
    "Saves precision missiles for Israeli air bases and Haifa.",
  ],
  sinceThen: ["A new Israel-Hezbollah war in Lebanon ran alongside the 2026 Iran war."],
  sources: [
    { title: "Hezbollah armed strength (Wikipedia)", url: HAS, date: "2026-12-16" },
  ],
  approved: "2026-12-16",
};
