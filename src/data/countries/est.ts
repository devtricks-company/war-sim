import { EST_ARMY } from "../armies/baltic";
import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { HIMARS_READ, NE, OA, TODAY, W } from "./sources";

/** Estonia on 20 Dec 2026. */
const READ = "2026-12-25";
const LAND = W("Estonian_Land_Forces");
const IRIS = "https://euro-sd.com/2026/06/news/air/51780/diehl-defence-strengthens-nato-air-defence-in-the-baltic-states/";
const GMLRS = "https://www.asdnews.com/news/defense/2022/07/15/estonia-m142-high-mobility-artillery-rocket-system-himars";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });

export const EST: CountryForces = {
  id: "EST",
  mapId: "233",
  name: "Estonia",
  forces: "Estonian Defence Forces",
  asOf: TODAY,
  summary:
    "A small country on Russia's border that spends more than 5% of its income on defence. It has no combat aircraft: " +
    "its allies guard the sky from Ämari. Its own strength is six HIMARS launchers that reach the missile brigade at " +
    "Luga, and missiles on the coast that help to close the Gulf of Finland.",
  bases: [
    { id: "amari", name: "Ämari air base", lat: 59.26, lon: 24.208, kind: "air", source: OA("EEEI") },
    { id: "tapa", name: "Tapa army base", lat: 59.26, lon: 25.96, kind: "army", source: NE, note: "Approximate: position of the town." },
    { id: "coast", name: "Coastal missile unit, northern Estonia", lat: 59.45, lon: 25.3, kind: "missile", source: NE, note: "Game position on the coast east of the capital." },
    ...EST_ARMY.bases,
  ],
  units: [
    { id: "himars", name: "HIMARS battery", equipment: "himars", base: "tapa", count: n(6, LAND, { date: READ, note: "delivered in April 2025" }) },
    { id: "blue-spear", name: "Blue Spear coastal launchers", equipment: "blue-spear", base: "coast", count: est(2, 4, W("Gabriel_(missile)"), "In use since Feb 2024; the number is not published") },
    { id: "iris", name: "IRIS-T SLM fire unit", equipment: "iris-t-slm", base: "amari", count: n(1, IRIS, { date: READ, note: "the first of three, handed over in June 2026" }) },
    ...EST_ARMY.units,
  ],
  stocks: [
    { equipment: "atacms", count: est(12, 24, W("MGM-140_ATACMS"), "18 were in the order of 2022") },
    { equipment: "gmlrs", count: r(150, 430, GMLRS, { estimate: true, date: HIMARS_READ, note: "Up to 72 pods of six were in the order of 2022; how many have come is not published" }) },
    { equipment: "blue-spear", count: est(12, 40, W("Gabriel_(missile)"), "Game estimate: not published") },
    { equipment: "iris-t-slm", count: est(24, 60, IRIS, "Game estimate: one to three loads") },
  ],
  supply: [],
  strengths: [
    "HIMARS with ATACMS: 300 km from Tapa reaches Luga and Pskov.",
    "Closes the Gulf of Finland together with Finland.",
    "NATO fighters and a British-led brigade are in the country.",
  ],
  weaknesses: [
    "No combat aircraft.",
    "No defence against ballistic missiles.",
    "Small and close to Russia: a missile from Luga needs about three minutes.",
  ],
  doctrine: [
    "Fires its few long-range missiles only at what threatens it most, once its side has been struck.",
    "Protects first: Ämari, where the allies' fighters are.",
  ],
  playbook: {
    posture: "answer", scouts: 0, hides: true, decoys: 0, saveBelow: 0.8,
    waves: { answerH: 2, gapH: 14, share: 0.5, targets: 1, dronesFirstMin: 0, reserve: 0.3 },
    wants: { missile: 3, "air-defence": 1.5, air: 1 }, against: {}, guards: ["air", "army"],
  },
  politics: { stays: false, support: 95, why: "Sees the war as one for its own existence." },
  network: {
    joins: "NATO's air and missile defence network", aircraftLink: false,
    how: "Its radars, its IRIS-T battery and the allies' fighters at Ämari work in NATO's integrated air and missile defence.",
    source: "https://defence-industry.eu/nato-upgrades-baltic-air-defence-into-integrated-shield-against-drones-aircraft-and-missiles/",
    post: { base: "DEU:caoc-uedem", what: "The air operations centre at Uedem runs the air policing of the Baltic states and joins them to the rest of NATO. Its own battery and radars stay linked without it.", ifCut: "own", source: "https://ac.nato.int/about/caoc/uedem" },
  },
  sinceThen: [
    "Three Russian MiG-31s flew into Estonian airspace on 19 Sep 2025.",
    "The first IRIS-T SLM fire unit came to Ämari in June 2026.",
  ],
  sources: [
    { title: "Estonian Land Forces (Wikipedia)", url: LAND, date: READ },
    { title: "First IRIS-T SLM for Estonia (European Security & Defence, June 2026)", url: IRIS, date: READ },
    { title: "Gabriel V / Blue Spear (Wikipedia)", url: W("Gabriel_(missile)"), date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/EE/", date: READ },
  ],
  airlift: false,
  approved: null,
};
