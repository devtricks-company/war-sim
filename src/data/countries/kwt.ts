import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, PRE_WAR, W, WAF } from "./sources";

/** Kuwait, as it stood on 27 Feb 2026. Read 16 Dec 2026. */
const KAF = W("Kuwait_Air_Force");
const PATRIOT = W("MIM-104_Patriot");

export const KWT: CountryForces = {
  id: "KWT",
  mapId: "414",
  name: "Kuwait",
  forces: "Kuwait Armed Forces (Kuwait Air Force, Air Defence Command, Navy)",
  asOf: PRE_WAR,
  summary:
    "A small force of Hornets and new Typhoons, with a strong Patriot shield, wedged between Iraq and " +
    "Iran. It hosts large US Army bases (Camp Arifjan, Ali Al Salem) that are in range of Iraqi militia drones.",
  bases: [
    { id: "ali-al-salem", name: "Ali Al Salem Air Base", lat: 29.347, lon: 47.52, kind: "air", source: OA("OKAS") },
    { id: "ahmed-al-jaber", name: "Ahmed Al Jaber Air Base", lat: 28.935, lon: 47.792, kind: "air", source: OA("OKAJ") },
    { id: "kuwait-ad", name: "Air defence sites, Kuwait City", lat: 29.3, lon: 47.95, kind: "air-defence", source: NE, note: "Game position." },
    { id: "mina-al-ahmadi", name: "Mina al-Ahmadi refinery and port", lat: 29.07, lon: 48.15, kind: "oil", source: NE, note: "Approximate." },
  ],
  units: [
    { id: "hornet", name: "F/A-18C/D Hornet wing", equipment: "fa-18cd", base: "ali-al-salem", count: n(34, KAF, { note: `${WAF}: 27 C and 7 D` }) },
    { id: "typhoon", name: "Typhoon wing", equipment: "typhoon", base: "ali-al-salem", count: n(20, KAF, { note: `${WAF}; 28 ordered` }) },
    { id: "patriot", name: "Patriot batteries", equipment: "patriot-pac3", base: "kuwait-ad", count: n(14, PATRIOT, { note: "14 systems, 8 of them PAC-3" }) },
    { id: "nasams", name: "NASAMS batteries", equipment: "nasams", base: "mina-al-ahmadi", count: r(1, 3, W("NASAMS"), { estimate: true, note: "number not public" }) },
  ],
  stocks: [
    { equipment: "patriot-pac3", count: r(300, 600, PATRIOT, { estimate: true }) },
    { equipment: "patriot-pac2", count: r(100, 300, PATRIOT, { estimate: true }) },
  ],
  strengths: [
    "Fourteen Patriot systems for a very small country: dense cover.",
    "Large US Army presence and supplies at Camp Arifjan.",
  ],
  weaknesses: [
    "Small air force; Hornets are old.",
    "Iraq is at the border: militia drones and rockets need almost no range.",
    "One main oil port and refinery area.",
  ],
  doctrine: [
    "Protects first: Kuwait City, the oil sites and the US bases.",
    "Defends only; does not strike Iran or Iraq on its own.",
  ],
  sinceThen: ["Kuwait joined the coalition against Iran in the 2026 war."],
  sources: [
    { title: "Kuwait Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: KAF, date: "2026-12-16" },
    { title: "MIM-104 Patriot (Wikipedia): operators", url: PATRIOT, date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/KW/", date: "2026-12-16" },
  ],
  approved: "2026-12-16",
};
