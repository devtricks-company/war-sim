import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { OA, TODAY, W } from "./sources";

/** Denmark on 20 Dec 2026. */
const READ = "2026-12-25";
const RDAF = W("Royal_Danish_Air_Force");
const NAVY = W("Royal_Danish_Navy");
const NASAMS = "https://nordicdefencesector.com/en/article/danish-nasams-unit-now-operational";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });

export const DNK: CountryForces = {
  id: "DNK",
  mapId: "208",
  name: "Denmark",
  forces: "Danish Defence (Royal Danish Air Force and Navy)",
  asOf: TODAY,
  summary:
    "Denmark holds the door of the Baltic: every ship in or out passes its straits. It flies only the F-35A since its " +
    "last F-16s retired in January 2026, and its frigates belong to the best air defence ships in the north. On the " +
    "ground it had no air defence at all for twenty years; the first battery came in 2026.",
  bases: [
    { id: "skrydstrup", name: "Skrydstrup air base", lat: 55.221, lon: 9.267, kind: "air", source: OA("EKSP") },
    { id: "aalborg", name: "Aalborg air base", lat: 57.095, lon: 9.85, kind: "air", source: OA("EKYT") },
    { id: "korsor", name: "Korsør naval base", lat: 55.33, lon: 11.13, kind: "naval", source: NAVY },
    { id: "bornholm-patrol", name: "Frigate south of Bornholm", lat: 54.85, lon: 15.6, kind: "naval", atSea: true, source: NAVY, note: "Game position. Danish ships watch the waters around Bornholm and the straits; where each ship is changes every day." },
  ],
  units: [
    { id: "f35", name: "Fighter Wing Skrydstrup, F-35A", equipment: "f-35a", base: "skrydstrup", count: est(14, 21, RDAF, "21 delivered of 27, and 16 more ordered; some train crews") },
    { id: "nasams", name: "NASAMS fire unit", equipment: "nasams", base: "skrydstrup", count: n(1, NASAMS, { date: READ, note: "ready since July 2026; its place is a game choice" }) },
    { id: "huitfeldt", name: "Iver Huitfeldt frigate, Korsør", names: ["Iver Huitfeldt"], equipment: "iver-huitfeldt", base: "korsor", count: est(1, 1, NAVY, "Three in service; one is counted as at sea and one as in maintenance") },
    { id: "huitfeldt-patrol", name: "Iver Huitfeldt frigate on patrol", names: ["Niels Juel"], equipment: "iver-huitfeldt", base: "bornholm-patrol", count: est(1, 1, NAVY, "Game estimate: which ship is at sea changes") },
  ],
  stocks: [
    { equipment: "gbu-31", count: est(100, 400, RDAF, "Game estimate: guided bombs") },
    { equipment: "gbu-39", count: est(100, 400, RDAF, "Game estimate: small guided bombs") },
    { equipment: "nasams", count: est(20, 60, NASAMS, "Game estimate: one to three loads") },
    { equipment: "sm-2", count: est(30, 80, NAVY, "Game estimate: for the frigates") },
    { equipment: "essm", count: est(60, 130, NAVY, "Game estimate: for the frigates") },
    { equipment: "harpoon-ship", count: est(16, 50, W("Harpoon_(missile)"), "Game estimate: for the frigates") },
  ],
  supply: [],
  strengths: [
    "A whole air force of stealth fighters.",
    "Controls the straits between the Baltic and the North Sea.",
    "Frigates with SM-2 missiles.",
  ],
  weaknesses: [
    "One battery of ground-based air defence for the whole country.",
    "Few aircraft and ships, so each loss counts.",
    "No long-range missiles of its own yet.",
  ],
  doctrine: [
    "Keeps the straits open for its allies and closed to the enemy.",
    "Its F-35s join strikes that its allies plan.",
    "Protects first: Skrydstrup, then the naval bases.",
  ],
  playbook: { posture: "defend", joins: true, scouts: 0, hides: false, decoys: 0, saveBelow: 0.7, wants: {}, guards: ["air", "naval"] },
  politics: { stays: false, support: 80, why: "One of the firmest supporters of Ukraine, but small and hardly protected against missiles." },
  network: {
    joins: "NATO's air and missile defence network", aircraftLink: true,
    how: "In NATO's integrated air and missile defence; its F-35s and frigates use Link 16.",
    source: "https://defence-industry.eu/nato-upgrades-baltic-air-defence-into-integrated-shield-against-drones-aircraft-and-missiles/",
    post: { base: "DEU:caoc-uedem", what: "Game choice: its link with the partners runs through the air operations centre at Uedem. Its own forces stay linked without it.", ifCut: "own", source: "https://ac.nato.int/about/caoc/uedem", estimate: true },
  },
  sinceThen: [
    "The last F-16s retired on 18 Jan 2026.",
    "The first NASAMS unit was ready in July 2026.",
  ],
  sources: [
    { title: "Royal Danish Air Force (Wikipedia)", url: RDAF, date: READ },
    { title: "Royal Danish Navy (Wikipedia)", url: NAVY, date: READ },
    { title: "Danish NASAMS unit now operational (Nordic Defence Sector, 2026)", url: NASAMS, date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/DK/", date: READ },
  ],
  airlift: false,
  approved: null,
};
