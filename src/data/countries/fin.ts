import { FIN_ARMY, FIN_GUNS } from "../armies/baltic";
import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { OA, TODAY, W } from "./sources";

/** Finland on 20 Dec 2026, a NATO member since April 2023. */
const READ = "2026-12-25";
const FAF = W("Finnish_Air_Force");
const NAVY = W("Finnish_Navy");
const F35 = "https://www.janes.com/defence-intelligence-insights/defence-news/defence/first-f-35as-arrive-in-finland";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });
const HORNETS = "53 F/A-18C and 7 D in all; the split between the two wings is a game estimate";

export const FIN: CountryForces = {
  id: "FIN",
  mapId: "246",
  name: "Finland",
  forces: "Finnish Defence Forces (Air Force, Navy, Army air defence)",
  asOf: TODAY,
  summary:
    "The longest border with Russia of any NATO country, 1,340 km, and a country that never stopped preparing to defend " +
    "it. Sixty well-kept Hornets with JASSM cruise missiles, the first F-35s, and a coast that closes the Gulf of " +
    "Finland. St Petersburg's air defence lies within reach of its aircraft, and its own bases within reach of Russia's missiles.",
  bases: [
    { id: "rovaniemi", name: "Rovaniemi air base (Lapland Air Wing)", lat: 66.563, lon: 25.83, kind: "air", source: OA("EFRO") },
    { id: "kuopio", name: "Rissala air base (Karelia Air Wing, Kuopio)", lat: 63.007, lon: 27.798, kind: "air", source: OA("EFKU") },
    { id: "pirkkala", name: "Pirkkala air base (Satakunta Air Wing, Tampere)", lat: 61.414, lon: 23.604, kind: "air", source: OA("EFTP") },
    { id: "ad-south", name: "Air defence sites, southern Finland", lat: 60.35, lon: 24.75, kind: "air-defence", source: W("NASAMS"), note: "Game position north of the capital." },
    { id: "upinniemi", name: "Upinniemi naval base", lat: 60.03, lon: 24.38, kind: "naval", source: NAVY },
    { id: "coast", name: "Coastal missiles, Gulf of Finland", lat: 60.05, lon: 24.0, kind: "missile", source: W("RBS_15"), note: "Game position west of Upinniemi: the trucks move along the coast." },
    ...FIN_ARMY.bases,
  ],
  units: [
    { id: "f18-rovaniemi", name: "Lapland Air Wing, F/A-18C", equipment: "fa-18cd", base: "rovaniemi", count: est(16, 24, FAF, HORNETS) },
    { id: "f35", name: "Lapland Air Wing, F-35A", equipment: "f-35a", base: "rovaniemi", count: est(2, 4, F35, "The first ones came in autumn 2026; most of those delivered train crews in the US") },
    { id: "f18-kuopio", name: "Karelia Air Wing, F/A-18C", equipment: "fa-18cd", base: "kuopio", count: est(20, 28, FAF, HORNETS) },
    { id: "nasams", name: "NASAMS II batteries", equipment: "nasams", base: "ad-south", count: est(4, 8, W("NASAMS"), "24 launchers in 8 fire units") },
    { id: "hamina", name: "Hamina missile boats", names: ["Hamina", "Tornio", "Hanko", "Pori"], equipment: "hamina", base: "upinniemi", count: n(4, NAVY, { date: READ }) },
    { id: "gabriel-coast", name: "Coastal missile trucks (Gabriel V)", equipment: "blue-spear", base: "coast", count: est(4, 12, W("RBS_15"), "Game estimate: four batteries were bought in the 1980s and part of them went to Ukraine; the Gabriel V takes the place of their old missiles. The number of trucks is not published") },
    { id: "iceye", name: "ICEYE radar satellites", equipment: "iceye", base: "pirkkala", count: est(1, 3, W("ICEYE"), "Three ordered in Sept 2025; the second was launched in Jan 2026") },
    ...FIN_ARMY.units,
    ...FIN_GUNS,
  ],
  stocks: [
    { equipment: "jassm", count: n(70, W("AGM-158_JASSM"), { date: READ }) },
    { equipment: "gbu-31", count: est(100, 400, FAF, "Game estimate: guided bombs") },
    { equipment: "blue-spear", count: est(30, 80, W("Gabriel_(missile)"), "Game estimate: Gabriel V, the same missile, for the Hamina boats and the trucks on the coast") },
    { equipment: "nasams", count: est(100, 250, W("NASAMS"), "Game estimate: about one to two loads") },
    { equipment: "essm", count: est(40, 90, NAVY, "Game estimate: for the Hamina boats") },
  ],
  supply: [],
  strengths: [
    "JASSM cruise missiles that reach St Petersburg's air defence and the missile brigade at Luga.",
    "Aircraft that fly from roads all over the country.",
    "Closes the Gulf of Finland together with Estonia.",
    "Trained reserves of 870,000 people.",
  ],
  weaknesses: [
    "Its bases are 150 to 350 km from Russia's border: warnings are short.",
    "No air defence against ballistic missiles.",
    "No radar planes or tankers of its own.",
    "The change from Hornet to F-35 takes until 2030.",
  ],
  doctrine: [
    "Defends its own land and the Gulf of Finland first.",
    "Spreads its aircraft over many small fields and roads.",
    "Joins strikes that its allies plan.",
  ],
  playbook: {
    posture: "answer", joins: true, scouts: 0, patrols: { areas: 1, fighters: 2 }, hides: false, decoys: 0, saveBelow: 0.7,
    air: { gapH: 12, baseGapH: 24, groups: 1, maxRisk: 0.25, supportRisk: 0.3 },
    ground: { from: 2, most: 0 },
    wants: { missile: 3, "air-defence": 1.5, air: 2, naval: 1 }, guards: ["air", "naval"],
  },
  politics: { stays: false, support: 90, why: "Joined NATO in 2023 because of the war in Ukraine; support for defending the country is among the highest in Europe." },
  network: {
    joins: "NATO's air and missile defence network", aircraftLink: true,
    how: "In NATO's integrated air and missile defence since 2023; its Hornets and F-35s use Link 16.",
    source: "https://defence-industry.eu/finlands-first-f-35-lightning-ii-fighters-begin-phased-fighter-transition-with-nato-integration-and-arctic-security-central-to-operational-plans/",
    post: { base: "DEU:caoc-uedem", what: "Game choice: its link with the partners in the south runs through the air operations centre at Uedem. Its own command keeps its forces linked without it.", ifCut: "own", source: "https://ac.nato.int/about/caoc/uedem", estimate: true },
  },
  sinceThen: [
    "The first F-35As arrived at Rovaniemi in autumn 2026.",
  ],
  sources: [
    { title: "Finnish Air Force (Wikipedia)", url: FAF, date: READ },
    { title: "First F-35As arrive in Finland (Janes, 2026)", url: F35, date: READ },
    { title: "Finnish Navy (Wikipedia)", url: NAVY, date: READ },
    { title: "NASAMS (Wikipedia): operators", url: W("NASAMS"), date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/FI/", date: READ },
  ],
  airlift: false,
  approved: null,
};
