import { n, r } from "../sourced";
import type { Equipment } from "./schema";
import { CSIS, W } from "./sources";

/**
 * Equipment added for the war around the Taiwan Strait (roadmap step 12): China, Taiwan, Japan,
 * Australia and the Philippines. Read 25 Dec 2026, from public pages only. Other regions may use these
 * types too: the catalogue is one list.
 *
 * Chances to intercept (pk) are game baselines, set the same way for every side: see air-defence.ts.
 * China publishes little: most Chinese figures are estimates of analysts, and the notes say which.
 */
const D = "2026-12-25";
const kn = (x: number) => Math.round(x * 1.852);
/** A published figure, a figure we had to judge, and a published range. */
const p = (value: number, source: string, note?: string) => n(value, source, { date: D, ...(note ? { note } : {}) });
const g = (value: number, source: string, note: string) => n(value, source, { date: D, estimate: true, note });
const span = (lo: number, hi: number, source: string, note?: string) => r(lo, hi, source, { date: D, ...(note ? { note } : {}) });
const PK = "Game baseline, not a published figure; set the same way as for the other systems";
const pk = (value: number, page: string, note = PK) => n(value, W(page), { estimate: true, date: D, note });

const J20 = W("Chengdu_J-20"), J16 = W("Shenyang_J-16"), J10 = W("Chengdu_J-10"), J11 = W("Shenyang_J-11"), J15 = W("Shenyang_J-15");
const MKK = W("Sukhoi_Su-30MKK"), JH7 = W("Xi'an_JH-7"), H6 = W("Xi'an_H-6"), KJ500 = W("Shaanxi_KJ-500"), Y20 = W("Xi'an_Y-20"), Y9 = W("Shaanxi_Y-9");
const FCK1 = W("AIDC_F-CK-1_Ching-kuo"), M2000 = W("Dassault_Mirage_2000"), E2 = W("Northrop_Grumman_E-2_Hawkeye"), F16 = W("General_Dynamics_F-16_Fighting_Falcon"), F2 = W("Mitsubishi_F-2"), F15J = W("Mitsubishi_F-15J");
const E767 = W("Boeing_E-767"), E7 = W("Boeing_E-7_Wedgetail"), KC767 = W("Boeing_KC-767"), FA50 = W("KAI_T-50_Golden_Eagle");
const CRUISE = "about Mach 0.85; no published cruise speed";
const TYPHON = "https://thedefensepost.com/2026/12/22/typhon-missile-system-guide/", TOMAHAWK = W("Tomahawk_(missile)");
const HALF = "a third of the published range, like other fighters with a full load; the combat radius is not published";

const PLA_AIR: Equipment[] = [
  {
    id: "j-20a", kind: "aircraft", name: "J-20A", origin: "CHN", role: "fighter", carrier: false, signature: "stealth",
    summary: "China's main stealth fighter, built to hunt tankers and radar planes far from the coast. Several hundred are in service.",
    sources: [J20],
    maxSpeedKmh: p(2130, J20, "Mach 2 at altitude"), cruiseSpeedKmh: g(900, J20, CRUISE), combatRadiusKm: p(2000, J20), airRefuel: true,
  },
  {
    id: "j-16", kind: "aircraft", name: "J-16", origin: "CHN", role: "strike", carrier: false, signature: "conventional",
    summary: "China's large two-seat strike fighter, developed from the Su-30. Carries the most kinds of missiles and bombs.",
    sources: [J16],
    maxSpeedKmh: p(2120, J16), cruiseSpeedKmh: g(900, J16, CRUISE), combatRadiusKm: g(1300, J16, "from the 3,000 km range; the combat radius is not published"), airRefuel: true,
  },
  {
    id: "j-16d", kind: "aircraft", name: "J-16D", origin: "CHN", role: "electronic-attack", carrier: false, signature: "conventional",
    summary: "The jamming version of the J-16, China's answer to the Growler. Listens for enemy radars, jams them, and fires missiles that home on radars.",
    sources: [J16],
    maxSpeedKmh: p(2120, J16, "same airframe as the J-16"), cruiseSpeedKmh: g(900, J16, CRUISE), combatRadiusKm: g(1300, J16, "as the J-16"), airRefuel: true,
    sensorRangeKm: g(350, J16, "receivers on the wingtips; not published. The same game value as the EA-18G"),
    electronicWarfare: {
      jamKm: g(150, J16, "not published; the same game value as the EA-18G"),
      fixKm: g(2, J16, "not published; the same game value as the EA-18G"),
      kit: [
        "Listening: receivers in pods on the wingtips hear enemy radars and work out what each one is and where it is.",
        "Jamming: up to four large jamming pods under the wings and body, for different radar bands.",
        "Hitting back: YJ-91 missiles home on enemy radars.",
        "Crew of two: the pilot, and an electronic warfare officer in the back seat.",
      ],
    },
  },
  {
    id: "j-10c", kind: "aircraft", name: "J-10C", origin: "CHN", role: "fighter", carrier: false, signature: "reduced",
    summary: "China's single-engine multirole fighter, also flown by Pakistan. Carries the long-range PL-15 air-to-air missile.",
    sources: [J10],
    maxSpeedKmh: g(1910, J10, "Mach 1.8 at altitude"), cruiseSpeedKmh: g(900, J10, CRUISE), combatRadiusKm: p(1240, J10, "with external fuel tanks"), airRefuel: true,
  },
  {
    id: "j-11b", kind: "aircraft", name: "J-11B", origin: "CHN", role: "fighter", carrier: false, signature: "conventional",
    summary: "Chinese-built Su-27 with Chinese radar and missiles. An air-to-air fighter in large numbers.",
    sources: [J11],
    maxSpeedKmh: p(2500, J11), cruiseSpeedKmh: g(900, J11, CRUISE), combatRadiusKm: g(1300, J11, "from the 3,530 km range; the combat radius is not published"), airRefuel: true,
  },
  {
    id: "j-15", kind: "aircraft", name: "J-15", origin: "CHN", role: "fighter", carrier: true, signature: "conventional",
    summary: "China's carrier fighter, developed from the Su-33. The J-15T version is thrown into the air by the Fujian's catapults.",
    sources: [J15],
    maxSpeedKmh: p(2300, J15), cruiseSpeedKmh: g(900, J15, CRUISE), combatRadiusKm: p(1270, J15), airRefuel: true,
  },
  {
    id: "su-30mkk", kind: "aircraft", name: "Su-30MKK", origin: "RUS", role: "strike", carrier: false, signature: "conventional",
    summary: "Russian-built two-seat strike fighter, bought by China from 2000. Older than the J-16 that was developed from it.",
    sources: [MKK],
    maxSpeedKmh: p(2120, MKK), cruiseSpeedKmh: g(900, MKK, CRUISE), combatRadiusKm: g(1300, MKK, "from the 3,000 km range"), airRefuel: true,
  },
  {
    id: "jh-7a", kind: "aircraft", name: "JH-7A", origin: "CHN", role: "strike", carrier: false, signature: "conventional", groundAttackOnly: true,
    summary: "Chinese two-seat fighter-bomber for attacks on ships and ground targets, flying low.",
    sources: [JH7],
    maxSpeedKmh: p(1808, JH7, "Mach 1.52"), cruiseSpeedKmh: g(900, JH7, CRUISE), combatRadiusKm: g(1100, JH7, "1,760 km is given with one refuelling in the air"), airRefuel: true,
  },
  {
    id: "h-6k", kind: "aircraft", name: "H-6K", origin: "CHN", role: "bomber", carrier: false, signature: "large",
    summary: "China's long-range bomber, a rebuilt 1950s design with new engines. Fires cruise missiles from far away; also sent on flights around Taiwan.",
    sources: [H6],
    maxSpeedKmh: p(1050, H6), cruiseSpeedKmh: p(768, H6), combatRadiusKm: g(3000, H6, "1,900 nautical miles (3,520 km) is given; the game counts less with a full load of missiles"), airRefuel: false,
  },
  {
    id: "kj-500", kind: "aircraft", name: "KJ-500", origin: "CHN", role: "awacs", carrier: false, signature: "large",
    summary: "China's standard radar plane, on a Y-9 transport. It guides fighters and long-range missiles.",
    sources: [KJ500],
    maxSpeedKmh: p(660, Y9, "the Y-9 transport it is built on"), cruiseSpeedKmh: p(550, KJ500),
    combatRadiusKm: g(2000, KJ500, "from the 5,700 km range, with hours of waiting in the air"), airRefuel: false,
    sensorRangeKm: g(470, KJ500, "reported for a fighter-sized target; not confirmed"),
  },
  {
    id: "yy-20a", kind: "aircraft", name: "YY-20A tanker", origin: "CHN", role: "tanker", carrier: false, signature: "large",
    summary: "China's new tanker, a Y-20 transport with fuel tanks. It lets J-20s and J-16s fly far out over the Pacific.",
    sources: [Y20],
    maxSpeedKmh: p(926, Y20), cruiseSpeedKmh: g(750, Y20, "630 km/h is given for the transport; other jets of this size cruise faster"),
    combatRadiusKm: p(3900, Y20, "half of the 7,800 km range"), airRefuel: false,
    fuelOffloadKg: g(60000, Y20, "not published; less than its 66 t cargo load"),
  },
  {
    id: "y-20a", kind: "aircraft", name: "Y-20A Kunpeng", origin: "CHN", role: "transport", carrier: false, signature: "large",
    summary: "China's heavy transport aircraft, about the size of an Il-76. Moves air defence batteries, vehicles and munitions.",
    sources: [Y20],
    maxSpeedKmh: p(926, Y20), cruiseSpeedKmh: g(750, Y20, "630 km/h is given; other jets of this size cruise faster"),
    combatRadiusKm: g(2200, Y20, "half of the range with a full load, about 4,500 km"), airRefuel: false,
    payloadKg: p(66000, Y20),
  },
  {
    id: "y-9jz", kind: "aircraft", name: "Y-9 signals aircraft", origin: "CHN", role: "sigint", carrier: false, signature: "large",
    summary: "Chinese aircraft that listens to radars and radios. Seen near Taiwan and Japan several times a month.",
    sources: [Y9],
    maxSpeedKmh: p(660, Y9, "transport version"), cruiseSpeedKmh: p(560, Y9, "transport version"),
    combatRadiusKm: g(2000, Y9, "from the 5,700 km ferry range of the transport version"), airRefuel: false,
    sensorRangeKm: g(400, Y9, "not published; the same game value as the RC-135"),
  },
  {
    id: "wz-7", kind: "drone", name: "WZ-7 Soaring Dragon", origin: "CHN", role: "isr", signature: "conventional",
    summary: "China's large high-flying reconnaissance drone with a joined wing. Followed US ships in the Taiwan Strait and flies near Japan and the Philippines.",
    sources: [W("Guizhou_WZ-7_Soaring_Dragon")],
    maxSpeedKmh: g(800, W("Guizhou_WZ-7_Soaring_Dragon"), "not published"), cruiseSpeedKmh: p(kn(405), W("Guizhou_WZ-7_Soaring_Dragon"), "405 knots"),
    rangeKm: p(7000, W("Guizhou_WZ-7_Soaring_Dragon")), enduranceH: g(9, W("Guizhou_WZ-7_Soaring_Dragon"), "not published: what that range takes at that speed"),
    sensorRangeKm: g(100, W("Guizhou_WZ-7_Soaring_Dragon"), "not published; the same game value as the RQ-4B, which flies about as high"),
  },
  {
    id: "bzk-005", kind: "drone", name: "BZK-005", origin: "CHN", role: "isr", signature: "reduced",
    summary: "Chinese reconnaissance drone with a pusher propeller that stays up for a day and a half. Often flies all the way around Taiwan.",
    sources: [W("Harbin_BZK-005")],
    maxSpeedKmh: g(210, W("Harbin_BZK-005"), "not published"), cruiseSpeedKmh: span(150, 180, W("Harbin_BZK-005")),
    rangeKm: g(5000, W("Harbin_BZK-005"), "40 hours at cruise speed, with a reserve"), enduranceH: p(40, W("Harbin_BZK-005")),
    sensorRangeKm: g(40, W("Harbin_BZK-005"), "camera turret and radar from about 7 km up; not published"),
  },
  {
    id: "tb-001", kind: "drone", name: "TB-001 Scorpion", origin: "CHN", role: "isr-strike", signature: "conventional",
    summary: "Chinese twin-engine armed drone, seen flying through the gaps between Japan's islands and around Taiwan.",
    sources: [W("Tengden_TB-001")],
    maxSpeedKmh: g(300, W("Tengden_TB-001"), "not published"), cruiseSpeedKmh: g(230, W("Tengden_TB-001"), "not published"),
    rangeKm: p(6000, W("Tengden_TB-001")), enduranceH: p(35, W("Tengden_TB-001"), "with a 1,000 kg load"),
    sensorRangeKm: g(40, W("Tengden_TB-001"), "camera turret and radar from about 8 km up; not published"),
  },
];

