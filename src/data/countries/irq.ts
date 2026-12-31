import { r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, TODAY, W, SUPPLY_READ } from "./sources";

/**
 * Iraq: the Iran-aligned militias (Islamic Resistance in Iraq, mostly Kataib Hezbollah and allies
 * inside the Popular Mobilization Forces). Not the Iraqi state, which stays out. Read 16 Dec 2026;
 * numbers describe 20 Dec 2026, ten months into the Iran war.
 */
const IRI = W("Islamic_Resistance_in_Iraq");
const PMF = W("Popular_Mobilization_Forces");
const EST = "Game estimate: no published figure";

export const IRQ: CountryForces = {
  id: "IRQ",
  mapId: "368",
  name: "Iraq (Iran-aligned militias)",
  forces: "Islamic Resistance in Iraq (Kataib Hezbollah and allied PMF groups); not the Iraqi government",
  asOf: TODAY,
  airlift: false,
  summary:
    "Iran-backed militias armed with drones, rockets and some short-range missiles. Their reach is " +
    "short, but US bases in Iraq, Syria, Jordan and Kuwait are right next door, and they hit them " +
    "often in 2023-2024.",
  bases: [
    { id: "jurf-al-nasr", name: "Jurf al-Nasr (Kataib Hezbollah stronghold)", lat: 32.867, lon: 44.214, kind: "army", source: W("Jurf_al-Nasr") },
    { id: "baghdad", name: "Baghdad (militia headquarters)", lat: 33.31, lon: 44.37, kind: "command", source: NE, note: "Approximate." },
    { id: "al-qaim", name: "Al-Qaim border area", lat: 34.37, lon: 41.1, kind: "army", source: NE, note: "Approximate; route for Iranian supplies." },
  ],
  units: [
    { id: "drones", name: "Drone teams", equipment: "shahed-136", base: "jurf-al-nasr", count: r(10, 30, IRI, { estimate: true, note: `${EST}; Shahed-type and smaller drones` }) },
    { id: "rockets", name: "Rocket teams", equipment: "grad", base: "baghdad", count: r(20, 60, IRI, { estimate: true, note: `${EST}; launchers` }) },
    { id: "srbm", name: "Short-range missile launchers", equipment: "fateh-110", base: "al-qaim", count: r(2, 10, PMF, { estimate: true, note: `${EST}; Iran is reported to have supplied Fateh-type missiles` }) },
  ],
  stocks: [
    { equipment: "shahed-136", count: r(50, 400, IRI, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
    { equipment: "grad", count: r(1000, 5000, IRI, { estimate: true, note: EST }) },
    { equipment: "fateh-110", count: r(5, 40, PMF, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "shahed-136", perDay: r(0.5, 1.5, PMF, { estimate: true, date: SUPPLY_READ, note: "Game estimate: a few come in from Iran by land" }) },
  ],
  strengths: [
    "Right next to US bases: almost no warning time.",
    "Hide among towns and inside an official state force (the PMF), which makes strikes politically hard.",
  ],
  weaknesses: [
    "Short range; cannot reach Israel or the southern Persian Gulf except with a few long-range drones.",
    "No air defence; leaders have been killed by US strikes before.",
  ],
  doctrine: [
    "Attacks US bases in Iraq, Syria, Jordan and Kuwait when Iran is attacked.",
    "Uses drones and rockets in small, frequent attacks rather than big salvos.",
  ],
  playbook: {
    posture: "answer", scouts: 0, hides: true, decoys: 0, saveBelow: 1,
    waves: { answerH: 1, gapH: 6, share: 0.12, targets: 1, dronesFirstMin: 0, reserve: 0.2 },
    wants: { air: 2, army: 2, "air-defence": 1.5, command: 1, naval: 1 },
    against: { USA: 2 }, guards: ["command", "army"],
  },
  politics: { stays: false, support: 60, why: "The militias want US forces out, but Iraq's government presses them to stop." },
  network: { joins: null, aircraftLink: false, how: "The militias fight with their own sensors; no shared live picture with Iran is known.", source: "https://lowyinstitute.org/the-interpreter/iran-s-shadow-hand-houthi-red-sea-attacks", post: null, estimate: true },
  sinceThen: [
    "The militias launched drones at US bases during the war, including 23 claimed strikes on Erbil; the PMF reported 20 fighters killed in Jul 2026.",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "Islamic Resistance in Iraq (Wikipedia)", url: IRI, date: "2026-12-16" },
    { title: "Popular Mobilization Forces (Wikipedia)", url: PMF, date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
