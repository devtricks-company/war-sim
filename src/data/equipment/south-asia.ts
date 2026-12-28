import { n as num, r as span } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/**
 * Equipment added for the war between India and Pakistan (roadmap step 12). Read 25 Dec 2026, from
 * public pages only. Other regions may use these types too: the catalogue is one list. The Chinese types
 * that Pakistan flies and fires (J-10C, HQ-9B, HQ-16, YJ-83 and others) are in taiwan.ts.
 *
 * Left out on purpose: every missile and aircraft weapon that is reported to carry nuclear warheads
 * (Agni, Prithvi, Nirbhay, Shaheen, Ghaznavi, Babur, Nasr, Ra'ad). The game has no nuclear weapons.
 *
 * Chances to intercept (pk) are game baselines, set the same way for every side: see air-defence.ts.
 */
const D = "2026-12-25";
type Opts = Parameters<typeof num>[2];
const n = (value: number, source: string, o: Opts = {}) => num(value, source, { date: D, ...o });
const r = (lo: number, hi: number, source: string, o: Omit<NonNullable<Opts>, "range"> = {}) => span(lo, hi, source, { date: D, ...o });
const PK = "Game baseline, not a published figure; set the same way as for the other systems";
const pk = (value: number, url: string, note = PK) => n(value, url, { estimate: true, note });

const SU30 = W("Sukhoi_Su-30MKI");
const M2000 = W("Dassault_Mirage_2000");
const JAGUAR = W("SEPECAT_Jaguar");
const TEJAS = W("HAL_Tejas");
const MIG29 = W("Mikoyan_MiG-29");
const MIG29K = W("Mikoyan_MiG-29K");
const IL78 = W("Ilyushin_Il-78");
const A50 = W("Beriev_A-50");
const YJ62 = W("YJ-62");
const ZARB = "https://quwa.org/daily-news/pakistan-navy-inducts-new-anti-ship-missile-zarb/";
const PHALCON = "https://www.globalsecurity.org/military/world/india/phalcon.htm";
const NETRA = W("DRDO_AEW%26CS");
const JF17 = W("CAC/PAC_JF-17_Thunder");
const MIRAGE3 = W("Dassault_Mirage_III");
const MIRAGE5 = W("Dassault_Mirage_5");
const F7 = W("Chengdu_J-7");
const ERIEYE = W("Saab_2000_AEW%26C");
const SAAB = W("Saab_2000");
const C130 = W("Lockheed_C-130_Hercules");
const HERON = W("IAI_Heron");
const HAROP = W("IAI_Harop");
const SKYSTRIKER = "https://www.army-technology.com/projects/skystriker-tactical-loitering-munition-israel/";
const AKINCI = W("Baykar_Bayraktar_Ak%C4%B1nc%C4%B1");
const TB2 = W("Baykar_Bayraktar_TB2");
const YIHA = W("YIHA-III");
const BRAHMOS = W("BrahMos");
const PINAKA = W("Pinaka_multi-barrel_rocket_launcher");
const SMERCH = W("BM-30_Smerch");
const SPICE = W("Spice_(bomb)");
const HAMMER = W("AASM_Hammer");
const KH31 = W("Kh-31");
const ARFC = W("Army_Rocket_Force_Command");
const FATAH = W("Fatah_(multiple_rocket_launcher)");
const FATAH_PRINT = "https://theprint.in/defence/new-rocket-force-4-fatah-missiles-tracing-reset-in-pakistans-post-op-sindoor-military-strategy/3112429/";
const FATAH_TOI = "https://timesofislamabad.com/13-12-2026/army-rocket-force-expands-fatah-missile-family/";
const A100 = W("A-100_(multiple_rocket_launcher)");
const CM400 = W("CM-400AKG");
const MAR1 = W("MAR-1");
const H4 = W("H-4_SOW");
const REK = "https://quwa.org/daily-news/pakistan-integrates-jf-17-stand-off-range-weapon-gids-rek/";
const YJ12 = W("YJ-12");
const BARAK8 = W("Barak_8");
const AKASH = W("Akash_(missile)");
const BUK = W("Buk_missile_system");
const HQ9 = W("HQ-9");
const HQ9_QUWA = "https://quwa.org/pakistan/pakistan-air-defence/hq-9-long-range-air-defence-system/";
const HQ7 = W("HQ-7");
const VIKRANT = W("INS_Vikrant_(2013)");
const VIKRAMADITYA = W("INS_Vikramaditya");
const KOLKATA = W("Kolkata-class_destroyer");
const TALWAR = W("Talwar-class_frigate");
const VEER = W("Veer-class_corvette");
const TUGHRIL = W("Tughril-class_frigate");
const ZULFIQUAR = W("Zulfiquar-class_frigate");
const BABUR = W("Babur-class_corvette");
const AZMAT = W("Azmat-class_fast_attack_craft");
const CARTOSAT = W("Cartosat-3");
const RISAT = W("RISAT-2BR1");
const EMISAT = W("EMISAT");
const PRSS = W("PRSS-1");
const SUPARCO = W("Space_and_Upper_Atmosphere_Research_Commission");

