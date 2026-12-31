import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { OA, TODAY, W } from "./sources";

/**
 * Japan on 20 Dec 2026, for the war around the Taiwan Strait (roadmap step 12). This war is made up: Japan
 * has never said it would fight for Taiwan, only that a war there could threaten its own survival.
 */
const D = "2026-12-25";
const JASDF = W("Japan_Air_Self-Defense_Force");
const SHIPS = W("List_of_active_Japan_Maritime_Self-Defense_Force_ships");
const T12 = W("Type_12_surface-to-ship_missile");
const T03 = W("Type_03_Chū-SAM");
const POLL = "https://www.thestandard.com.hk/china/article/316955/Japanese-divided-on-military-response-to-China-over-Taiwan-Kyodo-poll-shows";
const TAKAICHI = "https://focustaiwan.tw/politics/202611190020";
const YOKOTA = "https://www.stripes.com/theaters/asia_pacific/2026-12-03/us-forces-japan-modern-command-center-23648012.html";
const SQN = "Game estimate: about 20 aircraft in a squadron, less those in repair";
const AEGIS = "Game estimate: 8 Aegis destroyers in all, split between four home ports; one or two in repair";
const DDG = "Game estimate: launchers on the islands; the number is not published";
const SORYU = W("S%C5%8Dry%C5%AB-class_submarine");
const SUBS = "Game estimate of those ready to sail. In all: 12 Soryu, 5 Taigei and 6 older Oyashio, at Kure and Yokosuka";
const est = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: D, note });

