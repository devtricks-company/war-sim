import { PAK_ARMY } from "../armies/south-asia";
import { n as num, r as span } from "../sourced";
import type { CountryForces } from "./schema";
import { TODAY, W } from "./sources";

/**
 * Pakistan on 20 Dec 2026, for the war between India and Pakistan (roadmap step 12). Read 25 Dec 2026.
 * Aircraft: the squadrons and their bases as listed by Scramble; the totals are published (IISS 2025 and
 * later deliveries, through Wikipedia), how many each base has is not. The Army Rocket Force Command does
 * not publish how many launchers it has or where they are: numbers are estimates and places game positions.
 *
 * Left out: everything reported to carry nuclear warheads (Shaheen, Ghaznavi, Babur, Nasr, Ra'ad), the
 * garrisons that are said to house them; and the forces that face Afghanistan.
 */
const D = "2026-12-25";
type Opts = Parameters<typeof num>[2];
const n = (v: number, s: string, o: Opts = {}) => num(v, s, { date: D, ...o });
const r = (lo: number, hi: number, s: string, o: Omit<NonNullable<Opts>, "range"> = {}) => span(lo, hi, s, { date: D, ...o });

const SQ = "https://www.scramble.nl/planning/orbats/pakistan/pakistan-air-force";
const FLEET = W("List_of_active_Pakistan_Air_Force_aircraft");
const BASES = W("List_of_Pakistan_Air_Force_bases");
const ZARB = "https://quwa.org/daily-news/pakistan-navy-inducts-new-anti-ship-missile-zarb/";
const NAVY = W("List_of_active_Pakistan_Navy_ships");
const ARMY = W("List_of_equipment_of_the_Pakistan_Army");
const WAR25 = W("2025_India%E2%80%93Pakistan_conflict");
const AFGHAN = W("2026_Afghanistan%E2%80%93Pakistan_war");
const ARFC = W("Army_Rocket_Force_Command");
const FATAH = W("Fatah_(multiple_rocket_launcher)");
const FATAH_PRINT = "https://theprint.in/defence/new-rocket-force-4-fatah-missiles-tracing-reset-in-pakistans-post-op-sindoor-military-strategy/3112429/";
const FATAH_TOI = "https://timesofislamabad.com/13-12-2026/army-rocket-force-expands-fatah-missile-family/";
const HQ9 = "https://quwa.org/pakistan/pakistan-air-defence/hq-9-long-range-air-defence-system/";
const LY80 = "https://quwa.org/pakistan/pakistan-air-defence/ly-80-hq-16-medium-range-air-defence-system/";
const ADC = W("Air_Defence_Command_(Pakistan)");
const LINK17 = "https://quwa.org/daily-news/link-17-pakistans-homegrown-data-link-system";
const NAVY_DRILL = "https://timesofislamabad.com/13-12-2026/pakistan-navy-plans-live-firing-exercises-in-arabian-sea/";
const AGOSTA = W("Agosta-class_submarine");
const DEC21 = "https://www.aljazeera.com/news/2026/12/21/killing-of-pakistani-man-by-india-border-forces-deepens-diplomatic-tensions";

const PER = "Game estimate: 14 to 18 aircraft in a squadron; the total for the type is published, the share of each base is not";
const GAME_PLACE = "Game position. Where the rocket brigades stand is not published.";
const LAUNCHERS = "Game estimate: the number of launchers is not published";
const TOTAL = "Game estimate: stocks are secret";
const ROUNDS = "Game estimate: about one and a half to three full loads; stocks are secret";
const FIELD = "Runway position, from the list of Pakistan Air Force bases.";
const HIT25 = "Hit by Indian missiles in May 2025.";