const PARTNERS_AIR: Equipment[] = [
  {
    id: "f-16v", kind: "aircraft", name: "F-16V Viper", origin: "USA", role: "strike", carrier: false, signature: "conventional",
    summary: "Taiwan's main fighter: about 140 older F-16s rebuilt with a new radar, and the first of 66 new ones. Carries Harpoons and anti-radar missiles.",
    sources: [F16],
    maxSpeedKmh: p(2175, F16, "Mach 2.05 at altitude"), cruiseSpeedKmh: g(900, F16, CRUISE), combatRadiusKm: p(546, F16, "with bombs, flying high, low and high; more with external tanks"), airRefuel: true,
  },
  {
    id: "f-ck-1", kind: "aircraft", name: "F-CK-1C/D Hsiung Ying", origin: "TWN", role: "strike", carrier: false, signature: "conventional",
    summary: "Taiwan's own light fighter from the 1990s. Carries the Wan Chien missile, which reaches air bases across the strait.",
    sources: [FCK1],
    maxSpeedKmh: p(2220, FCK1, "Mach 1.8"), cruiseSpeedKmh: g(850, FCK1, "not published"), combatRadiusKm: g(450, FCK1, HALF), airRefuel: false,
  },
  {
    id: "mirage-2000-5", kind: "aircraft", name: "Mirage 2000-5EI", origin: "FRA", role: "fighter", carrier: false, signature: "conventional",
    summary: "Taiwan's French interceptors, bought in the 1990s. Fast climbers, but old and costly to keep flying.",
    sources: [M2000],
    maxSpeedKmh: p(2336, M2000, "Mach 2.2 at altitude"), cruiseSpeedKmh: g(900, M2000, CRUISE), combatRadiusKm: g(700, M2000, "from the 1,550 km range"), airRefuel: true,
  },
  {
    id: "e-2k", kind: "aircraft", name: "E-2K Hawkeye", origin: "USA", role: "awacs", carrier: true, signature: "large",
    summary: "Taiwan's six radar planes, brought up to the Hawkeye 2000 standard. They see low flyers that the coast radars miss.",
    sources: [E2],
    maxSpeedKmh: p(650, E2), cruiseSpeedKmh: p(474, E2), combatRadiusKm: g(1000, E2, "from the 2,708 km ferry range and 6 hours endurance"), airRefuel: false,
    sensorRangeKm: g(550, E2, "Hawkeye 2000: beyond 400 miles against large targets; the game counts less than for the newer E-2D"),
  },
  {
    id: "f-15j", kind: "aircraft", name: "F-15J Eagle", origin: "JPN", role: "fighter", carrier: false, signature: "conventional",
    summary: "Japan's main fighter, an F-15C/D built by Mitsubishi. Two squadrons at Naha stand closest to Taiwan.",
    sources: [F15J],
    maxSpeedKmh: p(2650, F15J, "Mach 2.5 at altitude"), cruiseSpeedKmh: g(900, F15J, CRUISE), combatRadiusKm: g(1300, F15J, "like the F-15C, with external tanks"), airRefuel: true,
  },
  {
    id: "f-2a", kind: "aircraft", name: "Mitsubishi F-2", origin: "JPN", role: "strike", carrier: false, signature: "conventional",
    summary: "Japan's larger development of the F-16, made to attack ships with up to four anti-ship missiles.",
    sources: [F2],
    maxSpeedKmh: p(2124, F2), cruiseSpeedKmh: g(900, F2, CRUISE), combatRadiusKm: p(833, F2, "attack on ships with four missiles"), airRefuel: true,
  },
  {
    id: "e-767", kind: "aircraft", name: "E-767", origin: "USA", role: "awacs", carrier: false, signature: "large",
    summary: "Japan's four large radar planes: the radar of the E-3 Sentry on a Boeing 767.",
    sources: [E767],
    maxSpeedKmh: g(940, E767, "Mach 0.86 limit"), cruiseSpeedKmh: p(851, E767), combatRadiusKm: p(5185, E767, "half of the 10,370 km range"), airRefuel: false,
    sensorRangeKm: g(400, E767, "the same radar as the E-3; about 320 km for low flyers and 640 km for high ones"),
  },
  {
    id: "kc-767j", kind: "aircraft", name: "KC-767J", origin: "USA", role: "tanker", carrier: false, signature: "large",
    summary: "Japan's tankers on the Boeing 767.",
    sources: [KC767],
    maxSpeedKmh: p(915, KC767), cruiseSpeedKmh: p(851, KC767), combatRadiusKm: p(6100, KC767, "half of the 12,200 km range"), airRefuel: false,
    fuelOffloadKg: g(72000, KC767, "not on the page: about what a Boeing 767 of this size carries in all"),
  },
  {
    id: "e-7a", kind: "aircraft", name: "E-7A Wedgetail", origin: "AUS", role: "awacs", carrier: false, signature: "large",
    summary: "Radar plane on a Boeing 737 with a fixed radar on its back. Australia flies six, and sent one to the Persian Gulf in 2026.",
    sources: [E7],
    maxSpeedKmh: g(955, E7, "Boeing 737-700 it is built on"), cruiseSpeedKmh: p(853, E7), combatRadiusKm: p(3250, E7, "half of the 6,500 km range"), airRefuel: true,
    sensorRangeKm: g(400, E7, "over 600 km at most, for high targets; the game counts less, as for the E-767"),
  },
  {
    id: "fa-50ph", kind: "aircraft", name: "FA-50PH", origin: "KOR", role: "fighter", carrier: false, signature: "conventional",
    summary: "Korean light fighter, the only jet fighter of the Philippines.",
    sources: [FA50],
    maxSpeedKmh: p(1840, FA50, "Mach 1.5"), cruiseSpeedKmh: g(850, FA50, "not published"), combatRadiusKm: g(450, FA50, "from the 1,851 km range with external tanks"), airRefuel: false,
  },
];

