import { POL_ARMY } from "../armies/baltic";
import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W } from "./sources";

/** Poland on 20 Dec 2026. */
const READ = "2026-12-25", HIMARS_READ = "2026-12-30";
const PAF = W("Polish_Air_Force");
const F35 = "https://migflug.com/afterburner/poland-f-35-husarz-12-aircraft-two-more-lask-cameri-2026/";
const HOMAR = "https://militarnyi.com/en/news/poland-will-have-about-180-homar-k-mlrs-systems-by-the-end-of-year/";
const CTM = "https://militarnyi.com/en/news/range-of-up-to-290-km-poland-receives-batch-of-ctm-290-ballistic-missiles-for-the-homar-k/";
const LAND = W("List_of_equipment_of_the_Polish_Land_Forces");
const NAVY = W("Polish_Navy");
const GMLRS = "https://www.armyrecognition.com/archives/archives-land-defense/land-defense-2019/poland-to-finalize-the-purchase-of-20-us-himars-rocket-launcher-systems";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });

export const POL: CountryForces = {
  id: "POL",
  mapId: "616",
  name: "Poland",
  forces: "Polish Armed Forces (Air Force, Land Forces, Navy)",
  asOf: TODAY,
  summary:
    "The strongest army on NATO's eastern side, and growing faster than any other. More than 150 Korean Homar-K and 20 " +
    "HIMARS launchers can reach all of Kaliningrad from Polish woods, its F-16s carry stealthy JASSM cruise missiles and " +
    "its first F-35s have arrived. Its air defence is still being built: two Patriot batteries for a country of this size.",
  bases: [
    { id: "krzesiny", name: "Poznań-Krzesiny air base", lat: 52.332, lon: 16.966, kind: "air", source: OA("EPKS") },
    { id: "lask", name: "Łask air base", lat: 51.552, lon: 19.179, kind: "air", source: OA("EPLK") },
    { id: "minsk-maz", name: "Mińsk Mazowiecki air base", lat: 52.196, lon: 21.656, kind: "air", source: OA("EPMM") },
    { id: "malbork", name: "Malbork air base", lat: 54.027, lon: 19.136, kind: "air", source: OA("EPMB") },
    { id: "siemirowice", name: "Siemirowice naval air base and coastal missile unit", lat: 54.417, lon: 17.766, kind: "air", source: OA("EPCE") },
    { id: "miroslawiec", name: "Mirosławiec air base (drones)", lat: 53.395, lon: 16.083, kind: "air", source: OA("EPMI") },
    { id: "sochaczew", name: "Patriot sites near Warsaw (Sochaczew)", lat: 52.199, lon: 20.293, kind: "air-defence", source: OA("PL-0273") },
    { id: "ad-lublin", name: "Air defence sites, Zamość", lat: 50.72, lon: 23.25, kind: "air-defence", source: NE, note: "Approximate: position of the town." },
    { id: "masuria", name: "1st Masurian Artillery Brigade (Węgorzewo)", lat: 54.215, lon: 21.74, kind: "missile", source: NE, note: "Approximate: position of the town, 20 km from Kaliningrad's border." },
    { id: "artillery-east", name: "Rocket artillery, eastern Poland", lat: 52.15, lon: 22.27, kind: "missile", source: NE, note: "Game position near Siedlce." },
    { id: "gdynia", name: "Gdynia naval base", lat: 54.53, lon: 18.55, kind: "naval", source: NAVY },
    { id: "warsaw-air", name: "Air Operations Centre (Warsaw)", lat: 52.18, lon: 21.06, kind: "command", source: NE, note: "Approximate." },
    ...POL_ARMY.bases,
  ],
  units: [
    { id: "f16-krzesiny", name: "31st Tactical Air Base, F-16C/D", equipment: "f-16", base: "krzesiny", count: est(20, 28, PAF, "47 F-16C/D in all at two bases; some are being modernised") },
    { id: "f16-lask", name: "32nd Tactical Air Base, F-16C/D", equipment: "f-16", base: "lask", count: est(10, 14, PAF, "47 F-16C/D in all at two bases") },
    { id: "f35-lask", name: "32nd Tactical Air Base, F-35A", equipment: "f-35a", base: "lask", count: est(8, 12, F35, "Of 32 ordered; some of those delivered train pilots in the US") },
    { id: "fa50", name: "23rd Tactical Air Base, FA-50", equipment: "fa-50", base: "minsk-maz", count: n(12, PAF, { date: READ }) },
    { id: "mig29", name: "22nd Tactical Air Base, MiG-29", equipment: "mig-29", base: "malbork", count: est(6, 10, PAF, "the last ones; some were given to Ukraine") },
    { id: "saab340", name: "Saab 340 radar planes", equipment: "saab-340-aew", base: "siemirowice", count: n(2, PAF, { date: READ, note: "the base is a game choice" }) },
    { id: "tb2", name: "Bayraktar TB2 drones", equipment: "bayraktar-tb2", base: "miroslawiec", count: est(16, 24, PAF, "24 bought") },
    { id: "mq9", name: "MQ-9A Reaper drones", equipment: "mq-9a", base: "miroslawiec", count: est(1, 3, PAF, "rented") },
    { id: "patriot", name: "Patriot batteries (Wisła)", equipment: "patriot-pac3", base: "sochaczew", count: n(2, PAF, { date: READ, note: "with PAC-3 MSE missiles; six more batteries are ordered" }) },
    { id: "narew", name: "Mała Narew battery (CAMM)", equipment: "camm", base: "ad-lublin", count: est(1, 2, W("CAMM_(missile_family)"), "18th Anti-Aircraft Regiment") },
    { id: "homar-masuria", name: "1st Masurian Brigade, Homar-K", equipment: "ctm-290", base: "masuria", count: est(18, 36, HOMAR, "About 180 in the whole army by the end of 2026; how many are here is a game estimate") },
    { id: "homar-east", name: "18th Division, Homar-K", equipment: "ctm-290", base: "artillery-east", count: est(12, 24, HOMAR, "About 180 in the whole army by the end of 2026; how many are here is a game estimate") },
    { id: "himars", name: "HIMARS battalion", equipment: "himars", base: "masuria", count: est(12, 18, LAND, "20 bought, two of them for training") },
    { id: "nsm", name: "Coastal missile unit, NSM", equipment: "nsm", base: "siemirowice", count: est(6, 12, NAVY, "12 launchers in two squadrons") },
    { id: "orkan", name: "Orkan missile boats", names: ["Orkan", "Piorun", "Grom"], equipment: "orkan", base: "gdynia", count: n(3, NAVY, { date: READ }) },
    { id: "iceye", name: "ICEYE radar satellites", equipment: "iceye", base: "warsaw-air", count: est(1, 3, W("ICEYE"), "Three ordered in May 2025; the first was launched in Nov 2025") },
    ...POL_ARMY.units,
  ],
  stocks: [
    { equipment: "ctm-290", count: est(80, 250, CTM, "Game estimate: the first ones came in Oct 2026; the number is not published") },
    { equipment: "atacms", count: est(30, 45, LAND, "about 45 ordered") },
    { equipment: "gmlrs", count: r(200, 270, GMLRS, { estimate: true, date: HIMARS_READ, note: "45 pods of six were ordered with the launchers in 2019" }) },
    { equipment: "jassm", count: est(100, 170, W("AGM-158_JASSM"), "40 JASSM and 70 JASSM-ER at first, more ordered in 2024") },
    { equipment: "gbu-31", count: est(200, 600, PAF, "Game estimate: guided bombs") },
    { equipment: "gbu-38", count: est(200, 800, PAF, "Game estimate: guided bombs") },
    { equipment: "nsm", count: est(40, 60, NAVY, "about 50 bought; hundreds more ordered") },
    { equipment: "rbs-15", count: est(20, 36, NAVY, "36 bought for the Orkan boats") },
    { equipment: "patriot-pac3", count: est(120, 208, PAF, "208 PAC-3 MSE ordered for the first two batteries") },
    { equipment: "camm", count: est(40, 100, W("CAMM_(missile_family)"), "Game estimate: one to two loads") },
  ],
  supply: [],
  strengths: [
    "Rocket launchers next door: Homar-K and HIMARS reach everything in Kaliningrad and much of Belarus.",
    "F-16s with JASSM, and the first F-35As.",
    "Large, quickly growing land forces with new Korean, American and Polish arms.",
    "Drones and radar satellites of its own.",
  ],
  weaknesses: [
    "Only two Patriot batteries and a little short-range air defence for ten large bases.",
    "Its northern bases (Malbork, Gdynia, Węgorzewo) are 30 to 100 km from Kaliningrad.",
    "Few missiles for its many new launchers so far.",
    "Three missile boats and no large warships until its new frigates arrive.",
  ],
  doctrine: [
    "Hits early what can hit Poland: launchers and air defence in Kaliningrad, then in Belarus.",
    "Protects first: Warsaw's air defence and command, then the air bases and Gdynia.",
    "Keeps its launchers in the woods and moves them after they fire.",
  ],
  playbook: {
    posture: "attack", scouts: 2, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 1, saveBelow: 0.7,
    waves: { answerH: 2, gapH: 12, share: 0.25, targets: 1, dronesFirstMin: 0, reserve: 0.3 },
    air: { gapH: 8, baseGapH: 24, groups: 2, maxRisk: 0.25, supportRisk: 0.3 },
    ground: { from: 1.3, most: 1, answerH: 0 },
    wants: { front: 1, missile: 3, "air-defence": 2, air: 1.5, naval: 1, command: 0.5 },
    against: { RUS: 1.2 }, guards: ["command", "air", "naval"],
  },
  politics: { stays: true, support: 100, why: "Next to Kaliningrad and Belarus, and spends more of its income on defence than any other NATO country." },
  network: {
    joins: "NATO's air and missile defence network", aircraftLink: true,
    how: "Its F-16s, F-35s, Patriots and Saab 340 radar planes share the NATO picture over Link 16. Its Patriots use the IBCS system, which joins different radars and launchers.",
    source: "https://defence-industry.eu/nato-upgrades-baltic-air-defence-into-integrated-shield-against-drones-aircraft-and-missiles/",
    post: { base: "DEU:caoc-uedem", what: "Its link with NATO runs through the air operations centre at Uedem. Poland's own centre in Warsaw keeps its forces linked without it.", ifCut: "own", source: "https://ac.nato.int/about/caoc/uedem" },
  },
  sinceThen: [
    "About 20 Russian drones flew into Poland on 9-10 Sep 2025; Dutch F-35s and Polish F-16s shot some of them down.",
    "The first F-35As came to Łask in May 2026.",
    "The first batch of CTM-290 missiles for the Homar-K arrived in Oct 2026.",
  ],
  sources: [
    { title: "Polish Air Force (Wikipedia)", url: PAF, date: READ },
    { title: "Polish F-35s delivered so far (MiGFlug, 2026)", url: F35, date: READ },
    { title: "Homar-K launchers delivered (Militarnyi, 18 Dec 2026)", url: HOMAR, date: READ },
    { title: "First CTM-290 missiles (Militarnyi, 19 Oct 2026)", url: CTM, date: READ },
    { title: "Polish Navy (Wikipedia)", url: NAVY, date: READ },
    { title: "Equipment of the Polish Land Forces (Wikipedia)", url: LAND, date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/PL/", date: READ },
  ],
  approved: null,
};
