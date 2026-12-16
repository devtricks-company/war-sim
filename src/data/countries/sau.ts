import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, PRE_WAR, W, WAF } from "./sources";

/** Saudi Arabia, as it stood on 27 Feb 2026. Read 16 Dec 2026. */
const RSAF = W("Royal_Saudi_Air_Force");
const RSADF = W("Royal_Saudi_Air_Defense_Forces");

export const SAU: CountryForces = {
  id: "SAU",
  mapId: "682",
  name: "Saudi Arabia",
  forces: "Saudi Arabian Armed Forces (Royal Saudi Air Force, Air Defence Forces, Navy)",
  asOf: PRE_WAR,
  summary:
    "The biggest air force among the Gulf states, with about 230 F-15s, Typhoons and Tornados, and a " +
    "large Patriot force hardened by years of Houthi missile attacks. Its oil sites on the Gulf coast " +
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
    { id: "f15sa", name: "F-15SA wings", equipment: "f-15e", base: "khamis", count: r(140, 154, RSAF, { note: "84 new-build and 70 upgraded F-15S; WAF table is ambiguous" }) },
    { id: "f15c", name: "F-15C/D wings", equipment: "f-15c", base: "tabuk", count: r(60, 80, RSAF, { estimate: true, note: "WAF table is ambiguous" }) },
    { id: "typhoon", name: "Typhoon wings", equipment: "typhoon", base: "taif", count: n(72, RSAF, { note: WAF }) },
    { id: "tornado", name: "Tornado IDS wing", equipment: "tornado-ids", base: "dhahran", count: n(81, RSAF, { note: `${WAF}; not all flyable` }) },
    { id: "e3", name: "E-3A Sentry", equipment: "e-3", base: "prince-sultan", count: r(5, 6, RSAF, { note: WAF }) },
    { id: "mrtt", name: "A330 MRTT tankers", equipment: "a330-mrtt", base: "prince-sultan", count: n(6, RSAF, { note: WAF }) },
    { id: "wing-loong", name: "Wing Loong II drones", equipment: "wing-loong-2", base: "khamis", count: r(10, 30, W("CAIG_Wing_Loong_II"), { estimate: true }) },
    { id: "thaad", name: "THAAD battery", equipment: "thaad", base: "ad-riyadh", count: n(1, W("Terminal_High_Altitude_Area_Defense"), { note: "first of 7 planned batteries, 2025" }) },
    { id: "patriot-east", name: "Patriot batteries, east", equipment: "patriot-pac3", base: "ad-east", count: r(8, 12, RSADF, { estimate: true }) },
    { id: "patriot-riyadh", name: "Patriot batteries, Riyadh", equipment: "patriot-pac3", base: "ad-riyadh", count: r(4, 8, RSADF, { estimate: true }) },
    { id: "patriot-south", name: "Patriot batteries, south-west", equipment: "patriot-pac2", base: "ad-south", count: r(4, 8, RSADF, { estimate: true }) },
  ],
  stocks: [
    { equipment: "thaad", count: r(24, 48, W("Terminal_High_Altitude_Area_Defense"), { estimate: true }) },
    { equipment: "patriot-pac3", count: r(500, 1000, RSADF, { estimate: true, note: "large purchases, heavy use against the Houthis 2015-2022" }) },
    { equipment: "patriot-pac2", count: r(300, 600, RSADF, { estimate: true }) },
    { equipment: "storm-shadow", count: r(50, 150, W("Storm_Shadow"), { estimate: true }) },
  ],
  strengths: [
    "About 230 F-15s plus Typhoons: the largest fighter force in the Gulf.",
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
  sinceThen: [
    "Saudi Arabia joined the coalition against Iran in the 2026 war.",
  ],
  sources: [
    { title: "Royal Saudi Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: RSAF, date: "2026-12-16" },
    { title: "Royal Saudi Air Defense Forces (Wikipedia)", url: RSADF, date: "2026-12-16" },
    { title: "THAAD (Wikipedia): operators", url: W("Terminal_High_Altitude_Area_Defense"), date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/SA/", date: "2026-12-16" },
  ],
  approved: "2026-12-16",
};
