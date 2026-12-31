import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W, WAF, MADE, SUPPLY_READ } from "./sources";

/**
 * Saudi Arabia on 20 Dec 2026, ten months into the Iran war (until 18 Dec 2026 this file described
 * 27 Feb 2026). Interceptor stocks after the war's use are our estimates and marked as such.
 */
const RSAF = W("Royal_Saudi_Air_Force");
const RSADF = W("Royal_Saudi_Air_Defense_Forces");

export const SAU: CountryForces = {
  id: "SAU",
  mapId: "682",
  name: "Saudi Arabia",
  forces: "Saudi Arabian Armed Forces (Royal Saudi Air Force, Air Defence Forces, Navy)",
  asOf: TODAY,
  summary:
    "The biggest air force among the Persian Gulf states, with about 230 F-15s, Typhoons and Tornados, and a " +
    "large Patriot force hardened by years of Houthi missile attacks. Its oil sites on the Persian Gulf coast " +
    "are the world's most important and lie within easy reach of Iran.",
  bases: [
    { id: "dhahran", name: "King Abdulaziz Air Base (Dhahran)", lat: 26.265, lon: 50.152, kind: "air", source: OA("OEDR") },
    { id: "tabuk", name: "King Faisal Air Base (Tabuk)", lat: 28.371, lon: 36.625, kind: "air", source: OA("OETB") },
    { id: "khamis", name: "King Khalid Air Base (Khamis Mushait)", lat: 18.297, lon: 42.804, kind: "air", source: OA("OEKM") },
    { id: "taif", name: "King Fahd Air Base (Taif)", lat: 21.485, lon: 40.544, kind: "air", source: OA("OETF") },
    { id: "prince-sultan", name: "Prince Sultan Air Base (Al Kharj)", lat: 24.063, lon: 47.581, kind: "air", source: OA("OEPS") },
    { id: "riyadh", name: "Ministry of Defence, Riyadh", lat: 24.69, lon: 46.72, kind: "command", source: NE, note: "Approximate." },
    { id: "ad-east", name: "Air defence sites, Eastern Province", lat: 26.3, lon: 50.0, kind: "air-defence", source: NE, note: "Game position covering Dhahran, Ras Tanura and Abqaiq." },
    { id: "ad-riyadh", name: "Air defence sites, Riyadh", lat: 24.8, lon: 46.7, kind: "air-defence", source: NE, note: "Game position." },
    { id: "ad-south", name: "Air defence sites, south-west", lat: 18.3, lon: 42.75, kind: "air-defence", source: NE, note: "Game position near Khamis Mushait, facing Yemen." },
    { id: "ras-tanura", name: "Ras Tanura oil terminal", lat: 26.706, lon: 50.053, kind: "oil", source: W("Ras_Tanura") },
    { id: "abqaiq", name: "Abqaiq oil processing plant", lat: 25.935, lon: 49.666, kind: "oil", source: W("Abqaiq") },
  ],
  units: [
    { id: "f15sa", name: "F-15SA wings", equipment: "f-15e", base: "khamis", count: r(139, 153, RSAF, { date: "2026-12-20", note: "84 new-build and 70 upgraded F-15S before the war (WAF table is ambiguous); 1 lost in 2026" }) },
    { id: "f15c", name: "F-15C/D wings", equipment: "f-15c", base: "tabuk", count: r(60, 80, RSAF, { estimate: true, note: "WAF table is ambiguous" }) },
    { id: "typhoon", name: "Typhoon wings", equipment: "typhoon", base: "taif", count: n(72, RSAF, { note: WAF }) },
    { id: "tornado", name: "Tornado IDS wing", equipment: "tornado-ids", base: "dhahran", count: n(81, RSAF, { note: `${WAF}; not all flyable` }) },
    { id: "e3", name: "E-3A Sentry", equipment: "e-3", base: "prince-sultan", count: r(5, 6, RSAF, { note: WAF }) },
    { id: "mrtt", name: "A330 MRTT tankers", equipment: "a330-mrtt", base: "prince-sultan", count: n(6, RSAF, { note: WAF }) },
    { id: "wing-loong", name: "Wing Loong II drones", equipment: "wing-loong-2", base: "khamis", count: r(9, 29, W("CAIG_Wing_Loong_II"), { estimate: true, date: "2026-12-20", note: "1 lost in 2026" }) },
    { id: "thaad", name: "THAAD battery", equipment: "thaad", base: "ad-riyadh", count: n(1, W("Terminal_High_Altitude_Area_Defense"), { note: "first of 7 planned batteries, 2025" }) },
    { id: "patriot-east", name: "Patriot batteries, east", equipment: "patriot-pac3", base: "ad-east", count: r(8, 12, RSADF, { estimate: true }) },
    { id: "patriot-riyadh", name: "Patriot batteries, Riyadh", equipment: "patriot-pac3", base: "ad-riyadh", count: r(4, 8, RSADF, { estimate: true }) },
    { id: "patriot-south", name: "Patriot batteries, south-west", equipment: "patriot-pac2", base: "ad-south", count: r(4, 8, RSADF, { estimate: true }) },
  ],
  stocks: [
    { equipment: "thaad", count: r(5, 25, W("Terminal_High_Altitude_Area_Defense"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "patriot-pac3", count: r(250, 600, RSADF, { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "patriot-pac2", count: r(150, 400, RSADF, { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "storm-shadow", count: r(50, 150, W("Storm_Shadow"), { estimate: true }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "patriot-pac3", perDay: n(0.3, MADE.pac3, { estimate: true, date: SUPPLY_READ, note: "Game estimate: this country's part of the 620 built in 2025 for all buyers (about 1.7 a day)" }) },
  ],
  strengths: [
    "About 230 F-15s plus Typhoons: the largest fighter force in the Persian Gulf.",
    "Patriot crews with years of real experience against Houthi missiles and drones.",
    "Large country: western bases (Tabuk, Taif) are far from Iran.",
    "E-3 and tanker fleet to support long missions.",
  ],
  weaknesses: [
    "Oil sites (Abqaiq, Ras Tanura) are close to Iran and were hit by drones and cruise missiles in 2019.",
    "Long borders: threats from Iran in the east, Iraq in the north and Yemen in the south.",
    "Only one THAAD battery before the war.",
  ],
  doctrine: [
    "Protects first: the oil sites in the east, Riyadh, then the air bases.",
    "Keeps a strong defence facing Yemen as well as Iran.",
    "Strikes Iran only together with the US; prefers to defend and intercept.",
  ],
  playbook: {
    posture: "defend", joins: true, scouts: 0, patrols: { areas: 1, fighters: 2 }, hides: false, decoys: 0, saveBelow: 0.7,
    wants: {}, guards: ["oil", "air", "command"],
  },
  politics: { stays: false, support: 75, why: "Strong and Iran's rival, but closed its bases and airspace to a US operation earlier in this war." },
  network: { joins: "US-led coalition network", aircraftLink: true, how: "Runs its own air defence, but leans on US sensors and cueing; its E-3 radar planes and Patriots share the picture.", source: "https://www.meforum.org/mef-reports/the-magazine-war-regional-missile-defense-against-iran", post: { base: "USA:caoc", what: "Its link to the coalition runs through the regional air defence cell (MEAD-CDOC) in the CAOC at Al Udeid, which shares warnings among the partners since 13 Jan 2026. Saudi Arabia keeps its own air defence command and E-3s.", ifCut: "own", source: "https://www.jpost.com/middle-east/article-883254" } },
  sinceThen: [
    "Saudi Arabia joined the coalition against Iran. Prince Sultan Air Base and Ras Tanura were struck, and a THAAD radar was hit on 1-2 Mar 2026.",
    "The Houthis attacked Saudi airports in Oct 2026. One F-15SA and a Wing Loong II were lost in the war.",
  ],
  sources: [
    { title: "Middle East Eye: Persian Gulf states cut US access to airspace and bases (used for the politics setting)", url: "https://www.middleeasteye.net/news/gulf-states-derailed-trumps-project-freedom-cutting-us-access-airspace-bases", date: SUPPLY_READ },
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "Iran war 2026 losses (Global Military)", url: "https://www.globalmilitary.net/conflicts/iran-2026/", date: TODAY },
    { title: "Royal Saudi Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: RSAF, date: "2026-12-16" },
    { title: "Royal Saudi Air Defense Forces (Wikipedia)", url: RSADF, date: "2026-12-16" },
    { title: "THAAD (Wikipedia): operators", url: W("Terminal_High_Altitude_Area_Defense"), date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/SA/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