export const PAK: CountryForces = {
  id: "PAK",
  mapId: "586",
  name: "Pakistan",
  forces: "Pakistan Armed Forces (Air Force, Army, Navy)",
  asOf: TODAY,
  summary:
    "A smaller but well-trained air force with modern Chinese J-10C fighters, its own JF-17 and good flying radars, " +
    "and since August 2025 a rocket force with conventional missiles that reach up to 750 km. Most of its bases lie " +
    "within reach of Indian missiles, its long-range air defence is weak against missiles that fly low and fast, and part of its " +
    "army fights on the border with Afghanistan.",
  bases: [
    // Air bases, north to south
    { id: "peshawar", name: "PAF Base Peshawar", lat: 33.994, lon: 71.529, kind: "air", source: BASES, note: FIELD },
    { id: "minhas", name: "PAF Base Minhas (Kamra)", lat: 33.869, lon: 72.401, kind: "air", source: BASES, note: FIELD },
    { id: "nur-khan", name: "PAF Base Nur Khan (Rawalpindi)", lat: 33.6175, lon: 73.099, kind: "air", source: BASES, note: `${FIELD} ${HIT25}` },
    { id: "murid", name: "PAF Base Murid (Chakwal)", lat: 32.91, lon: 72.774, kind: "air", source: BASES, note: `${FIELD} Home of most of its drones. ${HIT25}` },
    { id: "mianwali", name: "PAF Base M.M. Alam (Mianwali)", lat: 32.563, lon: 71.571, kind: "air", source: BASES, note: FIELD },
    { id: "mushaf", name: "PAF Base Mushaf (Sargodha)", lat: 32.049, lon: 72.665, kind: "air", source: BASES, note: `${FIELD} ${HIT25}` },
    { id: "rafiqui", name: "PAF Base Rafiqui (Shorkot)", lat: 30.758, lon: 72.283, kind: "air", source: BASES, note: `${FIELD} ${HIT25}` },
    { id: "multan", name: "PAF Base Multan", lat: 30.199, lon: 71.417, kind: "air", source: BASES, note: `${FIELD} A forward base without its own squadrons.` },
    { id: "samungli", name: "PAF Base Samungli (Quetta)", lat: 30.243, lon: 66.941, kind: "air", source: BASES, note: FIELD },
    { id: "rahim-yar-khan", name: "Rahim Yar Khan forward base", lat: 28.394, lon: 70.286, kind: "air", source: BASES, note: `${FIELD} ${HIT25}` },
    { id: "shahbaz", name: "PAF Base Shahbaz (Jacobabad)", lat: 28.284, lon: 68.45, kind: "air", source: BASES, note: `${FIELD} ${HIT25}` },
    { id: "sukkur", name: "Sukkur forward base", lat: 27.72, lon: 68.789, kind: "air", source: BASES, note: `${FIELD} ${HIT25}` },
    { id: "bholari", name: "PAF Base Bholari", lat: 25.243, lon: 68.036, kind: "air", source: BASES, note: `${FIELD} ${HIT25}` },
    { id: "masroor", name: "PAF Base Masroor (Karachi)", lat: 24.894, lon: 66.939, kind: "air", source: BASES, note: FIELD },
    // Navy
    { id: "karachi-naval", name: "Karachi naval dockyard", lat: 24.8, lon: 66.97, kind: "naval", source: W("Karachi_Naval_Dockyard"), note: "Approximate. Only the navy's part: the commercial port next to it is not a target." },
    { id: "ormara", name: "Jinnah Naval Base (Ormara)", lat: 25.201, lon: 64.667, kind: "naval", source: W("Jinnah_Naval_Base") },
    { id: "frigates-sea", name: "Frigates off Karachi", lat: 24.1, lon: 65.9, kind: "naval", atSea: true, source: NAVY_DRILL, note: "Game position. The navy announced live firing in the Arabian Sea for December 2026." },
    { id: "ssk-makran", name: "Submarine off the Makran coast", lat: 23.7, lon: 65.4, kind: "naval", atSea: true, source: AGOSTA, note: "Game position: where submarines are is secret." },
    { id: "coast-karachi", name: "Coastal missiles, Karachi", lat: 24.87, lon: 66.72, kind: "missile", source: ZARB, note: "Game position west of the city: the trucks move along the coast." },
    // Army Rocket Force Command
    { id: "kharian-rockets", name: "Rocket brigade, Kharian area", lat: 32.75, lon: 73.8, kind: "missile", source: ARFC, note: GAME_PLACE },
    { id: "jhelum-rockets", name: "Missile brigade, Jhelum area", lat: 32.95, lon: 73.45, kind: "missile", source: ARFC, note: GAME_PLACE },
    { id: "chunian-rockets", name: "Rocket brigade, Chunian area", lat: 30.92, lon: 73.88, kind: "missile", source: ARFC, note: GAME_PLACE },
    { id: "okara-rockets", name: "Missile brigade, Okara area", lat: 30.72, lon: 73.3, kind: "missile", source: ARFC, note: GAME_PLACE },
    { id: "bahawalpur-rockets", name: "Missile brigade, Bahawalpur area", lat: 29.25, lon: 71.55, kind: "missile", source: ARFC, note: GAME_PLACE },
    { id: "hyderabad-rockets", name: "Missile brigade, Hyderabad area", lat: 25.55, lon: 68.55, kind: "missile", source: ARFC, note: GAME_PLACE },
    // Air defence and command
    { id: "rawalpindi-ad", name: "Army air defence, Rawalpindi", lat: 33.5, lon: 73.0, kind: "air-defence", source: HQ9, note: "Game position for the batteries around the capital." },
    { id: "lahore-ad", name: "Army air defence, Lahore", lat: 31.45, lon: 74.2, kind: "air-defence", source: HQ9, note: "Game position. India said it hit an air defence radar near Lahore in May 2025." },
    { id: "karachi-ad", name: "Army air defence, Karachi", lat: 24.97, lon: 67.2, kind: "air-defence", source: HQ9, note: "Game position." },
    { id: "ad-command", name: "Air Defence Command (Rawalpindi)", lat: 33.59, lon: 73.08, kind: "command", source: ADC, note: "Headquarters at Chaklala, next to Nur Khan. Approximate." },
    ...PAK_ARMY.bases,
  ],
  units: [
    // Fighters
    { id: "j10", name: "J-10CE, 15 Squadron", equipment: "j-10c", base: "minhas", count: n(20, FLEET, { note: "20 in service, 16 more on order" }) },
    { id: "jf17-minhas", name: "JF-17, 16 Squadron", equipment: "jf-17", base: "minhas", count: n(18, SQ, { estimate: true, note: PER }) },
    { id: "jf17-peshawar", name: "JF-17, 26 Squadron", equipment: "jf-17", base: "peshawar", count: n(18, SQ, { estimate: true, note: PER }) },
    { id: "jf17-mushaf", name: "JF-17, Combat Commanders' School", equipment: "jf-17", base: "mushaf", count: n(12, SQ, { estimate: true, note: PER }) },
    { id: "jf17-rafiqui", name: "JF-17, 14 Squadron", equipment: "jf-17", base: "rafiqui", count: n(18, SQ, { estimate: true, note: PER }) },
    { id: "jf17-quetta", name: "JF-17, 28 Squadron", equipment: "jf-17", base: "samungli", count: n(18, SQ, { estimate: true, note: PER }) },
    { id: "jf17-bholari", name: "JF-17B, 18 Squadron", equipment: "jf-17", base: "bholari", count: n(20, SQ, { estimate: true, note: "The training squadron, with two-seat aircraft" }) },
    { id: "jf17-masroor", name: "JF-17, 2 and 8 Squadrons", equipment: "jf-17", base: "masroor", count: n(36, SQ, { estimate: true, note: PER }) },
    { id: "f16-mushaf", name: "F-16A/B, 9 and 29 Squadrons", equipment: "f-16", base: "mushaf", count: n(29, SQ, { estimate: true, note: PER }) },
    { id: "f16-shahbaz", name: "F-16C/D, 5 Squadron", equipment: "f-16", base: "shahbaz", count: n(18, FLEET, { note: "Block 52, the newest it has" }) },
    { id: "f16-shahbaz-am", name: "F-16A/B, 11 Squadron", equipment: "f-16", base: "shahbaz", count: n(15, SQ, { estimate: true, note: PER }) },
    { id: "f16-bholari", name: "F-16 ADF, 19 Squadron", equipment: "f-16", base: "bholari", count: n(13, FLEET, { note: "bought second-hand from Jordan" }) },
    { id: "mirage-rafiqui", name: "Mirage III and 5, 27 and 50 Squadrons", equipment: "mirage-iii", base: "rafiqui", count: n(36, SQ, { estimate: true, note: "About 86 left in all" }) },
    { id: "mirage-masroor", name: "Mirage III and 5, 7 and 22 Squadrons", equipment: "mirage-iii", base: "masroor", count: n(36, SQ, { estimate: true, note: "About 86 left in all" }) },
    { id: "f7-mianwali", name: "F-7PG, 20 Squadron", equipment: "f-7pg", base: "mianwali", count: n(18, SQ, { estimate: true, note: "About 53 left in all" }) },
    { id: "f7-peshawar", name: "F-7PG, 17 Squadron", equipment: "f-7pg", base: "peshawar", count: n(18, SQ, { estimate: true, note: "About 53 left in all" }) },
    // Support aircraft and drones
    { id: "erieye-north", name: "Saab 2000 Erieye flying radars, 3 Squadron", equipment: "erieye", base: "minhas", count: n(5, FLEET, { estimate: true, note: "9 in all; the split is a game value" }) },
    { id: "erieye-south", name: "Saab 2000 Erieye flying radars, 53 Squadron", equipment: "erieye", base: "bholari", count: n(4, FLEET, { estimate: true, note: "9 in all; the split is a game value" }) },
    { id: "il78", name: "Il-78MP tankers, 10 Squadron", equipment: "il-78", base: "nur-khan", count: n(4, FLEET) },
    { id: "c130", name: "C-130 transport squadrons", equipment: "c-130", base: "nur-khan", count: n(16, "https://www.globalmilitary.net/air_forces/pak", { estimate: true, note: "20 in all" }) },
    { id: "akinci", name: "Bayraktar Akinci, 65 Squadron", equipment: "akinci", base: "murid", count: r(6, 7, FLEET) },
    { id: "tb2", name: "Bayraktar TB2, 64 Squadron", equipment: "tb2", base: "murid", count: n(24, FLEET) },
    { id: "wing-loong", name: "Wing Loong II, 63 Squadron", equipment: "wing-loong-2", base: "mianwali", count: r(12, 30, FLEET, { estimate: true, note: "About 50 are listed, some of them on order" }) },
    { id: "wing-loong-south", name: "Wing Loong II, south", equipment: "wing-loong-2", base: "bholari", count: r(4, 10, FLEET, { estimate: true, note: "Game position" }) },
    // Missiles, rockets and one-way drones: launchers
    { id: "a100-kharian", name: "A-100 rocket regiment, Kharian", equipment: "a-100", base: "kharian-rockets", count: r(12, 24, ARMY, { estimate: true, note: LAUNCHERS }) },
    { id: "a100-chunian", name: "A-100 rocket regiment, Chunian", equipment: "a-100", base: "chunian-rockets", count: r(12, 24, ARMY, { estimate: true, note: LAUNCHERS }) },
    { id: "fatah1-kharian", name: "Fatah-I regiment, Kharian", equipment: "fatah-1", base: "kharian-rockets", count: r(8, 18, FATAH, { estimate: true, note: `${LAUNCHERS}. Production was speeded up after May 2025` }) },
    { id: "fatah1-chunian", name: "Fatah-I regiment, Chunian", equipment: "fatah-1", base: "chunian-rockets", count: r(8, 18, FATAH, { estimate: true, note: `${LAUNCHERS}. Production was speeded up after May 2025` }) },
    { id: "fatah1-bahawalpur", name: "Fatah-I regiment, Bahawalpur", equipment: "fatah-1", base: "bahawalpur-rockets", count: r(8, 18, FATAH, { estimate: true, note: `${LAUNCHERS}. Production was speeded up after May 2025` }) },
    { id: "fatah2-jhelum", name: "Fatah-II regiment, Jhelum", equipment: "fatah-2", base: "jhelum-rockets", count: r(6, 16, FATAH_PRINT, { estimate: true, note: `${LAUNCHERS}; two missiles on each` }) },
    { id: "fatah2-okara", name: "Fatah-II regiment, Okara", equipment: "fatah-2", base: "okara-rockets", count: r(6, 16, FATAH_PRINT, { estimate: true, note: `${LAUNCHERS}; two missiles on each` }) },
    { id: "fatah2-hyderabad", name: "Fatah-II regiment, Hyderabad", equipment: "fatah-2", base: "hyderabad-rockets", count: r(6, 12, FATAH_PRINT, { estimate: true, note: `${LAUNCHERS}; two missiles on each` }) },
    { id: "fatah4-jhelum", name: "Fatah-IV cruise missile battery, Jhelum", equipment: "fatah-4", base: "jhelum-rockets", count: r(4, 8, FATAH_PRINT, { estimate: true, note: `${LAUNCHERS}. Test-fired; how many are in service is not published` }) },
    { id: "fatah4-okara", name: "Fatah-IV cruise missile battery, Okara", equipment: "fatah-4", base: "okara-rockets", count: r(4, 8, FATAH_PRINT, { estimate: true, note: `${LAUNCHERS}. Test-fired; how many are in service is not published` }) },
    { id: "yiha-jhelum", name: "YIHA-III drone unit, Jhelum", equipment: "yiha-iii", base: "jhelum-rockets", count: r(10, 24, W("YIHA-III"), { estimate: true, note: `${LAUNCHERS}. Hundreds of drones of several types flew in May 2025` }) },
    { id: "yiha-bahawalpur", name: "YIHA-III drone unit, Bahawalpur", equipment: "yiha-iii", base: "bahawalpur-rockets", count: r(10, 24, W("YIHA-III"), { estimate: true, note: `${LAUNCHERS}. Hundreds of drones of several types flew in May 2025` }) },
    { id: "yiha-hyderabad", name: "YIHA-III drone unit, Hyderabad", equipment: "yiha-iii", base: "hyderabad-rockets", count: r(8, 20, W("YIHA-III"), { estimate: true, note: `${LAUNCHERS}. Hundreds of drones of several types flew in May 2025` }) },
    // Air defence
    { id: "hq9p-north", name: "HQ-9/P battery, Rawalpindi", equipment: "hq-9p", base: "rawalpindi-ad", count: r(1, 2, HQ9, { estimate: true, note: "The army has \"a small number\"; how many is not published" }) },
    { id: "hq9p-lahore", name: "HQ-9/P battery, Lahore", equipment: "hq-9p", base: "lahore-ad", count: r(1, 2, HQ9, { estimate: true, note: "The army has \"a small number\"; how many is not published" }) },
    { id: "hq9p-karachi", name: "HQ-9/P battery, Karachi", equipment: "hq-9p", base: "karachi-ad", count: r(1, 2, HQ9, { estimate: true, note: "The army has \"a small number\"; how many is not published" }) },
    { id: "hq9be", name: "Air Force HQ-9BE battery", equipment: "hq-9b", base: "mushaf", count: r(1, 2, HQ9, { estimate: true, note: "How many is not published; the place is a game choice" }) },
    ...([
      ["rawalpindi-ad", "Rawalpindi", 1], ["lahore-ad", "Lahore", 2], ["karachi-ad", "Karachi", 1], ["kharian-rockets", "Kharian", 1], ["jhelum-rockets", "Jhelum", 1],
      ["okara-rockets", "Okara", 1], ["bahawalpur-rockets", "Bahawalpur", 1], ["hyderabad-rockets", "Hyderabad", 1],
    ] as const).map(([base, name, count]) => ({
      id: `ly80-${base}`, name: `LY-80 battery, ${name}`, equipment: "hq-16", base, count: n(count, LY80, { estimate: true, note: "Nine army batteries; the places are a game choice" }),
    })),
    ...([["minhas", "Minhas"], ["rafiqui", "Rafiqui"], ["shahbaz", "Shahbaz"]] as const).map(([base, name]) => ({
      id: `hq16-${base}`, name: `Air Force HQ-16FE battery, ${name}`, equipment: "hq-16", base, count: n(1, LY80, { estimate: true, note: "How many the Air Force has is not published. The game counts them as the older HQ-16" }),
    })),
    ...([
      ["peshawar", "Peshawar"], ["minhas", "Minhas"], ["nur-khan", "Nur Khan"], ["murid", "Murid"], ["mianwali", "Mianwali"], ["mushaf", "Mushaf"], ["rafiqui", "Rafiqui"],
      ["shahbaz", "Shahbaz"], ["bholari", "Bholari"], ["masroor", "Masroor"], ["chunian-rockets", "Chunian"], ["karachi-naval", "Karachi dockyard"],
    ] as const).map(([base, name]) => ({
      id: `fm90-${base}`, name: `FM-90 battery, ${name}`, equipment: "fm-90", base, count: n(1, ARMY, { estimate: true, note: "Number and places are a game choice" }),
    })),
    // Navy
    { id: "tughril", name: "Tughril-class frigates", equipment: "tughril", base: "karachi-naval", count: n(1, NAVY, { estimate: true, note: "Four in all; the split is a game value" }), names: ["PNS Tippu Sultan"] },
    { id: "tughril-sea", name: "Tughril-class frigates at sea", equipment: "tughril", base: "frigates-sea", count: n(2, NAVY, { estimate: true, note: "Four in all; the split is a game value" }), names: ["PNS Tughril", "PNS Taimur"] },
    { id: "tughril-ormara", name: "Tughril-class frigate, Ormara", equipment: "tughril", base: "ormara", count: n(1, NAVY, { estimate: true, note: "Four in all; the split is a game value" }), names: ["PNS Shah Jahan"] },
    { id: "zulfiquar", name: "Zulfiquar-class frigates", equipment: "zulfiquar", base: "karachi-naval", count: n(2, NAVY, { estimate: true, note: "Four in all; the split is a game value" }), names: ["PNS Shamsheer", "PNS Saif"] },
    { id: "zulfiquar-sea", name: "Zulfiquar-class frigate at sea", equipment: "zulfiquar", base: "frigates-sea", count: n(1, NAVY, { estimate: true, note: "Four in all; the split is a game value" }), names: ["PNS Zulfiquar"] },
    { id: "zulfiquar-ormara", name: "Zulfiquar-class frigate, Ormara", equipment: "zulfiquar", base: "ormara", count: n(1, NAVY, { estimate: true, note: "Four in all; the split is a game value" }), names: ["PNS Aslat"] },
    { id: "babur", name: "Babur-class corvettes", equipment: "babur-corvette", base: "karachi-naval", count: n(2, NAVY), names: ["PNS Babur", "PNS Khaibar"] },
    { id: "azmat", name: "Azmat-class missile boats", equipment: "azmat", base: "karachi-naval", count: n(4, NAVY), names: ["PNS Azmat", "PNS Dehshat", "PNS Himmat", "PNS Haibat"] },
    { id: "zarb", name: "Coastal missile launchers (Zarb)", equipment: "zarb", base: "coast-karachi", count: r(4, 12, ZARB, { estimate: true, note: "Game estimate: the number is not published" }) },
    { id: "ssk-makran", name: "Agosta 90B-class submarine at sea", equipment: "agosta-90b", base: "ssk-makran", count: n(1, AGOSTA, { estimate: true, note: "Game estimate: three in all" }) },
    { id: "agosta", name: "Agosta 90B-class submarine, Karachi", equipment: "agosta-90b", base: "karachi-naval", count: n(1, AGOSTA, { estimate: true, note: "Game estimate: three in all, one of them at sea, one in repair. Two older Agosta 70s are left out" }) },
    { id: "hangor", name: "Hangor-class submarine, Karachi", names: ["PNS Hangor"], equipment: "hangor", base: "karachi-naval", count: n(1, W("Hangor-class_submarine"), { note: "The first of eight, in service since 2026" }) },
    // Sea patrol
    { id: "p3c", name: "P-3C Orion sea patrol", equipment: "p-3c", base: "masroor", count: r(2, 4, W("Lockheed_P-3_Orion"), { estimate: true, note: "At home at the naval air station Mehran, also in Karachi; how many still fly is not published" }) },
    // Satellites
    { id: "satellites", name: "PRSS-1 and PRSC-EO photo satellites", equipment: "prss-1", base: "ad-command", count: n(1, W("Space_and_Upper_Atmosphere_Research_Commission"), { estimate: true, note: "The game counts the group as one. Where the military gets the pictures is not published: a game position" }) },
    ...PAK_ARMY.units,
  ],
  stocks: [
    { equipment: "a-100", count: r(400, 900, ARMY, { estimate: true, note: "More than 450 are listed" }) },
    { equipment: "fatah-1", count: r(300, 900, FATAH, { estimate: true, note: TOTAL }) },
    { equipment: "fatah-2", count: r(100, 300, FATAH_PRINT, { estimate: true, note: TOTAL }) },
    { equipment: "fatah-4", count: r(40, 120, FATAH_PRINT, { estimate: true, note: TOTAL }) },
    { equipment: "yiha-iii", count: r(300, 900, W("YIHA-III"), { estimate: true, note: TOTAL }) },
    { equipment: "cm-400akg", count: r(60, 120, W("CM-400AKG"), { estimate: true, note: "60 bought in 2017 and 2018; more since then is a guess" }) },
    { equipment: "mar-1", count: r(60, 100, W("MAR-1"), { estimate: true, note: "100 bought from 2008" }) },
    { equipment: "h-4", count: r(50, 150, W("H-4_SOW"), { estimate: true, note: TOTAL }) },
    { equipment: "rek", count: r(200, 600, "https://quwa.org/daily-news/pakistan-integrates-jf-17-stand-off-range-weapon-gids-rek/", { estimate: true, note: TOTAL }) },
    { equipment: "ls-6", count: r(50, 200, W("Chengdu_J-10"), { estimate: true, note: `${TOTAL}. For the J-10CE` }) },
    { equipment: "gbu-31", count: r(100, 300, W("Joint_Direct_Attack_Munition"), { estimate: true, note: `${TOTAL}. For the F-16s; Pakistan is listed as a user` }) },
    { equipment: "cm-302", count: n(16, W("Tughril-class_frigate"), { estimate: true, note: "Four on each of four frigates" }) },
    { equipment: "zarb", count: r(20, 80, ZARB, { estimate: true, note: TOTAL }) },
    { equipment: "yj-83", count: r(80, 120, NAVY, { estimate: true, note: "C-802: eight on each older frigate and missile boat" }) },
    { equipment: "harpoon", count: r(10, 40, W("Harpoon_(missile)"), { estimate: true, note: `${TOTAL}. For the P-3C` }) },
    { equipment: "hq-9p", count: r(50, 140, HQ9, { estimate: true, note: ROUNDS }) },
    { equipment: "hq-9b", count: r(16, 60, HQ9, { estimate: true, note: ROUNDS }) },
    { equipment: "hq-16", count: r(360, 700, LY80, { estimate: true, note: ROUNDS }) },
    { equipment: "fm-90", count: r(300, 700, ARMY, { estimate: true, note: ROUNDS }) },
    { equipment: "hhq-16", count: n(128, W("Tughril-class_frigate"), { note: "32 on each of four frigates" }) },
    { equipment: "fm-90n", count: r(48, 120, W("Zulfiquar-class_frigate"), { estimate: true, note: "8 ready on each ship, some more inside" }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "fatah-1", perDay: n(1, FATAH, { estimate: true, note: "Game estimate: production was speeded up after May 2025, no rate is published" }) },
    { equipment: "fatah-2", perDay: n(0.3, FATAH_PRINT, { estimate: true, note: "Game estimate: no rate is published" }) },
    { equipment: "yiha-iii", perDay: r(2, 8, W("YIHA-III"), { estimate: true, note: "Game estimate: made in Pakistan with Turkey, no rate is published" }) },
  ],
  strengths: [
    "A rocket force under one command, with rockets, ballistic missiles and cruise missiles: it reaches every Indian base near the border within minutes.",
    "J-10C fighters, F-16s and nine flying radars, joined by data links and trained to work as one team.",
    "Hundreds of cheap one-way drones, which use up expensive interceptors.",
    "Many air bases and forward bases, so aircraft can spread out. In 2025 the runway at Mushaf was repaired within hours.",
    "Short distances: aircraft and missiles need no tankers.",
  ],
  weaknesses: [
    "The country is narrow: almost all its bases lie within 400 km of India, in reach of the BrahMos.",
    "Its air defence was made to stop aircraft. Against fast cruise missiles that fly low it reaches only about 25 km.",
    "About half as many fighters as India, and a third of them are old Mirages and F-7s.",
    "A small navy, with one large port, Karachi.",
    "Part of the army and air force is tied down by the fighting on the border with Afghanistan since February 2026.",
  ],
  doctrine: [
    "Answers every strike, quickly and with force of the same kind, so that a longer war looks costly.",
    "Drones first to find and tire the air defence, then rockets and missiles together.",
    "Aims at air bases, S-400 batteries, BrahMos launchers and supply stores near the border.",
    "Spreads its aircraft over many bases and moves its launchers after they fire.",
    "Keeps the navy near the coast, to guard Karachi.",
  ],
  playbook: {
    posture: "answer", submarines: { answerH: 1, gapH: 8, most: 3 }, scouts: 2, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 3, saveBelow: 0.5,
    waves: { answerH: 1, gapH: 6, share: 0.35, targets: 3, dronesFirstMin: 15, reserve: 0.2 },
    air: { gapH: 6, baseGapH: 6, groups: 1, maxRisk: 0.25 },
    boats: { answerH: 2, gapH: 12, flotillas: 2 },
    ground: { from: 1.5, most: 1, answerH: 12 },
    wants: { front: 1, air: 3, "air-defence": 2, missile: 2.5, naval: 1, command: 1, army: 1, ships: 1.5 },
    guards: ["air", "missile", "command"],
  },
  politics: { stays: true, support: 100, why: "It fights this war on its own." },
  network: {
    joins: "Pakistan's air defence network", aircraftLink: true,
    how: "The Air Defence Command in Rawalpindi joins its radars and flying radars in one picture, through four regional sectors. Its own data link, Link 17, brings the picture to the JF-17 and other fighters; the F-16s use the American Link 16.",
    source: LINK17,
    post: { base: "PAK:ad-command", what: "Joins radars, flying radars and batteries in one picture and guides the fighters. In reality four regional sectors work under it; in the game the network hangs on this one.", ifCut: "alone", source: ADC, estimate: true },
    estimate: true,
  },
  sinceThen: [
    "7 to 10 May 2025: India struck in Pakistan after an attack that killed 26 people in Pahalgam in Kashmir; Pakistan denied any part in it. Both sides fired missiles and drones at each other's air bases for four days, until a ceasefire. Each side gives very different figures for its own and the other's losses.",
    "Pakistan struck Indian bases with Fatah rockets, CM-400AKG missiles and hundreds of drones. Several of its own air bases were hit; the runway at Mushaf was open again within hours.",
    "August 2025: the Army Rocket Force Command was set up, with only conventional missiles. In October and November 2026 it test-fired longer-range versions.",
    "Since 21 February 2026 Pakistan also fights on the border with Afghanistan, less heavily now.",
    "December 2026: tension again. Indian border forces killed a Pakistani man, and both countries called in each other's diplomats on 20 and 21 December.",
    "The war in the game did not happen. It starts from this situation.",
  ],
  sources: [
    { title: "2025 India-Pakistan conflict (Wikipedia)", url: WAR25, date: D },
    { title: "Scramble: Pakistan Air Force squadrons and their bases", url: SQ, date: D },
    { title: "Active Pakistan Air Force aircraft (Wikipedia, with IISS 2025)", url: FLEET, date: D },
    { title: "Pakistan Air Force bases, positions (Wikipedia)", url: BASES, date: D },
    { title: "Active Pakistan Navy ships (Wikipedia)", url: NAVY, date: D },
    { title: "Equipment of the Pakistan Army (Wikipedia)", url: ARMY, date: D },
    { title: "Army Rocket Force Command (Wikipedia)", url: ARFC, date: D },
    { title: "ThePrint, 30 Nov 2026: the rocket force and its Fatah missiles", url: FATAH_PRINT, date: D },
    { title: "Times of Islamabad, 13 Dec 2026: the Fatah family", url: FATAH_TOI, date: D },
    { title: "Quwa: HQ-9 in Pakistan", url: HQ9, date: D },
    { title: "Quwa: LY-80 in Pakistan", url: LY80, date: D },
    { title: "Times of Islamabad, 13 Dec 2026: firing exercises in the Arabian Sea", url: NAVY_DRILL, date: D },
    { title: "2026 Afghanistan-Pakistan war (Wikipedia)", url: AFGHAN, date: D },
    { title: "Al Jazeera, 21 Dec 2026: diplomatic tension after a death at the border", url: DEC21, date: D },
  ],
  approved: "2026-12-26",
};
