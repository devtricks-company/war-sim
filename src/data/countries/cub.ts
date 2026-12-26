import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, W } from "./sources";

/**
 * Cuba on 26 Dec 2026 (Jay asked for it that day). Almost all of it is Soviet and older than its crews. What still
 * works is a state secret, and foreign counts differ, so most numbers are ranges and marked as estimates.
 */
const D = "2026-12-26";
const SOFREP = "https://sofrep.com/news/cubas-defense-posture-and-special-forces/";
const AIR = "https://aerocorner.com/blog/cuban-air-force/";
const MIGS = "https://adncuba.com/en/trends/cubas-armed-forces-have-no-operational-mig-fighter-jets-experts-say/";
const OLD_SAMS = "https://en.cibercuba.com/noticias/2026-04-29-u1-e208933-s27061-nid327528-defensa-antiaerea-vs-drones-cuba-exhibe-viejos";
const COMPARED = "https://en.cibercuba.com/noticias/2026-01-10-u2-e2-s27061-nid318230-analisis-profundo-ejercito-venezolano-vs-ejercito-cubano";
const ARMY = "https://armyrecognition.com/news/army-news/2026/cubas-soviet-era-military-could-still-complicate-u-s-operations-in-a-caribbean-crisis-2";
const DRONES = "https://axios.com/2026/05/17/us-military-drones-cuba";
const NAVY = W("Cuban_Revolutionary_Navy");
const RUBEZH = W("4K51_Rubezh");
const EXERCISES = "https://aljazeera.com/news/2026/12/18/cuba-strengthens-defences-as-us-military-pressure-mounts";
const PLANS = "https://gvwire.com/2026/12/22/us-ramps-up-planning-for-possible-strikes-on-cuba/";
const est = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: D, note });
const SITES = "Batteries: SOFREP counts six S-75, five S-125, about twelve modern Pechora vehicles and three Kub batteries. How many work, and the split between the places, is a game estimate";
const LOADS = "Game estimate: interceptors, one or two loads for each launcher; many are past their planned life";

