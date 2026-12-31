import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, W } from "./sources";

/**
 * Venezuela on 26 Dec 2026 (Jay asked for it that day), almost a year after the US raid that took its president.
 * What the raid destroyed was never listed: claims differ, so the numbers are ranges.
 */
const D = "2026-12-26";
const AIR = "https://aerocorner.com/blog/venezuelan-air-force/";
const ORBAT = "https://www.scramble.nl/planning/orbats/venezuela/venezuela-air-force";
const AVIATION = W("Bolivarian_Military_Aviation_of_Venezuela");
const SAMS = "https://www.twz.com/air/status-of-venezuelas-air-defense-capabilities.md";
const BUKS = "https://united24media.com/latest-news/venezuela-loses-most-of-its-russian-acquired-buk-m2e-air-defenses-without-shooting-down-a-single-us-jet-14887";
const CSIS = "https://www.csis.org/analysis/imagery-venezuela-shows-surgical-strike-not-shock-and-awe";
const TARGETS = "https://www.caracaschronicles.com/2026/01/12/the-12-targets-the-us-hit-in-venezuela/";
const CODAI = "https://armyrecognition.com/news/army-news/2025/understanding-venezuela-air-defense-systems-and-coverage";
const LIST = W("List_of_equipment_of_the_Venezuelan_Armed_Forces");
const NAVY = "https://aerocorner.com/blog/venezuelan-navy/";
const MOHAJER = "https://www.twz.com/news-features/iranian-mohajer-6-drones-now-operating-in-venezuela.md";
const S300V = W("S-300VM_missile_system");
const DEAL = "https://breakthroughnews.org/2026/11/20/a-great-reversal-washington-and-caracas-sign-new-military-agreement/";
const est = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: D, note });
const FLANKERS = "21 on the list of FlightGlobal, 14 in service on Wikipedia, about 12 fit to fly in other counts. No loss in the raid of January 2026 is confirmed";
const PECHORAS = "Batteries of four launchers: 24 to 44 launchers bought. The split between the places is a game estimate";
const LOADS = "Game estimate: interceptors, one or two loads for each launcher";

