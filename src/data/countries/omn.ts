import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W, WAF } from "./sources";

/**
 * Oman on 20 Dec 2026, ten months into the Iran war (until 18 Dec 2026 this file described
 * 27 Feb 2026). Interceptor stocks after the war's use are our estimates and marked as such.
 */
const RAFO = W("Royal_Air_Force_of_Oman");

export const OMN: CountryForces = {
  id: "OMN",
  mapId: "512",
  name: "Oman",
  forces: "Sultan's Armed Forces (Royal Air Force of Oman, Royal Navy of Oman)",
  asOf: TODAY,
  summary:
    "A small air force of F-16s and Typhoons. Oman faces Iran across the Strait of Hormuz, has long " +
    "been the go-between for talks with Tehran, and lets the US and UK use its southern bases.",
  bases: [
    { id: "adam", name: "Adam Air Base", lat: 22.492, lon: 57.384, kind: "air", source: OA("OOAD") },
    { id: "thumrait", name: "Thumrait Air Base", lat: 17.666, lon: 54.025, kind: "air", source: OA("OOTH") },
    { id: "masirah", name: "Masirah Air Base", lat: 20.675, lon: 58.89, kind: "air", source: OA("OOMA") },
    { id: "khasab", name: "Khasab (Musandam, on the Strait of Hormuz)", lat: 26.171, lon: 56.241, kind: "naval", source: OA("OOKB") },
    { id: "muscat-ad", name: "Air defence sites, Muscat", lat: 23.6, lon: 58.4, kind: "air-defence", source: NE, note: "Game position." },
  ],
  units: [
    { id: "typhoon", name: "Typhoon squadron", equipment: "typhoon", base: "adam", count: n(12, RAFO, { note: WAF }) },
    { id: "f16", name: "F-16C/D squadron", equipment: "f-16", base: "thumrait", count: n(23, RAFO, { note: `${WAF}: 17 C and 6 D` }) },
    { id: "nasams", name: "NASAMS batteries", equipment: "nasams", base: "muscat-ad", count: r(1, 3, W("NASAMS"), { estimate: true, note: "contract signed 2014" }) },
  ],
  stocks: [{ equipment: "nasams", count: r(40, 130, W("NASAMS"), { estimate: true, date: "2026-12-20", note: "Game estimate after ten months of war: what was there before, less what was used, plus resupply" }) }],
  strengths: ["Southern bases far from Iran, useful to the US and UK.", "Controls the south side of the Strait of Hormuz."],
  weaknesses: ["Small air force and light air defence.", "Musandam sits right next to Iran's naval bases."],
  doctrine: [
    "Prefers to stay out of the fighting and keep talks with Iran going.",
    "Defends its own territory; allows allied use of bases.",
  ],
  playbook: { posture: "defend", scouts: 0, hides: false, decoys: 0, saveBelow: 0.7, wants: {}, guards: ["air", "naval"] },
  politics: { stays: false, support: 45, why: "Prefers to stay out of the fighting and passes messages between the two sides." },
  network: { joins: null, aircraftLink: true, how: "Not named among the countries in the regional air defence cell; Oman keeps apart and mediates, so in the game it fights with its own radars.", source: "https://www.meforum.org/mef-reports/the-magazine-war-regional-missile-defense-against-iran", post: null, estimate: true },
  sinceThen: [
    "Oman joined the coalition against Iran; its southern bases support the US Navy's blockade.",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "Royal Air Force of Oman (Wikipedia, inventory from FlightGlobal 2026)", url: RAFO, date: "2026-12-16" },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/OM/", date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
