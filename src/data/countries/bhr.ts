import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { HIMARS_READ, NE, OA, TODAY, W, WAF, MADE, SUPPLY_READ } from "./sources";

/**
 * Bahrain on 20 Dec 2026, ten months into the Iran war (until 18 Dec 2026 this file described
 * 27 Feb 2026). Interceptor stocks after the war's use are our estimates and marked as such.
 */
const ROCKETS = "https://defensemirror.com/news/23445/US_Approves_Sale_of_ATACMS__GMLRS_to_Bahrain_for__300_Million";
const RBAF = W("Royal_Bahraini_Air_Force");

export const BHR: CountryForces = {
  id: "BHR",
  mapId: "048",
  name: "Bahrain",
  forces: "Bahrain Defence Force (Royal Bahraini Air Force, Navy, Air Defence)",
  asOf: TODAY,
  summary:
    "An island state with a small F-16 force, newly upgraded to Block 70, and home of the US Fifth " +
    "Fleet. Its own air defence is light; it relies on US ships and Saudi Patriot cover.",
  bases: [
    { id: "isa", name: "Isa Air Base", lat: 25.918, lon: 50.591, kind: "air", source: OA("OBBS") },
    { id: "manama-ad", name: "Air defence sites, Manama", lat: 26.2, lon: 50.58, kind: "air-defence", source: NE, note: "Game position." },
    { id: "sitra", name: "Sitra refinery", lat: 26.15, lon: 50.62, kind: "oil", source: NE, note: "Approximate." },
  ],
  units: [
    { id: "f16v", name: "F-16 Block 70 squadron", equipment: "f-16", base: "isa", count: n(16, RBAF, { note: "delivered from 2023" }) },
    { id: "f16c", name: "F-16C/D squadron", equipment: "f-16", base: "isa", count: n(20, RBAF, { note: WAF }) },
    { id: "hawk", name: "I-Hawk battery", equipment: "hawk", base: "manama-ad", count: r(1, 2, W("MIM-23_Hawk"), { estimate: true }) },
    { id: "patriot", name: "Patriot battery", equipment: "patriot-pac3", base: "manama-ad", count: r(0, 1, W("MIM-104_Patriot"), { estimate: true, note: "bought in 2019; delivery status not public" }) },
    { id: "m270", name: "M270 battery", equipment: "m270", base: "isa", count: n(9, W("M270_Multiple_Launch_Rocket_System"), { date: HIMARS_READ, note: "Where they are is not published: a game choice" }) },
  ],
  stocks: [
    { equipment: "atacms", count: r(30, 120, ROCKETS, { estimate: true, date: HIMARS_READ, note: "Game estimate: 30 older ones, and 110 more approved in 2018; how many came and were used is not published" }) },
    { equipment: "gmlrs", count: r(200, 720, ROCKETS, { estimate: true, date: HIMARS_READ, note: "Game estimate: 120 pods of six approved in 2018; how many came and were used is not published" }) },
    { equipment: "hawk", count: r(20, 60, W("MIM-23_Hawk"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "patriot-pac3", count: r(0, 15, W("MIM-104_Patriot"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply; up to 87% used by Mar 2026" }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "patriot-pac3", perDay: n(0.1, MADE.pac3, { estimate: true, date: SUPPLY_READ, note: "Game estimate: this country's part of the 620 built in 2025 for all buyers (about 1.7 a day)" }) },
  ],
  strengths: ["New F-16 Block 70s.", "US Fifth Fleet headquarters and its ships next door."],
  weaknesses: [
    "Very little air defence of its own.",
    "Small island: the Fifth Fleet base, the air base and the refinery are all close together.",
  ],
  doctrine: [
    "Protects first: Manama, the Fifth Fleet base and the refinery.",
    "Defends only, under the cover of US and Saudi forces.",
  ],
  playbook: { posture: "defend", scouts: 0, hides: false, decoys: 0, saveBelow: 1, wants: {}, guards: ["naval", "air", "oil"] },
  politics: { stays: false, support: 75, why: "Depends on the US fleet and Saudi Arabia for its safety, but is small and very close to Iran." },
  network: { joins: "US-led coalition network", aircraftLink: true, how: "A combined US-Bahraini air defence command post at Ras al-Bar since 2025.", source: "https://www.meforum.org/mef-reports/the-magazine-war-regional-missile-defense-against-iran", post: { base: "USA:caoc", what: "Its link to the coalition runs through the regional air defence cell (MEAD-CDOC) in the CAOC at Al Udeid, which shares warnings among the partners since 13 Jan 2026. Bahrain keeps its own air defence command.", ifCut: "own", source: "https://www.jpost.com/middle-east/article-883254" } },
  sinceThen: [
    "Bahrain joined the coalition against Iran. By 29 Mar 2026 it had used up to 87% of its Patriot missiles.",
    "Iranian attacks on Bahrain go on: a Patriot radar there was destroyed on 21 Nov 2026.",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "Royal Bahraini Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: RBAF, date: "2026-12-16" },
    { title: "GMLRS and ATACMS for Bahrain (DefenseMirror, 2018)", url: ROCKETS, date: HIMARS_READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/BH/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