const PL11 = CSIS("dong-feng-11"), DF15 = W("DF-15"), DF16 = CSIS("dong-feng-16"), DF17 = CSIS("df-17"), DF21 = CSIS("dong-feng-21"), DF26 = CSIS("dong-feng-26-df-26"), CJ10 = W("CJ-10_(missile)");
const PHL = W("PHL-16"), PHL_TW = "https://www.taipeitimes.com/News/taiwan/archives/2026/09/06/2003863771", CMSI = "https://www.govinfo.gov/content/pkg/GOVPUB-D208-PURL-gpo246143/pdf/GOVPUB-D208-PURL-gpo246143.pdf";
const YJ12 = W("YJ-12"), YJ18 = W("YJ-18"), YJ83 = W("YJ-83"), YJ91 = W("YJ-91"), KD88 = W("KD-88"), KD20 = W("KD-20"), LS6 = W("LS_PGB");
const HF2E = W("Hsiung_Feng_IIE"), HF2 = W("Hsiung_Feng_II"), HF3 = W("Hsiung_Feng_III"), WAN = W("Wan_Chien"), T12 = W("Type_12_surface-to-ship_missile"), ASM3 = W("ASM-3"), BRAH = W("BrahMos"), LRASM = W("AGM-158C_LRASM");
const REENTRY = "speed coming down, estimated from the range";

