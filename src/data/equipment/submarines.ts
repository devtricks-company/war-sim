import { n, r, type Sourced } from "../sourced";
import type { Equipment, Noise, Submarine } from "./schema";
import { W } from "./sources";

/**
 * Submarines, their torpedoes, and the light torpedoes used against them (step 14, sea part). Read 26 Dec 2026.
 *
 * How quiet a submarine is and how far a sonar hears it are secrets in every navy. So the game has three
 * classes of noise only, and the speeds at which a submarine stays quiet are estimates.
 */
const D = "2026-12-26";
const s = (value: number, source: string, note?: string): Sourced => n(value, source, { date: D, ...(note ? { note } : {}) });
const e = (value: number, source: string, note: string): Sourced => n(value, source, { date: D, estimate: true, note });
const span = (lo: number, hi: number, source: string, note?: string): Sourced => r(lo, hi, source, { date: D, ...(note ? { note } : {}) });

const NOISE_WHY: Record<Noise, string> = {
  "very-quiet": "Counted among the quietest there are. The real figure is secret.",
  quiet: "Hard to hear when it moves slowly. The real figure is secret.",
  noisy: "An older or a small, simple design that is easier to hear. The real figure is secret.",
};
const slow = (source: string) => e(8, source, "not published: about what a diesel submarine can do for a long time, coming up now and then to charge its batteries");
const AIR = { name: "Has to come up for air", does: "About once a day it raises a pipe (snorkel) to run its diesels and charge the batteries. Then it is easier to find." };
const AIP = (what: string, source: string) => ({ name: what, does: "Makes power without air from outside, so it can stay under water for two or three weeks at slow speed. It rarely has to raise its snorkel.", source });

interface Sub {
  id: string; name: string; origin: string; page: string; summary: string; topKn: Sourced; cells?: Sourced;
  sub: Omit<Submarine, "noiseWhy">; sources?: string[]; note?: string;
}
const make = (x: Sub): Equipment => ({
  id: x.id, kind: "ship", name: x.name, origin: x.origin, role: "submarine", summary: x.summary, sources: [x.page, ...(x.sources ?? [])],
  maxSpeedKn: x.topKn, missileCells: x.cells ?? s(0, x.page, "no launchers for missiles against land"), airDefence: [],
  submarine: { ...x.sub, noiseWhy: NOISE_WHY[x.sub.noise] }, ...(x.note ? { note: x.note } : {}),
});

const LA = W("Los_Angeles-class_submarine"), VA = W("Virginia-class_submarine"), OHIO = W("Ohio-class_submarine"), GHADIR = W("Ghadir-class_submarine");
const GHADIR26 = "https://aerocorner.com/blog/how-many-submarines-does-iran-have/";
const DOLPHIN = W("Dolphin-class_submarine"), ISRNAVY = "https://aerocorner.com/blog/israeli-navy/";
const KALVARI = W("Kalvari-class_submarine_(2015)"), SHISHU = W("Shishumar-class_submarine"), SINDHU = W("Sindhughosh-class_submarine"), KILO = W("Kilo-class_submarine");
const AGOSTA = W("Agosta-class_submarine"), HANGOR = W("Hangor-class_submarine"), HAILUNG = W("Hai_Lung-class_submarine");
const SHANG = W("Type_093_submarine"), YUAN = W("Type_039A_submarine"), SONG = W("Type_039_submarine");
const SORYU = W("S%C5%8Dry%C5%AB-class_submarine"), TAIGEI = W("Taigei-class_submarine"), COLLINS = W("Collins-class_submarine");
const T212 = W("Type_212A_submarine"), GOTLAND = W("Gotland-class_submarine");
const DENA = "https://news.usni.org/2026/03/04/video-u-s-attack-boat-torpedoes-iranian-frigate-off-sri-lanka";

const TOMAHAWK = (cells: string, source: string) => ({ name: "Tomahawk cruise missiles", does: `${cells} They fly from under water at targets on land. In the game you fire them with the strike planner, like those of a destroyer.`, source });
const HEAVY = (what: string, source: string) => ({ name: what, does: "Fired at ships and at other submarines. It runs under the ship and breaks its back: one hit is usually enough.", source });

