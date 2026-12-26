import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W, WAF, MADE, SUPPLY_READ } from "./sources";

/**
 * Qatar on 20 Dec 2026, ten months into the Iran war (until 18 Dec 2026 this file described
 * 27 Feb 2026). Interceptor stocks after the war's use are our estimates and marked as such.
 */
const QEAF = W("Qatar_Emiri_Air_Force");
const PATRIOT = W("MIM-104_Patriot");

export const QAT: CountryForces = {
  id: "QAT",
  mapId: "634",
  name: "Qatar",
  forces: "Qatar Armed Forces (Qatar Emiri Air Force, Qatar Emiri Navy)",
  asOf: TODAY,
  summary:
    "A tiny state with a new, modern air force of Rafales, F-15QAs and Typhoons, and host of Al Udeid, " +
    "the largest US air base in the Middle East. It shares the world's largest gas field with Iran " +
    "and has kept talking to Tehran.",
  bases: [
    { id: "al-udeid", name: "Al Udeid Air Base", lat: 25.117, lon: 51.315, kind: "air", source: OA("OTBH") },
    { id: "dukhan", name: "Tamim Air Base (Dukhan)", lat: 25.468, lon: 50.999, kind: "air", source: "https://ourairports.com/airports/QA-0001/" },
    { id: "doha-ad", name: "Air defence sites, Doha", lat: 25.3, lon: 51.5, kind: "air-defence", source: NE, note: "Game position." },
    { id: "ras-laffan", name: "Ras Laffan gas terminal", lat: 25.92, lon: 51.55, kind: "oil", source: W("Ras_Laffan_Industrial_City") },
    { id: "doha-naval", name: "Doha naval base", lat: 25.3, lon: 51.55, kind: "naval", source: NE, note: "Approximate." },
  ],
  units: [
    { id: "f15qa", name: "F-15QA wing", equipment: "f-15e", base: "al-udeid", count: n(48, QEAF, { note: WAF }) },
    { id: "rafale", name: "Rafale wing", equipment: "rafale", base: "dukhan", count: n(36, QEAF, { note: WAF }) },
    { id: "typhoon", name: "Typhoon squadron", equipment: "typhoon", base: "dukhan", count: n(24, QEAF, { note: WAF }) },
    { id: "patriot", name: "Patriot batteries", equipment: "patriot-pac3", base: "doha-ad", count: n(10, PATRIOT, { note: "10 fire units ordered in 2014" }) },
    { id: "nasams", name: "NASAMS batteries", equipment: "nasams", base: "ras-laffan", count: r(1, 3, W("NASAMS"), { estimate: true, note: "ordered 2022" }) },
  ],
  stocks: [
    { equipment: "patriot-pac3", count: r(150, 350, PATRIOT, { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "patriot-pac2", count: n(34, PATRIOT, { note: "GEM-T approved in 2014" }) },
    { equipment: "nasams", count: r(30, 100, W("NASAMS"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "storm-shadow", count: r(30, 80, W("Storm_Shadow"), { estimate: true, note: "bought with the Rafales" }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "patriot-pac3", perDay: n(0.3, MADE.qatarPatriot, { estimate: true, date: SUPPLY_READ, note: "Game estimate: this country's part of the 620 built in 2025 for all buyers (about 1.7 a day); about 500 for Qatar were approved in May 2026" }) },
  ],
  strengths: [
    "108 modern fighters bought in the last ten years.",
    "Al Udeid brings US command, tankers and bombers next door.",
    "Patriot cover for a very small area.",
  ],
  weaknesses: [
    "Tiny country: two air bases and one gas terminal hold most of what matters.",
    "Young air force, short on experienced pilots.",
    "190 km from Iran's coast: very short warning time. Iran fired missiles at Al Udeid in June 2025.",
  ],
  doctrine: [
    "Protects first: Ras Laffan, Doha and Al Udeid.",
    "Avoids striking Iran; defends and supports the US from its bases.",
    "Keeps diplomatic contact with Iran open.",
  ],
  playbook: { posture: "defend", scouts: 0, hides: false, decoys: 0, saveBelow: 0.7, wants: {}, guards: ["air", "oil"] },
  politics: { stays: false, support: 60, why: "Keeps talking to Iran and shares a gas field with it; it hosts the largest US base." },
  network: { joins: "US-led coalition network", aircraftLink: true, how: "A combined air defence command post with the US since 2025; the regional air defence cell sits at Al Udeid since 12 Jan 2026.", source: "https://www.meforum.org/mef-reports/the-magazine-war-regional-missile-defense-against-iran", post: { base: "USA:caoc", what: "Its link to the coalition runs through the regional air defence cell (MEAD-CDOC) in the CAOC at Al Udeid, which shares warnings among the partners since 13 Jan 2026. Qatar keeps its own air defence command.", ifCut: "own", source: "https://www.jpost.com/middle-east/article-883254" } },
  sinceThen: [
    "Qatar joined the coalition against Iran. A ballistic missile fell on Al Udeid in early Mar 2026, and Ras Laffan was struck.",
    "Qatar says its F-15QAs shot down two Iranian Su-24s.",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "Qatar Emiri Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: QEAF, date: "2026-12-16" },
    { title: "MIM-104 Patriot (Wikipedia): operator purchases", url: PATRIOT, date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/QA/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