const MISSILES: Equipment[] = [
  // ---------------------------------------------------------------- China: ballistic and hypersonic, from the ground
  {
    id: "df-11a", kind: "missile", name: "DF-11A", origin: "CHN", threat: "ballistic", launch: "ground", target: "land", ownLauncher: true,
    summary: "China's short-range missile opposite Taiwan. Solid fuel, fired from a truck within minutes.",
    sources: [PL11, W("DF-11")],
    rangeKm: span(500, 600, PL11), speedKmh: g(6500, PL11, REENTRY), warheadKg: span(500, 800, PL11),
    cepM: span(20, 30, PL11, "newest version; 150 to 200 m for the older ones"),
    guidance: "Inertial with satellite navigation", jammable: true, manoeuvring: false,
  },
  {
    id: "df-15b", kind: "missile", name: "DF-15B", origin: "CHN", threat: "ballistic", launch: "ground", target: "land", ownLauncher: true,
    summary: "Short-range missile with a warhead that steers itself at the end. Reaches all of Taiwan from deep inside China.",
    sources: [DF15],
    rangeKm: span(700, 900, DF15, "DF-15C 700 km, DF-15A 900 km; the B version lies between"), speedKmh: g(7400, DF15, REENTRY), warheadKg: p(600, DF15),
    cepM: span(15, 45, DF15, "30 to 45 m for the A version, 15 to 20 m for the C version"),
    guidance: "Inertial with satellite navigation and radar at the end", jammable: true, manoeuvring: true,
  },
  {
    id: "df-16", kind: "missile", name: "DF-16", origin: "CHN", threat: "ballistic", launch: "ground", target: "land", ownLauncher: true,
    summary: "Newer medium-range missile, harder to intercept than the DF-11 and DF-15. Reaches Taiwan and Okinawa.",
    sources: [DF16],
    rangeKm: span(800, 1000, DF16), speedKmh: g(8600, DF16, REENTRY), warheadKg: span(500, 1000, DF16),
    cepM: g(20, DF16, "not published; as the newest DF-11 and DF-15"),
    guidance: "Inertial with satellite navigation and radar at the end", jammable: true, manoeuvring: true,
  },
  {
    id: "df-17", kind: "missile", name: "DF-17", origin: "CHN", threat: "hypersonic", launch: "ground", target: "land", ownLauncher: true,
    summary: "Carries a glider that flies low and fast and turns on the way. Made to get through missile defence.",
    sources: [DF17, W("DF-17")],
    rangeKm: span(1600, 2500, W("DF-17"), "1,800 to 2,500 km in another source"), speedKmh: g(9000, DF17, "Mach 5 to 10; slower at the end"), warheadKg: g(500, DF17, "not published"),
    cepM: g(15, DF17, "a test in 2017 landed 'within meters' of its target, by US officials; the game counts more"),
    guidance: "Inertial with satellite navigation; the glider steers", jammable: true, manoeuvring: true,
  },
  {
    id: "df-21d", kind: "missile", name: "DF-21D", origin: "CHN", threat: "ballistic", launch: "ground", target: "ship", ownLauncher: true,
    summary: "Ballistic missile against ships, called the carrier killer. It needs a fresh position of the ship from satellites or drones.",
    sources: [DF21],
    rangeKm: span(1450, 1550, DF21), speedKmh: g(11000, DF21, REENTRY), warheadKg: p(600, DF21),
    cepM: p(20, DF21, "against ships at sea it has never been shown in public"),
    guidance: "Inertial, then its own radar", jammable: true, manoeuvring: true,
  },
  {
    id: "df-26", kind: "missile", name: "DF-26", origin: "CHN", threat: "ballistic", launch: "ground", target: "land", ownLauncher: true,
    summary: "Long-range missile, the only one China has in numbers that reaches Guam. There is also a version against ships.",
    sources: [DF26, W("DF-26")],
    rangeKm: p(4000, DF26), speedKmh: g(16000, DF26, REENTRY), warheadKg: span(1200, 1800, DF26),
    cepM: span(100, 450, DF26, "150 to 450 m in one estimate, 100 m in another"),
    guidance: "Inertial with satellite navigation", jammable: true, manoeuvring: true,
  },
  {
    id: "cj-10", kind: "missile", name: "CJ-10", origin: "CHN", threat: "cruise", launch: "ground", target: "land",
    summary: "China's Tomahawk: a subsonic cruise missile fired from trucks, three on each.",
    sources: [CJ10],
    rangeKm: span(1500, 2000, CJ10), speedKmh: g(900, CJ10, "about Mach 0.75"), warheadKg: p(500, CJ10), cepM: p(10, CJ10),
    guidance: "Inertial, satellite navigation and terrain matching", jammable: false, manoeuvring: false,
  },
  {
    id: "phl-16", kind: "missile", name: "PHL-16 rocket artillery (370 mm)", origin: "CHN", threat: "ballistic", launch: "ground", target: "land", ownLauncher: true,
    summary: "The Chinese army's long-range rocket launcher. From the coast its guided rockets reach across the strait, high and fast like a short-range ballistic missile. A larger missile for the same truck reaches about 500 km.",
    sources: [PHL, CMSI, PHL_TW],
    rangeKm: p(280, PHL, "BRE8 rocket; the FD480 missile for the same truck reaches 480 to 500 km"), speedKmh: g(4500, PHL, REENTRY), warheadKg: p(180, CMSI, "Naval War College, 2023"),
    cepM: p(30, CMSI, "Naval War College, 2023"),
    guidance: "Inertial with satellite navigation", jammable: true, manoeuvring: false,
  },
  {
    id: "yj-12b", kind: "missile", name: "YJ-12B coastal missile", origin: "CHN", threat: "cruise", launch: "ground", target: "ship", ownLauncher: true,
    summary: "Fast anti-ship missile fired from trucks on the coast.",
    sources: [YJ12],
    rangeKm: span(kn(250), kn(270), YJ12, "air-launched version; the CM-302 for export 280 km"), speedKmh: g(3300, YJ12, "Mach 2.5 to 4"), warheadKg: p(250, YJ12, "CM-302 version for export"),
    guidance: "Satellite navigation, then its own radar", jammable: true, manoeuvring: true,
  },
  // ---------------------------------------------------------------- China: from ships and aircraft
  {
    id: "yj-18", kind: "missile", name: "YJ-18", origin: "CHN", threat: "cruise", launch: "ship", target: "ship",
    summary: "The main anti-ship missile of Chinese destroyers. Flies slowly for most of the way and at Mach 3 at the end.",
    sources: [YJ18],
    rangeKm: span(220, 540, YJ18), speedKmh: g(3300, YJ18, "Mach 2.5 to 3 at the end, Mach 0.8 before"), warheadKg: span(140, 300, YJ18),
    guidance: "Satellite navigation, then its own radar", jammable: true, manoeuvring: true,
  },
  {
    id: "yj-83", kind: "missile", name: "YJ-83", origin: "CHN", threat: "cruise", launch: "ship", target: "ship",
    summary: "The anti-ship missile of China's frigates and missile boats. Skims the waves.",
    sources: [YJ83],
    rangeKm: p(180, YJ83), speedKmh: g(1100, YJ83, "Mach 0.9 on the way, Mach 1.4 at the end"), warheadKg: p(165, YJ83),
    guidance: "Inertial, then its own radar", jammable: true, manoeuvring: false,
  },
  {
    id: "yj-83k", kind: "missile", name: "YJ-83K", origin: "CHN", threat: "cruise", launch: "air", target: "ship",
    summary: "The YJ-83 for aircraft: JH-7A, J-16 and J-15 carry it.",
    sources: [YJ83],
    rangeKm: span(180, 230, YJ83, "180 km; 230 km for the version with an infrared seeker"), speedKmh: g(1100, YJ83, "Mach 0.9"), warheadKg: p(165, YJ83), weightKg: g(715, YJ83, "800 kg with the booster of the ship version"),
    guidance: "Inertial, then its own radar", jammable: true, manoeuvring: false,
  },
  {
    id: "yj-12", kind: "missile", name: "YJ-12", origin: "CHN", threat: "cruise", launch: "air", target: "ship",
    summary: "Fast anti-ship missile for bombers and J-16s. It gives a ship less than a minute to react.",
    sources: [YJ12],
    rangeKm: span(kn(250), kn(270), YJ12), speedKmh: g(3300, YJ12, "Mach 2.5 to 4"), warheadKg: g(250, YJ12, "250 kg for the export version"), weightKg: g(2500, YJ12, "not published"),
    guidance: "Satellite navigation, then its own radar", jammable: true, manoeuvring: true,
  },
  {
    id: "cj-20", kind: "missile", name: "CJ-20 / KD-20", origin: "CHN", threat: "cruise", launch: "air", target: "land",
    summary: "Long-range cruise missile that H-6K bombers fire far away from any air defence.",
    sources: [KD20, CJ10],
    rangeKm: span(1500, 2000, CJ10, "as the CJ-10 it was made from"), speedKmh: g(900, CJ10, "about Mach 0.75"), warheadKg: g(400, CJ10, "500 kg for the CJ-10"), weightKg: g(1700, KD20, "not published"), cepM: g(10, CJ10, "as the CJ-10"),
    guidance: "Inertial, satellite navigation and terrain matching", jammable: false, manoeuvring: false,
  },
  {
    id: "kd-88", kind: "missile", name: "KD-88", origin: "CHN", threat: "cruise", launch: "air", target: "land",
    summary: "Missile for JH-7A and J-16 with a camera: the crew steers it onto the target over a radio link.",
    sources: [KD88],
    rangeKm: p(200, KD88), speedKmh: g(1000, KD88, "Mach 0.85"), warheadKg: p(165, KD88), weightKg: p(600, KD88), cepM: g(5, KD88, "guided by its camera; not published"),
    guidance: "Inertial, then a television or infrared camera", jammable: true, manoeuvring: false,
  },
  {
    id: "ls-6", kind: "missile", name: "LS-6 guided bomb (500 kg)", origin: "CHN", threat: "cruise", launch: "air", target: "land",
    summary: "Ordinary bomb with wings and satellite guidance, China's counterpart of the JDAM.",
    sources: [LS6],
    rangeKm: span(40, 65, LS6, "40 km when dropped from 8 km up, 65 km from 11 km"), speedKmh: g(1000, LS6, "gliding"), warheadKg: g(440, LS6, "500 kg bomb"), weightKg: g(560, LS6, "bomb and wing kit"), cepM: g(15, LS6, "not published; as a bomb with satellite guidance and wings"),
    guidance: "Satellite navigation with inertial backup", jammable: true, manoeuvring: false,
  },
  {
    id: "yj-91", kind: "missile", name: "YJ-91", origin: "CHN", threat: "cruise", launch: "air", target: "radar",
    summary: "Fast missile that homes on radars, developed from the Russian Kh-31P.",
    sources: [YJ91],
    rangeKm: span(15, 120, YJ91, "depends on the height it is fired from"), speedKmh: g(3600, YJ91, "Mach 3.5 at altitude"), warheadKg: span(87, 90, YJ91), weightKg: g(600, YJ91, "as the Kh-31P"),
    guidance: "Homes on the radar's own signal", jammable: false, manoeuvring: false,
  },
  // ---------------------------------------------------------------- Taiwan
  {
    id: "hsiung-feng-2e", kind: "missile", name: "Hsiung Feng IIE", origin: "TWN", threat: "cruise", launch: "ground", target: "land",
    summary: "Taiwan's cruise missile against targets on the mainland, fired from trucks.",
    sources: [HF2E],
    rangeKm: span(600, 1200, HF2E, "600 km for the first version, 1,200 km for the longer one"), speedKmh: g(950, HF2E, "about Mach 0.8"), warheadKg: span(200, 454, HF2E, "200 kg to about 1,000 lb by version"), cepM: span(10, 15, HF2E),
    guidance: "Inertial, satellite navigation, terrain matching and an infrared camera", jammable: false, manoeuvring: false,
  },
  {
    id: "hsiung-feng-3", kind: "missile", name: "Hsiung Feng II / III (coast)", origin: "TWN", threat: "cruise", launch: "ground", target: "ship", ownLauncher: true,
    summary: "Taiwan's anti-ship missiles on trucks and in shelters along the coast: the slow HF-2 and the fast HF-3.",
    sources: [HF3, HF2],
    rangeKm: span(160, 400, HF3, "HF-2 160 km and more; HF-3 over 100 km, up to 400 km for the longer version"), speedKmh: g(2500, HF3, "HF-3 Mach 3.5, HF-2 Mach 0.85"), warheadKg: p(180, HF2, "HF-2; the HF-3 carries more"),
    guidance: "Inertial, then its own radar", jammable: true, manoeuvring: true,
  },
  {
    id: "hsiung-feng-2-ship", kind: "missile", name: "Hsiung Feng II / III (ship)", origin: "TWN", threat: "cruise", launch: "ship", target: "ship",
    summary: "The same anti-ship missiles on Taiwan's frigates, corvettes and missile boats.",
    sources: [HF2, HF3],
    rangeKm: span(160, 250, HF2, "HF-2 160 km; the longer version up to 250 km"), speedKmh: g(1041, HF2, "HF-2; the HF-3 is three times as fast"), warheadKg: p(180, HF2),
    guidance: "Inertial, then its own radar and an infrared camera", jammable: true, manoeuvring: false,
  },
  {
    id: "wan-chien", kind: "missile", name: "Wan Chien", origin: "TWN", threat: "cruise", launch: "air", target: "land",
    summary: "Taiwan's stand-off missile for the F-CK-1. It scatters small bombs over runways and air defence sites across the strait.",
    sources: [WAN],
    rangeKm: span(240, 400, WAN, "240 km; 400 km for the improved version"), speedKmh: g(1000, WAN, "subsonic"), warheadKg: p(350, WAN, "many small bombs"), weightKg: g(650, WAN, "reported; not on the page"), cepM: g(10, WAN, "not published"),
    guidance: "Inertial with satellite navigation", jammable: true, manoeuvring: false,
  },
  // ---------------------------------------------------------------- Japan, the Philippines, the United States
  {
    id: "type-12", kind: "missile", name: "Type 12 / Type 25", origin: "JPN", threat: "cruise", launch: "ground", target: "ship", ownLauncher: true,
    summary: "Japan's coastal anti-ship missile. The older version reaches 200 km; the new Type 25, at Kumamoto since March 2026, reaches 1,000 km.",
    sources: [T12],
    rangeKm: p(1000, T12, "Type 25; 200 km for the first Type 12"), speedKmh: g(1000, T12, "subsonic"), warheadKg: g(225, T12, "as the Type 88 before it"),
    guidance: "Inertial and satellite navigation, then its own radar", jammable: true, manoeuvring: false,
  },
  {
    id: "asm-3a", kind: "missile", name: "ASM-3A", origin: "JPN", threat: "cruise", launch: "air", target: "ship",
    summary: "Japan's fast anti-ship missile for the F-2.",
    sources: [ASM3],
    rangeKm: p(400, ASM3, "200 km for the first version"), speedKmh: g(3600, ASM3, "over Mach 3"), warheadKg: g(200, ASM3, "not published"), weightKg: p(940, ASM3),
    guidance: "Inertial and satellite navigation, then its own radar", jammable: true, manoeuvring: true,
  },
  {
    id: "brahmos", kind: "missile", name: "BrahMos (coast)", origin: "IND", threat: "cruise", launch: "ground", target: "ship", ownLauncher: true,
    summary: "Indian-Russian supersonic anti-ship missile on trucks. The Philippine Marines have three batteries.",
    sources: [BRAH, "https://www.navalnews.com/?p=90828"],
    rangeKm: p(290, BRAH, "export version"), speedKmh: g(3500, BRAH, "about Mach 3"), warheadKg: p(200, BRAH, "200 to 300 kg"), cepM: p(1, BRAH, "claimed by the maker"),
    guidance: "Inertial and satellite navigation, then its own radar", jammable: true, manoeuvring: true,
  },
  {
    id: "typhon", kind: "missile", name: "Typhon (Tomahawk on land)", origin: "USA", threat: "cruise", launch: "ground", target: "land", ownLauncher: true,
    summary: "The US Army's truck launcher for Tomahawk cruise missiles. A battery has four launchers with four missiles each. The first has stood in the Philippines since April 2024.",
    sources: [TYPHON, TOMAHAWK],
    rangeKm: p(1600, TYPHON), speedKmh: p(920, TOMAHAWK, "about Mach 0.74"), warheadKg: p(310, TOMAHAWK), cepM: g(10, TOMAHAWK, "as for the ship-launched Tomahawk"),
    guidance: "Inertial, satellite navigation, terrain and scene matching", jammable: false, manoeuvring: false,
  },
  {
    id: "lrasm", kind: "missile", name: "AGM-158C LRASM", origin: "USA", threat: "cruise", launch: "air", target: "ship",
    summary: "Stealthy anti-ship missile that finds its ship by itself, without satellite navigation if that is jammed. The US made it with China's navy in mind.",
    sources: [LRASM],
    rangeKm: span(370, 926, LRASM, "over 200 nautical miles is official; about 500 estimated"), speedKmh: g(1000, LRASM, "just under Mach 0.9"), warheadKg: p(454, LRASM), weightKg: g(1250, LRASM, "as the JASSM-ER"), cepM: p(3, LRASM),
    guidance: "Satellite and inertial navigation, listens for radars, infrared camera at the end", jammable: false, manoeuvring: true,
  },
];