export const VEN: CountryForces = {
  id: "VEN",
  mapId: "862",
  name: "Venezuela",
  forces: "Bolivarian National Armed Forces: air force, air defence command (CODAI), navy and army artillery",
  asOf: D,
  summary:
    "It bought the strongest air defence in Latin America from Russia, and Su-30 fighters with it. In January 2026 the US " +
    "raided Caracas, took its president away and lost no aircraft: much of the equipment did not work or was not used. " +
    "Since then its new government works with Washington. Most of the aircraft and batteries are still there.",
  bases: [
    { id: "el-libertador", name: "El Libertador Air Base (Palo Negro)", lat: 10.181, lon: -67.561, kind: "air", source: OA("SVBL"), note: "Its main air base: F-16s, transports and drones." },
    { id: "barcelona", name: "Barcelona Air Base (Su-30)", lat: 10.107, lon: -64.689, kind: "air", source: OA("SVBC") },
    { id: "manuel-rios", name: "Capitán Manuel Ríos Air Base (Su-30 and S-300VM)", lat: 9.373, lon: -66.923, kind: "air", source: OA("SVCZ") },
    { id: "la-carlota", name: "La Carlota Air Base (Caracas)", lat: 10.485, lon: -66.844, kind: "air", source: OA("SVFM"), note: "Struck in January 2026." },
    { id: "maracaibo", name: "Maracaibo Air Base", lat: 10.558, lon: -71.728, kind: "air", source: OA("SVMC") },
    { id: "la-orchila", name: "La Orchila Air Base (island)", lat: 11.808, lon: -66.181, kind: "air", source: OA("SVLO"), note: "160 km out in the Caribbean." },
    { id: "fuerte-tiuna", name: "Fuerte Tiuna (Ministry of Defence, Caracas)", lat: 10.441, lon: -66.909, kind: "command", source: W("Fort_Tiuna"), note: "Struck in January 2026." },
    { id: "puerto-cabello", name: "Puerto Cabello naval base", lat: 10.48, lon: -68.02, kind: "naval", source: NAVY, note: "Its main naval base. Position of the port." },
    { id: "punto-fijo", name: "Punto Fijo naval base", lat: 11.7, lon: -70.21, kind: "naval", source: NAVY, note: "Position of the port." },
    { id: "ad-caracas", name: "Air defence sites, Caracas and La Guaira", lat: 10.52, lon: -66.99, kind: "air-defence", source: TARGETS, note: "Game position. Several were struck in January 2026." },
    { id: "ad-west", name: "Air defence sites, Falcón and Zulia", lat: 11.35, lon: -69.9, kind: "air-defence", source: SAMS, note: "Game position." },
    { id: "ad-east", name: "Air defence sites, Anzoátegui", lat: 10.0, lon: -64.75, kind: "air-defence", source: SAMS, note: "Game position." },
    { id: "artillery", name: "Rocket artillery (Maracay)", lat: 10.2, lon: -67.45, kind: "army", source: NE, note: "Game position, near the army's bases at Maracay." },
  ],
  units: [
    { id: "su30-barcelona", name: "Su-30MK2, 13th Fighter Group", equipment: "su-30mk2", base: "barcelona", count: est(7, 11, AIR, FLANKERS) },
    { id: "su30-rios", name: "Su-30MK2, 11th Fighter Group", equipment: "su-30mk2", base: "manuel-rios", count: est(5, 10, AIR, FLANKERS) },
    { id: "f16", name: "F-16A/B, 16th Fighter Group", equipment: "f-16", base: "el-libertador", count: est(3, 5, AVIATION, "Bought in 1983, without spare parts from the US since 2006. Far older than the F-16s they are played as") },
    { id: "mohajer6", name: "Mohajer-6 drones", equipment: "mohajer-6", base: "el-libertador", count: est(2, 6, MOHAJER, "Game estimate: seen here in December 2025; the number is not published") },
    { id: "c130", name: "C-130H transports", equipment: "c-130", base: "el-libertador", count: est(3, 4, AIR, "in service") },
    { id: "y8", name: "Y-8 transports", equipment: "y-8", base: "el-libertador", count: est(4, 8, AIR, "eight listed; not all fly") },
    { id: "s300vm", name: "S-300VM batteries", equipment: "s-300vm", base: "manuel-rios", count: est(1, 2, S300V, "One battalion with 12 launchers. Reports differ on whether it still works") },
    { id: "buk-caracas", name: "Buk-M2E batteries, Caracas", equipment: "buk-m3", base: "ad-caracas", count: est(1, 2, BUKS, "What is left of 9 to 12 launchers: at least three with radar and three without were destroyed in January 2026") },
    { id: "pechora-caracas", name: "Pechora-2M batteries, Caracas", equipment: "pechora-2m", base: "ad-caracas", count: est(2, 3, SAMS, PECHORAS) },
    { id: "pechora-libertador", name: "Pechora-2M batteries, El Libertador", equipment: "pechora-2m", base: "el-libertador", count: est(1, 2, SAMS, PECHORAS) },
    { id: "pechora-west", name: "Pechora-2M batteries, western coast", equipment: "pechora-2m", base: "ad-west", count: est(1, 3, SAMS, PECHORAS) },
    { id: "pechora-east", name: "Pechora-2M batteries, eastern coast", equipment: "pechora-2m", base: "ad-east", count: est(1, 3, SAMS, PECHORAS) },
    { id: "smerch", name: "BM-30 Smerch launchers", equipment: "smerch", base: "artillery", count: n(12, LIST, { date: D }) },
    { id: "bm21", name: "BM-21 Grad launchers", equipment: "grad", base: "artillery", count: n(24, LIST, { date: D }) },
    { id: "guaiqueri", name: "Guaiquerí class", names: ["Guaiquerí", "Yekuana"], equipment: "guaiqueri", base: "puerto-cabello", count: n(2, NAVY, { date: D, estimate: true, note: "Three of the four ships still sail (Warao ran aground in 2012), and two got missiles; which two is not certain" }) },
    { id: "peykaap", name: "Peykaap III missile boats", equipment: "peykaap", base: "puerto-cabello", count: est(3, 6, NAVY, "Three or four seen at Puerto Cabello since 2023; how many Iran delivered is not public") },
  ],
  stocks: [
    { equipment: "kh-31a", count: est(10, 40, LIST, "Game estimate: missiles bought with the Su-30s; how many still work is not published") },
    { equipment: "kh-31p", count: est(5, 25, LIST, "Game estimate: missiles bought with the Su-30s; how many still work is not published") },
    { equipment: "kh-29t", count: est(20, 60, LIST, "Game estimate: missiles bought with the Su-30s; how many still work is not published") },
    { equipment: "s-300vm", count: est(24, 60, S300V, LOADS) },
    { equipment: "buk-m3", count: est(20, 60, BUKS, `${LOADS}. A store of its missiles was hit in January 2026`) },
    { equipment: "pechora-2m", count: est(60, 180, SAMS, LOADS) },
    { equipment: "noor", count: est(16, 40, NAVY, "Game estimate: CM-90 missiles on two patrol ships, and one reload") },
    { equipment: "nasr-1", count: est(8, 30, NAVY, "Game estimate: two on each boat, and some more") },
    { equipment: "smerch", count: est(100, 300, LIST, "Game estimate: about one or two loads") },
    { equipment: "grad", count: est(1000, 3000, LIST, "Game estimate") },
  ],
  supply: [],
  strengths: [
    "Su-30MK2 fighters that reach 1,300 km out, with fast missiles against ships.",
    "S-300VM and Buk-M2 batteries: on paper the best air defence in Latin America.",
    "Its batteries, radars and fighters are joined in one air defence command.",
    "A long coast on the southern Caribbean, with bases on islands.",
  ],
  weaknesses: [
    "In January 2026 more than 150 US aircraft flew over it, and it shot none down.",
    "Few spare parts and little training: perhaps half of its aircraft and batteries work.",
    "All its best systems are within reach of the coast.",
    "Its armed forces are divided since the raid, and the new government now trains with the US.",
    "No radar planes, and no working submarine. Its K-8 and Tucano light jets carry only bombs and rockets without guidance; they are not in the game.",
  ],
  doctrine: [
    "Protects first: Caracas and the air bases around Maracay.",
    "Defends its airspace from the ground, and sends the Su-30s against ships and aircraft that come near.",
    "Answers only when it is struck, and keeps back part of its missiles.",
  ],
  playbook: {
    posture: "answer", scouts: 1, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 1, saveBelow: 0.7,
    air: { gapH: 12, baseGapH: 24, groups: 1, maxRisk: 0.35, supportRisk: 0.35 },
    waves: { answerH: 6, gapH: 16, share: 0.3, targets: 1, dronesFirstMin: 0, reserve: 0.4 },
    boats: { answerH: 8, gapH: 24, flotillas: 1 },
    wants: { ships: 2, air: 1.5, naval: 1, "air-defence": 0.5 },
    against: {}, guards: ["command", "air", "air-defence"],
  },
  politics: { stays: true, support: 100, why: "In a war on its own soil it fights for itself. In reality its armed forces are divided since the raid of January 2026, and few would fight a long war." },
  network: {
    joins: "Venezuela's air defence network", aircraftLink: false,
    how: "The air defence command CODAI joins its radars, batteries and fighters. How much of that works since January 2026 is not known.",
    source: CODAI, estimate: true,
    post: { base: "VEN:fuerte-tiuna", what: "In the game the air defence command runs from the Ministry of Defence at Fuerte Tiuna. Where its war command post is has not been published.", ifCut: "alone", source: CODAI, estimate: true },
  },
  sinceThen: [
    "3 January 2026: US forces with more than 150 aircraft struck about a dozen places around Caracas and took President Maduro away. Delcy Rodríguez has led the country since.",
    "At least three Buk launchers with radar were destroyed. Satellite pictures showed many other air defence sites untouched.",
    "18 November 2026: the US and Venezuela signed an agreement on training and sharing of intelligence. Today the two work together: a war between them is made up.",
  ],
  sources: [
    { title: "Aerocorner, 2026: aircraft of the Venezuelan air force", url: AIR, date: D },
    { title: "Scramble: units of the Venezuelan air force", url: ORBAT, date: D },
    { title: "The War Zone: Venezuela's air defence", url: SAMS, date: D },
    { title: "United24 Media, Jan 2026: Buk losses", url: BUKS, date: D },
    { title: "CSIS, Jan 2026: what satellite pictures show of the raid", url: CSIS, date: D },
    { title: "Caracas Chronicles, 12 Jan 2026: the 12 targets", url: TARGETS, date: D },
    { title: "Army Recognition, 2025: how the air defence is organised", url: CODAI, date: D },
    { title: "The War Zone, Dec 2025: Mohajer-6 drones in Venezuela", url: MOHAJER, date: D },
    { title: "Aerocorner, 2026: ships of the Venezuelan navy", url: NAVY, date: D },
    { title: "BreakThrough News, 20 Nov 2026: the military agreement with the US", url: DEAL, date: D },
  ],
  /** New on 26 Dec 2026, waiting for Jay. */
  approved: null,
};
