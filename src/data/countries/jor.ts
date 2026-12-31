import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { HIMARS_READ, NE, OA, TODAY, W, WAF } from "./sources";

/**
 * Jordan on 20 Dec 2026, ten months into the Iran war (until 18 Dec 2026 this file described
 * 27 Feb 2026). Interceptor stocks after the war's use are our estimates and marked as such.
 */
const ARMY = W("List_of_equipment_of_the_Royal_Jordanian_Army");
const RJAF = W("Royal_Jordanian_Air_Force");

export const JOR: CountryForces = {
  id: "JOR",
  mapId: "400",
  name: "Jordan",
  forces: "Jordan Armed Forces (Royal Jordanian Air Force, Air Defence)",
  asOf: TODAY,
  summary:
    "A small F-16 force that sits on the path of Iranian missiles and drones flying to Israel, and " +
    "helped shoot them down in April and October 2024. It hosts US aircraft at Muwaffaq Salti.",
  bases: [
    { id: "muwaffaq-salti", name: "Muwaffaq Salti Air Base", lat: 31.826, lon: 36.782, kind: "air", source: OA("OJMS") },
    { id: "prince-hassan", name: "Prince Hassan Air Base", lat: 32.161, lon: 37.149, kind: "air", source: OA("OJHF") },
    { id: "zarqa", name: "Zarqa army base (HIMARS)", lat: 32.07, lon: 36.09, kind: "army", source: NE, note: "Position of the city. Where the launchers are is not published: a game choice." },
    { id: "amman-ad", name: "Air defence sites, Amman", lat: 31.95, lon: 35.93, kind: "air-defence", source: NE, note: "Game position." },
  ],
  units: [
    { id: "f16", name: "F-16AM/BM wing", equipment: "f-16", base: "muwaffaq-salti", count: n(62, RJAF, { note: `${WAF}: 44 AM and 18 BM` }) },
    { id: "hawk", name: "I-Hawk batteries", equipment: "hawk", base: "amman-ad", count: n(14, W("MIM-23_Hawk")) },
    { id: "patriot", name: "Patriot batteries", equipment: "patriot-pac2", base: "amman-ad", count: r(3, 4, W("MIM-104_Patriot")) },
    { id: "himars", name: "29th HIMARS Battalion", equipment: "himars", base: "zarqa", count: n(12, ARMY, { date: HIMARS_READ }) },
  ],
  stocks: [
    { equipment: "gmlrs", count: r(400, 576, ARMY, { estimate: true, date: HIMARS_READ, note: "96 pods of six rockets were bought; how many were used in training is not published" }) },
    { equipment: "hawk", count: r(200, 450, W("MIM-23_Hawk"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
    { equipment: "patriot-pac2", count: r(20, 80, W("MIM-104_Patriot"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) },
  ],
  strengths: ["Right under the flight path from Iran and Iraq to Israel.", "Experienced at intercepting drones in 2024."],
  weaknesses: ["Old F-16s and a small budget.", "Little defence against ballistic missiles."],
  doctrine: [
    "Shoots down whatever crosses its airspace; does not strike Iran.",
    "Protects first: Amman and the air bases.",
  ],
  playbook: { posture: "defend", scouts: 0, patrols: { areas: 1, fighters: 2 }, hides: false, decoys: 0, saveBelow: 0.7, wants: {}, guards: ["air"] },
  politics: { stays: false, support: 60, why: "Depends on US aid, but many of its people oppose the war." },
  network: { joins: "US-led coalition network", aircraftLink: true, how: "Shares warning and cueing with the US and Israel; it shot down Iranian drones over its land in April 2024.", source: "https://www.meforum.org/mef-reports/the-magazine-war-regional-missile-defense-against-iran", post: { base: "USA:caoc", what: "Its link to the coalition runs through the regional air defence cell (MEAD-CDOC) in the CAOC at Al Udeid, which shares warnings among the partners since 13 Jan 2026. Jordan keeps its own air defence command.", ifCut: "own", source: "https://www.jpost.com/middle-east/article-883254" } },
  sinceThen: [
    "Jordan joined the coalition against Iran. Iranian missiles were fired at Jordan and a THAAD radar there was hit on 1-2 Mar 2026; Muwaffaq Salti is a main US base in the war.",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "Royal Jordanian Air Force (Wikipedia, inventory from FlightGlobal 2026)", url: RJAF, date: "2026-12-16" },
    { title: "Equipment of the Royal Jordanian Army (Wikipedia): HIMARS and its rockets", url: ARMY, date: HIMARS_READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/JO/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