const HQ9 = "HQ-9", HQ22 = "HQ-22", HQ16 = "HQ-16", HQ17 = "HQ-17", TK3 = "Sky_Bow", CHU = "Type_03_Chū-SAM", SPY = "SPYDER";
const LOW = "low flyers are seen late, behind the horizon";
const PORT = "reload only in port";

const AIR_DEFENCE: Equipment[] = [
  {
    id: "hq-9b", kind: "air-defence", name: "HQ-9B", origin: "CHN", layer: "upper", platform: "ground",
    summary: "China's own long-range air defence, in the class of the S-300 and Patriot. Also bought by Pakistan.",
    sources: [W(HQ9)],
    envelopes: [
      { threat: "aircraft", rangeKm: span(120, 260, W(HQ9), "HQ-9 120 km, HQ-9B 260 km"), pk: pk(0.7, HQ9) },
      { threat: "cruise", rangeKm: g(100, W(HQ9), LOW), pk: pk(0.6, HQ9) },
      { threat: "drone", rangeKm: g(100, W(HQ9), LOW), pk: pk(0.6, HQ9) },
      { threat: "ballistic", rangeKm: g(30, W(HQ9), "claimed; never shown in public"), pk: pk(0.4, HQ9) },
    ],
    maxAltitudeKm: g(27, W(HQ9), "27 to 50 km claimed by version"), radarRangeKm: g(300, W(HQ9), "HT-233 radar: about 120 to 300 km in different sources"),
    launchersPerBattery: g(6, W(HQ9), "not published for China; six to eight in a battery"), interceptorsPerLauncher: p(4, W(HQ9), "eight of a slimmer version"), reloadMin: g(60, W(HQ9), "like the S-300"),
    targetsAtOnce: g(6, W(HQ9), "6 claimed for one radar"),
  },
  {
    id: "hq-22", kind: "air-defence", name: "HQ-22", origin: "CHN", layer: "medium", platform: "ground",
    summary: "Newer, cheaper Chinese air defence that replaces the old HQ-2. Serbia bought it as the FK-3.",
    sources: [W(HQ22)],
    envelopes: [
      { threat: "aircraft", rangeKm: span(100, 170, W(HQ22), "170 km; 100 km for the export version"), pk: pk(0.65, HQ22) },
      { threat: "cruise", rangeKm: g(60, W(HQ22), LOW), pk: pk(0.55, HQ22) },
      { threat: "drone", rangeKm: g(60, W(HQ22), LOW), pk: pk(0.55, HQ22) },
    ],
    maxAltitudeKm: g(27, W(HQ22), "not published; as the HQ-9"), radarRangeKm: g(250, W(HQ22), "not published"),
    launchersPerBattery: span(4, 8, W(HQ22), "four to eight launch vehicles in a unit"), interceptorsPerLauncher: p(4, W(HQ22)), reloadMin: g(45, W(HQ22), "not published"),
    targetsAtOnce: p(6, W(HQ22), "reported for its radar vehicle"),
  },
  {
    id: "hq-16", kind: "air-defence", name: "HQ-16", origin: "CHN", layer: "medium", platform: "ground",
    summary: "Medium-range system of the Chinese army, in the class of the Buk. Pakistan has it as the LY-80.",
    sources: [W(HQ16)],
    envelopes: [
      { threat: "aircraft", rangeKm: span(40, 70, W(HQ16), "HQ-16A 40 km, HQ-16B 70 km"), pk: pk(0.65, HQ16) },
      { threat: "cruise", rangeKm: g(25, W(HQ16), LOW), pk: pk(0.6, HQ16) },
      { threat: "drone", rangeKm: g(25, W(HQ16), LOW), pk: pk(0.6, HQ16) },
    ],
    maxAltitudeKm: g(18, W(HQ16), "27 km for the newest version"), radarRangeKm: g(140, W(HQ16), "IBIS-150 search radar"),
    launchersPerBattery: span(4, 6, W(HQ16), "four to six launchers and two radars"), interceptorsPerLauncher: p(6, W(HQ16)), reloadMin: g(30, W(HQ16), "not published"),
    targetsAtOnce: g(4, W(HQ16), "4 for the LY-80 export version"),
  },
  {
    id: "hq-17", kind: "air-defence", name: "HQ-17", origin: "CHN", layer: "point", platform: "ground",
    summary: "Chinese development of the Russian Tor: radar and missiles on one vehicle, against drones and cruise missiles close by.",
    sources: [W(HQ17)],
    envelopes: [
      { threat: "cruise", rangeKm: p(15, W(HQ17)), pk: pk(0.7, HQ17) },
      { threat: "drone", rangeKm: p(15, W(HQ17)), pk: pk(0.7, HQ17) },
      { threat: "aircraft", rangeKm: p(15, W(HQ17)), pk: pk(0.6, HQ17) },
    ],
    maxAltitudeKm: p(10, W(HQ17)), radarRangeKm: p(45, W(HQ17)),
    launchersPerBattery: p(4, W(HQ17)), interceptorsPerLauncher: p(8, W(HQ17)), reloadMin: g(15, W(HQ17), "a reloading truck lifts four missiles at a time; the time is not published"),
    targetsAtOnce: g(8, W(HQ17), "each of the four vehicles fires at two targets at once"),
  },
  {
    id: "hhq-9", kind: "air-defence", name: "HHQ-9 (ship)", origin: "CHN", layer: "medium", platform: "ship",
    summary: "The HQ-9 on China's destroyers: area defence for the fleet.",
    sources: [W(HQ9), W("Type_052D_destroyer")],
    envelopes: [
      { threat: "aircraft", rangeKm: span(120, 200, W(HQ9), "HHQ-9A 120 km, HHQ-9B 200 km and more"), pk: pk(0.7, HQ9) },
      { threat: "cruise", rangeKm: g(60, W(HQ9), LOW), pk: pk(0.65, HQ9) },
      { threat: "drone", rangeKm: g(60, W(HQ9), LOW), pk: pk(0.65, HQ9) },
      { threat: "ballistic", rangeKm: g(30, W(HQ9), "claimed; never shown in public"), pk: pk(0.35, HQ9) },
    ],
    maxAltitudeKm: g(27, W(HQ9), "as on land"), radarRangeKm: g(320, W("Type_052D_destroyer"), "Type 346 radar; not published, the same game value as SPY-1"),
    launchersPerBattery: p(1, W(HQ9), "one ship"), interceptorsPerLauncher: g(32, W("Type_052D_destroyer"), "about half of the cells of a Type 052D"), reloadMin: g(4320, W(HQ9), PORT),
  },
  {
    id: "hhq-16", kind: "air-defence", name: "HHQ-16 (ship)", origin: "CHN", layer: "short", platform: "ship",
    summary: "Medium-range air defence of China's frigates.",
    sources: [W(HQ16), W("Type_054A_frigate")],
    envelopes: [
      { threat: "aircraft", rangeKm: span(40, 70, W(HQ16)), pk: pk(0.65, HQ16) },
      { threat: "cruise", rangeKm: g(25, W(HQ16), LOW), pk: pk(0.65, HQ16) },
      { threat: "drone", rangeKm: g(25, W(HQ16), LOW), pk: pk(0.65, HQ16) },
    ],
    maxAltitudeKm: g(18, W(HQ16), "27 km for the newest version"), radarRangeKm: g(150, W("Type_054A_frigate"), "Type 382 radar; not published"),
    launchersPerBattery: p(1, W(HQ16), "one ship"), interceptorsPerLauncher: g(24, W("Type_054A_frigate"), "most of its 32 cells"), reloadMin: g(4320, W(HQ16), PORT),
  },
  {
    id: "sky-bow-3", kind: "air-defence", name: "Sky Bow III (Tien Kung 3)", origin: "TWN", layer: "medium", platform: "ground",
    summary: "Taiwan's own missile defence against aircraft, cruise missiles and short-range ballistic missiles. Built in large numbers.",
    sources: [W(TK3)],
    envelopes: [
      { threat: "ballistic", rangeKm: g(45, W(TK3), "the reach against ballistic missiles is not published; the height, 24 to 45 km, is disputed"), pk: pk(0.6, TK3) },
      { threat: "hypersonic", rangeKm: g(45, W(TK3), "as against ballistic missiles"), pk: pk(0.35, TK3, `${PK}; manoeuvring warheads are harder`) },
      { threat: "cruise", rangeKm: g(100, W(TK3), LOW), pk: pk(0.7, TK3) },
      { threat: "drone", rangeKm: g(100, W(TK3), LOW), pk: pk(0.7, TK3) },
      { threat: "aircraft", rangeKm: p(200, W(TK3)), pk: pk(0.75, TK3) },
    ],
    maxAltitudeKm: span(24, 45, W(TK3)), radarRangeKm: g(300, W(TK3), "about 400 km reported for the fixed radar; the mobile one sees less"),
    launchersPerBattery: g(6, W(TK3), "like a Patriot battery; not published"), interceptorsPerLauncher: p(4, W(TK3), "towed launchers with four tubes"), reloadMin: g(60, W(TK3), "not published"),
    targetsAtOnce: g(6, W(TK3), "not published"),
  },
  {
    id: "type-03", kind: "air-defence", name: "Type 03 Chu-SAM", origin: "JPN", layer: "medium", platform: "ground",
    summary: "Japan's medium-range air defence. Batteries stand on Okinawa, Miyako and Ishigaki, close to Taiwan.",
    sources: [W(CHU)],
    envelopes: [
      { threat: "aircraft", rangeKm: p(50, W(CHU), "50 km and more"), pk: pk(0.75, CHU) },
      { threat: "cruise", rangeKm: g(40, W(CHU), LOW), pk: pk(0.75, CHU) },
      { threat: "drone", rangeKm: g(40, W(CHU), LOW), pk: pk(0.75, CHU) },
    ],
    maxAltitudeKm: g(10, W(CHU), "not published"), radarRangeKm: g(100, W(CHU), "not published"),
    launchersPerBattery: g(4, W(CHU), "like other systems of this size"), interceptorsPerLauncher: p(6, W(CHU)), reloadMin: g(30, W(CHU), "not published"),
    targetsAtOnce: p(12, W(CHU)),
  },
  {
    id: "spyder", kind: "air-defence", name: "SPYDER-MR", origin: "ISR", layer: "short", platform: "ground",
    summary: "Israeli system that fires Python-5 and Derby missiles from trucks. The Philippines has three batteries.",
    sources: [W(SPY)],
    envelopes: [
      { threat: "aircraft", rangeKm: p(35, W(SPY), "SPYDER-MR; the longer version reaches 80 km"), pk: pk(0.75, SPY) },
      { threat: "cruise", rangeKm: g(30, W(SPY), LOW), pk: pk(0.75, SPY) },
      { threat: "drone", rangeKm: g(30, W(SPY), LOW), pk: pk(0.75, SPY) },
    ],
    maxAltitudeKm: p(16, W(SPY)), radarRangeKm: g(100, W(SPY), "EL/M-2084 radar: more against high targets"),
    launchersPerBattery: g(3, W(SPY), "three to six launchers"), interceptorsPerLauncher: p(8, W(SPY)), reloadMin: g(30, W(SPY), "not published"),
  },
];

