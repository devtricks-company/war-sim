import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { OA, TODAY, W } from "./sources";

/**
 * Germany on 20 Dec 2026, with the aircraft NATO owns together (radar planes at Geilenkirchen, tankers at
 * Eindhoven, Global Hawks at Sigonella) and NATO's air operations centre at Uedem.
 */
const READ = "2026-12-25";
const GAF = W("German_Air_Force");
const GBAD = "https://www.grosswald.org/european-air-and-missile-defence-tracker/";
const NAVY = W("German_Navy");
const POLICING = "https://defence-industry.eu/nato-upgrades-baltic-air-defence-into-integrated-shield-against-drones-aircraft-and-missiles/";
const UEDEM = "https://ac.nato.int/about/caoc/uedem";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });
const TYPHOONS = "141 Eurofighters in all in four wings; about half can usually fly at once. The split is a game estimate";

export const DEU: CountryForces = {
  id: "DEU",
  mapId: "276",
  name: "Germany",
  forces: "German Air Force and Navy, and the aircraft NATO countries own together",
  asOf: TODAY,
  summary:
    "The hub behind the front: NATO's air operations centre, its radar planes, most of the Patriots in Europe and the " +
    "airfields through which help from the United States arrives. Its own strength is about 140 Eurofighters and its old " +
    "Tornados with the Taurus cruise missile. Its first F-35s are not here yet, and its air defence has too few batteries.",
  bases: [
    { id: "caoc-uedem", name: "NATO Combined Air Operations Centre (Uedem)", lat: 51.66, lon: 6.36, kind: "command", source: UEDEM, note: "Approximate." },
    { id: "norvenich", name: "Nörvenich air base", lat: 50.831, lon: 6.658, kind: "air", source: OA("ETNN") },
    { id: "wittmund", name: "Wittmund air base", lat: 53.548, lon: 7.667, kind: "air", source: OA("ETNT") },
    { id: "laage", name: "Laage air base (Rostock)", lat: 53.918, lon: 12.278, kind: "air", source: OA("ETNL") },
    { id: "neuburg", name: "Neuburg air base", lat: 48.711, lon: 11.212, kind: "air", source: OA("ETSN") },
    { id: "buchel", name: "Büchel air base", lat: 50.174, lon: 7.063, kind: "air", source: OA("ETSB") },
    { id: "schleswig", name: "Schleswig air base", lat: 54.459, lon: 9.516, kind: "air", source: OA("ETNS") },
    { id: "geilenkirchen", name: "NATO Air Base Geilenkirchen (radar planes)", lat: 50.961, lon: 6.042, kind: "air", source: OA("ETNG") },
    { id: "eindhoven", name: "Eindhoven air base (shared NATO tankers)", lat: 51.45, lon: 5.375, kind: "air", host: "NLD", source: OA("EHEH") },
    { id: "sigonella-ags", name: "NATO Global Hawks (Sigonella)", lat: 37.402, lon: 14.922, kind: "air", host: "ITA", source: OA("LICZ") },
    { id: "amari-det", name: "German Eurofighters at Ämari", lat: 59.26, lon: 24.205, kind: "air", host: "EST", source: OA("EEEI") },
    { id: "ad-sanitz", name: "Patriot sites, Baltic coast (Sanitz)", lat: 54.07, lon: 12.37, kind: "air-defence", source: GBAD, note: "Approximate: position of the town." },
    { id: "ad-husum", name: "Patriot sites, Husum", lat: 54.51, lon: 9.138, kind: "air-defence", source: OA("EDXJ") },
    { id: "holzdorf", name: "Holzdorf (Arrow 3)", lat: 51.768, lon: 13.168, kind: "air-defence", source: OA("ETSH") },
    { id: "wilhelmshaven", name: "Wilhelmshaven naval base", lat: 53.52, lon: 8.15, kind: "naval", source: NAVY },
    { id: "warnemunde", name: "Warnemünde naval base", lat: 54.17, lon: 12.09, kind: "naval", source: NAVY },
    { id: "gelsdorf", name: "Strategic Reconnaissance Command (Gelsdorf)", lat: 50.58, lon: 7.03, kind: "command", source: W("SAR-Lupe"), note: "Approximate. Holds the radar satellites." },
  ],
  units: [
    { id: "typhoon-norvenich", name: "Tactical Air Wing 31, Eurofighter", equipment: "typhoon", base: "norvenich", count: est(14, 22, GAF, TYPHOONS) },
    { id: "typhoon-wittmund", name: "Tactical Air Wing 71, Eurofighter", equipment: "typhoon", base: "wittmund", count: est(8, 14, GAF, TYPHOONS) },
    { id: "typhoon-laage", name: "Tactical Air Wing 73, Eurofighter", equipment: "typhoon", base: "laage", count: est(14, 22, GAF, TYPHOONS) },
    { id: "typhoon-neuburg", name: "Tactical Air Wing 74, Eurofighter", equipment: "typhoon", base: "neuburg", count: est(12, 20, GAF, TYPHOONS) },
    { id: "typhoon-amari", name: "Baltic Air Policing detachment, Eurofighter", equipment: "typhoon", base: "amari-det", count: n(5, POLICING, { date: READ, note: "at Ämari since 1 Dec 2026" }) },
    { id: "tornado", name: "Tactical Air Wing 33, Tornado IDS", equipment: "tornado-ids", base: "buchel", count: est(18, 30, GAF, "63 in service in all; old, and many are waiting for parts") },
    { id: "ecr", name: "Tactical Air Wing 51, Tornado ECR", equipment: "tornado-ecr", base: "schleswig", count: est(9, 15, GAF, "21 in service") },
    { id: "heron", name: "Heron TP drones", equipment: "heron-tp", base: "schleswig", count: est(3, 5, GAF, "5 rented; flights over Germany began in 2025") },
    { id: "awacs", name: "NATO E-3A radar planes", equipment: "e-3", base: "geilenkirchen", count: est(8, 12, "https://ac.nato.int/", "NATO owns 14; some are always in maintenance") },
    { id: "mrtt", name: "Shared A330 MRTT tankers", equipment: "a330-mrtt", base: "eindhoven", count: est(8, 10, "https://www.janes.com/defence-intelligence-insights/defence-news/air/nato-mmu-receives-10th-mrtt", "Ten delivered, at Eindhoven and Cologne") },
    { id: "ags", name: "NATO RQ-4D Phoenix (Global Hawk)", equipment: "rq-4b", base: "sigonella-ags", count: est(3, 5, W("Alliance_Ground_Surveillance_Force"), "NATO owns five; they have watched the Baltic from Sicily for years") },
    { id: "patriot-sanitz", name: "Patriot batteries, Baltic coast", equipment: "patriot-pac3", base: "ad-sanitz", count: est(3, 4, GBAD, "about 9 fire units left at home after gifts to Ukraine; the split is a game estimate") },
    { id: "patriot-husum", name: "Patriot batteries, Husum", equipment: "patriot-pac3", base: "ad-husum", count: est(2, 3, GBAD, "about 9 fire units left at home after gifts to Ukraine; the split is a game estimate") },
    { id: "iris", name: "IRIS-T SLM fire unit", equipment: "iris-t-slm", base: "ad-husum", count: n(1, GBAD, { date: READ, note: "the first of its own, handed over on 13 Feb 2026 at Todendorf" }) },
    { id: "arrow", name: "Arrow 3 battery", equipment: "arrow-3", base: "holzdorf", count: n(1, GBAD, { date: READ, note: "in first use since 3 Dec 2025. It stops missiles in space, so not an Iskander" }) },
    { id: "sachsen", name: "Sachsen frigates", names: ["Hamburg", "Hessen"], equipment: "sachsen", base: "wilhelmshaven", count: est(2, 2, NAVY, "Three in service; one is counted as in maintenance") },
    { id: "k130", name: "Braunschweig corvettes", names: ["Magdeburg", "Erfurt", "Oldenburg", "Ludwigshafen am Rhein"], equipment: "braunschweig", base: "warnemunde", count: est(4, 4, NAVY, "Five in service and new ones on trials; one is counted as in maintenance") },
    { id: "sarah", name: "SARah radar satellites", equipment: "sarah", base: "gelsdorf", count: n(3, W("SAR-Lupe"), { date: READ }) },
  ],
  stocks: [
    { equipment: "taurus", count: est(200, 400, W("Taurus_KEPD_350"), "600 were bought; about half are said to be ready for use") },
    { equipment: "gbu-38", count: est(300, 1000, GAF, "Game estimate: guided bombs of 250 to 500 kg together") },
    { equipment: "agm-88", count: est(200, 600, W("AGM-88_HARM"), "Game estimate: not published") },
    { equipment: "patriot-pac3", count: est(150, 350, GBAD, "Game estimate: PAC-2 and PAC-3 together after gifts to Ukraine") },
    { equipment: "iris-t-slm", count: est(24, 70, GBAD, "Game estimate: one to three loads") },
    { equipment: "arrow-3", count: est(10, 30, GBAD, "Game estimate: not published") },
    { equipment: "sm-2", count: est(60, 120, NAVY, "Game estimate: for the frigates") },
    { equipment: "essm", count: est(60, 130, NAVY, "Game estimate: for the frigates") },
  ],
  supply: [
    { equipment: "patriot-pac3", perDay: n(0.2, GBAD, { estimate: true, date: READ, note: "Game estimate: a small part of what is built each day" }) },
  ],
  strengths: [
    "NATO's radar planes and air operations centre join the picture of all the partners.",
    "Taurus: a cruise missile with a range of 500 km and a warhead that breaks bunkers.",
    "Tornado ECR: with the US Wild Weasels, the only aircraft here made to hunt radars.",
    "Far from the front: most of its bases are 900 km or more from Kaliningrad.",
  ],
  weaknesses: [
    "Too few Patriot batteries for its own ports and airfields, and some were given to Ukraine.",
    "Tornados from the 1980s; the F-35s that replace them come from 2027.",
    "Stocks of bombs and missiles are thin.",
    "Its Eurofighters carry no cruise missile.",
  ],
  doctrine: [
    "Acts only together with its allies.",
    "Protects first: NATO's command centre, then the airfields and ports that help comes through.",
    "Its Eurofighters guard the Baltic states; its Tornados join strikes that others plan.",
  ],
  playbook: { posture: "defend", joins: true, scouts: 1, hides: false, decoys: 0, saveBelow: 0.7, wants: {}, guards: ["command", "air", "naval"] },
  politics: { stays: false, support: 75, why: "Firmly in NATO, but its people are divided about long-range strikes on Russia (Taurus was never given to Ukraine)." },
  network: {
    joins: "NATO's air and missile defence network", aircraftLink: true,
    how: "NATO links fighters, radar planes, radars, ships and ground-based air defence of its members in one system (Link 16), run from air operations centres such as Uedem.",
    source: POLICING,
    post: { base: "DEU:caoc-uedem", what: "The Combined Air Operations Centre at Uedem runs NATO's air policing and air defence north of the Alps. Germany also has a national air operations centre there, but its own batteries and aircraft stay linked to each other without it.", ifCut: "own", source: UEDEM },
  },
  sinceThen: [
    "Five German Eurofighters guard the Baltic states from Ämari since 1 Dec 2026.",
    "Arrow 3 was declared ready for first use at Holzdorf on 3 Dec 2025, and the first IRIS-T SLM of its own on 13 Feb 2026.",
  ],
  sources: [
    { title: "German Air Force (Wikipedia)", url: GAF, date: READ },
    { title: "European air and missile defence tracker (Grosswald, 25 Dec 2026)", url: GBAD, date: READ },
    { title: "NATO air defence in the Baltic states (Defence Industry Europe, 7 Dec 2026)", url: POLICING, date: READ },
    { title: "NATO Allied Air Command: CAOC Uedem", url: UEDEM, date: READ },
    { title: "German Navy (Wikipedia)", url: NAVY, date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/DE/", date: READ },
  ],
  approved: null,
};
