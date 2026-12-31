import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W } from "./sources";

/** Sweden on 20 Dec 2026, a NATO member since March 2024. */
const READ = "2026-12-25";
const SAF = W("Swedish_Air_Force");
const BATTALION = "https://defence-industry.eu/sweden-establishes-new-coastal-missile-battalion-armed-with-rbs15-missiles/";
const NAVY = W("Swedish_Navy");
const RZESZOW = "https://thedefensepost.com/2026/12/09/swedish-patriot-unit-poland/";
const SUBS = W("Gotland-class_submarine");
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });
const GRIPENS = "71 Gripen C and 23 D in all, and the first two Gripen E; the split between wings is a game estimate";

export const SWE: CountryForces = {
  id: "SWE",
  mapId: "752",
  name: "Sweden",
  forces: "Swedish Armed Forces (Air Force, Navy, Army air defence)",
  asOf: TODAY,
  summary:
    "Sweden's coast and the island of Gotland look over the whole Baltic. Its Gripens are made to fly from short " +
    "stretches of road and to sink ships, its Visby corvettes are hard to see on radar, and it makes most of its own " +
    "arms. It is a small force for a very long country.",
  bases: [
    { id: "satenas", name: "Såtenäs air base", lat: 58.426, lon: 12.714, kind: "air", source: OA("ESIB") },
    { id: "ronneby", name: "Ronneby air base", lat: 56.267, lon: 15.265, kind: "air", source: OA("ESDF") },
    { id: "lulea", name: "Luleå air base", lat: 65.544, lon: 22.122, kind: "air", source: OA("ESPA") },
    { id: "uppsala", name: "Uppsala air base", lat: 59.897, lon: 17.589, kind: "air", source: OA("ESCM") },
    { id: "gotland", name: "Visby airfield (Gotland)", lat: 57.663, lon: 18.346, kind: "air", source: OA("ESSV") },
    { id: "malmen", name: "Malmen air base (Linköping)", lat: 58.398, lon: 15.522, kind: "air", source: OA("ESCF") },
    { id: "ad-halmstad", name: "Air Defence Regiment (Halmstad)", lat: 56.69, lon: 12.82, kind: "air-defence", source: OA("ESMT") },
    { id: "ad-rzeszow", name: "Swedish Patriots at Rzeszów", lat: 50.11, lon: 22.02, kind: "air-defence", host: "POL", source: RZESZOW },
    { id: "karlskrona", name: "Karlskrona naval base", lat: 56.16, lon: 15.59, kind: "naval", source: NAVY },
    { id: "coast", name: "32nd Coastal Missile Battalion (Karlskrona)", lat: 56.1, lon: 15.8, kind: "missile", source: BATTALION, note: "Game position on the coast near its garrison: the trucks move." },
    { id: "ssk-gotland", name: "Submarine east of Gotland", lat: 57.0, lon: 19.7, kind: "naval", atSea: true, source: SUBS, note: "Game position: where submarines are is secret." },
  ],
  units: [
    { id: "gripen-satenas", name: "Skaraborg Wing (F 7), Gripen", equipment: "gripen", base: "satenas", count: est(16, 24, SAF, GRIPENS) },
    { id: "gripen-ronneby", name: "Blekinge Wing (F 17), Gripen", equipment: "gripen", base: "ronneby", count: est(14, 22, SAF, GRIPENS) },
    { id: "gripen-lulea", name: "Norrbotten Wing (F 21), Gripen", equipment: "gripen", base: "lulea", count: est(14, 22, SAF, GRIPENS) },
    { id: "gripen-gotland", name: "Gripen detachment, Gotland", equipment: "gripen", base: "gotland", count: est(2, 6, SAF, "Game estimate: a detachment that comes in times of tension") },
    { id: "saab340", name: "Saab 340 radar plane", equipment: "saab-340-aew", base: "malmen", count: n(1, SAF, { date: READ, note: "the GlobalEyes that replace it come from 2027; two others were given to Ukraine" }) },
    { id: "patriot", name: "Patriot batteries", equipment: "patriot-pac3", base: "ad-halmstad", count: est(2, 3, SAF, "Four in all, one of them in Poland") },
    { id: "patriot-rzeszow", name: "Patriot battery in Poland", equipment: "patriot-pac3", base: "ad-rzeszow", count: n(1, RZESZOW, { estimate: true, date: READ, note: "guards the airport that help for Ukraine passes through, since Dec 2026" }) },
    { id: "visby", name: "Visby corvettes", names: ["Visby", "Helsingborg", "Härnösand", "Nyköping"], equipment: "visby-corvette", base: "karlskrona", count: est(4, 4, NAVY, "Five in service; one is counted as in maintenance") },
    { id: "rb15-coast", name: "32nd Coastal Missile Battalion, RBS 15 launchers", equipment: "rbs-15-coast", base: "coast", count: est(4, 8, BATTALION, "Game estimate: a battery had six launchers; new ones with the Mk3 arrive from 2026") },
    { id: "ssk-gotland", name: "Gotland-class submarine at sea", equipment: "gotland", base: "ssk-gotland", count: n(1, SUBS, { date: READ, estimate: true, note: "Game estimate: three in all" }) },
    { id: "gotland-class", name: "1st Submarine Flotilla, Karlskrona", equipment: "gotland", base: "karlskrona", count: n(1, SUBS, { date: READ, estimate: true, note: "Game estimate: three in all, one of them at sea, one in repair. The older Södermanland goes to Poland on loan and is left out" }) },
  ],
  stocks: [
    { equipment: "rbs-15", count: est(80, 200, W("RBS_15"), "Game estimate: for ships and Gripens together") },
    { equipment: "rbs-15-coast", count: est(16, 60, W("RBS_15"), "Game estimate: the older Mk2, a few loads for the trucks") },
    { equipment: "gbu-39", count: est(100, 400, SAF, "Game estimate: small guided bombs") },
    { equipment: "patriot-pac3", count: est(100, 300, SAF, "Game estimate: 100 PAC-3 MSE and 200 older missiles ordered in 2018") },
  ],
  supply: [],
  strengths: [
    "Gotland, in the middle of the Baltic, from where ships and aircraft are seen and reached.",
    "Gripens that can leave their bases and fly from roads.",
    "Anti-ship missiles on aircraft and ships.",
    "Four Patriot batteries: more than most countries here.",
  ],
  weaknesses: [
    "One radar plane until the new ones arrive.",
    "Its Gripens have no cruise missile for targets on land yet.",
    "Its warships have hardly any air defence of their own.",
  ],
  doctrine: [
    "Protects first: its air bases and Gotland, then the sea lanes to Finland and the Baltic states.",
    "Joins strikes that its allies plan.",
  ],
  playbook: { posture: "defend", submarines: { answerH: 1, gapH: 12, most: 2 }, joins: true, scouts: 0, patrols: { areas: 1, fighters: 2 }, hides: false, decoys: 0, saveBelow: 0.7, wants: {}, guards: ["air", "naval"] },
  politics: { stays: false, support: 85, why: "Joined NATO in 2024 because of Russia, after 200 years outside any alliance." },
  network: {
    joins: "NATO's air and missile defence network", aircraftLink: true,
    how: "In NATO's integrated air and missile defence since 2024; its Gripens fly with Link 16 and guard Polish and Baltic airspace.",
    source: "https://ac.nato.int/archive/2025-2/one-year-since-accession-sweden-commences-first-contribution-to-nato-enhanced-air-policing",
    post: { base: "DEU:caoc-uedem", what: "Its link with the partners in the south runs through the air operations centre at Uedem. The Nordic countries also plan together, so its own forces stay linked.", ifCut: "own", source: "https://ac.nato.int/about/caoc/uedem", estimate: true },
  },
  sinceThen: [
    "Swedish Gripens guard Poland's airspace since 1 Oct 2026, and a Swedish Patriot unit is at Rzeszów since Dec 2026.",
  ],
  sources: [
    { title: "Swedish Air Force (Wikipedia)", url: SAF, date: READ },
    { title: "Swedish Navy (Wikipedia)", url: NAVY, date: READ },
    { title: "Swedish Patriots in Poland (The Defense Post, 9 Dec 2026)", url: RZESZOW, date: READ },
    { title: "Positions of towns (Natural Earth)", url: NE, date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/SE/", date: READ },
  ],
  approved: null,
};
