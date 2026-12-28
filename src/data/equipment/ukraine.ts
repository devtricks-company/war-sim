import { n, r } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/**
 * Equipment added for the war between Russia and Ukraine (roadmap step 12). Read 26 Dec 2026, from public
 * pages only. Both sides keep much of this secret, and makers and enemies tell different stories: where
 * pages disagree the range is given, and what nobody has published is marked as an estimate.
 *
 * Chances to intercept (pk) are game baselines, set the same way for every side: see air-defence.ts.
 */
const D = "2026-12-26";
const PK = "Game baseline, not a published figure; set the same way as for the other systems";
const s = (value: number, source: string, note?: string, estimate = false) => n(value, source, { date: D, ...(note ? { note } : {}), ...(estimate ? { estimate } : {}) });
const sr = (lo: number, hi: number, source: string, note?: string, estimate = false) => r(lo, hi, source, { date: D, ...(note ? { note } : {}), ...(estimate ? { estimate } : {}) });

const FLAMINGO = W("FP-5_Flamingo");
const FLAMINGO_HITS = "https://unn.ua/en/news/only-11-confirmed-successful-uses-in-a-year-why-the-flamingo-missile-failed-to-meet-the-expectations-of-the-ukrainian-armed-forces";
const NEPTUNE = W("R-360_Neptune");
const NEPTUNE_HITS = "https://en.defence-ua.com/weapon_and_tech/five_successful_neptune_cruise_missile_strikes_in_30_days_how_many_su_34s_and_defense_industry_facilities_were_hit-20442.html";
const HARPOON = W("Harpoon_(missile)");
const HARPOON_TRUCK = "https://militarnyi.com/en/news/harpoon-coastal-defense-system-shown-in-service-with-ukrainian-navy-for-the-first-time/";
const SAPSAN = W("1KR1_Sapsan");
const FP7 = "https://www.armyrecognition.com/focus-analysis-conflicts/army/conflicts-in-the-world/russia-ukraine-war-2022/ukraine-fp-7-ballistic-missile-first-combat-use";
const FP7_AJ = "https://www.aljazeera.com/amp/news/2026/12/24/whats-an-fp-7-ukraines-first-indigenously-produced-ballistic-missile";
const ERAM = W("Extended_Range_Attack_Munition");
const DAGGER = W("AGM-188_Rusty_Dagger");
const ERAM_REACH = "https://ukranews.com/en/news/1185375-with-a-range-of-over-460-km-and-an-accuracy-of-up-to-10-meters-the-u-s-is-preparing-a-new-batch-of";
const FP1 = W("Fire_Point_FP-1");
const FP2 = "https://militarnyi.com/en/news/fire-point-introduces-fp-2-frontline-strike-drone";
const LIUTYI = W("Liutyi");
const GERAN5 = "https://www.kyivpost.com/post/68327";
const KN23 = W("Hwasong-11A");
const SU57 = W("Sukhoi_Su-57");
const TU160 = W("Tupolev_Tu-160");
const SAMPT = W("SAMP/T");
const BUK = W("Buk_missile_system");
const STING = W("Sting_(drone)");
const P1SUN = "https://www.techradar.com/pro/dont-let-its-name-fool-you-ukraines-p1-sun-interceptor-has-downed-5-000-drones";
const RAYBIRD = W("Skyeton_Raybird-3");
const ORLAN = W("Orlan-10");
const FRENCH = "https://militarnyi.com/en/articles/france-s-space-intelligence-where-does-two-thirds-of-ukraine-s-intelligence-come-from/";
const AN26 = W("Antonov_An-26");
const IL76 = W("Ilyushin_Il-76");
const GRIGOROVICH = W("Admiral_Grigorovich-class_frigate");