const T055 = W("Type_055_destroyer"), T052 = W("Type_052D_destroyer"), T054 = W("Type_054A_frigate"), T075 = W("Type_075_landing_helicopter_dock"), T071 = W("Type_071_amphibious_transport_dock"), T022 = W("Type_022_missile_boat");
const CV18 = W("Chinese_aircraft_carrier_Fujian"), CV17 = W("Chinese_aircraft_carrier_Shandong"), Z20 = W("Harbin_Z-20"), Z9 = W("Harbin_Z-9"), H60 = W("Sikorsky_SH-60_Seahawk");
const KIDD = W("Kidd-class_destroyer"), PERRY = W("Cheng_Kung-class_frigate"), LAFAY = W("Kang_Ding-class_frigate"), TUO = W("Tuo_Chiang-class_corvette"), KH6 = W("Kuang_Hua_VI-class_missile_boat"), KONGO = W("Kongō-class_destroyer"), MAYA = W("Maya-class_destroyer"), HOB = W("Hobart-class_destroyer");
const HELO = "a helicopter with light missiles against boats; the game counts four, as for the others";
const REACH = (src: string) => g(150, src, "the game counts 150 km out, as for the US Seahawk");

const SHIPS: Equipment[] = [
  {
    id: "fujian", kind: "ship", name: "Type 003 Fujian", origin: "CHN", role: "carrier",
    summary: "China's newest and largest carrier, the first one with electromagnetic catapults. In service since November 2025.",
    sources: [CV18],
    maxSpeedKn: g(30, CV18, "not published"), missileCells: g(16, CV18, "short-range missiles for its own defence"), aircraft: g(50, CV18, "50 and more"), airDefence: [],
    helicopters: { name: "Z-20F", count: g(8, CV18, "not published"), missiles: g(4, Z20, HELO), weapon: "KD-10", reachKm: REACH(Z20), source: Z20 },
  },
  {
    id: "shandong", kind: "ship", name: "Type 002 Shandong / Type 001 Liaoning", origin: "CHN", role: "carrier",
    summary: "China's two older carriers. Fighters take off over a ramp at the bow.",
    sources: [CV17, W("Chinese_aircraft_carrier_Liaoning")],
    maxSpeedKn: p(31, CV17), missileCells: g(16, CV17, "short-range missiles for its own defence"), aircraft: g(40, CV17, "40 and more, 36 on the older Liaoning"), airDefence: [],
    helicopters: { name: "Z-9 and Z-20F", count: g(6, CV17, "not published"), missiles: g(4, Z20, HELO), weapon: "KD-10", reachKm: REACH(Z20), source: Z20 },
  },
  {
    id: "type-055", kind: "ship", name: "Type 055 destroyer", origin: "CHN", role: "cruiser",
    summary: "China's largest warship apart from carriers and landing ships: 112 missile cells. Leads carrier groups.",
    sources: [T055],
    maxSpeedKn: p(30, T055), missileCells: p(112, T055), airDefence: ["hhq-9"],
    antiShip: { weapon: "yj-18", perShip: g(16, T055, "a mix of missiles fills its cells; 16 against ships in one attack") },
    helicopters: { name: "Z-20F", count: p(2, T055), missiles: g(4, Z20, HELO), weapon: "KD-10", reachKm: REACH(Z20), source: T055 },
  },
  {
    id: "type-052d", kind: "ship", name: "Type 052D destroyer", origin: "CHN", role: "destroyer",
    summary: "China's standard air defence destroyer, with a radar that looks in all directions. 35 are in service.",
    sources: [T052],
    maxSpeedKn: p(30, T052), missileCells: p(64, T052), airDefence: ["hhq-9"],
    antiShip: { weapon: "yj-18", perShip: g(8, T052, "a mix of missiles fills its cells; 8 against ships in one attack") },
    helicopters: { name: "Z-9 or Z-20F", count: p(1, T052), missiles: g(4, Z9, HELO), weapon: "KD-10", reachKm: REACH(Z9), source: T052 },
  },
  {
    id: "type-054a", kind: "ship", name: "Type 054A frigate", origin: "CHN", role: "frigate",
    summary: "The frigate China has the most of: 46 in service. Escorts other ships.",
    sources: [T054],
    maxSpeedKn: p(27, T054), missileCells: p(32, T054), airDefence: ["hhq-16"],
    antiShip: { weapon: "yj-83", perShip: p(8, T054) },
    helicopters: { name: "Z-9C", count: p(1, T054), missiles: g(4, Z9, HELO), weapon: "KD-10", reachKm: REACH(Z9), source: T054 },
  },
  {
    id: "type-075", kind: "ship", name: "Type 075 landing helicopter dock", origin: "CHN", role: "amphibious",
    summary: "China's largest landing ship: 28 helicopters, landing craft and some 800 marines.",
    sources: [T075],
    maxSpeedKn: g(23, T075, "not published"), missileCells: g(48, T075, "two launchers for the short-range HHQ-10"), airDefence: [],
    helicopters: { name: "Z-9 and Z-10", count: g(6, T075, "28 on board, most of them for landing troops"), missiles: g(4, Z9, HELO), weapon: "KD-10", reachKm: REACH(Z9), source: T075 },
  },
  {
    id: "type-071", kind: "ship", name: "Type 071 landing ship", origin: "CHN", role: "amphibious",
    summary: "Carries about 800 marines, their vehicles, and hovercraft that take them ashore.",
    sources: [T071],
    maxSpeedKn: p(25, T071), missileCells: g(8, T071, "short-range missiles for its own defence"), airDefence: [],
  },
  {
    id: "type-022", kind: "ship", name: "Type 022 missile boat", origin: "CHN", role: "fast-attack",
    summary: "Fast Chinese missile boat with two hulls and eight anti-ship missiles. Made to swarm at ships near the coast.",
    sources: [T022],
    maxSpeedKn: p(40, T022), missileCells: p(8, T022), airDefence: [],
    antiShip: { weapon: "yj-83", perShip: p(8, T022) },
    boat: {
      short: "8 anti-ship missiles each",
      fireKm: g(120, T022, "its missiles reach 180 km; others must tell it where the ship is"),
      seesKm: g(35, T022, "horizon for a radar about 10 m above the water and a ship 20 m high"),
      reachKm: g(400, T022, "range about 300 nautical miles at full speed in some sources; more when slower"),
      crew: p(12, T022), lengthM: p(42.6, T022), weightT: p(224, T022), engines: "Two diesels that drive four water jets",
      kit: [
        { name: "YJ-83 missiles", does: "Eight of them. They skim the waves for up to 180 km.", source: YJ83 },
        { name: "30 mm gun", does: "Six barrels, against aircraft, drones and missiles close by.", source: T022 },
      ],
      tactics: [
        { name: "Low and hard to see", does: "Its shape sends radar waves away, so it is picked up late.", source: T022 },
        { name: "Told by others", does: "Aircraft and shore radars tell the boats where the ships are; they fire together and turn away.", source: T022 },
      ],
    },
  },
  {
    id: "kee-lung", kind: "ship", name: "Kee Lung-class destroyer", origin: "USA", role: "destroyer",
    summary: "Taiwan's four largest warships, once the US Kidd class. They give the fleet its area air defence.",
    sources: [KIDD],
    maxSpeedKn: p(33, KIDD), missileCells: p(68, KIDD, "two launchers with 68 missiles"), airDefence: ["sm-2"],
    antiShip: { weapon: "hsiung-feng-2-ship", perShip: g(8, KIDD, "it carries 8 Harpoons; the game counts them as Taiwan's own missile of about the same kind") },
    helicopters: { name: "S-70C", count: p(1, KIDD), missiles: g(4, H60, HELO), weapon: "Hellfire", reachKm: REACH(H60), source: KIDD },
  },
  {
    id: "cheng-kung", kind: "ship", name: "Cheng Kung-class frigate", origin: "TWN", role: "frigate",
    summary: "Taiwan's ten Perry-class frigates, built in Kaohsiung in the 1990s.",
    sources: [PERRY],
    maxSpeedKn: p(29, PERRY), missileCells: p(40, PERRY, "one launcher with 40 older Standard missiles"), airDefence: [],
    antiShip: { weapon: "hsiung-feng-2-ship", perShip: p(8, PERRY, "4 HF-2 and 4 HF-3") },
    helicopters: { name: "S-70C", count: p(2, PERRY), missiles: g(4, H60, HELO), weapon: "Hellfire", reachKm: REACH(H60), source: PERRY },
  },
  {
    id: "kang-ding", kind: "ship", name: "Kang Ding-class frigate", origin: "FRA", role: "frigate",
    summary: "Taiwan's six French La Fayette frigates, hard to see on radar but weak against aircraft.",
    sources: [LAFAY],
    maxSpeedKn: p(25, LAFAY), missileCells: g(8, LAFAY, "8 anti-ship missiles; short-range Sea Chaparral, being replaced"), airDefence: [],
    antiShip: { weapon: "hsiung-feng-2-ship", perShip: p(8, LAFAY) },
    helicopters: { name: "S-70C", count: p(1, LAFAY), missiles: g(4, H60, HELO), weapon: "Hellfire", reachKm: REACH(H60), source: LAFAY },
  },
  {
    id: "tuo-chiang", kind: "ship", name: "Tuo Chiang-class corvette", origin: "TWN", role: "corvette",
    summary: "Small, fast Taiwanese warship with two hulls and sixteen anti-ship missiles, also called a carrier killer.",
    sources: [TUO],
    maxSpeedKn: p(40, TUO, "45 knots at full load in one source"), missileCells: p(16, TUO), airDefence: [],
    antiShip: { weapon: "hsiung-feng-2-ship", perShip: p(16, TUO, "8 HF-2 and 8 HF-3") },
  },
  {
    id: "kuang-hua-6", kind: "ship", name: "Kuang Hua VI missile boat", origin: "TWN", role: "fast-attack",
    summary: "Taiwan's small missile boats. They wait in fishing ports and between rocks, fire four missiles each and go home.",
    sources: [KH6],
    maxSpeedKn: p(33, KH6), missileCells: p(4, KH6), airDefence: [],
    antiShip: { weapon: "hsiung-feng-2-ship", perShip: p(4, KH6) },
    boat: {
      short: "4 anti-ship missiles each",
      fireKm: g(100, KH6, "its missiles reach 160 km; others must tell it where the ship is"),
      seesKm: g(35, KH6, "horizon for a radar about 10 m above the water and a ship 20 m high"),
      reachKm: g(400, KH6, "range 1,000 nautical miles at 12 knots; much less at full speed"),
      crew: p(19, KH6), lengthM: p(34.2, KH6), weightT: p(171, KH6), engines: "Three diesels",
      kit: [
        { name: "Hsiung Feng II missiles", does: "Four of them. They skim the waves for 160 km.", source: HF2 },
        { name: "20 mm gun", does: "One gun, against small boats and drones.", source: KH6 },
      ],
      tactics: [
        { name: "Hidden", does: "Between attacks the boats lie in small ports along the coast.", source: KH6 },
        { name: "Hit and run", does: "Several boats fire from different sides at the same time and leave before the answer comes.", source: KH6 },
      ],
    },
  },
  {
    id: "maya", kind: "ship", name: "Japanese Aegis destroyer", origin: "JPN", role: "destroyer",
    summary: "Japan's eight large destroyers of the Kongo, Atago and Maya classes. They shoot down ballistic missiles in space.",
    sources: [MAYA, KONGO, W("Atago-class_destroyer")],
    maxSpeedKn: p(30, KONGO), missileCells: span(90, 96, MAYA, "Kongo 90, Atago and Maya 96"), airDefence: ["sm-2", "sm-3"],
    helicopters: { name: "SH-60K", count: span(0, 1, MAYA, "none on the Kongo class"), missiles: g(4, H60, HELO), weapon: "Hellfire", reachKm: REACH(H60), source: MAYA },
    note: "JS Chokai, refitted in the US in 2026, is the first Japanese ship that can fire Tomahawks.",
  },
  {
    id: "hobart", kind: "ship", name: "Hobart-class destroyer", origin: "AUS", role: "destroyer",
    summary: "Australia's three Aegis destroyers. HMAS Brisbane fired Australia's first Tomahawk in December 2024.",
    sources: [HOB],
    maxSpeedKn: p(28, HOB, "over 28 knots"), missileCells: p(48, HOB), airDefence: ["sm-2", "sm-6"],
    helicopters: { name: "MH-60R Seahawk", count: p(1, HOB), missiles: g(4, H60, HELO), weapon: "Hellfire", reachKm: REACH(H60), source: HOB },
  },
];