export const CUB: CountryForces = {
  id: "CUB",
  mapId: "192",
  name: "Cuba",
  forces: "Revolutionary Armed Forces: air defence, coastal missiles, navy and rocket artillery",
  asOf: D,
  summary:
    "A large army on paper with very old equipment. None of its MiG fighters flies any more, so it defends itself from the " +
    "ground: old Soviet missiles against aircraft, mostly around Havana, and Styx missiles against ships. It lies 150 km " +
    "from Florida and has the US base at Guantánamo Bay on its own soil. It prepares for a long defence, not for attack.",
  bases: [
    { id: "san-antonio", name: "San Antonio de los Baños Air Base", lat: 22.872, lon: -82.509, kind: "air", source: OA("MUSA"), note: "Its main air base, and one of the two that experts say still work." },
    { id: "playa-baracoa", name: "Playa Baracoa airfield (west of Havana)", lat: 23.033, lon: -82.579, kind: "air", source: OA("MUPB"), note: "Transport aircraft and helicopters." },
    { id: "holguin", name: "Holguín Air Base", lat: 20.779, lon: -76.312, kind: "air", source: OA("MUHG"), note: "Shared with the civil airport. Its MiGs no longer fly." },
    { id: "minfar", name: "Ministry of the Armed Forces, Havana", lat: 23.124, lon: -82.386, kind: "command", source: W("Cuban_Revolutionary_Armed_Forces"), note: "Approximate: near Revolution Square. War command posts are underground and not published." },
    { id: "havana-naval", name: "Havana naval base", lat: 23.134, lon: -82.337, kind: "naval", source: NAVY, note: "Position approximate." },
    { id: "mariel", name: "Mariel naval base", lat: 22.994, lon: -82.754, kind: "naval", source: NAVY, note: "Position of the port." },
    { id: "cienfuegos", name: "Cienfuegos naval base (Cayo Loco)", lat: 22.146, lon: -80.45, kind: "naval", source: NAVY, note: "Position approximate." },
    { id: "ad-havana", name: "Air defence sites around Havana", lat: 23.02, lon: -82.3, kind: "air-defence", source: OLD_SAMS, note: "Game position: most of its air defence stands around the capital." },
    { id: "ad-centre", name: "Air defence sites, Santa Clara", lat: 22.45, lon: -79.95, kind: "air-defence", source: SOFREP, note: "Game position." },
    { id: "ad-east", name: "Air defence sites, Holguín and Santiago", lat: 20.5, lon: -76.1, kind: "air-defence", source: SOFREP, note: "Game position." },
    { id: "coast-north", name: "Coastal missiles, north coast", lat: 23.05, lon: -82.0, kind: "missile", source: RUBEZH, note: "Game position: the launchers are on trucks and hide." },
    { id: "coast-south", name: "Coastal missiles, south coast", lat: 21.95, lon: -80.1, kind: "missile", source: RUBEZH, note: "Game position: the launchers are on trucks and hide." },
    { id: "drones-west", name: "Attack drone unit, western Cuba", lat: 22.6, lon: -83.3, kind: "missile", source: DRONES, note: "Game position: whether Cuba has such a unit is disputed, see its number." },
    { id: "border-brigade", name: "Border Brigade (Guantánamo)", lat: 20.14, lon: -75.21, kind: "army", source: NE, note: "Position of the city, 25 km from the US base." },
  ],
  units: [
    { id: "an26", name: "An-26 transports", equipment: "an-26", base: "playa-baracoa", count: est(3, 4, AIR, "three An-26 and one An-24") },
    { id: "s75-havana", name: "S-75 batteries, Havana", equipment: "s-75", base: "ad-havana", count: est(2, 4, SOFREP, SITES) },
    { id: "s125-havana", name: "S-125 batteries, Havana", equipment: "s-125", base: "ad-havana", count: est(2, 3, SOFREP, `${SITES}. Another count gives 144 S-125 launchers in all; most are not in units`) },
    { id: "pechora-havana", name: "Pechora-2BM battery, Havana", equipment: "pechora-2m", base: "ad-havana", count: est(1, 2, SOFREP, "About a dozen vehicles from Belarus, two missiles on each") },
    { id: "pechora-san-antonio", name: "Pechora-2BM battery, San Antonio", equipment: "pechora-2m", base: "san-antonio", count: est(1, 1, SOFREP, "Part of the same dozen vehicles") },
    { id: "kub-havana", name: "Kub batteries, Havana", equipment: "kub", base: "ad-havana", count: est(1, 2, SOFREP, SITES) },
    { id: "s75-centre", name: "S-75 battery, Santa Clara", equipment: "s-75", base: "ad-centre", count: est(1, 1, SOFREP, SITES) },
    { id: "s125-centre", name: "S-125 battery, Santa Clara", equipment: "s-125", base: "ad-centre", count: est(1, 1, SOFREP, SITES) },
    { id: "s75-east", name: "S-75 battery, eastern Cuba", equipment: "s-75", base: "ad-east", count: est(1, 1, SOFREP, SITES) },
    { id: "s125-east", name: "S-125 battery, eastern Cuba", equipment: "s-125", base: "ad-east", count: est(1, 2, SOFREP, SITES) },
    { id: "kub-east", name: "Kub battery, eastern Cuba", equipment: "kub", base: "ad-east", count: est(1, 1, SOFREP, SITES) },
    { id: "rubezh", name: "Rubezh launchers", equipment: "p-15m", base: "coast-north", count: n(4, RUBEZH, { date: D, note: "two missiles on each" }) },
    { id: "bandera", name: "Bandera launchers", equipment: "p-15m", base: "coast-south", count: est(2, 6, NAVY, "Cuba's own launcher for the same missile; the number is not published") },
    { id: "one-way", name: "One-way attack drone crews", equipment: "shahed-136", base: "drones-west", count: est(0, 10, DRONES, "Game estimate. US intelligence says that Cuba bought more than 300 drones of all kinds from Russia and Iran since 2023. Cuba denies it, and nothing has been shown") },
    { id: "bm21", name: "BM-21 Grad launchers, Border Brigade", equipment: "grad", base: "border-brigade", count: est(12, 24, ARMY, "Game estimate: Cuba has about 175 rocket launchers in all; how many stand here is not published") },
    { id: "damuji", name: "Río Damují class", names: ["BP-391"], equipment: "rio-damuji", base: "havana-naval", count: n(1, NAVY, { date: D, estimate: true, note: "Which port each of the two uses is a game estimate" }) },
    { id: "damuji-2", name: "Río Damují class", names: ["Río Damují (BP-390)"], equipment: "rio-damuji", base: "cienfuegos", count: n(1, NAVY, { date: D, estimate: true, note: "Which port each of the two uses is a game estimate" }) },
    { id: "osa", name: "Osa II missile boats", equipment: "osa-ii", base: "mariel", count: est(0, 4, NAVY, "Pages disagree: four or six in service, or all scrapped by 1999. Those that still sail have often lost their missiles to the coast launchers") },
  ],
  stocks: [
    { equipment: "s-75", count: est(30, 80, SOFREP, LOADS) },
    { equipment: "s-125", count: est(60, 160, SOFREP, LOADS) },
    { equipment: "pechora-2m", count: est(24, 60, SOFREP, LOADS) },
    { equipment: "kub", count: est(36, 80, SOFREP, LOADS) },
    { equipment: "p-15m", count: est(16, 60, RUBEZH, "Game estimate: a Rubezh battery has 16 missiles; what is left of the others, for ships and Bandera launchers, is not published") },
    { equipment: "shahed-136", count: est(0, 120, DRONES, "Game estimate: 300 drones of all kinds are claimed. How many of them can fly far with a warhead is not known, and Cuba says it has none") },
    { equipment: "grad", count: est(500, 1500, ARMY, "Game estimate: rockets with the launchers at the border") },
  ],
  supply: [],
  strengths: [
    "The whole island is ready for a long defence: tunnels, militia, and more than 1,700 local exercises in 2026.",
    "Missiles against ships on trucks that hide along both coasts, 150 km from Florida.",
    "The US base at Guantánamo Bay lies within reach of rockets on trucks.",
    "Air defence is dense around Havana, and part of it is modernised.",
  ],
  weaknesses: [
    "No fighter flies any more. Three MiG-29s and some MiG-21s might be made ready in an emergency; they are not in the game.",
    "Its air defence is 40 to 60 years old, engages one target at a time, and does not reach much above 20 km.",
    "Each battery fights with its own radar: no network that joins them is known.",
    "Little fuel, parts and electricity since the US cut off its oil in January 2026.",
    "Havana is 170 km from the US airfield at Key West, and the whole island is within 800 km of the bases in Florida.",
  ],
  doctrine: [
    "Protects first: Havana, then the air bases and ports.",
    "\"War of all the people\": it spreads its forces, hides and holds out. It does not strike first.",
    "Once struck, it answers with drones, with rockets on Guantánamo Bay, and with missiles at ships that come near.",
  ],
  playbook: {
    posture: "answer", scouts: 0, hides: true, decoys: 2, saveBelow: 0.8,
    waves: { answerH: 4, gapH: 10, share: 0.4, targets: 1, dronesFirstMin: 0, reserve: 0.2 },
    boats: { answerH: 6, gapH: 24, flotillas: 1 },
    wants: { ships: 2, naval: 1.5, air: 1.5, command: 0.5 },
    against: { USA: 1.5 }, guards: ["command", "air-defence", "air"],
  },
  politics: { stays: true, support: 100, why: "It would fight for its own survival, on its own soil." },
  network: {
    joins: null, aircraftLink: false,
    how: "Its batteries fight with their own radars. A comparison of January 2026 found no network that joins them, unlike in Venezuela. Old radio and telephone links surely exist.",
    source: COMPARED, estimate: true,
    post: null,
  },
  sinceThen: [
    "The US has kept oil away from Cuba since January 2026, after its raid on Caracas. Power cuts last most of the day.",
    "17 May 2026: US officials told Axios that Cuba has more than 300 military drones. Cuba said that is not true.",
    "December 2026: US exercises near Guantánamo Bay, more spy flights along the coast, and a US base ship seen 12 km off the north-east. The US president said he would decide \"in the next couple of weeks\". No attack has happened.",
    "17 December 2026: Cuba's armed forces told its parliament that the plans for air strikes are ready.",
  ],
  sources: [
    { title: "SOFREP, 2026: Cuba's defence posture", url: SOFREP, date: D },
    { title: "Aerocorner, 2026: aircraft of the Cuban air force", url: AIR, date: D },
    { title: "ADN Cuba, 2026: no operational MiG fighters, experts say", url: MIGS, date: D },
    { title: "Army Recognition, 2026: Cuba's Soviet-era military", url: ARMY, date: D },
    { title: "CiberCuba, Apr 2026: old air defence against drones", url: OLD_SAMS, date: D },
    { title: "CiberCuba, Jan 2026: the armies of Venezuela and Cuba compared", url: COMPARED, date: D },
    { title: "Axios, 17 May 2026: US intelligence on Cuban drones", url: DRONES, date: D },
    { title: "Cuban Revolutionary Navy (Wikipedia)", url: NAVY, date: D },
    { title: "Al Jazeera, 18 Dec 2026: Cuba strengthens its defences", url: EXERCISES, date: D },
    { title: "GV Wire, 22 Dec 2026: US planning for possible strikes", url: PLANS, date: D },
  ],
  airlift: false,
  /** New on 26 Dec 2026, waiting for Jay. */
  approved: null,
};