export const UKRAINE_WAR: Equipment[] = [
  // ---------------------------------------------------------------- aircraft
  {
    id: "su-57", kind: "aircraft", name: "Su-57 Felon", origin: "RUS", role: "fighter", carrier: false, signature: "reduced",
    summary: "Russia's newest fighter, harder to see on radar than the others. It fires cruise missiles at Ukraine from inside Russia. Only 20 to 30 were built.",
    sources: [SU57],
    maxSpeedKmh: s(2135, SU57, "Mach 2 at altitude"),
    cruiseSpeedKmh: s(950, SU57, "below the speed of sound; it can also cruise faster than sound", true),
    combatRadiusKm: s(1250, SU57),
    airRefuel: true,
  },
  {
    id: "tu-160", kind: "aircraft", name: "Tu-160 Blackjack", origin: "RUS", role: "bomber", carrier: false, signature: "large",
    summary: "The largest bomber in the world, with twelve cruise missiles inside. It fires from deep inside Russia.",
    sources: [TU160],
    maxSpeedKmh: s(2220, TU160, "at altitude"),
    cruiseSpeedKmh: s(960, TU160),
    combatRadiusKm: s(7300, TU160),
    airRefuel: true,
  },
  {
    id: "an-26", kind: "aircraft", name: "An-26 Curl", origin: "UKR", role: "transport", carrier: false, signature: "large",
    summary: "Small Soviet-era cargo plane made in Kyiv. The workhorse of Ukraine's transport brigade.",
    sources: [AN26],
    maxSpeedKmh: s(540, AN26, "not given on the page", true),
    cruiseSpeedKmh: s(440, AN26),
    combatRadiusKm: s(550, AN26, "half of the 1,100 km range with a full load"),
    airRefuel: false,
    payloadKg: s(5500, AN26),
  },
  {
    id: "il-76", kind: "aircraft", name: "Il-76MD Candid", origin: "RUS", role: "transport", carrier: false, signature: "large",
    summary: "Russia's main heavy cargo jet, which moves air defence batteries, missiles and troops.",
    sources: [IL76],
    maxSpeedKmh: s(900, IL76, "not given on the page", true),
    cruiseSpeedKmh: sr(750, 800, IL76),
    combatRadiusKm: s(2000, IL76, "half of about 4,000 km with a full load; the newer MD-90A flies 5,000 km with 52 t", true),
    airRefuel: false,
    payloadKg: s(48000, IL76),
  },
  // ---------------------------------------------------------------- reconnaissance drones and satellites
  {
    id: "raybird", kind: "drone", name: "Raybird-3 (ACS-3)", origin: "UKR", role: "isr", signature: "reduced", small: true,
    summary: "Small Ukrainian reconnaissance drone with wings of three metres. It stays up more than a day and looks for launchers far behind the border.",
    sources: [RAYBIRD],
    maxSpeedKmh: s(140, RAYBIRD),
    cruiseSpeedKmh: s(110, RAYBIRD),
    rangeKm: s(2000, RAYBIRD, "2,500 km on its own, but at most 1,000 km away from where it starts"),
    enduranceH: s(28, RAYBIRD),
    sensorRangeKm: s(15, RAYBIRD, "not published; it is smaller than a TB2, but can carry a small radar", true),
  },
  {
    id: "orlan-10", kind: "drone", name: "Orlan-10", origin: "RUS", role: "isr", signature: "reduced", small: true,
    summary: "Russia's most common reconnaissance drone. It finds aircraft and batteries for the Iskanders, and interceptor drones hunt it.",
    sources: [ORLAN],
    maxSpeedKmh: s(150, ORLAN),
    cruiseSpeedKmh: s(100, ORLAN, "not published", true),
    rangeKm: sr(600, 1600, ORLAN, "600 km is given for one flight; 16 hours in the air would be about 1,600 km", true),
    enduranceH: s(16, ORLAN),
    sensorRangeKm: s(10, ORLAN, "not published; it carries an ordinary camera with a long lens", true),
  },
  {
    id: "cso", kind: "satellite", name: "CSO photo satellites", origin: "FRA", sensor: "optical",
    summary: "France's three military photo satellites. France says it now gives Ukraine two thirds of the information it gets from others.",
    sources: [FRENCH],
    resolutionM: sr(0.18, 0.35, FRENCH, "CSO-2 is the sharpest"),
    revisitH: s(18, FRENCH, "at least one picture a day of the same place, often more; game estimate for what Ukraine gets", true),
    blockedByCloud: true,
  },
  // ---------------------------------------------------------------- one-way attack drones
  {
    id: "fp-1", kind: "drone", name: "FP-1", origin: "UKR", role: "one-way-attack", signature: "reduced", ownLauncher: true,
    summary: "Cheap Ukrainian attack drone with a very long reach. More than a hundred are made each day.",
    sources: [FP1],
    maxSpeedKmh: s(220, FP1, "not published; it has a small propeller engine", true),
    cruiseSpeedKmh: s(180, FP1, "not published; counted like the Geran-2, which is of the same kind", true),
    rangeKm: sr(1400, 1600, FP1, "a newer version is said to fly farther with a smaller warhead"),
    warheadKg: sr(50, 120, FP1, "60 to 120 kg; less for the longest flights"),
  },
  {
    id: "fp-2", kind: "drone", name: "FP-2", origin: "UKR", role: "one-way-attack", signature: "reduced", ownLauncher: true,
    summary: "The FP-1 with a heavier warhead and a short reach, for targets behind the front and in Crimea.",
    sources: [FP2],
    maxSpeedKmh: s(220, FP2, "not published; same body as the FP-1", true),
    cruiseSpeedKmh: s(180, FP2, "not published; same body as the FP-1", true),
    rangeKm: s(200, FP2),
    warheadKg: sr(105, 200, FP2, "105 kg at first; later versions are said to carry more"),
  },
  {
    id: "liutyi", kind: "drone", name: "AN-196 Liutyi", origin: "UKR", role: "one-way-attack", signature: "conventional", ownLauncher: true,
    summary: "Ukraine's first long-range attack drone, a small propeller plane that has flown deep into Russia since 2024.",
    sources: [LIUTYI],
    maxSpeedKmh: s(250, LIUTYI, "not published", true),
    cruiseSpeedKmh: s(150, LIUTYI, "not published; its size and engine are those of a light aircraft", true),
    rangeKm: sr(1000, 2000, LIUTYI, "1,000 km at first; newer versions fly up to 2,000 km"),
    warheadKg: sr(50, 75, LIUTYI),
  },
  {
    id: "geran-5", kind: "drone", name: "Geran-4 / Geran-5 (jet)", origin: "RUS", role: "one-way-attack", signature: "reduced", ownLauncher: true,
    summary: "Russia's jet-powered attack drones: three times as fast as the Geran-2, so interceptor drones and guns catch fewer of them. Now about two out of three drones that Russia launches are jets.",
    sources: [GERAN5, "https://www.pravda.com.ua/eng/news/2026/11/02/8060826/"],
    maxSpeedKmh: s(600, GERAN5),
    cruiseSpeedKmh: s(500, GERAN5, "only the top speed is published", true),
    rangeKm: s(1000, GERAN5),
    warheadKg: s(90, GERAN5),
  },
  // ---------------------------------------------------------------- missiles
  {
    id: "flamingo", kind: "missile", name: "FP-5 Flamingo", origin: "UKR", threat: "cruise", launch: "ground", target: "land", ownLauncher: true,
    summary: "Ukraine's largest cruise missile, as big as a small aircraft: more than a ton of explosive and a reach of 3,000 km. It is large and not very exact, so many are shot down or miss.",
    sources: [FLAMINGO, FLAMINGO_HITS],
    rangeKm: s(3000, FLAMINGO, "claimed by its maker; the farthest known hits were about half as far"),
    speedKmh: sr(850, 900, FLAMINGO, "cruise; 950 km/h at most"),
    warheadKg: s(1150, FLAMINGO),
    cepM: sr(14, 100, FLAMINGO, "14 m claimed; hits seen on pictures were often tens of metres off", true),
    guidance: "Inertial with satellite navigation",
    jammable: true, manoeuvring: false,
  },
  {
    id: "neptune", kind: "missile", name: "R-360 Neptune", origin: "UKR", threat: "cruise", launch: "ground", target: "ship", ownLauncher: true,
    summary: "Ukrainian anti-ship missile that sank the cruiser Moskva in April 2022. It keeps Russia's ships away from Odesa.",
    sources: [NEPTUNE],
    rangeKm: sr(280, 300, NEPTUNE),
    speedKmh: s(900, NEPTUNE, "below the speed of sound", true),
    warheadKg: s(150, NEPTUNE),
    guidance: "Inertial, radar seeker at the end",
    jammable: false, manoeuvring: false,
  },
  {
    id: "harpoon-coast", kind: "missile", name: "RGM-84 Harpoon (coast)", origin: "USA", threat: "cruise", launch: "ground", target: "ship", ownLauncher: true,
    summary: "The American ship missile on trucks. Ukraine has fired it at Russian ships since June 2022 and showed the launcher for the first time in July 2026.",
    sources: [HARPOON, HARPOON_TRUCK],
    rangeKm: s(124, HARPOON, "67 nautical miles for the older version; newer ones fly farther"),
    speedKmh: s(864, HARPOON),
    warheadKg: s(221, HARPOON),
    guidance: "Inertial, radar seeker at the end",
    jammable: true, manoeuvring: false,
  },
  {
    id: "neptune-long", kind: "missile", name: "Long Neptune", origin: "UKR", threat: "cruise", launch: "ground", target: "land", ownLauncher: true,
    summary: "The Neptune with a longer body for more fuel and a larger warhead, against targets on land. In October 2026 it hit Su-34 bombers on two Russian air bases.",
    sources: [NEPTUNE, NEPTUNE_HITS],
    rangeKm: s(1000, NEPTUNE),
    speedKmh: s(900, NEPTUNE, "below the speed of sound", true),
    warheadKg: s(260, NEPTUNE),
    cepM: sr(5, 15, NEPTUNE, "not published; it has hit single aircraft and halls", true),
    guidance: "Inertial with satellite navigation, seeker at the end",
    jammable: true, manoeuvring: false,
  },
  {
    id: "sapsan", kind: "missile", name: "Sapsan (Hrim-2)", origin: "UKR", threat: "ballistic", launch: "ground", target: "land", ownLauncher: true,
    summary: "Ukraine's own answer to the Iskander: a ballistic missile on a truck. Used in combat, but few exist.",
    sources: [SAPSAN],
    rangeKm: sr(280, 500, SAPSAN, "used up to about 300 km; 500 km is the design figure"),
    speedKmh: sr(6370, 8575, SAPSAN, "Mach 5.2 to 7"),
    warheadKg: sr(480, 500, SAPSAN),
    cepM: sr(5, 30, SAPSAN, "not published; counted between the Iskander and older missiles", true),
    guidance: "Inertial with satellite navigation",
    jammable: true, manoeuvring: true,
  },
  {
    id: "fp-7", kind: "missile", name: "FP-7", origin: "UKR", threat: "ballistic", launch: "ground", target: "land", ownLauncher: true,
    summary: "Small, cheap Ukrainian ballistic missile, first used in October 2026. Not yet made in large numbers.",
    sources: [FP7, FP7_AJ],
    rangeKm: sr(200, 250, FP7_AJ),
    speedKmh: s(5400, FP7, "1,500 m/s at most"),
    warheadKg: sr(150, 200, FP7_AJ),
    cepM: s(14, FP7, "claimed by its maker"),
    guidance: "Inertial with satellite navigation",
    jammable: true, manoeuvring: false,
  },
  {
    id: "eram", kind: "missile", name: "ERAM (AGM-188)", origin: "USA", threat: "cruise", launch: "air", target: "land",
    summary: "Small, cheap American cruise missile made for Ukraine. MiG-29s, Su-27s and F-16s fire it from behind their own front.",
    sources: [ERAM, DAGGER, ERAM_REACH],
    weightKg: s(227, DAGGER, "about 500 lb"),
    rangeKm: sr(400, 460, ERAM_REACH, "the page on the missile alone says more than 900 km for later versions"),
    speedKmh: s(695, DAGGER, "430 mph"),
    warheadKg: sr(45, 227, DAGGER, "sources disagree: 100 lb in one place, 500 lb in another"),
    cepM: s(10, ERAM_REACH, "within 10 m asked for"),
    guidance: "Inertial with satellite navigation that resists jamming",
    jammable: true, manoeuvring: false,
  },
  {
    id: "kn-23", kind: "missile", name: "KN-23 (Hwasong-11A)", origin: "PRK", threat: "ballistic", launch: "ground", target: "land", ownLauncher: true,
    summary: "North Korean ballistic missile, much like the Iskander but larger. Russia has fired it at Ukraine since the end of 2023.",
    sources: [KN23],
    rangeKm: sr(690, 900, KN23),
    speedKmh: s(7000, KN23, "not given on the page; close to the Iskander, which it resembles", true),
    warheadKg: s(500, KN23, "not given on the page", true),
    cepM: sr(35, 200, KN23),
    guidance: "Inertial with satellite navigation",
    jammable: true, manoeuvring: true,
  },
  // ---------------------------------------------------------------- air defence
  {
    id: "samp-t", kind: "air-defence", name: "SAMP/T (Aster 30)", origin: "FRA", layer: "upper", platform: "ground",
    summary: "French-Italian long-range system, the only European one that also stops ballistic missiles. Ukraine has two or three.",
    sources: [SAMPT],
    envelopes: [
      { threat: "aircraft", rangeKm: s(120, SAMPT), pk: s(0.75, SAMPT, PK, true) },
      { threat: "cruise", rangeKm: s(60, SAMPT, "120 km against high flyers; low flyers are seen late", true), pk: s(0.7, SAMPT, PK, true) },
      { threat: "drone", rangeKm: s(60, SAMPT, "low flyers are seen late", true), pk: s(0.75, SAMPT, PK, true) },
      { threat: "ballistic", rangeKm: s(25, SAMPT, "not given on the page", true), pk: s(0.5, SAMPT, PK, true) },
    ],
    maxAltitudeKm: s(20, SAMPT, "25 km is given for the new version only", true),
    radarRangeKm: s(120, SAMPT, "not given on the page", true),
    launchersPerBattery: sr(4, 6, SAMPT),
    interceptorsPerLauncher: s(8, SAMPT),
    reloadMin: s(30, SAMPT, "not given on the page", true),
    targetsAtOnce: s(10, SAMPT, "engages 10 and tracks 100"),
  },
  {
    id: "buk-m1", kind: "air-defence", name: "Buk-M1", origin: "RUS", layer: "medium", platform: "ground",
    summary: "Soviet medium-range system on tracks. Ukraine has kept it going, partly with American Sea Sparrow missiles.",
    sources: [BUK],
    envelopes: [
      { threat: "aircraft", rangeKm: s(35, BUK), pk: s(0.6, BUK, PK, true) },
      { threat: "cruise", rangeKm: s(25, BUK, "shorter against small, low flyers", true), pk: s(0.45, BUK, PK, true) },
      { threat: "drone", rangeKm: s(25, BUK, "shorter against small, low flyers", true), pk: s(0.5, BUK, PK, true) },
    ],
    maxAltitudeKm: s(22, BUK),
    radarRangeKm: s(85, BUK, "Kupol-M1 radar"),
    launchersPerBattery: s(3, BUK, "two launchers with radar and one that also reloads them"),
    interceptorsPerLauncher: s(4, BUK),
    reloadMin: s(15, BUK),
    targetsAtOnce: s(2, BUK, "one for each launcher with a radar", true),
  },
  {
    id: "interceptor-drones", kind: "air-defence", name: "Interceptor drones (Sting, P1-SUN)", origin: "UKR", layer: "point", platform: "ground",
    summary: "Small, fast drones that fly into attack drones. They cost a few thousand dollars each and now bring down more than half of all drones stopped over Ukraine. They catch drones only, not missiles.",
    sources: [STING, P1SUN],
    envelopes: [
      { threat: "drone", rangeKm: s(20, STING, "how far a crew reaches from its radar", true), pk: s(0.5, STING, `${PK}. In October 2026 Ukraine stopped 89% of propeller drones and 66% of jet drones with everything it has`, true) },
    ],
    maxAltitudeKm: s(7.5, STING, "the highest known hit was at 7,472 m"),
    radarRangeKm: s(30, STING, "small radars with the crews", true),
    launchersPerBattery: s(4, STING, "crews that guard one place", true),
    interceptorsPerLauncher: s(10, STING, "drones ready for each crew", true),
    reloadMin: s(60, STING, "to bring more drones forward", true),
    targetsAtOnce: s(8, STING, "two for each crew", true),
    interceptorCostUsd: s(3000, "https://euromaidanpress.com/2026/04/24/ukrainian-p1-sun-drones-down-3000-plus-shaheds-in-2026-at-about-3000-apiece/"),
  },
  // ---------------------------------------------------------------- ships
  {
    id: "admiral-grigorovich", kind: "ship", name: "Admiral Grigorovich-class frigate", origin: "RUS", role: "frigate",
    summary: "The largest ships left in Russia's Black Sea Fleet, each with eight Kalibr cruise missiles. Since 2023 they have stayed in the east, at Novorossiysk.",
    sources: [GRIGOROVICH],
    maxSpeedKn: s(30, GRIGOROVICH),
    missileCells: s(32, GRIGOROVICH, "8 for Kalibr and 24 for Shtil-1"),
    airDefence: ["shtil-1"],
  },
];
