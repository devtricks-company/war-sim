import { inPlay } from "../regions/region";
import { n, r } from "../sourced";
import type { CheckedForces, Unit } from "./schema";
import { OA, W } from "./sources";
import { USA } from "./usa";

/**
 * The United States around the Caribbean on 26 Dec 2026: its bases in Florida, Puerto Rico and at Guantánamo Bay,
 * with the bombers, fighters and ships at home that can come. From usa.ts, with what is only here added.
 */
const D = "2026-12-26";
const SOUTHCOM = W("United_States_Southern_Command");
const WLRN = "https://www.wlrn.org/light/americas/2026-12-22/us-plans-to-send-more-military-personnel-to-guantanamo-bay-as-questions-swirl-about-cuba";
const SHIP = "https://www.aljazeera.com/news/2026/12/26/us-warship-seen-near-cuba-after-trumps-latest-threat-what-we-know-so-far";
const FLIGHTS = "https://www.jamaicaobserver.com/2026/12/17/us-reconnaissance-flights-near-cuba-increased-2026-cuban-military/";
const PLANS = "https://gvwire.com/2026/12/22/us-ramps-up-planning-for-possible-strikes-on-cuba/";
const TYNDALL = "https://www.af.mil/News/Article-Display/Article/2555020/tyndall-afb-selected-to-host-three-f-35-squadrons/";
const TRACKER = "https://news.usni.org/2026/12/21/usni-news-fleet-and-marine-tracker-dec-21-2026";
const SPEAR = W("Operation_Southern_Spear");
const est = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: D, note });

/** From the full US file: the eastern half of the country, the bombers, tankers, Reapers and satellites, and the ships at Norfolk. */
const BASES = [
  "home", "whiteman", "barksdale", "dyess", "langley", "seymour-johnson", "shaw", "mcconnell", "tinker", "creech", "holloman", "cannon", "mayport", "jacksonville", "norfolk",
  "nimitz-csg", "kearsarge-nf", "wasp-nf", "iwojima-arg", "cherry-point", "charleston", "dover",
];
const usa = inPlay(USA, BASES);

const UNITS: Unit[] = [
  { id: "f16-homestead", name: "F-16C wing (Homestead, 482nd)", equipment: "f-16", base: "homestead", count: est(16, 24, W("Homestead_Air_Reserve_Base"), "Game estimate: one squadron of the reserve") },
  { id: "f35-tyndall", name: "F-35A wing (Tyndall, 325th)", equipment: "f-35a", base: "tyndall", count: est(36, 60, TYNDALL, "Game estimate: three squadrons were planned; how many aircraft are here now is not published") },
  { id: "kc135-macdill", name: "KC-135R tankers (MacDill, 6th wing)", equipment: "kc-135r", base: "macdill", count: est(12, 24, W("MacDill_Air_Force_Base"), "Game estimate: some are in the Middle East") },
  { id: "rc135-offutt", name: "RC-135 Rivet Joint wing (Offutt, 55th)", equipment: "rc-135", base: "offutt", count: est(3, 6, W("Offutt_Air_Force_Base"), "Game estimate: the Air Force has 17; the others are in the Middle East, in England, on Okinawa and in repair. They flew along Cuba many times in 2026") },
  { id: "mq9-puerto-rico", name: "MQ-9A Reaper detachment (Puerto Rico)", equipment: "mq-9a", base: "aguadilla", count: est(2, 6, SPEAR, "Game estimate: Reapers have flown from here since autumn 2025; how many are left is not published") },
  { id: "esb-williams", name: "Base ship", names: ["USS Hershel \"Woody\" Williams"], equipment: "lewis-puller", base: "esb-williams", count: n(1, SHIP, { date: D }) },
];

