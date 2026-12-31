import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { HIMARS_READ, NE, OA, TODAY, W, WAF, MADE, SUPPLY_READ } from "./sources";

/**
 * United Arab Emirates on 20 Dec 2026, ten months into the Iran war (until 18 Dec 2026 this file described
 * 27 Feb 2026). Interceptor stocks after the war's use are our estimates and marked as such.
 */
const UAEAF = W("United_Arab_Emirates_Air_Force");
const PATRIOT = W("MIM-104_Patriot");

export const ARE: CountryForces = {
  id: "ARE",
  mapId: "784",
  name: "United Arab Emirates",
  forces: "UAE Armed Forces (Air Force and Air Defence, Navy)",
  asOf: TODAY,
  summary:
    "A small, rich and well-equipped force: modern F-16 Block 60s and Mirages, Saab GlobalEye radar " +
    "planes, and the only Persian Gulf state besides Saudi Arabia with THAAD. Its cities, oil and Al Dhafra " +
    "(home to US aircraft) are within reach of Iran's short-range missiles.",
  bases: [
    { id: "al-dhafra", name: "Al Dhafra Air Base", lat: 24.248, lon: 54.548, kind: "air", source: OA("OMAM") },
    { id: "al-minhad", name: "Al Minhad Air Base", lat: 25.027, lon: 55.366, kind: "air", source: OA("OMDM") },
    { id: "liwa", name: "Liwa Air Base", lat: 23.651, lon: 53.824, kind: "air", source: OA("OMLW") },
    { id: "sweihan", name: "Sweihan Air Base", lat: 24.527, lon: 54.975, kind: "air", source: W("Sweihan_Air_Base"), note: "Drone base." },
    { id: "abu-dhabi-ad", name: "Air defence sites, Abu Dhabi", lat: 24.42, lon: 54.45, kind: "air-defence", source: NE, note: "Game position near the capital." },
    { id: "dubai-ad", name: "Air defence sites, Dubai", lat: 25.15, lon: 55.3, kind: "air-defence", source: NE, note: "Game position." },
    { id: "abu-dhabi-naval", name: "Abu Dhabi naval base", lat: 24.52, lon: 54.39, kind: "naval", source: NE, note: "Approximate." },
    { id: "ruwais", name: "Ruwais refinery and port", lat: 24.11, lon: 52.73, kind: "oil", source: NE, note: "Approximate." },
  ],
  units: [
    { id: "f16", name: "F-16E/F Block 60 wing", equipment: "f-16", base: "al-dhafra", count: n(76, UAEAF, { note: `${WAF}: 55 E and 21 F` }) },
    { id: "mirage", name: "Mirage 2000-9 wing", equipment: "mirage-2000-9", base: "al-minhad", count: n(59, UAEAF, { note: `${WAF}: 44 single-seat and 15 two-seat` }) },
    { id: "mrtt", name: "A330 MRTT tankers", equipment: "a330-mrtt", base: "al-dhafra", count: n(5, UAEAF, { note: WAF }) },
    { id: "globaleye", name: "GlobalEye early warning", equipment: "globaleye", base: "al-dhafra", count: n(5, W("Saab_GlobalEye"), { note: "5 ordered; most delivered by 2026" }) },
    { id: "wing-loong", name: "Wing Loong II drones", equipment: "wing-loong-2", base: "sweihan", count: r(15, 30, W("CAIG_Wing_Loong_II"), { estimate: true }) },
    { id: "thaad", name: "THAAD batteries", equipment: "thaad", base: "abu-dhabi-ad", count: n(2, W("Terminal_High_Altitude_Area_Defense")) },
    { id: "patriot", name: "Patriot batteries", equipment: "patriot-pac3", base: "dubai-ad", count: r(8, 12, PATRIOT, { estimate: true, note: "based on interceptor purchases" }) },
    { id: "km-sam", name: "KM-SAM (Cheongung II) batteries", equipment: "km-sam", base: "abu-dhabi-ad", count: r(0, 4, W("KM-SAM"), { note: "12 ordered in 2022; deliveries began 2024-25", estimate: true }) },
    { id: "pantsir", name: "Pantsir-S1 vehicles", equipment: "pantsir-s1", base: "al-dhafra", count: n(42, W("Pantsir_missile_system")) },
    { id: "himars", name: "HIMARS batteries", equipment: "himars", base: "al-dhafra", count: r(12, 32, W("M142_HIMARS"), { estimate: true, date: HIMARS_READ, note: "One list has 32, another 12. Where they are is not published: a game choice" }) },
  ],
  stocks: [
    { equipment: "atacms", count: r(50, 100, W("MGM-140_ATACMS"), { estimate: true, date: HIMARS_READ, note: "100 ordered in 2014; what is left is not published" }) },
    { equipment: "gmlrs", count: r(200, 600, W("M142_HIMARS"), { estimate: true, date: HIMARS_READ, note: "Game estimate: not published" }) },
    { equipment: "thaad", count: r(30, 90, W("Terminal_High_Altitude_Area_Defense"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "patriot-pac3", count: r(150, 300, PATRIOT, { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply; about 75% of 740 used by Mar 2026" }) },
    { equipment: "patriot-pac2", count: r(40, 100, PATRIOT, { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "km-sam", count: r(0, 100, W("KM-SAM"), { estimate: true }) },
    { equipment: "pantsir-s1", count: r(250, 450, W("Pantsir_missile_system"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "patriot-pac3", perDay: n(0.2, MADE.pac3, { estimate: true, date: SUPPLY_READ, note: "Game estimate: this country's part of the 620 built in 2025 for all buyers (about 1.7 a day)" }) },
  ],
  strengths: [
    "Modern US and French fighters and its own airborne radar (GlobalEye).",
    "THAAD and Patriot cover the main cities; the US adds more at Al Dhafra.",
    "Combat experience in Yemen and Libya; trained with US forces for decades.",
  ],
  weaknesses: [
    "Its cities, ports and oil sites are 150-300 km from Iran's coast: very short warning time.",
    "Few interceptors compared with what Iran can fire; THAAD was already used against the Houthis in 2022.",
    "Small population: pilots and crews are few.",
  ],
  doctrine: [
    "Protects first: Abu Dhabi, Dubai, the oil and gas sites and Al Dhafra.",
    "Prefers to defend rather than strike Iran directly; strikes only alongside the US.",
    "Uses THAAD for ballistic missiles aimed at cities, Patriot for the rest, Pantsir for drones.",
  ],
  playbook: {
    posture: "defend", joins: true, scouts: 0, patrols: { areas: 1, fighters: 2 }, hides: false, decoys: 0, saveBelow: 0.7,
    wants: {}, guards: ["air", "oil", "naval"],
  },
  politics: { stays: false, support: 80, why: "Struck itself and close to the US, but its trade and cities depend on calm." },
  network: { joins: "US-led coalition network", aircraftLink: true, how: "Runs its own air defence, but leans on US sensors and cueing; it flies its own GlobalEye radar planes.", source: "https://www.meforum.org/mef-reports/the-magazine-war-regional-missile-defense-against-iran", post: { base: "USA:caoc", what: "Its link to the coalition runs through the regional air defence cell (MEAD-CDOC) in the CAOC at Al Udeid, which shares warnings among the partners since 13 Jan 2026. The UAE keeps its own air defence command and GlobalEyes.", ifCut: "own", source: "https://www.jpost.com/middle-east/article-883254" } },
  sinceThen: [
    "The UAE joined the coalition against Iran. Iranian missiles and drones were fired at Al Dhafra, Abu Dhabi and Dubai; a THAAD radar was hit on 1-2 Mar 2026.",
    "By 29 Mar 2026 the UAE had used about 75% of its Patriot missiles (analysis quoted by Wikipedia).",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "United Arab Emirates Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: UAEAF, date: "2026-12-16" },
    { title: "MIM-104 Patriot (Wikipedia): operator purchases", url: PATRIOT, date: "2026-12-16" },
    { title: "THAAD (Wikipedia): operators", url: W("Terminal_High_Altitude_Area_Defense"), date: "2026-12-16" },
    { title: "M142 HIMARS (Wikipedia): operators", url: W("M142_HIMARS"), date: HIMARS_READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/AE/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