export const SUBMARINES: Equipment[] = [
  make({
    id: "los-angeles", name: "Los Angeles-class submarine", origin: "USA", page: LA,
    summary: "The US Navy's older nuclear attack submarine. It hunts ships and other submarines, listens, and fires Tomahawks from 12 tubes in its bow.",
    topKn: s(25, LA, "over 25 knots; the real figure is secret"), cells: s(12, LA, "12 vertical tubes for Tomahawks on all boats still in service"),
    sub: {
      power: "nuclear", noise: "quiet", quietKn: e(15, LA, "not published: fast for a submarine, without being heard far away"), torpedo: "mk-48", torpedoes: s(37, LA, "37 weapons in its torpedo room, a mix of torpedoes and Tomahawks; the game counts them as torpedoes"), tubes: s(4, LA),
      depthM: e(290, LA, "tested to 290 m; it can go deeper"), enduranceDays: s(90, LA, "limited only by food"), crew: s(129, LA), lengthM: s(110, LA, "362 ft"), weightT: s(6927, LA),
      kit: [TOMAHAWK("Twelve in tubes of their own.", LA), HEAVY("Mk 48 torpedo", W("Mark_48_torpedo")), { name: "Nuclear reactor", does: "It never has to come up for air and can follow fast ships.", source: LA }, { name: "Towed sonar", does: "Microphones on a long cable behind it hear ships from far away.", source: LA }],
    },
  }),
  make({
    id: "virginia", name: "Virginia-class submarine", origin: "USA", page: VA,
    summary: "The newest US nuclear attack submarine, made to be hard to hear in shallow water near a coast too.",
    topKn: s(25, VA, "over 25 knots; the real figure is secret"), cells: s(12, VA, "12 Tomahawks; Block V boats, from 2027 on, carry 40"),
    sub: {
      power: "nuclear", noise: "very-quiet", quietKn: e(18, VA, "not published"), torpedo: "mk-48", torpedoes: e(25, VA, "about 25 weapons in the torpedo room"), tubes: s(4, VA),
      depthM: s(240, VA, "over 800 ft; the real figure is secret"), enduranceDays: s(90, VA, "limited only by food"), crew: s(135, VA), lengthM: s(115, VA, "377 ft"), weightT: s(7900, VA),
      kit: [TOMAHAWK("Twelve in two large tubes in the bow.", VA), HEAVY("Mk 48 torpedo", W("Mark_48_torpedo")), { name: "Pump-jet", does: "Water is pushed out through a ring instead of by an open propeller, which is quieter.", source: VA }, { name: "Large sonar in bow, sides and tail", does: "It hears other submarines from farther away than they hear it.", source: VA }],
    },
  }),
  make({
    id: "ohio-ssgn", name: "Ohio-class submarine (SSGN)", origin: "USA", page: OHIO, sources: ["https://www.twz.com/sea/prized-ohio-class-guided-missile-submarine-uss-georgia-heading-into-retirement"],
    summary: "Once built for nuclear missiles, now with up to 154 Tomahawks: one of these submarines fires as many as a group of destroyers. Three are left; they retire one after another until 2029.",
    topKn: span(20, 25, OHIO), cells: s(154, OHIO, "22 tubes with 7 Tomahawks each"),
    sub: {
      power: "nuclear", noise: "very-quiet", quietKn: e(12, OHIO, "not published"), torpedo: "mk-48", torpedoes: e(12, OHIO, "four tubes; how many torpedoes it carries is not published"), tubes: s(4, OHIO),
      depthM: s(240, OHIO, "over 800 ft"), enduranceDays: s(90, OHIO, "limited only by food"), crew: s(155, OHIO), lengthM: s(170.7, OHIO, "560 ft"), weightT: s(18750, OHIO),
      kit: [TOMAHAWK("Up to 154, in the tubes that once held nuclear missiles.", OHIO), HEAVY("Mk 48 torpedo", W("Mark_48_torpedo")), { name: "Special forces", does: "Room for about 66 divers and their small boats. Not used in the game.", source: OHIO }],
    },
  }),
  make({
    id: "ghadir", name: "Ghadir-class midget submarine", origin: "IRN", page: GHADIR, sources: [GHADIR26],
    summary: "Iran's own small submarine for the shallow water of the Persian Gulf and the Strait of Hormuz. It carries two torpedoes and waits near the shipping lanes.",
    topKn: e(8, GHADIR26, "10 or 11 knots on the surface, about 8 under water"),
    sub: {
      power: "diesel", noise: "noisy", quietKn: e(5, GHADIR, "not published"), torpedo: "valfajr", torpedoes: s(2, GHADIR, "one in each tube, no spares"), tubes: s(2, GHADIR),
      depthM: e(100, GHADIR, "not published"), enduranceDays: e(7, GHADIR, "not published: little room for seven people"), crew: s(7, GHADIR26), lengthM: s(29, GHADIR), weightT: s(125, GHADIR),
      kit: [HEAVY("Two Valfajr torpedoes", W("Valfajr_(torpedo)")), { name: "Small and low", does: "It can lie on the sea floor in water where larger submarines cannot turn round, and wait.", source: GHADIR }, { ...AIR, source: GHADIR }, { name: "Jask-2 missile", does: "It can fire a small anti-ship missile from under water instead of a torpedo. Not used in the game.", source: GHADIR }],
    },
  }),
  make({
    id: "dolphin", name: "Dolphin-class submarine", origin: "ISR", page: DOLPHIN, sources: [ISRNAVY],
    summary: "Israel's six German-built submarines at Haifa. The newest three stay under water longest.",
    topKn: span(20, 25, DOLPHIN, "20 knots for the first three, 25 for the newer ones"),
    sub: {
      power: "aip", noise: "very-quiet", quietKn: slow(DOLPHIN), torpedo: "dm2a4", torpedoes: s(16, ISRNAVY, "up to 16 weapons"), tubes: s(10, DOLPHIN, "six of 533 mm and four of 650 mm"),
      depthM: s(350, DOLPHIN), enduranceDays: s(30, DOLPHIN, "30 days without new supplies"), crew: s(35, DOLPHIN, "and room for 10 more"), lengthM: span(57.3, 68.6, DOLPHIN), weightT: span(1900, 2400, DOLPHIN),
      kit: [HEAVY("DM2A4 torpedo", W("DM2A4")), AIP("Fuel cells on the newer three", DOLPHIN), { name: "Cruise missiles", does: "Many sources say it carries long-range cruise missiles. Israel has never confirmed it, so the game leaves them out.", source: DOLPHIN }],
    },
  }),
  make({
    id: "kalvari", name: "Kalvari-class submarine", origin: "FRA", page: KALVARI,
    summary: "India's six newest submarines, the French Scorpène design built in Mumbai.",
    topKn: s(20, KALVARI),
    sub: {
      power: "diesel", noise: "very-quiet", quietKn: slow(KALVARI), torpedo: "sut", torpedoes: s(18, KALVARI, "18 torpedoes or Exocet missiles"), tubes: s(6, KALVARI),
      depthM: s(350, KALVARI), enduranceDays: s(50, KALVARI), crew: s(43, KALVARI), lengthM: s(67.5, KALVARI), weightT: s(1775, KALVARI),
      kit: [HEAVY("SUT torpedo", W("SUT_torpedo")), { name: "Exocet missiles", does: "It can fire Exocets from under water too. The game counts only its torpedoes.", source: KALVARI }, { ...AIR, source: KALVARI }],
    },
  }),
  make({
    id: "shishumar", name: "Shishumar-class submarine", origin: "DEU", page: SHISHU,
    summary: "India's four older German submarines (Type 209), based in Mumbai.",
    topKn: s(22, SHISHU),
    sub: {
      power: "diesel", noise: "quiet", quietKn: slow(SHISHU), torpedo: "sut", torpedoes: s(14, SHISHU), tubes: s(8, SHISHU),
      depthM: s(260, SHISHU), enduranceDays: s(50, SHISHU), crew: s(40, SHISHU), lengthM: s(64.4, SHISHU), weightT: s(1850, SHISHU),
      kit: [HEAVY("SUT torpedo", W("SUT_torpedo")), { ...AIR, source: SHISHU }],
    },
  }),
  make({
    id: "kilo", name: "Kilo-class submarine", origin: "RUS", page: KILO, sources: [SINDHU],
    summary: "The best-known Russian diesel submarine, sold to many countries. Quiet when it creeps along on its batteries.",
    topKn: span(17, 20, KILO),
    sub: {
      power: "diesel", noise: "quiet", quietKn: slow(KILO), torpedo: "type-53", torpedoes: s(18, KILO), tubes: s(6, KILO),
      depthM: span(240, 300, KILO), enduranceDays: s(45, KILO), crew: s(52, KILO), lengthM: span(72.6, 73.8, KILO), weightT: s(3076, KILO),
      kit: [HEAVY("Type 53 torpedo", W("Type_53_torpedo")), { name: "Klub missiles", does: "Some Indian and Chinese boats can fire anti-ship missiles through their torpedo tubes. The game counts only torpedoes.", source: SINDHU }, { ...AIR, source: KILO }],
    },
  }),
  make({
    id: "kilo-636", name: "Improved Kilo-class submarine (636.3)", origin: "RUS", page: KILO, sources: [W("Black_Sea_Fleet")],
    summary: "Newer Russian version of the Kilo, quieter, with Kalibr cruise missiles that it fires at land from under water.",
    topKn: s(20, KILO), cells: s(4, W("Black_Sea_Fleet"), "up to four Kalibr in one go"),
    sub: {
      power: "diesel", noise: "very-quiet", quietKn: slow(KILO), torpedo: "type-53", torpedoes: s(14, KILO, "18 weapons; the game takes four of them as Kalibr"), tubes: s(6, KILO),
      depthM: span(240, 300, KILO), enduranceDays: s(45, KILO), crew: s(52, KILO), lengthM: s(73.8, KILO), weightT: s(3950, KILO),
      kit: [{ name: "Kalibr cruise missiles", does: "Four at a time. In the game you fire them with the strike planner. It takes on new ones in port.", source: KILO }, HEAVY("Type 53 torpedo", W("Type_53_torpedo")), { ...AIR, source: KILO }],
    },
  }),
  make({
    id: "agosta-90b", name: "Agosta 90B-class submarine", origin: "FRA", page: AGOSTA,
    summary: "Pakistan's three Khalid-class submarines, built in France and Karachi. They can stay under water for weeks.",
    topKn: s(20.5, AGOSTA),
    sub: {
      power: "aip", noise: "quiet", quietKn: slow(AGOSTA), torpedo: "f17", torpedoes: s(16, AGOSTA, "16 torpedoes or Exocet missiles"), tubes: s(4, AGOSTA),
      depthM: s(350, AGOSTA), enduranceDays: e(60, AGOSTA, "about 60 to 68 days"), crew: s(41, AGOSTA), lengthM: s(76, AGOSTA), weightT: s(2050, AGOSTA),
      kit: [HEAVY("F17 torpedo", W("F17_torpedo")), AIP("MESMA steam engine without air", AGOSTA), { name: "Exocet missiles", does: "It can fire the SM39 Exocet from under water. The game counts only its torpedoes.", source: AGOSTA }],
    },
  }),
  make({
    id: "hangor", name: "Hangor-class submarine", origin: "CHN", page: HANGOR, sources: ["https://www.navalnews.com/?p=86178"],
    summary: "Pakistan's newest submarine, from the same family as China's Yuan class. The first of eight joined the navy on 30 April 2026.",
    topKn: s(20, HANGOR),
    sub: {
      power: "aip", noise: "very-quiet", quietKn: slow(HANGOR), torpedo: "yu-6", torpedoes: e(16, HANGOR, "not published"), tubes: s(6, HANGOR),
      depthM: e(300, HANGOR, "not published"), enduranceDays: s(65, HANGOR), crew: e(46, HANGOR, "not published"), lengthM: s(76, HANGOR), weightT: s(2800, HANGOR),
      kit: [HEAVY("Yu-6 torpedo", W("Yu-6_torpedo")), AIP("Stirling engine without air", HANGOR)],
    },
  }),
  make({
    id: "type-093", name: "Type 093 Shang-class submarine", origin: "CHN", page: SHANG, sources: ["https://aerocorner.com/blog/chinese-submarines/"],
    summary: "China's nuclear attack submarine. It is faster than the diesel boats and can work far out in the Pacific, but it is easier to hear.",
    topKn: span(28, 30, SHANG),
    sub: {
      power: "nuclear", noise: "noisy", quietKn: e(12, SHANG, "not published"), torpedo: "yu-6", torpedoes: e(22, SHANG, "not published"), tubes: s(6, SHANG),
      depthM: e(300, SHANG, "not published"), enduranceDays: e(80, SHANG, "limited only by food"), crew: s(100, SHANG), lengthM: span(108.5, 110, SHANG), weightT: s(6700, SHANG),
      kit: [HEAVY("Yu-6 torpedo", W("Yu-6_torpedo")), { name: "YJ-18 missiles", does: "The newest version (093B) has tubes for them. The game counts only its torpedoes.", source: SHANG }, { name: "Nuclear reactor", does: "It never has to come up for air.", source: SHANG }],
    },
  }),
  make({
    id: "yuan", name: "Type 039A Yuan-class submarine", origin: "CHN", page: YUAN, sources: ["https://aerocorner.com/blog/chinese-submarines/"],
    summary: "China's main modern diesel submarine, with an engine that needs no air. 21 are in service.",
    topKn: s(20, YUAN),
    sub: {
      power: "aip", noise: "very-quiet", quietKn: slow(YUAN), torpedo: "yu-6", torpedoes: e(16, YUAN, "not published"), tubes: s(6, YUAN),
      depthM: e(300, YUAN, "not published"), enduranceDays: e(60, YUAN, "not published"), crew: e(46, YUAN, "not published"), lengthM: s(77.6, YUAN), weightT: s(3600, YUAN),
      kit: [HEAVY("Yu-6 torpedo", W("Yu-6_torpedo")), AIP("Stirling engine without air", YUAN), { name: "YJ-18 missiles", does: "It can fire them through its torpedo tubes. The game counts only its torpedoes.", source: YUAN }],
    },
  }),
  make({
    id: "song", name: "Type 039 Song-class submarine", origin: "CHN", page: SONG,
    summary: "China's first modern diesel submarine of its own design. 13 are in service. In 2006 one came up within torpedo range of the US carrier Kitty Hawk without being noticed.",
    topKn: s(22, SONG),
    sub: {
      power: "diesel", noise: "quiet", quietKn: slow(SONG), torpedo: "yu-6", torpedoes: s(18, SONG), tubes: s(6, SONG),
      depthM: s(300, SONG), enduranceDays: e(50, SONG, "not published"), crew: s(60, SONG), lengthM: s(74.9, SONG), weightT: s(2250, SONG),
      kit: [HEAVY("Yu-6 torpedo", W("Yu-6_torpedo")), { ...AIR, source: SONG }],
    },
  }),
  make({
    id: "hai-lung", name: "Hai Lung-class submarine", origin: "NLD", page: HAILUNG,
    summary: "Taiwan's two Dutch submarines from the 1980s, its only ones that can fight. The first one built in Taiwan, Hai Kun, is still on trials.",
    topKn: s(20, HAILUNG),
    sub: {
      power: "diesel", noise: "quiet", quietKn: slow(HAILUNG), torpedo: "sut", torpedoes: e(20, HAILUNG, "up to 28 weapons in the Dutch design"), tubes: s(6, HAILUNG),
      depthM: s(300, HAILUNG), enduranceDays: e(60, HAILUNG, "range 10,000 nautical miles"), crew: s(67, HAILUNG), lengthM: s(66.9, HAILUNG), weightT: s(2660, HAILUNG),
      kit: [HEAVY("SUT torpedo", W("SUT_torpedo")), { name: "Mk 48 torpedoes", does: "24 are ordered from the US and come in 2027 and 2028.", source: "https://www.taipeitimes.com/News/taiwan/archives/2026/11/03/2003867059" }, { ...AIR, source: HAILUNG }],
    },
  }),
  make({
    id: "soryu", name: "Sōryū-class submarine", origin: "JPN", page: SORYU,
    summary: "Japan's twelve large diesel submarines, among the best of their kind.",
    topKn: s(20, SORYU),
    sub: {
      power: "aip", noise: "very-quiet", quietKn: slow(SORYU), torpedo: "type-89", torpedoes: s(30, SORYU, "30 torpedoes and Harpoon missiles"), tubes: s(6, SORYU),
      depthM: e(300, SORYU, "not published"), enduranceDays: e(60, SORYU, "not published"), crew: s(65, SORYU), lengthM: s(84, SORYU), weightT: s(4200, SORYU),
      kit: [HEAVY("Type 89 torpedo", W("Type_89_torpedo")), AIP("Stirling engine without air (the last two have large lithium batteries)", SORYU), { name: "Harpoon missiles", does: "It can fire them from under water. The game counts only its torpedoes.", source: SORYU }],
    },
  }),
  make({
    id: "taigei", name: "Taigei-class submarine", origin: "JPN", page: TAIGEI,
    summary: "Japan's newest submarine, with large lithium batteries instead of an air-independent engine. Five are in service.",
    topKn: s(20, TAIGEI),
    sub: {
      power: "aip", noise: "very-quiet", quietKn: slow(TAIGEI), torpedo: "type-89", torpedoes: e(30, TAIGEI, "as the Sōryū class"), tubes: s(6, TAIGEI),
      depthM: e(300, TAIGEI, "not published"), enduranceDays: e(60, TAIGEI, "not published"), crew: s(70, TAIGEI), lengthM: s(84, TAIGEI), weightT: e(4300, TAIGEI, "3,000 tonnes on the surface; under water not published"),
      kit: [HEAVY("Type 89 torpedo (and the newer Type 18)", W("Type_89_torpedo")), { name: "Lithium batteries", does: "They hold much more power, so it can stay under water for many days. The game counts it like a submarine with an engine that needs no air.", source: TAIGEI }],
    },
  }),
  make({
    id: "collins", name: "Collins-class submarine", origin: "AUS", page: COLLINS,
    summary: "Australia's six large diesel submarines, built for long trips across the ocean.",
    topKn: s(20, COLLINS),
    sub: {
      power: "diesel", noise: "quiet", quietKn: slow(COLLINS), torpedo: "mk-48", torpedoes: s(22, COLLINS, "22 torpedoes and Harpoon missiles"), tubes: s(6, COLLINS),
      depthM: s(180, COLLINS, "over 180 m; the real figure is secret"), enduranceDays: s(70, COLLINS), crew: s(58, COLLINS), lengthM: s(77.4, COLLINS), weightT: s(3407, COLLINS),
      kit: [HEAVY("Mk 48 torpedo", W("Mark_48_torpedo")), { ...AIR, source: COLLINS }],
    },
  }),
  make({
    id: "type-212a", name: "Type 212A submarine", origin: "DEU", page: T212, sources: ["https://www.bundeswehr.de/en/organization/navy/structure/flotilla-1/1-submarine-squadron"],
    summary: "Germany's six small submarines, made for shallow seas such as the Baltic. Their fuel cells need no air.",
    topKn: s(20, T212),
    sub: {
      power: "aip", noise: "very-quiet", quietKn: e(6, T212, "not published: three weeks under water at slow speed"), torpedo: "dm2a4", torpedoes: s(13, T212), tubes: s(6, T212),
      depthM: s(250, T212, "over 250 m"), enduranceDays: e(30, T212, "about 30 days without new supplies"), crew: s(27, T212), lengthM: s(56, T212), weightT: s(1830, T212),
      kit: [HEAVY("DM2A4 torpedo", W("DM2A4")), AIP("Fuel cells", T212), { name: "Hull that is not magnetic", does: "Magnetic detectors and mines do not notice it.", source: T212 }],
    },
  }),
  make({
    id: "gotland", name: "Gotland-class submarine", origin: "SWE", page: GOTLAND, sources: ["https://aerocorner.com/blog/swedish-navy/"],
    summary: "Sweden's three submarines, small and very quiet. In exercises with the US Navy one of them got close enough to sink a carrier.",
    topKn: s(20, GOTLAND),
    sub: {
      power: "aip", noise: "very-quiet", quietKn: s(5, GOTLAND, "5 knots on its engine without air"), torpedo: "torped-62", torpedoes: e(12, GOTLAND, "heavy torpedoes; it carries a few light ones as well"), tubes: s(6, GOTLAND, "four of 533 mm and two of 400 mm"),
      depthM: e(200, GOTLAND, "not published"), enduranceDays: e(45, GOTLAND, "not published; up to two weeks under water"), crew: s(30, GOTLAND), lengthM: s(60.4, GOTLAND), weightT: s(1599, GOTLAND),
      kit: [HEAVY("Torpedo 62", W("Torped_62")), AIP("Stirling engines without air", GOTLAND)],
    },
  }),
];

