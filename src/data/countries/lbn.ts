import { LBN_ARMY } from "../armies/levant";
import { r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, TODAY, W } from "./sources";

/**
 * Lebanon: Hezbollah's armed wing. Not the Lebanese Armed Forces, which stay out. Read 16 Dec 2026.
 * Before 2024 estimates of its rockets ran from 40,000 to 150,000; the 2024 war with Israel
 * destroyed a large part, and the 2026 war more. Numbers below are our estimates for 20 Dec 2026.
 */
const HAS = W("Hezbollah_armed_strength");
const EST = "Game estimate of what was left after the 2024 war";

export const LBN: CountryForces = {
  id: "LBN",
  mapId: "422",
  name: "Lebanon (Hezbollah)",
  forces: "Hezbollah military wing; not the Lebanese Armed Forces",
  asOf: TODAY,
  airlift: false,
  summary:
    "Once the best-armed non-state force in the world, with tens of thousands of rockets aimed at " +
    "Israel. The 2024 war killed most of its leaders and destroyed much of its arsenal, but it still " +
    "has rockets, drones and some precision missiles within easy reach of northern Israel.",
  bases: [
    { id: "south", name: "South Lebanon launch areas", lat: 33.377, lon: 35.484, kind: "missile", source: NE, note: "Nabatieh area; approximate." },
    { id: "beirut", name: "Dahieh, Beirut (leadership)", lat: 33.85, lon: 35.51, kind: "command", source: NE, note: "Approximate." },
    { id: "bekaa", name: "Bekaa Valley depots (Baalbek)", lat: 34.006, lon: 36.207, kind: "missile", source: NE, note: "Approximate." },
    ...LBN_ARMY.bases,
  ],
  units: [
    { id: "rockets", name: "Rocket units", equipment: "grad", base: "south", count: r(100, 300, HAS, { estimate: true, note: `${EST}; launchers` }) },
    { id: "heavy-rockets", name: "Heavy rocket units", equipment: "fajr-5", base: "south", count: r(20, 60, HAS, { estimate: true, note: `${EST}; launchers` }) },
    { id: "precision", name: "Precision missile units (Fateh-110 / M-600)", equipment: "fateh-110", base: "bekaa", count: r(5, 20, HAS, { estimate: true, note: `${EST}; launchers` }) },
    { id: "drones", name: "Drone units", equipment: "shahed-136", base: "bekaa", count: r(5, 20, HAS, { estimate: true, note: `${EST}; launch teams` }) },
    ...LBN_ARMY.units,
  ],
  stocks: [
    { equipment: "grad", count: r(5000, 20000, HAS, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed; 40,000-150,000 before 2024" }) },
    { equipment: "fajr-5", count: r(200, 1000, HAS, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
    { equipment: "fateh-110", count: r(20, 100, HAS, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
    { equipment: "shahed-136", count: r(50, 300, HAS, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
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
  playbook: {
    posture: "answer", scouts: 0, hides: true, decoys: 0, saveBelow: 1,
    waves: { answerH: 1, gapH: 8, share: 0.1, targets: 2, dronesFirstMin: 10, reserve: 0.3 },
    wants: { air: 3, naval: 2, "air-defence": 2, army: 1, command: 1 },
    against: { ISR: 2 }, guards: ["missile", "command"],
  },
  politics: { stays: false, support: 75, why: "Hezbollah is weakened, and Lebanon's government wants it out of the war." },
  network: { joins: null, aircraftLink: false, how: "Hezbollah fights with its own sensors; no shared live picture with Iran is known.", source: "https://lowyinstitute.org/the-interpreter/iran-s-shadow-hand-houthi-red-sea-attacks", post: null, estimate: true },
  sinceThen: [
    "A new Israel-Hezbollah war ran alongside the Iran war; 1,000 to 2,500 Hezbollah fighters were killed (estimates differ). A renewed ceasefire was announced on 19 Jun 2026.",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "Hezbollah armed strength (Wikipedia)", url: HAS, date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
