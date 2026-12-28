import { BLR_ARMY } from "../armies/baltic";
import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W } from "./sources";

/** Belarus on 20 Dec 2026. Little is published by the state; the numbers come from trackers and an independent monitor. */
const READ = "2026-12-25";
const AIR = "https://www.globalmilitary.net/air_forces/blr/";
const LIST = W("List_of_equipment_of_the_Armed_Forces_of_Belarus");
const ISANS = "https://isans.org/military/review-of-military-activity-in-belarus-june-2026.html";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });

export const BLR: CountryForces = {
  id: "BLR",
  mapId: "112",
  name: "Belarus",
  forces: "Armed Forces of Belarus (Air Force and Air Defence Forces, missile and rocket troops) and Russian air defence units in the country",
  asOf: TODAY,
  summary:
    "A small, mostly Soviet-made force that is tied closely to Russia. Its land matters more than its army: it lies " +
    "next to Lithuania, Latvia and Poland, and its S-300 and S-400 batteries extend Russia's air defence far to the " +
    "west. It has not sent troops to the war in Ukraine.",
  bases: [
    { id: "baranovichi", name: "Baranovichi air base", lat: 53.1, lon: 26.05, kind: "air", source: OA("UMMA") },
    { id: "lida", name: "Lida air base", lat: 53.877, lon: 25.377, kind: "air", source: OA("BY-0009") },
    { id: "machulishchy", name: "Machulishchy air base (near Minsk)", lat: 53.773, lon: 27.577, kind: "air", source: OA("UMLI") },
    { id: "osipovichi", name: "465th Missile Brigade (Osipovichi)", lat: 53.3, lon: 28.65, kind: "missile", source: NE, note: "Approximate: position of the town." },
    { id: "ad-grodno", name: "Air defence sites, Grodno region", lat: 53.65, lon: 23.95, kind: "air-defence", source: NE, note: "Game position." },
    { id: "ad-minsk", name: "Air defence sites, Minsk region", lat: 53.75, lon: 27.33, kind: "air-defence", source: NE, note: "Game position." },
    ...BLR_ARMY.bases,
  ],
  units: [
    { id: "su30", name: "Su-30SM squadron", equipment: "su-30sm", base: "baranovichi", count: est(12, 16, AIR, "8 Su-30SM and about 8 Su-30SM2") },
    { id: "mig29", name: "MiG-29 squadrons", equipment: "mig-29", base: "baranovichi", count: est(14, 28, AIR, "32 listed; not all fly") },
    { id: "su25", name: "Su-25 squadrons", equipment: "su-25", base: "lida", count: est(20, 40, AIR, "about 55 listed; not all fly") },
    { id: "iskander", name: "465th Missile Brigade, Iskander-M", equipment: "iskander-m", base: "osipovichi", count: n(4, LIST, { date: READ, note: "in use since Feb 2023" }) },
    { id: "polonez", name: "336th Rocket Artillery Brigade, Polonez", equipment: "polonez", base: "osipovichi", count: est(6, 12, LIST, "launchers") },
    { id: "s400", name: "S-400 battalions", equipment: "s-400", base: "ad-minsk", count: est(1, 3, LIST, "16 launchers of its own (two battalions), one of them still changing over in July 2026, and Russian battalions in the south-east") },
    { id: "s300-grodno", name: "S-300PS batteries, Grodno", equipment: "s-300ps", base: "ad-grodno", count: est(2, 4, LIST, "48 launchers in all, about 12 batteries on paper; how many still work is not published") },
    { id: "s300-minsk", name: "S-300PS batteries, Minsk", equipment: "s-300ps", base: "ad-minsk", count: est(2, 4, LIST, "part of the same 48 launchers") },
    { id: "buk", name: "Buk batteries", equipment: "buk-m3", base: "baranovichi", count: est(2, 4, LIST, "16 launchers, made into Buk-MB: weaker than the Buk-M3 they are played as") },
    { id: "tor", name: "Tor-M2K launchers", equipment: "tor-m2", base: "baranovichi", count: est(8, 16, LIST, "21 or more in all") },
    ...BLR_ARMY.units,
  ],
  stocks: [
    { equipment: "iskander-m", count: est(20, 30, LIST, "25 missiles in 2022") },
    { equipment: "polonez", count: est(60, 200, LIST, "Game estimate: not published") },
    { equipment: "s-400", count: est(40, 120, LIST, "Game estimate: interceptors, about two loads") },
    { equipment: "s-300ps", count: est(80, 250, LIST, "Game estimate: interceptors; many are past their planned life") },
    { equipment: "buk-m3", count: est(50, 130, LIST, "Game estimate: interceptors, about two loads") },
    { equipment: "tor-m2", count: est(120, 300, LIST, "Game estimate: interceptors, about two loads") },
  ],
  supply: [],
  strengths: [
    "S-400 and S-300 batteries close to the borders of Lithuania and Poland.",
    "Shares its air defence picture with Russia.",
    "Rockets that reach 200 to 290 km: Polonez, and four Iskander launchers.",
  ],
  weaknesses: [
    "Few modern aircraft: about 16 Su-30SM.",
    "Old air defence missiles, and only a few of the new systems.",
    "Everything it has lies within reach of its neighbours.",
    "It has not fought a war of its own: its crews have no combat practice.",
  ],
  doctrine: [
    "Defends its own airspace and the air bases, together with Russia.",
    "Answers strikes on its side with a few rockets and missiles; keeps most of them back.",
    "Its fighters stay at home.",
  ],
  playbook: {
    posture: "answer", scouts: 0, hides: true, decoys: 1, saveBelow: 0.8,
    waves: { answerH: 3, gapH: 12, share: 0.25, targets: 1, dronesFirstMin: 0, reserve: 0.4 },
    ground: { from: 1.4, most: 1, answerH: 12 },
    wants: { front: 1, air: 2, "air-defence": 2, army: 2, missile: 1.5 },
    against: { LTU: 1.2, POL: 1.2 }, guards: ["air", "air-defence", "missile"],
  },
  politics: { stays: false, support: 60, why: "Its leaders depend on Russia, but they have kept their own army out of the war in Ukraine." },
  network: {
    joins: "Russia and Belarus's joint air defence system", aircraftLink: false,
    how: "Part of a joint regional air defence system with Russia since 2012.",
    source: "https://tass.com/defense/2030197",
    post: { base: "RUS:pushkin", what: "Game choice: the link with Russia runs through the headquarters in the north-west. Belarus has its own command and keeps its own picture without it.", ifCut: "own", source: "https://tass.com/defense/2030197", estimate: true },
    estimate: true,
  },
  sinceThen: [
    "Belarus's 1st Air Defence Regiment was changing over to the S-400 in July 2026.",
    "Russia and Belarus say that Oreshnik missiles have been in the country since Dec 2025. How many, and whether they work, is not published, so they are left out of the game.",
  ],
  sources: [
    { title: "Belarusian Air Force (Global Military, Oct 2026)", url: AIR, date: READ },
    { title: "Equipment of the Armed Forces of Belarus (Wikipedia)", url: LIST, date: READ },
    { title: "Review of military activity in Belarus (iSANS, June 2026)", url: ISANS, date: READ },
    { title: "Russian defence minister on the joint air defence system (TASS)", url: "https://tass.com/defense/2030197", date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/BY/", date: READ },
  ],
  airlift: false,
  approved: null,
};