const YG = W("Yaogan"), GEO = "https://www.csis.org/analysis/no-place-hide-look-chinas-geosynchronous-surveillance-capabilities", EW = "https://ordersandobservations.substack.com/p/chinas-nuclear-early-warning-architecture";
const FS8 = "https://www.taiwannews.com.tw/en/news/6364589", IGS = W("Information_Gathering_Satellite"), PAVE = W("PAVE_PAWS"), DMSP = "about 100 satellites of this kind; each looks at a place only for minutes";

const SPACE: Equipment[] = [
  {
    id: "yaogan-optical", kind: "satellite", name: "Yaogan (optical)", origin: "CHN", sensor: "optical",
    summary: "China's photo satellites, dozens of them, so that one passes over the western Pacific every hour or two.",
    sources: [YG, GEO],
    resolutionM: g(0.5, YG, "not published; the best are thought to see less than half a metre"), revisitH: g(3, GEO, DMSP), blockedByCloud: true,
  },
  {
    id: "yaogan-radar", kind: "satellite", name: "Yaogan (radar)", origin: "CHN", sensor: "radar",
    summary: "Chinese radar satellites. They see ships and bases through cloud and at night.",
    sources: [YG, GEO],
    resolutionM: g(1, YG, "not published; the same as the game's other radar satellites"), revisitH: g(4, GEO, DMSP), blockedByCloud: false,
  },
  {
    id: "huoyan", kind: "warning-satellite", name: "Huoyan missile-warning satellites", origin: "CHN",
    summary: "Chinese satellites (TJS-2, 5, 6 and others) high above the equator that see the heat of missile launches.",
    sources: [EW],
    launchFixKm: g(5, EW, "not published; the same game value as SBIRS"),
  },
  {
    id: "formosat-8", kind: "satellite", name: "Formosat-8A", origin: "TWN", sensor: "optical",
    summary: "The first satellite of Taiwan's own photo constellation, launched in November 2025.",
    sources: [FS8],
    resolutionM: span(0.7, 1, FS8, "1 m, 0.7 m after processing"), revisitH: g(24, FS8, "one satellite: about once a day"), blockedByCloud: true,
  },
  {
    id: "igs-optical", kind: "satellite", name: "IGS (optical)", origin: "JPN", sensor: "optical",
    summary: "Japan's photo reconnaissance satellites.",
    sources: [IGS],
    resolutionM: g(0.3, IGS, "believed; not published"), revisitH: g(12, IGS, "two or three satellites: about twice a day"), blockedByCloud: true,
  },
  {
    id: "igs-radar", kind: "satellite", name: "IGS (radar)", origin: "JPN", sensor: "radar",
    summary: "Japan's radar reconnaissance satellites. They see through cloud and at night.",
    sources: [IGS],
    resolutionM: g(0.5, IGS, "believed; not published"), revisitH: g(8, IGS, "about five satellites"), blockedByCloud: false,
  },
  {
    id: "leshan-radar", kind: "radar", name: "Leshan radar (PAVE PAWS)", origin: "USA", role: "early-warning",
    summary: "Taiwan's large missile-warning radar on a mountain in the north. It sees launches deep inside China.",
    sources: [PAVE],
    rangeKm: g(5000, PAVE, "5,600 km is given for the American radars of this type"),
  },
  {
    id: "china-lpar", kind: "radar", name: "Chinese early-warning radar", origin: "CHN", role: "early-warning",
    summary: "One of China's very large missile-warning radars. Seven are known.",
    sources: [EW],
    rangeKm: g(3000, EW, "'very long' in open analyses, without a figure; the game counts the lower end of similar radars"),
  },
];

export const TAIWAN: Equipment[] = [...PLA_AIR, ...PARTNERS_AIR, ...MISSILES, ...AIR_DEFENCE, ...SHIPS, ...SPACE];
