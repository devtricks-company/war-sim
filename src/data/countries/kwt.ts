import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W, WAF } from "./sources";

/**
 * Kuwait on 20 Dec 2026, ten months into the Iran war (until 18 Dec 2026 this file described
 * 27 Feb 2026). Interceptor stocks after the war's use are our estimates and marked as such.
 */
const KAF = W("Kuwait_Air_Force");
const PATRIOT = W("MIM-104_Patriot");

export const KWT: CountryForces = {
  id: "KWT",
  mapId: "414",
  name: "Kuwait",
  forces: "Kuwait Armed Forces (Kuwait Air Force, Air Defence Command, Navy)",
  asOf: TODAY,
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
    { equipment: "patriot-pac3", count: r(80, 200, PATRIOT, { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply; about 75% used by Mar 2026" }) },
    { equipment: "patriot-pac2", count: r(20, 80, PATRIOT, { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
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
  sinceThen: [
    "Kuwait joined the coalition against Iran. The US embassy and Kuwait airport were hit in Mar 2026; Ali Al Salem is still attacked in Dec 2026.",
    "By 29 Mar 2026 Kuwait had used about 75% of its Patriot missiles.",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "Kuwait Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: KAF, date: "2026-12-16" },
    { title: "MIM-104 Patriot (Wikipedia): operators", url: PATRIOT, date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/KW/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and waiting for approval. */
  approved: null,
};
