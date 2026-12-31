import { LTU_ARMY } from "../armies/baltic";
import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W } from "./sources";

/** Lithuania on 20 Dec 2026, with the Italian and Belgian fighters that guard the Baltic states from Šiauliai. */
const READ = "2026-12-25", HIMARS_READ = "2026-12-30";
const LAF = W("Lithuanian_Armed_Forces");
const HIMARS = "https://militarnyi.com/en/news/lithuania-receives-himars-missile-systems";
const NASAMS = "https://www.lrt.lt/en/news-in-english/19/2897255/lithuania-s-military-begins-receiving-new-nasams-systems";
const ITALY = "https://www.lrt.lt/en/news-in-english/19/3007205/italian-troops-take-over-nato-baltic-air-policing-mission";
const BELGIUM = "https://defence-industry.eu/belgium-deploys-f-16-fighters-to-lithuania-for-natos-enhanced-air-defence-mission-in-the-baltics/";
const GMLRS = "https://www.globalsecurity.org/military/library/news/2022/11/mil-221109-dsca01.htm";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });

export const LTU: CountryForces = {
  id: "LTU",
  mapId: "440",
  name: "Lithuania",
  forces: "Lithuanian Armed Forces, and Italian and Belgian fighters under NATO command",
  asOf: TODAY,
  summary:
    "Lies between Kaliningrad and Belarus, joined to Poland by a strip of land 65 km wide, the Suwałki gap. It has no " +
    "combat aircraft, but the main air policing base of the Baltic states is at Šiauliai. It received its first HIMARS " +
    "in 2026, and a German brigade is moving in.",
  bases: [
    { id: "siauliai", name: "Šiauliai air base", lat: 55.894, lon: 23.395, kind: "air", source: OA("EYSA") },
    { id: "kaunas", name: "Air Defence Battalion (Kaunas)", lat: 54.96, lon: 24.08, kind: "air-defence", source: OA("EYKA") },
    { id: "pabrade", name: "Pabradė army base", lat: 54.98, lon: 25.77, kind: "army", source: NE, note: "Approximate: position of the town." },
    ...LTU_ARMY.bases,
  ],
  units: [
    { id: "typhoon-ita", name: "Italian Eurofighters (air policing)", equipment: "typhoon", base: "siauliai", count: n(4, ITALY, { date: READ, note: "flown by Italy for NATO since Aug 2026" }) },
    { id: "f16-bel", name: "Belgian F-16s (air policing)", equipment: "f-16", base: "siauliai", count: n(6, BELGIUM, { estimate: true, date: READ, note: "flown by Belgium for NATO since Oct 2026" }) },
    { id: "nasams", name: "NASAMS batteries", equipment: "nasams", base: "kaunas", count: est(2, 4, NASAMS, "two since 2020, more arriving since April 2026") },
    { id: "himars", name: "HIMARS battery", equipment: "himars", base: "pabrade", count: est(2, 8, HIMARS, "first ones handed over in May 2026, of eight ordered") },
    ...LTU_ARMY.units,
  ],
  stocks: [
    { equipment: "atacms", count: est(6, 18, HIMARS, "18 were in the order of 2022; how many have come is not published") },
    { equipment: "gmlrs", count: r(40, 200, GMLRS, { estimate: true, date: HIMARS_READ, note: "Game estimate: 72 pods of six were in the order of 2022; how many have come is not published" }) },
    { equipment: "nasams", count: est(60, 160, NASAMS, "Game estimate: one to two loads") },
    { equipment: "gbu-38", count: est(20, 60, BELGIUM, "Game estimate: a few bombs for the Belgian F-16s") },
  ],
  supply: [],
  strengths: [
    "HIMARS with ATACMS reach Kaliningrad and the missile brigade in Belarus.",
    "Allied fighters at Šiauliai can be in the air within 15 minutes.",
    "NASAMS batteries, and more on the way.",
  ],
  weaknesses: [
    "Between two enemies: Šiauliai is 130 km from Kaliningrad's border and Kaunas 80 km.",
    "No combat aircraft of its own.",
    "No defence against ballistic missiles.",
  ],
  doctrine: [
    "Keeps the land bridge to Poland open.",
    "Fires its few long-range missiles only at what threatens it most, once its side has been struck.",
    "Protects first: Šiauliai, where the allies' fighters are.",
  ],
  playbook: {
    posture: "answer", scouts: 0, hides: true, decoys: 0, saveBelow: 0.8,
    waves: { answerH: 2, gapH: 14, share: 0.5, targets: 1, dronesFirstMin: 0, reserve: 0.3 },
    wants: { missile: 3, "air-defence": 1.5, air: 1 }, against: {}, guards: ["air", "air-defence", "army"],
  },
  politics: { stays: false, support: 95, why: "Sees the war as one for its own existence." },
  network: {
    joins: "NATO's air and missile defence network", aircraftLink: true,
    how: "Its NASAMS batteries and the allies' fighters at Šiauliai work in NATO's integrated air and missile defence; the fighters use Link 16.",
    source: "https://defence-industry.eu/nato-upgrades-baltic-air-defence-into-integrated-shield-against-drones-aircraft-and-missiles/",
    post: { base: "DEU:caoc-uedem", what: "The air operations centre at Uedem runs the air policing of the Baltic states and joins them to the rest of NATO. Its own batteries stay linked without it.", ifCut: "own", source: "https://ac.nato.int/about/caoc/uedem" },
  },
  sinceThen: [
    "The first HIMARS arrived in May 2026.",
    "Italy leads the air policing at Šiauliai since August 2026, with Belgian F-16s beside it since October.",
  ],
  sources: [
    { title: "Lithuanian Armed Forces (Wikipedia)", url: LAF, date: READ },
    { title: "First HIMARS for Lithuania (Militarnyi, May 2026)", url: HIMARS, date: READ },
    { title: "New NASAMS for Lithuania (LRT, 13 Apr 2026)", url: NASAMS, date: READ },
    { title: "Italy takes over Baltic Air Policing (LRT, 31 Jul 2026)", url: ITALY, date: READ },
    { title: "Belgian F-16s in Lithuania (Defence Industry Europe, 2026)", url: BELGIUM, date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/LT/", date: READ },
  ],
  airlift: false,
  approved: null,
};