export const SOUTH_ASIA: Equipment[] = [
  // ---------------------------------------------------------------- aircraft: India
  {
    id: "su-30mki", kind: "aircraft", name: "Su-30MKI Flanker-H", origin: "RUS", role: "strike", carrier: false, signature: "large",
    summary: "Large two-seat fighter, the backbone of the Indian Air Force: about 260 are in service. Some carry the BrahMos, the heaviest missile any fighter fires.",
    sources: [SU30],
    maxSpeedKmh: n(2120, SU30, { note: "Mach 2.0 at altitude" }),
    cruiseSpeedKmh: n(900, SU30, { estimate: true }),
    combatRadiusKm: n(1500, SU30, { estimate: true, note: "half of the 3,000 km range at altitude" }),
    airRefuel: true,
  },
  {
    id: "mirage-2000", kind: "aircraft", name: "Mirage 2000H/I", origin: "FRA", role: "strike", carrier: false, signature: "conventional",
    summary: "French multirole fighter. India's three squadrons at Gwalior are its precision bombers, used over Balakot in 2019.",
    sources: [M2000],
    maxSpeedKmh: n(2336, M2000, { note: "Mach 2.2 at altitude" }),
    cruiseSpeedKmh: n(900, M2000, { estimate: true }),
    combatRadiusKm: n(775, M2000, { estimate: true, note: "half of the 1,550 km range" }),
    airRefuel: true,
  },
  {
    id: "jaguar", kind: "aircraft", name: "Jaguar IS/IM", origin: "GBR", role: "strike", carrier: false, signature: "conventional",
    summary: "British-French attack aircraft made for flying low to its target. India is the last country that flies it.",
    groundAttackOnly: true,
    sources: [JAGUAR],
    maxSpeedKmh: n(1350, JAGUAR, { note: "Mach 1.1 at sea level" }),
    cruiseSpeedKmh: n(850, JAGUAR, { estimate: true }),
    combatRadiusKm: n(815, JAGUAR, { note: "low and high, on internal fuel" }),
    airRefuel: true,
  },
  {
    id: "tejas", kind: "aircraft", name: "Tejas Mk1", origin: "IND", role: "fighter", carrier: false, signature: "reduced",
    summary: "Small fighter built in India. Two squadrons fly the first version; the better Mk1A was cleared for service in December 2026.",
    sources: [TEJAS],
    maxSpeedKmh: n(2220, TEJAS, { note: "Mach 1.8 at altitude" }),
    cruiseSpeedKmh: n(900, TEJAS, { estimate: true }),
    combatRadiusKm: n(739, TEJAS, { note: "459 miles" }),
    airRefuel: true,
  },
  {
    id: "mig-29upg", kind: "aircraft", name: "MiG-29UPG Fulcrum", origin: "RUS", role: "fighter", carrier: false, signature: "conventional",
    summary: "India's rebuilt MiG-29, with a new radar, more fuel and a probe for refuelling in the air.",
    sources: [MIG29],
    maxSpeedKmh: n(2400, MIG29, { note: "Mach 2.3" }),
    cruiseSpeedKmh: n(900, MIG29, { estimate: true }),
    combatRadiusKm: r(700, 900, MIG29),
    airRefuel: true,
  },
  {
    id: "mig-29k", kind: "aircraft", name: "MiG-29K", origin: "RUS", role: "strike", carrier: true, signature: "conventional",
    summary: "The fighter of India's two aircraft carriers. It takes off over a ramp, without a catapult.",
    sources: [MIG29K],
    maxSpeedKmh: n(2200, MIG29K, { note: "at altitude" }),
    cruiseSpeedKmh: n(900, MIG29K, { estimate: true }),
    combatRadiusKm: n(850, MIG29K, { note: "on internal fuel" }),
    airRefuel: true,
  },
  {
    id: "il-78", kind: "aircraft", name: "Il-78 tanker", origin: "RUS", role: "tanker", carrier: false, signature: "large",
    summary: "Four-engine tanker on the body of the Il-76 cargo plane. Both India and Pakistan have a few.",
    sources: [IL78],
    maxSpeedKmh: n(850, IL78),
    cruiseSpeedKmh: n(750, IL78, { estimate: true }),
    combatRadiusKm: n(2000, IL78, { note: "with fuel to give" }),
    airRefuel: false,
    fuelOffloadKg: r(24000, 56000, IL78, { note: "2,000 km from its base: 24 tonnes for the Il-78, 56 for the Il-78M" }),
  },
  {
    id: "a-50ei", kind: "aircraft", name: "A-50EI Phalcon", origin: "RUS", role: "awacs", carrier: false, signature: "large",
    summary: "India's large flying radar: a Russian aircraft with an Israeli radar that looks all around.",
    sources: [A50, PHALCON],
    maxSpeedKmh: n(850, A50, { estimate: true, note: "like the Il-76 it is built on" }),
    cruiseSpeedKmh: n(750, A50, { estimate: true }),
    combatRadiusKm: n(1500, A50, { estimate: true, note: "with hours of waiting over the point" }),
    airRefuel: true,
    sensorRangeKm: r(400, 450, PHALCON),
  },
  {
    id: "netra", kind: "aircraft", name: "Netra AEW&C", origin: "IND", role: "awacs", carrier: false, signature: "large",
    summary: "Small flying radar built in India on a Brazilian regional jet. It directed the strike on Balakot in 2019.",
    sources: [NETRA],
    maxSpeedKmh: n(830, W("Embraer_R-99"), { estimate: true }),
    cruiseSpeedKmh: n(780, W("Embraer_R-99"), { estimate: true }),
    combatRadiusKm: n(1100, NETRA, { estimate: true, note: "about 5 hours in the air, 9 with refuelling" }),
    airRefuel: true,
    sensorRangeKm: r(250, 375, NETRA, { note: "sees 240 degrees around it, not all the way" }),
  },
  // ---------------------------------------------------------------- aircraft: Pakistan
  {
    id: "jf-17", kind: "aircraft", name: "JF-17 Thunder", origin: "PAK", role: "strike", carrier: false, signature: "conventional",
    summary: "Light fighter made by Pakistan and China together, and the most common one in the Pakistan Air Force. It fires the fast CM-400AKG missile.",
    sources: [JF17],
    maxSpeedKmh: n(1910, JF17, { note: "Mach 1.6 to 1.8" }),
    cruiseSpeedKmh: n(900, JF17, { estimate: true }),
    combatRadiusKm: n(900, JF17, { note: "on internal fuel; 1,741 km with three tanks" }),
    airRefuel: true,
  },
  {
    id: "mirage-iii", kind: "aircraft", name: "Mirage III and 5 ROSE", origin: "FRA", role: "strike", carrier: false, signature: "conventional",
    summary: "1960s French fighter-bombers that Pakistan bought second-hand and rebuilt. They carry its heavy stand-off weapons.",
    groundAttackOnly: true,
    sources: [MIRAGE3, MIRAGE5],
    maxSpeedKmh: n(2350, MIRAGE3, { note: "at altitude" }),
    cruiseSpeedKmh: n(956, MIRAGE5),
    combatRadiusKm: r(1200, 1250, MIRAGE5, { note: "with outside tanks" }),
    airRefuel: true,
  },
  {
    id: "f-7pg", kind: "aircraft", name: "F-7PG", origin: "CHN", role: "fighter", carrier: false, signature: "conventional",
    summary: "Chinese development of the MiG-21. Pakistan uses its last ones to guard its own airspace.",
    sources: [F7],
    maxSpeedKmh: n(2200, F7, { note: "Mach 2.0" }),
    cruiseSpeedKmh: n(900, F7, { estimate: true }),
    combatRadiusKm: n(850, F7),
    airRefuel: false,
  },
  {
    id: "erieye", kind: "aircraft", name: "Saab 2000 Erieye", origin: "SWE", role: "awacs", carrier: false, signature: "large",
    summary: "Pakistan's flying radar, on a Swedish propeller airliner. It guides fighters over a data link.",
    sources: [ERIEYE],
    maxSpeedKmh: n(685, SAAB),
    cruiseSpeedKmh: n(665, SAAB),
    combatRadiusKm: n(1000, SAAB, { estimate: true, note: "from the 2,869 km range, with hours of waiting over the point" }),
    airRefuel: false,
    sensorRangeKm: n(450, ERIEYE),
  },
  {
    id: "c-130", kind: "aircraft", name: "C-130 Hercules", origin: "USA", role: "transport", carrier: false, signature: "large",
    summary: "The most common military cargo plane. It lands on short and rough runways.",
    sources: [C130],
    maxSpeedKmh: n(593, C130, { note: "320 knots" }),
    cruiseSpeedKmh: n(541, C130, { note: "292 knots" }),
    combatRadiusKm: n(1900, C130, { note: "half of the 3,800 km range" }),
    airRefuel: false,
    payloadKg: n(19050, C130, { note: "42,000 lb" }),
  },
  // ---------------------------------------------------------------- drones
  {
    id: "heron", kind: "drone", name: "Heron", origin: "ISR", role: "isr", signature: "conventional",
    summary: "Israeli drone that watches for a day and more. India's armed forces fly dozens of them; the Mark 2 has a satellite link.",
    sources: [HERON],
    maxSpeedKmh: n(207, HERON),
    cruiseSpeedKmh: n(130, HERON, { estimate: true }),
    rangeKm: n(3000, HERON, { estimate: true, note: "with a satellite link; 52 hours in the air at most" }),
    enduranceH: n(52, HERON, { note: "at most; 20 to 45 with a normal load" }),
    sensorRangeKm: n(60, HERON, { estimate: true, note: "with its radar, looking sideways across the border; not published" }),
  },
  {
    id: "harop", kind: "drone", name: "Harop", origin: "ISR", role: "one-way-attack", signature: "reduced",
    summary: "Israeli drone that circles until its operator picks a target, then dives into it. India sent them at Pakistani air defence radars in May 2025.",
    sources: [HAROP],
    maxSpeedKmh: n(417, HAROP, { note: "225 knots" }),
    cruiseSpeedKmh: n(185, HAROP, { estimate: true }),
    rangeKm: n(200, HAROP, { note: "how far its operator can steer it" }),
    enduranceH: n(6, HAROP),
    warheadKg: n(16, HAROP),
  },
  {
    id: "skystriker", kind: "drone", name: "SkyStriker", origin: "ISR", role: "one-way-attack", signature: "reduced",
    summary: "Small, quiet electric attack drone, made in Bengaluru with an Israeli firm. India used it in May 2025.",
    sources: [SKYSTRIKER],
    maxSpeedKmh: n(555, SKYSTRIKER, { note: "300 knots, in its dive" }),
    cruiseSpeedKmh: n(130, SKYSTRIKER, { estimate: true }),
    rangeKm: n(100, SKYSTRIKER),
    enduranceH: r(1, 2, SKYSTRIKER, { note: "2 hours with a 5 kg warhead, 1 hour with 10 kg" }),
    warheadKg: r(5, 10, SKYSTRIKER),
  },
  {
    id: "akinci", kind: "drone", name: "Bayraktar Akinci", origin: "TUR", role: "isr-strike", signature: "conventional",
    summary: "Large Turkish drone with two engines, a radar and a long reach.",
    sources: [AKINCI],
    maxSpeedKmh: n(361, AKINCI),
    cruiseSpeedKmh: n(278, AKINCI),
    rangeKm: n(3000, AKINCI, { estimate: true, note: "7,500 km published at most; the game counts it like other drones of its size" }),
    enduranceH: n(24, AKINCI),
    sensorRangeKm: n(60, AKINCI, { estimate: true, note: "with its radar, looking sideways across the border; not published" }),
    movingTargetRadar: { how: "A radar that draws pictures of the ground and picks out vehicles that move (SAR/GMTI), beside the MURAD radar in the nose.", source: AKINCI },
  },
  {
    id: "tb2", kind: "drone", name: "Bayraktar TB2", origin: "TUR", role: "isr-strike", signature: "reduced",
    summary: "Turkish drone known from many wars. It stays within reach of its ground station.",
    sources: [TB2],
    maxSpeedKmh: n(220, TB2),
    cruiseSpeedKmh: n(130, TB2),
    rangeKm: n(600, TB2, { estimate: true, note: "about 300 km out and back, the reach of its radio link" }),
    enduranceH: n(27, TB2),
    sensorRangeKm: n(20, TB2, { estimate: true }),
  },
  {
    id: "yiha-iii", kind: "drone", name: "YIHA-III", origin: "TUR", role: "one-way-attack", signature: "reduced",
    summary: "One-way attack drone from Turkey, also made in Pakistan. Pakistan sent hundreds of drones at India in May 2025, this type among them.",
    sources: [YIHA],
    maxSpeedKmh: n(200, YIHA, { estimate: true }),
    cruiseSpeedKmh: n(150, YIHA, { estimate: true, note: "more than 9 hours for up to 1,000 km" }),
    rangeKm: n(1000, YIHA, { note: "at most" }),
    enduranceH: n(9, YIHA),
    warheadKg: n(35, YIHA),
  },
  // ---------------------------------------------------------------- missiles and rockets: India
  {
    id: "brahmos-land", kind: "missile", name: "BrahMos (from trucks)", origin: "IND", threat: "cruise", launch: "ground", target: "land",
    summary: "Indian-Russian cruise missile that flies at almost three times the speed of sound, too fast for most air defence. Trucks, ships and fighters fire it.",
    sources: [BRAHMOS],
    rangeKm: n(450, BRAHMOS, { note: "in service; a version for 800 to 900 km is being tested" }),
    speedKmh: r(3430, 3700, BRAHMOS, { note: "Mach 2.8 to 3" }),
    warheadKg: r(200, 300, BRAHMOS),
    cepM: r(1, 5, BRAHMOS, { estimate: true, note: "1 m claimed" }),
    guidance: "Inertial and satellite navigation, then its own radar",
    jammable: false, manoeuvring: false,
  },
  {
    id: "brahmos-ship", kind: "missile", name: "BrahMos (ship to land)", origin: "IND", threat: "cruise", launch: "ship", target: "land",
    summary: "The BrahMos of India's destroyers, fired at targets on land.",
    sources: [BRAHMOS],
    rangeKm: n(450, BRAHMOS),
    speedKmh: r(3430, 3700, BRAHMOS, { note: "Mach 2.8 to 3" }),
    warheadKg: r(200, 300, BRAHMOS),
    cepM: r(1, 5, BRAHMOS, { estimate: true, note: "1 m claimed" }),
    guidance: "Inertial and satellite navigation, then its own radar",
    jammable: false, manoeuvring: false,
  },
  {
    id: "brahmos-antiship", kind: "missile", name: "BrahMos (ship to ship)", origin: "IND", threat: "cruise", launch: "ship", target: "ship",
    summary: "The BrahMos of India's frigates, fired at ships.",
    sources: [BRAHMOS],
    rangeKm: n(300, BRAHMOS, { note: "290 to 450 km depending on the version" }),
    speedKmh: r(3430, 3700, BRAHMOS, { note: "Mach 2.8 to 3" }),
    warheadKg: n(200, BRAHMOS),
    guidance: "Inertial and satellite navigation, then its own radar",
    jammable: true, manoeuvring: false,
  },
  {
    id: "brahmos-a", kind: "missile", name: "BrahMos-A (from the air)", origin: "IND", threat: "cruise", launch: "air", target: "land",
    summary: "The BrahMos for the Su-30MKI, one under each aircraft. It made most of the holes in Pakistani runways in May 2025.",
    sources: [BRAHMOS],
    weightKg: n(2500, BRAHMOS),
    rangeKm: r(400, 500, BRAHMOS),
    speedKmh: r(3430, 3700, BRAHMOS, { note: "Mach 2.8 to 3" }),
    warheadKg: r(200, 300, BRAHMOS),
    cepM: r(1, 5, BRAHMOS, { estimate: true, note: "1 m claimed" }),
    guidance: "Inertial and satellite navigation, then its own radar",
    jammable: false, manoeuvring: false,
  },
  {
    id: "pinaka", kind: "missile", name: "Pinaka guided rocket", origin: "IND", threat: "rocket", launch: "ground", target: "land", ownLauncher: true,
    summary: "Indian 214 mm rocket. A launcher carries twelve; the guided version flies farther and hits within some ten metres.",
    sources: [PINAKA],
    rangeKm: r(60, 80, PINAKA, { note: "guided version 75 to 80 km; the first version 37.5 km" }),
    speedKmh: n(5800, PINAKA, { note: "Mach 4.7" }),
    warheadKg: n(100, PINAKA, { note: "100 to 250 kg" }),
    cepM: n(10, PINAKA),
    guidance: "Inertial and satellite navigation",
    jammable: true, manoeuvring: false,
  },
  {
    id: "smerch", kind: "missile", name: "BM-30 Smerch rocket", origin: "RUS", threat: "rocket", launch: "ground", target: "land", ownLauncher: true,
    summary: "Russian 300 mm heavy rocket. A launcher fires twelve in 38 seconds.",
    sources: [SMERCH],
    rangeKm: n(90, SMERCH, { note: "India's rockets" }),
    speedKmh: n(5000, SMERCH, { estimate: true }),
    warheadKg: n(250, SMERCH, { estimate: true, note: "243 to 258 kg depending on the type" }),
    cepM: n(150, SMERCH, { estimate: true, note: "corrects its course only in the first seconds" }),
    guidance: "Inertial correction early in the flight",
    jammable: false, manoeuvring: false,
  },
  {
    id: "spice-2000", kind: "missile", name: "SPICE 2000 glide bomb", origin: "ISR", threat: "cruise", launch: "air", target: "land",
    summary: "Israeli kit that makes a 2,000 lb bomb glide 60 km and find its target by comparing pictures. India's Mirages dropped them at Balakot in 2019.",
    sources: [SPICE],
    weightKg: n(907, SPICE, { note: "2,000 lb" }),
    rangeKm: n(60, SPICE),
    speedKmh: n(900, SPICE, { estimate: true }),
    warheadKg: n(429, W("Mark_84_bomb"), { note: "explosive in a 2,000 lb bomb" }),
    cepM: n(3, SPICE),
    guidance: "Compares camera pictures with stored ones; inertial and satellite navigation",
    jammable: false, manoeuvring: false,
  },
  {
    id: "hammer", kind: "missile", name: "AASM Hammer", origin: "FRA", threat: "cruise", launch: "air", target: "land",
    summary: "French bomb kit with a small rocket motor, for Rafales and Tejas. India used it in May 2025.",
    sources: [HAMMER],
    weightKg: n(340, HAMMER, { estimate: true, note: "250 kg bomb with its kit" }),
    rangeKm: n(70, HAMMER, { note: "over 70 km from high up" }),
    speedKmh: n(1000, HAMMER, { estimate: true }),
    warheadKg: n(120, HAMMER, { estimate: true, note: "explosive in a 250 kg bomb" }),
    cepM: n(5, HAMMER, { estimate: true, note: "a hit within one metre in a test" }),
    guidance: "Inertial and satellite navigation; some with an infrared or laser seeker",
    jammable: true, manoeuvring: false,
  },
  {
    id: "kh-31p", kind: "missile", name: "Kh-31P", origin: "RUS", threat: "cruise", launch: "air", target: "radar",
    summary: "Fast Russian missile that flies down the beam of an air defence radar.",
    sources: [KH31],
    weightKg: n(600, KH31),
    rangeKm: n(110, KH31),
    speedKmh: r(2160, 2520, KH31),
    warheadKg: n(87, KH31),
    guidance: "Homes on radar beams",
    jammable: false, manoeuvring: false,
  },
  // ---------------------------------------------------------------- missiles and rockets: Pakistan
  {
    id: "fatah-1", kind: "missile", name: "Fatah-I guided rocket", origin: "PAK", threat: "rocket", launch: "ground", target: "land", ownLauncher: true,
    summary: "Pakistani guided rocket, fired in salvos from a truck. Used against Indian bases in May 2025.",
    sources: [FATAH, FATAH_TOI, ARFC],
    rangeKm: r(120, 150, FATAH, { note: "140 to 150 km claimed; fired over 120 km in training" }),
    speedKmh: n(5000, FATAH, { estimate: true }),
    warheadKg: n(250, FATAH),
    cepM: r(10, 50, FATAH, { estimate: true, note: "guided by satellite; not published" }),
    guidance: "Inertial and satellite navigation",
    jammable: true, manoeuvring: false,
  },
  {
    id: "fatah-2", kind: "missile", name: "Fatah-II", origin: "PAK", threat: "ballistic", launch: "ground", target: "land",
    summary: "Pakistan's main conventional ballistic missile, two on each truck. It reaches Delhi's air bases from Punjab.",
    sources: [FATAH, FATAH_PRINT, FATAH_TOI],
    rangeKm: r(290, 400, FATAH_PRINT, { note: "400 km claimed" }),
    speedKmh: n(5000, FATAH, { estimate: true, note: "about Mach 4 for this range" }),
    warheadKg: n(365, FATAH_PRINT),
    cepM: r(10, 50, FATAH_PRINT, { note: "50 m or less; under 10 m in another source" }),
    guidance: "Inertial and satellite navigation",
    jammable: true, manoeuvring: true,
  },
  {
    id: "fatah-4", kind: "missile", name: "Fatah-IV", origin: "PAK", threat: "cruise", launch: "ground", target: "land",
    summary: "Pakistan's new conventional cruise missile: slow, but it flies 50 m above the ground and far into India.",
    sources: [ARFC, FATAH_PRINT],
    rangeKm: n(750, FATAH_PRINT),
    speedKmh: n(860, FATAH_PRINT, { note: "Mach 0.7" }),
    warheadKg: n(330, FATAH_PRINT),
    cepM: n(5, FATAH_PRINT),
    guidance: "Inertial and satellite navigation, compares the ground below with its map",
    jammable: false, manoeuvring: false,
  },
  {
    id: "a-100", kind: "missile", name: "A-100 heavy rocket", origin: "CHN", threat: "rocket", launch: "ground", target: "land", ownLauncher: true,
    summary: "Chinese 300 mm rocket, like the Russian Smerch. A launcher carries ten.",
    sources: [A100],
    rangeKm: n(100, A100, { note: "40 to 100 km" }),
    speedKmh: n(5000, A100, { estimate: true }),
    warheadKg: n(235, A100),
    cepM: n(150, A100, { estimate: true, note: "corrects its course only in the first seconds" }),
    guidance: "Inertial correction early in the flight",
    jammable: false, manoeuvring: false,
  },
  {
    id: "cm-400akg", kind: "missile", name: "CM-400AKG", origin: "CHN", threat: "ballistic", launch: "air", target: "land",
    summary: "Chinese missile for the JF-17. It climbs high and dives at almost five times the speed of sound. Pakistan fired it at an S-400 battery at Adampur in May 2025; both sides tell a different story about the result.",
    sources: [CM400],
    weightKg: n(910, CM400),
    rangeKm: r(100, 240, CM400),
    speedKmh: r(5500, 6100, CM400, { note: "Mach 4.5 to 5 in the dive" }),
    warheadKg: r(150, 200, CM400),
    cepM: r(5, 10, CM400, { note: "with a seeker" }),
    guidance: "Inertial and satellite navigation, then a seeker",
    jammable: true, manoeuvring: false,
  },
  {
    id: "mar-1", kind: "missile", name: "MAR-1", origin: "BRA", threat: "cruise", launch: "air", target: "radar",
    summary: "Brazilian missile that homes on air defence radars. Pakistan bought 100 for its Mirages and JF-17s.",
    sources: [MAR1],
    weightKg: r(266, 350, MAR1),
    rangeKm: r(60, 100, MAR1),
    speedKmh: n(1500, MAR1, { estimate: true, note: "not published" }),
    warheadKg: n(90, MAR1),
    guidance: "Homes on radar beams",
    jammable: false, manoeuvring: false,
  },
  {
    id: "h-4", kind: "missile", name: "H-4 glide bomb", origin: "PAK", threat: "cruise", launch: "air", target: "land",
    summary: "Heavy Pakistani glide bomb, steered to its target by a camera in the nose. Mirages carry it.",
    sources: [H4],
    weightKg: n(1200, H4, { estimate: true, note: "like the South African Raptor II it resembles" }),
    rangeKm: n(120, H4),
    speedKmh: n(800, H4, { estimate: true }),
    warheadKg: n(400, H4, { estimate: true, note: "not published" }),
    cepM: n(5, H4, { estimate: true, note: "not published" }),
    guidance: "Camera in the nose, steered over a data link",
    jammable: true, manoeuvring: false,
  },
  {
    id: "rek", kind: "missile", name: "Range Extension Kit bomb", origin: "PAK", threat: "cruise", launch: "air", target: "land",
    summary: "Pakistani wings and satellite guidance for ordinary 500 and 1,000 lb bombs. The JF-17 drops them from up to 60 km away.",
    sources: [REK],
    weightKg: n(500, REK, { estimate: true, note: "1,000 lb bomb with its kit" }),
    rangeKm: r(50, 60, REK),
    speedKmh: n(900, REK, { estimate: true }),
    warheadKg: n(200, REK, { estimate: true, note: "explosive in a 1,000 lb bomb" }),
    cepM: n(20, REK, { note: "less than 20 m" }),
    guidance: "Inertial and satellite navigation",
    jammable: true, manoeuvring: false,
  },
  {
    id: "zarb", kind: "missile", name: "Zarb (C-602)", origin: "CHN", threat: "cruise", launch: "ground", target: "ship", ownLauncher: true,
    summary: "Chinese ship missile on trucks that guard Pakistan's coast, in service since 2016.",
    sources: [YJ62, ZARB],
    rangeKm: r(280, 300, YJ62, { note: "280 km for the export version; Pakistan closed 300 km of sea for its test" }),
    speedKmh: r(735, 980, YJ62),
    warheadKg: n(300, YJ62),
    guidance: "Inertial, radar seeker at the end",
    jammable: true, manoeuvring: false,
  },
  {
    id: "cm-302", kind: "missile", name: "CM-302", origin: "CHN", threat: "cruise", launch: "ship", target: "ship",
    summary: "Chinese supersonic anti-ship missile, four on each of Pakistan's new frigates.",
    sources: [YJ12, TUGHRIL],
    rangeKm: n(280, YJ12, { note: "export version" }),
    speedKmh: n(3100, YJ12, { note: "Mach 2.5 or more" }),
    warheadKg: n(250, YJ12, { note: "205 to 500 kg" }),
    guidance: "Inertial and satellite navigation, then its own radar",
    jammable: true, manoeuvring: true,
  },
  // ---------------------------------------------------------------- air defence: India
  {
    id: "mrsam", kind: "air-defence", name: "MRSAM (Barak 8 on land)", origin: "IND", layer: "medium", platform: "ground",
    summary: "Indian-Israeli medium-range system, the land version of the Barak 8. Three launchers make a firing unit.",
    sources: [BARAK8],
    envelopes: [
      { threat: "aircraft", rangeKm: r(70, 80, BARAK8), pk: pk(0.85, BARAK8) },
      { threat: "cruise", rangeKm: n(70, BARAK8), pk: pk(0.8, BARAK8) },
      { threat: "drone", rangeKm: n(70, BARAK8), pk: pk(0.8, BARAK8) },
      { threat: "ballistic", rangeKm: n(35, BARAK8, { estimate: true, note: "short-range ones only" }), pk: pk(0.45, BARAK8) },
    ],
    maxAltitudeKm: n(20, BARAK8),
    radarRangeKm: n(250, BARAK8, { estimate: true }),
    launchersPerBattery: n(3, BARAK8, { note: "one firing unit" }),
    interceptorsPerLauncher: n(8, BARAK8),
    reloadMin: n(45, BARAK8, { estimate: true }),
  },
  {
    id: "akash", kind: "air-defence", name: "Akash", origin: "IND", layer: "short", platform: "ground",
    summary: "Air defence built in India, in service in large numbers. It guards air bases and was much used against drones in May 2025.",
    sources: [AKASH],
    envelopes: [
      { threat: "aircraft", rangeKm: r(25, 45, AKASH, { note: "25 to 30 km for the first version; 45 km claimed" }), pk: pk(0.65, AKASH) },
      { threat: "cruise", rangeKm: n(25, AKASH), pk: pk(0.55, AKASH) },
      { threat: "drone", rangeKm: n(25, AKASH), pk: pk(0.65, AKASH) },
    ],
    maxAltitudeKm: r(18, 20, AKASH),
    radarRangeKm: n(120, AKASH),
    launchersPerBattery: n(4, AKASH, { note: "two batteries in an Air Force squadron of eight launchers" }),
    interceptorsPerLauncher: n(3, AKASH),
    reloadMin: n(30, AKASH, { estimate: true }),
    targetsAtOnce: n(4, AKASH),
  },
  {
    id: "shtil-1", kind: "air-defence", name: "Shtil-1", origin: "RUS", layer: "short", platform: "ship",
    summary: "Russian ship version of the Buk, on India's Talwar-class frigates.",
    sources: [BUK, TALWAR],
    envelopes: [
      { threat: "aircraft", rangeKm: r(32, 50, TALWAR), pk: pk(0.7, BUK) },
      { threat: "cruise", rangeKm: n(12, BUK, { estimate: true, note: "against missiles that skim the waves" }), pk: pk(0.55, BUK) },
      { threat: "drone", rangeKm: n(20, BUK, { estimate: true }), pk: pk(0.65, BUK) },
    ],
    maxAltitudeKm: n(15, BUK, { estimate: true }),
    radarRangeKm: n(300, TALWAR, { estimate: true, note: "Fregat search radar" }),
    launchersPerBattery: n(1, TALWAR, { note: "one ship" }),
    interceptorsPerLauncher: n(24, TALWAR),
    reloadMin: n(1440, TALWAR, { estimate: true, note: "only in port" }),
  },
  // ---------------------------------------------------------------- air defence: Pakistan
  {
    id: "hq-9p", kind: "air-defence", name: "HQ-9/P", origin: "CHN", layer: "medium", platform: "ground",
    summary: "The Pakistan Army's long-range air defence, in service since October 2021. Strong against aircraft; against cruise missiles it reaches only 25 km.",
    sources: [HQ9_QUWA, HQ9],
    envelopes: [
      { threat: "aircraft", rangeKm: n(125, HQ9_QUWA), pk: pk(0.7, HQ9_QUWA) },
      { threat: "cruise", rangeKm: n(25, HQ9_QUWA), pk: pk(0.5, HQ9_QUWA) },
      { threat: "drone", rangeKm: n(25, HQ9_QUWA, { estimate: true, note: "like cruise missiles" }), pk: pk(0.6, HQ9_QUWA) },
    ],
    maxAltitudeKm: n(27, HQ9),
    radarRangeKm: n(230, HQ9, { estimate: true }),
    launchersPerBattery: n(4, HQ9, { estimate: true, note: "four to eight in a battery" }),
    interceptorsPerLauncher: n(4, HQ9_QUWA),
    reloadMin: n(60, HQ9, { estimate: true }),
    targetsAtOnce: n(6, HQ9, { estimate: true, note: "like the Russian S-300 it was developed from" }),
  },
  {
    id: "fm-90", kind: "air-defence", name: "FM-90 (HQ-7B)", origin: "CHN", layer: "point", platform: "ground",
    summary: "Short-range Chinese launcher, developed from the French Crotale. It guards single bases against low flyers.",
    sources: [HQ7],
    envelopes: [
      { threat: "aircraft", rangeKm: r(8, 15, HQ7, { note: "8 km against fast targets, 15 km against slow ones" }), pk: pk(0.65, HQ7) },
      { threat: "cruise", rangeKm: n(8, HQ7), pk: pk(0.5, HQ7) },
      { threat: "drone", rangeKm: n(12, HQ7), pk: pk(0.65, HQ7) },
    ],
    maxAltitudeKm: n(6, HQ7),
    radarRangeKm: n(25, HQ7, { estimate: true }),
    launchersPerBattery: n(3, HQ7),
    interceptorsPerLauncher: r(4, 8, HQ7),
    reloadMin: n(20, HQ7, { estimate: true }),
  },
  {
    id: "fm-90n", kind: "air-defence", name: "FM-90N", origin: "CHN", layer: "point", platform: "ship",
    summary: "Short-range missiles in a box of eight, on Pakistan's Zulfiquar-class frigates.",
    sources: [HQ7, ZULFIQUAR],
    envelopes: [
      { threat: "aircraft", rangeKm: r(8, 15, HQ7), pk: pk(0.65, HQ7) },
      { threat: "cruise", rangeKm: n(6, HQ7, { estimate: true }), pk: pk(0.5, HQ7) },
      { threat: "drone", rangeKm: n(12, HQ7), pk: pk(0.65, HQ7) },
    ],
    maxAltitudeKm: n(6, HQ7),
    radarRangeKm: n(150, ZULFIQUAR, { estimate: true }),
    launchersPerBattery: n(1, ZULFIQUAR, { note: "one ship" }),
    interceptorsPerLauncher: n(8, ZULFIQUAR),
    reloadMin: n(60, ZULFIQUAR, { estimate: true, note: "reloaded by hand from inside the ship" }),
  },
  // ---------------------------------------------------------------- ships: India
  {
    id: "vikrant", kind: "ship", name: "INS Vikrant (carrier)", origin: "IND", role: "carrier",
    summary: "India's first home-built aircraft carrier, in service since 2022. Its fighters take off over a ramp.",
    sources: [VIKRANT],
    maxSpeedKn: n(30, VIKRANT, { note: "28 to 30 kn" }),
    missileCells: n(64, VIKRANT, { note: "two groups of 32 cells for Barak 8" }),
    aircraft: r(26, 36, VIKRANT, { note: "fighters and helicopters together" }),
    airDefence: ["barak-8"],
  },
  {
    id: "vikramaditya", kind: "ship", name: "INS Vikramaditya (carrier)", origin: "RUS", role: "carrier",
    summary: "A Soviet carrier that was rebuilt for India and joined its navy in 2013.",
    sources: [VIKRAMADITYA],
    maxSpeedKn: n(30, VIKRAMADITYA),
    missileCells: n(48, VIKRAMADITYA, { estimate: true, note: "short-range Barak 1; the game does not count them" }),
    aircraft: n(36, VIKRAMADITYA, { note: "up to 26 MiG-29K and 10 helicopters" }),
    airDefence: [],
  },
  {
    id: "kolkata", kind: "ship", name: "Kolkata and Visakhapatnam-class destroyer", origin: "IND", role: "destroyer",
    summary: "India's best warships: seven destroyers with 32 Barak 8 against aircraft and missiles and 16 BrahMos against ships and targets on land.",
    sources: [KOLKATA, W("Visakhapatnam-class_destroyer")],
    maxSpeedKn: n(30, KOLKATA, { note: "over 30 kn" }),
    missileCells: n(48, KOLKATA, { note: "32 for Barak 8 and 16 for BrahMos" }),
    airDefence: ["barak-8"],
  },
  {
    id: "talwar", kind: "ship", name: "Talwar-class frigate", origin: "RUS", role: "frigate",
    summary: "Russian-built frigate with eight BrahMos against ships. India's navy has eight or more.",
    sources: [TALWAR],
    maxSpeedKn: n(32, TALWAR),
    missileCells: n(32, TALWAR, { note: "8 for BrahMos and 24 Shtil-1" }),
    airDefence: ["shtil-1"],
    antiShip: { weapon: "brahmos-antiship", perShip: n(4, TALWAR, { estimate: true, note: "half of its eight in one attack" }) },
  },
  {
    id: "veer", kind: "ship", name: "Veer-class missile corvette", origin: "RUS", role: "corvette",
    summary: "Small, fast Soviet-designed missile ship. Boats of this family attacked Karachi in 1971.",
    sources: [VEER],
    maxSpeedKn: n(36, VEER),
    missileCells: n(4, VEER, { note: "four large anti-ship missiles; some ships have BrahMos or 16 Kh-35" }),
    airDefence: [],
    antiShip: { weapon: "brahmos-antiship", perShip: n(2, VEER, { estimate: true, note: "the game gives them BrahMos; most still carry the older P-15 Termit or Kh-35" }) },
  },
  // ---------------------------------------------------------------- ships: Pakistan
  {
    id: "tughril", kind: "ship", name: "Tughril-class frigate", origin: "CHN", role: "frigate",
    summary: "Pakistan's largest warships, four Chinese Type 054A/P frigates with 32 air defence missiles and four fast anti-ship missiles.",
    sources: [TUGHRIL],
    maxSpeedKn: n(27, TUGHRIL),
    missileCells: n(32, TUGHRIL, { note: "and four CM-302 in launchers on deck" }),
    airDefence: ["hhq-16"],
    antiShip: { weapon: "cm-302", perShip: n(4, TUGHRIL) },
  },
  {
    id: "zulfiquar", kind: "ship", name: "Zulfiquar-class frigate", origin: "CHN", role: "frigate",
    summary: "Four Chinese-designed frigates, one of them built in Karachi.",
    sources: [ZULFIQUAR],
    maxSpeedKn: n(29, ZULFIQUAR),
    missileCells: n(16, ZULFIQUAR, { note: "8 FM-90N and 8 C-802" }),
    airDefence: ["fm-90n"],
    antiShip: { weapon: "yj-83", perShip: n(4, ZULFIQUAR, { estimate: true, note: "half of its eight in one attack" }) },
  },
  {
    id: "babur-corvette", kind: "ship", name: "Babur-class corvette", origin: "TUR", role: "corvette",
    summary: "New Turkish-designed corvettes for Pakistan. Two of four are in service.",
    sources: [BABUR],
    maxSpeedKn: r(27, 31, BABUR),
    missileCells: n(18, BABUR, { note: "12 for air defence and 6 for anti-ship missiles" }),
    airDefence: ["fm-90n"],
    antiShip: { weapon: "yj-83", perShip: n(3, BABUR, { estimate: true, note: "half of its six Harbah in one attack; the game counts them as YJ-83 (C-802)" }) },
    note: "It carries the Italian Albatros NG (45 km). The game counts the shorter-range FM-90N instead.",
  },
  {
    id: "azmat", kind: "ship", name: "Azmat-class missile boat", origin: "CHN", role: "corvette",
    summary: "Four fast missile boats of 560 tonnes, with eight C-802 anti-ship missiles each.",
    sources: [AZMAT],
    maxSpeedKn: n(30, AZMAT),
    missileCells: n(8, AZMAT),
    airDefence: [],
    antiShip: { weapon: "yj-83", perShip: n(4, AZMAT, { estimate: true, note: "half of its eight in one attack" }) },
  },
  // ---------------------------------------------------------------- satellites
  {
    id: "cartosat", kind: "satellite", name: "Cartosat-3", origin: "IND", sensor: "optical",
    summary: "India's sharpest photo satellite. It shows single vehicles, but not through cloud or at night.",
    sources: [CARTOSAT],
    resolutionM: n(0.25, CARTOSAT),
    revisitH: n(12, CARTOSAT, { estimate: true, note: "together with the older Cartosat-2 series; game estimate" }),
    blockedByCloud: true,
  },
  {
    id: "risat", kind: "satellite", name: "RISAT-2B radar satellites", origin: "IND", sensor: "radar",
    summary: "Indian satellites that take pictures with radar: through cloud and at night.",
    sources: [RISAT],
    resolutionM: r(0.35, 0.5, RISAT),
    revisitH: n(12, RISAT, { estimate: true, note: "game estimate for two satellites" }),
    blockedByCloud: false,
  },
  {
    id: "emisat", kind: "satellite", name: "EMISAT", origin: "IND", sensor: "signals",
    summary: "Indian satellite that listens for radars.",
    sources: [EMISAT],
    resolutionM: n(1000, EMISAT, { estimate: true, note: "how closely it places a radar is not published" }),
    revisitH: n(24, EMISAT, { estimate: true }),
    blockedByCloud: false,
  },
  {
    id: "prss-1", kind: "satellite", name: "PRSS-1 and PRSC-EO", origin: "CHN", sensor: "optical",
    summary: "Pakistan's photo satellites, launched by China: one from 2018 and new ones from 2025 and 2026.",
    sources: [PRSS, SUPARCO],
    resolutionM: n(1, PRSS, { note: "PRSS-1, in black and white" }),
    revisitH: n(18, PRSS, { estimate: true, note: "game estimate for the whole group" }),
    blockedByCloud: true,
  },
];