export const JPN: CountryForces = {
  id: "JPN",
  mapId: "392",
  name: "Japan",
  forces: "Japan Self-Defense Forces: Air, Maritime and Ground",
  asOf: TODAY,
  summary:
    "A strong and careful military: some 200 F-15s, F-2s and F-35s here, eight destroyers that can stop ballistic missiles, " +
    "and missile troops on the islands that run from Kyushu almost to Taiwan. Yonaguni is 110 km from Taiwan. Its bases " +
    "host most US forces in the region, which makes them targets.",
  bases: [
    { id: "naha", name: "Naha Air Base (Okinawa)", lat: 26.196, lon: 127.646, kind: "air", source: OA("ROAH") },
    { id: "nyutabaru", name: "Nyutabaru Air Base (Kyushu)", lat: 32.084, lon: 131.451, kind: "air", source: OA("RJFN") },
    { id: "tsuiki", name: "Tsuiki Air Base (Kyushu)", lat: 33.685, lon: 131.04, kind: "air", source: OA("RJFZ") },
    { id: "komatsu", name: "Komatsu Air Base", lat: 36.394, lon: 136.408, kind: "air", source: OA("RJNK") },
    { id: "hyakuri", name: "Hyakuri Air Base", lat: 36.181, lon: 140.414, kind: "air", source: OA("RJAH") },
    { id: "misawa", name: "Misawa Air Base (Japanese side)", lat: 40.703, lon: 141.368, kind: "air", source: OA("RJSM") },
    { id: "hamamatsu", name: "Hamamatsu Air Base (radar planes)", lat: 34.75, lon: 137.703, kind: "air", source: OA("RJNH") },
    { id: "komaki", name: "Komaki Air Base (tankers)", lat: 35.256, lon: 136.924, kind: "air", source: OA("RJNA") },
    { id: "sasebo", name: "Sasebo naval base", lat: 33.163, lon: 129.711, kind: "naval", source: W("United_States_Fleet_Activities_Sasebo") },
    { id: "yokosuka", name: "Yokosuka naval base (Japanese side)", lat: 35.286, lon: 139.654, kind: "naval", source: W("JMSDF_Yokosuka_Naval_Base") },
    { id: "ssk-okinawa", name: "Submarine west of Okinawa", lat: 26.9, lon: 126.3, kind: "naval", atSea: true, source: SORYU, note: "Game position: where submarines are is secret." },
    { id: "miyako", name: "Miyako Island missile base", lat: 24.75, lon: 125.33, kind: "army", source: T12, note: "Position approximate. About 370 km from Taiwan." },
    { id: "ishigaki", name: "Ishigaki Island missile base", lat: 24.4, lon: 124.17, kind: "army", source: T12, note: "Position approximate. About 240 km from Taiwan." },
    { id: "kengun", name: "Camp Kengun, Kumamoto (long-range missiles)", lat: 32.78, lon: 130.76, kind: "army", source: T12, note: "Position approximate." },
    { id: "okinawa-ad", name: "Air defence sites, Okinawa", lat: 26.13, lon: 127.74, kind: "air-defence", source: JASDF, note: "Game position in the south of the island." },
    { id: "kasuga-ad", name: "Air defence sites, northern Kyushu", lat: 33.53, lon: 130.47, kind: "air-defence", source: JASDF, note: "Around Kasuga, headquarters of the western air defence. Position approximate." },
    { id: "ichigaya", name: "Joint operations command, Ichigaya (Tokyo)", lat: 35.693, lon: 139.728, kind: "command", source: YOKOTA },
  ],
  units: [
    { id: "f15-naha", name: "F-15J squadrons, Naha (204 and 304)", equipment: "f-15j", base: "naha", count: est(32, 40, JASDF, SQN) },
    { id: "f15-nyutabaru", name: "F-15J squadron, Nyutabaru", equipment: "f-15j", base: "nyutabaru", count: est(16, 20, JASDF, SQN) },
    { id: "f15-komatsu", name: "F-15J squadrons, Komatsu", equipment: "f-15j", base: "komatsu", count: est(30, 40, JASDF, SQN) },
    { id: "f35-misawa", name: "F-35A squadrons, Misawa", equipment: "f-35a", base: "misawa", count: est(28, 38, JASDF, "Game estimate: 47 F-35A and F-35B in all, most of them here") },
    { id: "f35b-nyutabaru", name: "F-35B squadron, Nyutabaru", equipment: "f-35b", base: "nyutabaru", count: est(6, 10, JASDF, "Game estimate: the first of 42 ordered") },
    { id: "f2-tsuiki", name: "F-2 squadrons, Tsuiki", equipment: "f-2a", base: "tsuiki", count: est(30, 40, W("Mitsubishi_F-2"), SQN) },
    { id: "f2-hyakuri", name: "F-2 squadron, Hyakuri", equipment: "f-2a", base: "hyakuri", count: est(14, 20, W("Mitsubishi_F-2"), SQN) },
    { id: "e767", name: "E-767 radar planes", equipment: "e-767", base: "hamamatsu", count: n(4, W("Boeing_E-767"), { date: D }) },
    { id: "e2-naha", name: "E-2C/D radar planes, Naha (603)", equipment: "e-2d", base: "naha", count: est(4, 8, JASDF, "Game estimate: about 20 E-2C and E-2D in all, in two squadrons") },
    { id: "kc767", name: "KC-767 tankers", equipment: "kc-767j", base: "komaki", count: n(4, W("Boeing_KC-767"), { date: D }) },
    { id: "kc46", name: "KC-46A tankers", equipment: "kc-46a", base: "komaki", count: n(4, JASDF, { date: D, estimate: true, note: "Based at Miho, 340 km away; put here to keep the map simple" }) },
    { id: "rq4", name: "RQ-4B Global Hawk", equipment: "rq-4b", base: "misawa", count: est(1, 3, JASDF, "3 bought; one may have been lost") },
    // Air defence.
    { id: "patriot-okinawa", name: "Patriot batteries, Okinawa", equipment: "patriot-pac3", base: "okinawa-ad", count: est(3, 4, W("MIM-104_Patriot"), "Game estimate: 24 batteries in the whole country, in 6 groups") },
    { id: "patriot-kyushu", name: "Patriot batteries, northern Kyushu", equipment: "patriot-pac3", base: "kasuga-ad", count: est(3, 4, W("MIM-104_Patriot"), "Game estimate: 24 batteries in the whole country, in 6 groups") },
    { id: "chusam-okinawa", name: "Type 03 batteries, Okinawa", equipment: "type-03", base: "okinawa-ad", count: est(2, 4, T03, "Game estimate: an anti-aircraft group of the army") },
    { id: "chusam-miyako", name: "Type 03 battery, Miyako", equipment: "type-03", base: "miyako", count: est(1, 2, T03, "Game estimate") },
    { id: "chusam-ishigaki", name: "Type 03 battery, Ishigaki", equipment: "type-03", base: "ishigaki", count: est(1, 2, T03, "Game estimate") },
    // Missiles against ships.
    { id: "t12-miyako", name: "Type 12 launchers, Miyako", equipment: "type-12", base: "miyako", count: est(4, 8, T12, DDG) },
    { id: "t12-ishigaki", name: "Type 12 launchers, Ishigaki", equipment: "type-12", base: "ishigaki", count: est(4, 8, T12, DDG) },
    { id: "t25-kengun", name: "Type 25 launchers, Kumamoto", equipment: "type-12", base: "kengun", count: est(8, 16, T12, "Game estimate: the first unit with the 1,000 km version, since 31 Mar 2026. The game uses this range for all Type 12") },
    // Ships.
    { id: "aegis-sasebo", name: "Aegis destroyers, Sasebo", equipment: "maya", base: "sasebo", count: est(2, 4, SHIPS, AEGIS) },
    { id: "aegis-yokosuka", name: "Aegis destroyers, Yokosuka", equipment: "maya", base: "yokosuka", count: est(2, 3, SHIPS, AEGIS) },
    // Submarines and sea patrol.
    { id: "ssk-okinawa", name: "Soryu-class submarine at sea", equipment: "soryu", base: "ssk-okinawa", count: n(1, SORYU, { date: D, estimate: true, note: SUBS }) },
    { id: "soryu", name: "Soryu-class submarines, Yokosuka", equipment: "soryu", base: "yokosuka", count: est(2, 4, SORYU, SUBS) },
    { id: "taigei", name: "Taigei-class submarines, Yokosuka", equipment: "taigei", base: "yokosuka", count: est(1, 3, W("Taigei-class_submarine"), SUBS) },
    { id: "p1-kanoya", name: "P-1 sea patrol, Kanoya", equipment: "p-1", base: "nyutabaru", count: est(8, 14, W("Kawasaki_P-1"), "Game estimate: 34 in service in March 2023. At home at Kanoya, 100 km away; put here to keep the map simple") },
    { id: "p3c-naha", name: "P-3C sea patrol, Naha", equipment: "p-3c", base: "naha", count: est(6, 14, W("Lockheed_P-3_Orion"), "Game estimate: about 35 were left in March 2023") },
    // Space.
    { id: "igs-o", name: "Information Gathering Satellites, camera", equipment: "igs-optical", base: "ichigaya", count: est(2, 4, W("Information_Gathering_Satellite"), "Game estimate: how many work today is not published") },
    { id: "igs-r", name: "Information Gathering Satellites, radar", equipment: "igs-radar", base: "ichigaya", count: est(3, 5, W("Information_Gathering_Satellite"), "Game estimate: how many work today is not published") },
  ],
  stocks: [
    { equipment: "patriot-pac3", count: est(200, 450, W("MIM-104_Patriot"), "Game estimate: Japan builds them under licence and has given some to the US since 2024") },
    { equipment: "type-03", count: est(150, 350, T03, "Game estimate: interceptors with these batteries") },
    { equipment: "sm-3", count: est(40, 90, W("RIM-161_Standard_Missile_3"), "Game estimate") },
    { equipment: "sm-6", count: est(20, 60, W("RIM-174_Standard_ERAM"), "Game estimate: first deliveries") },
    { equipment: "sm-2", count: est(250, 500, W("RIM-66_Standard"), "Game estimate") },
    { equipment: "type-12", count: est(100, 250, T12, "Game estimate") },
    { equipment: "tomahawk", count: est(50, 200, W("Tomahawk_(missile)"), "Game estimate: 400 ordered, the first arrived in 2026") },
    { equipment: "asm-3a", count: est(60, 160, W("ASM-3"), "Game estimate") },
    { equipment: "harpoon", count: est(60, 180, W("Harpoon_(missile)"), "Game estimate: for the sea patrol aircraft, together with Japan's own missiles of this kind") },
    { equipment: "type-90", count: est(60, 160, W("Type_90_ship-to-ship_missile"), "Game estimate: eight on each destroyer, and some in store") },
    { equipment: "gbu-38", count: est(500, 2000, JASDF, "Game estimate") },
  ],
  supply: [
    { equipment: "patriot-pac3", perDay: n(0.08, "https://japantimes.co.jp/news/2024/07/20/japan/us-japan-patriots-component-roadblock", { date: D, estimate: true, note: "About 30 a year are built in Japan" }) },
    { equipment: "type-12", perDay: est(0.1, 0.4, T12, "Game estimate: production of the long-range version began in 2025; the rate is not published") },
  ],
  strengths: [
    "Aegis destroyers with SM-3 missiles, which stop ballistic missiles far out.",
    "Missile troops on Miyako and Ishigaki close the gap between Okinawa and Taiwan to ships.",
    "Type 25 missiles in Kumamoto reach ships 1,000 km away, up to the coast of China.",
    "Its own radar planes and tankers.",
  ],
  weaknesses: [
    "Okinawa is within reach of hundreds of Chinese missiles.",
    "It has not fought since 1945, and its people are divided about this war.",
    "Few missiles that strike targets on land; the first Tomahawks have only just arrived.",
    "Few hardened shelters for its aircraft.",
  ],
  doctrine: [
    "Protects first: its own islands and the US bases on them.",
    "Shoots down whatever flies toward Japan, and sinks ships that come close to its islands.",
    "Its aircraft and ships join its allies; it does not plan strikes on China by itself.",
  ],
  playbook: { posture: "defend", submarines: { answerH: 2, gapH: 8, most: 5 }, joins: true, scouts: 1, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 0, saveBelow: 0.6, wants: {}, guards: ["air", "naval", "command"] },
  politics: { stays: false, support: 70, why: "Its government says a war over Taiwan could threaten Japan's own survival, but in a poll of November 2025 people were split: about half for joining in, and nearly as many against." },
  network: {
    joins: "US-led coalition network", aircraftLink: true,
    how: "Link 16 on its fighters, radar planes and Aegis destroyers. Its newest destroyers also have CEC, with which ships fire on what others see. Japanese and US officers work side by side in one centre since 2026.",
    source: YOKOTA,
    post: { base: "USA:yokota", what: "Its link to the coalition runs through the command centre it shares with the US in Japan. Japan keeps its own joint command in Tokyo.", ifCut: "own", source: YOKOTA, estimate: true },
  },
  sinceThen: [
    "In November 2025 Prime Minister Takaichi said a Chinese blockade of Taiwan could threaten Japan's survival, which would allow Japan to fight. Ties with China have been bad since.",
    "The first missiles that reach 1,000 km stand in Kumamoto since 31 March 2026.",
    "The carrier Liaoning and its escorts went home through the Miyako Strait on 18 and 19 December 2026, watched by Japanese ships.",
    "On 3 and 4 December 2026 a Chinese armed drone flew between Yonaguni and Taiwan, and Japanese fighters went up.",
  ],
  sources: [
    { title: "Japan Air Self-Defense Force (Wikipedia)", url: JASDF, date: D },
    { title: "Ships of the Japan Maritime Self-Defense Force (Wikipedia)", url: SHIPS, date: D },
    { title: "Type 12 and Type 25 missiles (Wikipedia)", url: T12, date: D },
    { title: "Stars and Stripes, 3 Dec 2026: the new command centre of US Forces Japan", url: YOKOTA, date: D },
    { title: "Focus Taiwan, 19 Nov 2026: Takaichi on Taiwan", url: TAKAICHI, date: D },
    { title: "The Standard, Nov 2025: Kyodo poll on a war over Taiwan", url: POLL, date: D },
    { title: "Stars and Stripes, 22 Dec 2026: the Liaoning goes home", url: "https://www.stripes.com/theaters/asia_pacific/2026-12-22/liaoning-china-carrier-miyako-taiwan-23830300.html", date: D },
    { title: "USNI News, 4 Dec 2026: week in the western Pacific", url: "https://news.usni.org/2026/12/04/usni-news-western-pacific-pulse-dec-4-2026", date: D },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/JP/", date: D },
  ],
  /** New on 25 Dec 2026, waiting for Jay. */
  approved: null,
};