const T48 = W("Mark_48_torpedo"), DM = W("DM2A4"), T53 = W("Type_53_torpedo"), YU6 = W("Yu-6_torpedo"), T89 = W("Type_89_torpedo"), T62 = W("Torped_62"), F17 = W("F17_torpedo"), VAL = W("Valfajr_(torpedo)"), SUT = W("SUT_torpedo");
const T54 = "https://www.navy.mil/Resources/Fact-Files/Display-FactFiles/Article/2167937/mk-54-lightweight-torpedo/", T54W = W("Mark_54_lightweight_torpedo"), T46 = W("Mark_46_torpedo"), MU = W("MU90_Impact"), YU7 = W("Yu-7_torpedo"), T97 = W("Type_97_light_weight_torpedo_(G-RX4)"), T47 = W("Torped_47"), PAKET = W("Paket-NK"), TAL = W("Shyena_(torpedo)");
type T = Extract<Equipment, { kind: "torpedo" }>;
const torp = (x: Omit<T, "kind">): Equipment => ({ kind: "torpedo", ...x });

export const TORPEDOES: Equipment[] = [
  torp({ id: "mk-48", name: "Mk 48 torpedo", origin: "USA", size: "heavy", summary: "The heavy torpedo of all US and Australian submarines. On 3 March 2026 one of them sank the Iranian frigate Dena off Sri Lanka.", sources: [T48, DENA], rangeKm: span(20, 27.4, T48, "the real figure is longer and secret"), speedKn: e(55, T48, "officially over 28 knots; estimated 55 to 65"), warheadKg: s(293, T48, "647 lb"), weightKg: s(1676, T48), guidance: "Wire to the submarine, own sonar at the end" }),
  torp({ id: "dm2a4", name: "DM2A4 SeaHake torpedo", origin: "DEU", size: "heavy", summary: "German heavy torpedo with an electric motor and a glass fibre cable back to the submarine.", sources: [DM], rangeKm: s(50, DM, "more than 50 km"), speedKn: s(50, DM), warheadKg: s(260, DM), guidance: "Glass fibre cable to the submarine, own sonar at the end" }),
  torp({ id: "sut", name: "SUT torpedo", origin: "DEU", size: "heavy", summary: "Older German heavy torpedo, used by India and Taiwan against ships and submarines.", sources: [SUT], rangeKm: s(30, SUT), speedKn: s(35, SUT), warheadKg: s(259, SUT), guidance: "Wire to the submarine, own sonar at the end" }),
  torp({ id: "type-53", name: "Type 53 torpedo (53-65, TEST-71)", origin: "RUS", size: "heavy", summary: "The family of Russian heavy torpedoes that Kilo submarines carry. One kind follows a ship's wake.", sources: [T53, "https://weaponsystems.net/system/1443-TEST-71"], rangeKm: span(15, 25, "https://weaponsystems.net/system/1443-TEST-71", "15 km at 40 knots, 25 km at 25 knots; 53-65K: 19 km"), speedKn: s(45, T53, "53-65K"), warheadKg: s(307, T53), guidance: "Follows the ship's wake, or a wire and its own sonar" }),
  torp({ id: "yu-6", name: "Yu-6 torpedo", origin: "CHN", size: "heavy", summary: "China's modern heavy torpedo, often compared with the US Mk 48.", sources: [YU6], rangeKm: s(45, YU6, "at cruise speed"), speedKn: s(65, YU6, "in the last part of its run"), warheadKg: e(250, YU6, "not published"), guidance: "Wire to the submarine, own sonar, follows a ship's wake" }),
  torp({ id: "type-89", name: "Type 89 torpedo", origin: "JPN", size: "heavy", summary: "The heavy torpedo of Japan's submarines.", sources: [T89], rangeKm: span(39, 50, T89, "39 km at 55 knots, 50 km at 40 knots"), speedKn: s(55, T89), warheadKg: s(267, T89), weightKg: s(1760, T89), guidance: "Wire to the submarine, own sonar at the end" }),
  torp({ id: "torped-62", name: "Torpedo 62", origin: "SWE", size: "heavy", summary: "Sweden's heavy torpedo, exported as Torpedo 2000.", sources: [T62], rangeKm: s(50, T62, "more than 50 km"), speedKn: s(45, T62), warheadKg: e(250, T62, "not published"), weightKg: s(1400, T62), guidance: "Wire to the submarine, own sonar at the end" }),
  torp({ id: "f17", name: "F17 torpedo", origin: "FRA", size: "heavy", summary: "French heavy torpedo of Pakistan's Agosta submarines.", sources: [F17], rangeKm: s(18, F17), speedKn: s(35, F17), warheadKg: s(250, F17), weightKg: s(1410, F17), guidance: "Wire to the submarine, own sonar at the end" }),
  torp({ id: "valfajr", name: "Valfajr torpedo", origin: "IRN", size: "heavy", summary: "Iran's heavy torpedo for its small submarines.", sources: [VAL], rangeKm: s(15, VAL), speedKn: e(35, VAL, "not published"), warheadKg: span(220, 300, VAL), guidance: "Own sonar" }),
  torp({ id: "mk-54", name: "Mk 54 light torpedo", origin: "USA", size: "light", summary: "The light torpedo that P-8A aircraft, Seahawk helicopters and destroyers use against submarines.", sources: [T54, T54W], rangeKm: s(9.1, T54W, "10,000 yards"), speedKn: s(40, T54W, "over 40 knots"), warheadKg: s(44, T54, "96.8 lb"), weightKg: s(276, T54W, "608 lb"), guidance: "Swims in circles and listens, then follows the submarine by its own sonar" }),
  torp({ id: "mk-46", name: "Mk 46 light torpedo", origin: "USA", size: "light", summary: "Older US light torpedo, still used by many countries.", sources: [T46], rangeKm: s(11, T46, "12,000 yards"), speedKn: s(40, T46, "over 40 knots"), warheadKg: s(44, T46, "96.8 lb"), weightKg: s(231, T46, "508 lb"), guidance: "Swims in circles and listens, then follows the submarine by its own sonar" }),
  torp({ id: "mu90", name: "MU90 light torpedo", origin: "FRA", size: "light", summary: "French and Italian light torpedo, used by Germany, Denmark, Poland and Australia too.", sources: [MU], rangeKm: span(10, 23, MU, "10 km fast, 23 km slow"), speedKn: s(50, MU, "29 to over 50 knots"), warheadKg: s(32.7, MU, "shaped, to go through a double hull"), guidance: "Own sonar" }),
  torp({ id: "yu-7", name: "Yu-7 light torpedo", origin: "CHN", size: "light", summary: "China's light torpedo for aircraft, helicopters and ships.", sources: [YU7], rangeKm: s(14.1, YU7), speedKn: s(45, YU7, "over 45 knots"), warheadKg: s(45, YU7), guidance: "Own sonar" }),
  torp({ id: "type-97", name: "Type 97 and Type 12 light torpedoes", origin: "JPN", size: "light", summary: "Japan's light torpedoes for its P-1 aircraft, helicopters and ships.", sources: [T97, W("Type_12_torpedo")], rangeKm: e(10, T97, "not published"), speedKn: e(50, T97, "not published"), warheadKg: e(50, T97, "not published"), weightKg: s(320, T97), guidance: "Own sonar" }),
  torp({ id: "torped-47", name: "Torpedo 47", origin: "SWE", size: "light", summary: "Light torpedo made for the shallow, noisy Baltic. Sweden and Finland have it.", sources: [T47], rangeKm: s(20, T47, "at least 20 km"), speedKn: s(40, T47, "over 40 knots"), warheadKg: s(50, T47, "about 50 kg"), guidance: "Wire to the ship, own sonar at the end" }),
  torp({ id: "paket", name: "Paket light torpedo", origin: "RUS", size: "light", summary: "Russian light torpedo of newer warships. Another kind of the same system stops incoming torpedoes.", sources: [PAKET], rangeKm: s(20, PAKET, "up to 20 km"), speedKn: s(50, PAKET, "30 knots while it searches"), warheadKg: s(60, PAKET), guidance: "Own sonar" }),
  torp({ id: "shyena", name: "Shyena light torpedo", origin: "IND", size: "light", summary: "India's own light torpedo for ships and helicopters.", sources: [TAL], rangeKm: e(19, TAL, "in common references"), speedKn: e(33, TAL, "in common references"), warheadKg: e(50, TAL, "in common references"), guidance: "Own sonar" }),
];