export const USA_CARIBBEAN: CheckedForces = inPlay({
  ...usa,
  bases: [
    ...usa.bases,
    { id: "southcom", name: "US Southern Command (Doral, near Miami)", lat: 25.807, lon: -80.373, kind: "command", source: SOUTHCOM, note: "Leads all US forces in the Caribbean and Latin America. Position approximate." },
    { id: "davis-monthan", name: "Southern air operations centre (Davis-Monthan, Arizona)", lat: 32.167, lon: -110.883, kind: "command", source: OA("KDMA"), note: "Air Forces Southern plans and leads the air war over the Caribbean from here." },
    { id: "homestead", name: "Homestead Air Reserve Base (F-16)", lat: 25.488, lon: -80.384, kind: "air", source: OA("KHST") },
    { id: "key-west", name: "Naval Air Station Key West", lat: 24.576, lon: -81.689, kind: "air", source: OA("KNQX"), note: "170 km from Havana. A training field with no squadrons of its own: room for others." },
    { id: "macdill", name: "MacDill Air Force Base (tankers)", lat: 27.849, lon: -82.521, kind: "air", source: OA("KMCF") },
    { id: "tyndall", name: "Tyndall Air Force Base (F-35A)", lat: 30.079, lon: -85.576, kind: "air", source: OA("KPAM") },
    { id: "offutt", name: "Offutt Air Force Base (Rivet Joints)", lat: 41.119, lon: -95.909, kind: "air", source: OA("KOFF") },
    { id: "guantanamo", name: "Guantanamo Bay Naval Base", lat: 19.918, lon: -75.16, kind: "naval", host: "CUB", source: W("Guantanamo_Bay_Naval_Base"), note: "On Cuban soil since 1903, against the will of Cuba's government. About 3,000 US military people in December 2026, and more on the way." },
    { id: "leeward-point", name: "Leeward Point Field (Guantanamo Bay)", lat: 19.906, lon: -75.207, kind: "air", host: "CUB", source: OA("MUGM"), note: "The runway of the base at Guantánamo Bay. No squadrons stay here." },
    { id: "roosevelt-roads", name: "Roosevelt Roads (Puerto Rico)", lat: 18.245, lon: -65.643, kind: "air", host: "PRI", source: OA("TJRV"), note: "Reopened in 2025. F-35s flew from here in the raid on Caracas; which aircraft are here now is not published." },
    { id: "aguadilla", name: "Rafael Hernández airfield (Puerto Rico)", lat: 18.495, lon: -67.129, kind: "air", host: "PRI", source: OA("TJBQ") },
    { id: "esb-williams", name: "USS Hershel \"Woody\" Williams (north-east of Cuba)", lat: 21.5, lon: -76.0, kind: "naval", atSea: true, source: SHIP, note: "Left Mayport on 21 December 2026 and was filmed off Playa Covarrubias on the 24th, 12 km from the coast. Position approximate." },
  ],
  units: [...usa.units, ...UNITS],
}, [...BASES, "southcom", "davis-monthan", "homestead", "key-west", "macdill", "tyndall", "offutt", "guantanamo", "leeward-point", "roosevelt-roads", "aguadilla", "esb-williams"], {
  forces: "US Southern Command: forces in Florida, Puerto Rico and at Guantánamo Bay, and those at home that can come",
  summary:
    "Cuba lies at its doorstep: fighters, tankers and spy planes in Florida reach every place on the island, and bombers from " +
    "home reach Venezuela. But no carrier is in the Caribbean, most ships and tankers are busy with Iran, and the base at " +
    "Guantánamo Bay stands on Cuban soil.",
  strengths: [
    "Air bases in Florida, 170 to 850 km from Havana: short flights, most without tankers.",
    "Stealth aircraft against air defence that is mostly 40 to 60 years old.",
    "Rivet Joints and Tritons that fly along Cuba's coast every week, and the best satellites.",
    "It has done it before: in January 2026 more than 150 aircraft flew over Caracas and all came back.",
  ],
  weaknesses: [
    "Guantánamo Bay lies within reach of rocket artillery, with about 3,000 people.",
    "No carrier in the Caribbean, and few warships: most are in the Middle East.",
    "Missiles are short after ten months of war with Iran.",
    "Florida's bases have almost no defence of their own against drones and missiles.",
  ],
  doctrine: [
    "Protects first: Guantánamo Bay, its ships and the bases in Florida.",
    "Opens with stealth aircraft and HARMs against air defence, then hunts launchers.",
    "Never strikes cities, oil or nuclear sites.",
  ],
  playbook: { ...USA.playbook, against: {}, guards: ["air", "naval", "command"] },
  politics: { stays: true, support: 100, why: "It leads its own operation." },
  network: {
    joins: USA.network.joins, aircraftLink: true,
    how: "Link 16 on its aircraft, ships and air defence.",
    source: SOUTHCOM,
    post: { base: "USA:davis-monthan", what: "The air operations centre of Air Forces Southern at Davis-Monthan in Arizona leads the air war in the south. Far out of reach of Cuba and Venezuela.", ifCut: "own", source: SOUTHCOM },
  },
  sinceThen: [
    "3 January 2026: US forces struck around Caracas and took Venezuela's president away. Since then the US works with the new government, and a military agreement was signed in November.",
    "The US has kept oil away from Cuba since January 2026.",
    "December 2026: exercises near Guantánamo Bay, hundreds of Marines and special forces on their way there, and a base ship off Cuba. The US president said that he would decide about Cuba in the next weeks.",
  ],
  sources: [
    { title: "United States Southern Command (Wikipedia)", url: SOUTHCOM, date: D },
    { title: "WLRN, 22 Dec 2026: more US forces to Guantánamo Bay", url: WLRN, date: D },
    { title: "Al Jazeera, 26 Dec 2026: US warship near Cuba", url: SHIP, date: D },
    { title: "GV Wire, 22 Dec 2026: US planning for possible strikes on Cuba", url: PLANS, date: D },
    { title: "Jamaica Observer, 17 Dec 2026: US spy flights near Cuba", url: FLIGHTS, date: D },
    { title: "USNI News Fleet Tracker, 21 Dec 2026", url: TRACKER, date: D },
    { title: "Operation Southern Spear (Wikipedia)", url: SPEAR, date: D },
  ],
  /** New on 26 Dec 2026, waiting for Jay. */
  approved: null,
});
