import { IND_ARMY } from "../armies/south-asia";
import { n as num, r as span } from "../sourced";
import type { CountryForces } from "./schema";
import { TODAY, W } from "./sources";

/**
 * India on 20 Dec 2026, for the war between India and Pakistan (roadmap step 12). Read 25 Dec 2026.
 * Aircraft: the squadrons and their bases as listed on Wikipedia, with 13 to 18 aircraft in each; the
 * totals (258 Su-30MKI, 36 Rafale and so on) are published, how many each base has is not. Rockets and
 * missiles: the regiments are published, where they stand is not, so their places here are game positions.
 *
 * Left out: everything reported to carry nuclear warheads (Agni, Prithvi, Nirbhay, the nuclear submarines), the
 * Eastern Fleet, most of the army and the bases far from this war.
 */
const D = "2026-12-25";
type Opts = Parameters<typeof num>[2];
const n = (v: number, s: string, o: Opts = {}) => num(v, s, { date: D, ...o });
const r = (lo: number, hi: number, s: string, o: Omit<NonNullable<Opts>, "range"> = {}) => span(lo, hi, s, { date: D, ...o });

const SQ = W("List_of_active_Indian_Air_Force_aircraft_squadrons");
const FLEET = W("List_of_active_Indian_military_aircraft");
const STATIONS = W("List_of_Indian_Air_Force_stations");
const NAVY = W("List_of_active_Indian_Navy_ships");
const ARMY = W("List_of_equipment_of_the_Indian_Army");
const WAR25 = W("2025_India%E2%80%93Pakistan_conflict");
const BRAHMOS = W("BrahMos");
const S400 = W("S-400_missile_system");
const BARAK = W("Barak_8");
const AKASH = W("Akash_(missile)");
const PINAKA = W("Pinaka_multi-barrel_rocket_launcher");
const NET = W("Air_Force_Network");
const MADE = "https://idrw.org/brahmos-inventory-in-indian-armed-forces-set-to-surpass-1500-units-new-lucknow-plant-to-boost-annual-production-to-300-missiles/";
const SHIPS20 = "https://newsonair.gov.in/indian-navy-deploys-20-ships-in-western-arabian-sea-to-ensure-safe-transit-of-trade-amid-ongoing-west-asia-crisis/";
const KALVARI = W("Kalvari-class_submarine_(2015)");
const DEC21 = "https://www.aljazeera.com/news/2026/12/21/killing-of-pakistani-man-by-india-border-forces-deepens-diplomatic-tensions";

const PER = "Game estimate: 13 to 18 aircraft in a squadron; the total for the type is published, the share of each base is not";
const GAME_PLACE = "Game position. Where the regiments stand is not published.";
const TOTAL = "Game estimate: stocks are secret";
const ROUNDS = "Game estimate: about one and a half to three full loads; stocks are secret";
const FIELD = "Runway position, from the list of Air Force stations.";

export const IND: CountryForces = {
  id: "IND",
  mapId: "356",
  name: "India",
  forces: "Indian Armed Forces (Air Force, Army, Navy)",
  asOf: TODAY,
  summary:
    "One of the largest armed forces in the world. About 260 Su-30MKI fighters are the backbone of its air force, " +
    "and its BrahMos cruise missile, fired from trucks, ships and fighters, is too fast for most air defence. " +
    "S-400 batteries watch far into Pakistan, and its navy is much larger than Pakistan's. But it has fewer fighter " +
    "squadrons than it plans for, and must keep part of them facing China.",
  bases: [
    // Air bases facing Pakistan, north to south
    { id: "srinagar", name: "Srinagar Air Force Station", lat: 33.994, lon: 74.765, kind: "air", source: STATIONS, note: FIELD },
    { id: "awantipur", name: "Awantipur Air Force Station", lat: 33.877, lon: 74.976, kind: "air", source: STATIONS, note: FIELD },
    { id: "udhampur", name: "Udhampur Air Force Station", lat: 32.912, lon: 75.154, kind: "air", source: STATIONS, note: `${FIELD} Lightly damaged in May 2025.` },
    { id: "pathankot", name: "Pathankot Air Force Station", lat: 32.237, lon: 75.633, kind: "air", source: STATIONS, note: `${FIELD} Lightly damaged in May 2025.` },
    { id: "adampur", name: "Adampur Air Force Station", lat: 31.435, lon: 75.757, kind: "air", source: STATIONS, note: `${FIELD} Pakistan fired at the S-400 here in May 2025.` },
    { id: "halwara", name: "Halwara Air Force Station", lat: 30.748, lon: 75.633, kind: "air", source: STATIONS, note: FIELD },
    { id: "ambala", name: "Ambala Air Force Station", lat: 30.371, lon: 76.818, kind: "air", source: STATIONS, note: FIELD },
    { id: "bathinda", name: "Bathinda (Bhisiana) Air Force Station", lat: 30.269, lon: 74.757, kind: "air", source: STATIONS, note: FIELD },
    { id: "sirsa", name: "Sirsa Air Force Station", lat: 29.563, lon: 75.005, kind: "air", source: STATIONS, note: FIELD },
    { id: "suratgarh", name: "Suratgarh Air Force Station", lat: 29.388, lon: 73.904, kind: "air", source: STATIONS, note: FIELD },
    { id: "nal", name: "Nal (Bikaner) Air Force Station", lat: 28.073, lon: 73.207, kind: "air", source: STATIONS, note: FIELD },
    { id: "jodhpur", name: "Jodhpur Air Force Station", lat: 26.251, lon: 73.048, kind: "air", source: STATIONS, note: FIELD },
    { id: "jaisalmer", name: "Jaisalmer Air Force Station", lat: 26.889, lon: 70.864, kind: "air", source: STATIONS, note: FIELD },
    { id: "uttarlai", name: "Uttarlai (Barmer) Air Force Station", lat: 25.813, lon: 71.482, kind: "air", source: STATIONS, note: FIELD },
    { id: "bhuj", name: "Bhuj Air Force Station", lat: 23.288, lon: 69.67, kind: "air", source: STATIONS, note: `${FIELD} Lightly damaged in May 2025.` },
    { id: "naliya", name: "Naliya Air Force Station", lat: 23.22, lon: 68.9, kind: "air", source: STATIONS, note: FIELD },
    { id: "jamnagar", name: "Jamnagar Air Force Station", lat: 22.466, lon: 70.011, kind: "air", source: STATIONS, note: FIELD },
    // Air bases farther back
    { id: "hindon", name: "Hindon Air Force Station (Delhi)", lat: 28.708, lon: 77.359, kind: "air", source: STATIONS, note: FIELD },
    { id: "agra", name: "Agra Air Force Station", lat: 27.158, lon: 77.961, kind: "air", source: STATIONS, note: FIELD },
    { id: "gwalior", name: "Gwalior (Maharajpur) Air Force Station", lat: 26.293, lon: 78.228, kind: "air", source: STATIONS, note: FIELD },
    { id: "bareilly", name: "Bareilly Air Force Station", lat: 28.423, lon: 79.447, kind: "air", source: STATIONS, note: FIELD },
    { id: "gorakhpur", name: "Gorakhpur Air Force Station", lat: 26.739, lon: 83.449, kind: "air", source: STATIONS, note: FIELD },
    { id: "pune", name: "Pune (Lohegaon) Air Force Station", lat: 18.582, lon: 73.919, kind: "air", source: STATIONS, note: FIELD },
    { id: "sulur", name: "Sulur Air Force Station", lat: 11.014, lon: 77.16, kind: "air", source: STATIONS, note: FIELD },
    { id: "thanjavur", name: "Thanjavur Air Force Station", lat: 10.722, lon: 79.101, kind: "air", source: STATIONS, note: FIELD },
    { id: "hasimara", name: "Hasimara Air Force Station", lat: 26.698, lon: 89.369, kind: "air", source: STATIONS, note: `${FIELD} In the east, facing China.` },
    { id: "tezpur", name: "Tezpur Air Force Station", lat: 26.712, lon: 92.787, kind: "air", source: STATIONS, note: `${FIELD} In the east, facing China.` },
    // Navy
    { id: "mumbai", name: "Mumbai naval dockyard", lat: 18.929, lon: 72.841, kind: "naval", source: W("Naval_Dockyard_(Mumbai)") },
    { id: "karwar", name: "INS Kadamba (Karwar)", lat: 14.764, lon: 74.128, kind: "naval", source: W("INS_Kadamba") },
    { id: "goa", name: "INS Hansa (Goa)", lat: 15.381, lon: 73.831, kind: "air", source: W("INS_Hansa") },
    { id: "rajali", name: "INS Rajali (Arakkonam)", lat: 13.071, lon: 79.691, kind: "air", source: W("INS_Rajali") },
    { id: "vikrant-csg", name: "INS Vikrant carrier group", lat: 18.6, lon: 69.2, kind: "naval", atSea: true, source: SHIPS20, note: "Game position. In December 2026 the navy had 20 ships out in the western Arabian Sea; where the carrier was is not published. In May 2025 it sailed with its group in this sea." },
    { id: "western-fleet", name: "Destroyers and frigates off the Gulf of Kutch", lat: 21.3, lon: 67.7, kind: "naval", atSea: true, source: SHIPS20, note: "Game position. In December 2026 the navy had 20 ships out in the western Arabian Sea; where they were is not published." },
    { id: "ssk-kutch", name: "Submarine off the Gulf of Kutch", lat: 22.6, lon: 67.2, kind: "naval", atSea: true, source: KALVARI, note: "Game position: where submarines are is secret." },
    // Missiles and rockets
    { id: "beas", name: "BrahMos and rocket units, Beas area", lat: 31.55, lon: 75.33, kind: "missile", source: WAR25, note: `${GAME_PLACE} Pakistan said in May 2025 that it had hit a BrahMos store at Beas; India denied it.` },
    { id: "nagrota", name: "Rocket units, Nagrota area", lat: 32.8, lon: 74.92, kind: "missile", source: WAR25, note: GAME_PLACE },
    { id: "faridkot", name: "Rocket units, Faridkot area", lat: 30.68, lon: 74.78, kind: "missile", source: ARMY, note: GAME_PLACE },
    { id: "bikaner-missiles", name: "BrahMos and rocket units, Bikaner area", lat: 28.35, lon: 73.45, kind: "missile", source: ARMY, note: GAME_PLACE },
    { id: "barmer-missiles", name: "BrahMos and drone units, Barmer area", lat: 25.95, lon: 71.7, kind: "missile", source: ARMY, note: GAME_PLACE },
    { id: "kutch-missiles", name: "BrahMos and drone units, Kutch", lat: 23.35, lon: 70.15, kind: "missile", source: BRAHMOS, note: `${GAME_PLACE} The Air Force has BrahMos on trucks as well.` },
    // Command
    { id: "iaccs", name: "Air command and control centre, Barnala", lat: 30.37, lon: 75.55, kind: "command", source: NET, note: "One of five centres of the Air Force's control network. The town is published, the place is not: approximate." },
    { id: "hassan", name: "Satellite control centre, Hassan", lat: 13.072, lon: 76.099, kind: "command", source: W("Master_Control_Facility"), note: "India's main centre for steering satellites. Which one receives military pictures is not published: a game choice." },
    ...IND_ARMY.bases,
  ],
  units: [
    // Fighters
    { id: "su30-halwara", name: "Su-30MKI, 220 and 221 Squadrons", equipment: "su-30mki", base: "halwara", count: n(34, SQ, { estimate: true, note: PER }) },
    { id: "su30-sirsa", name: "Su-30MKI, 15 Squadron", equipment: "su-30mki", base: "sirsa", count: n(17, SQ, { estimate: true, note: PER }) },
    { id: "su30-jodhpur", name: "Su-30MKI, 31 Squadron", equipment: "su-30mki", base: "jodhpur", count: n(17, SQ, { estimate: true, note: PER }) },
    { id: "su30-uttarlai", name: "Su-30MKI, 4 Squadron", equipment: "su-30mki", base: "uttarlai", count: n(17, SQ, { estimate: true, note: PER }) },
    { id: "su30-pune", name: "Su-30MKI, 20 and 30 Squadrons", equipment: "su-30mki", base: "pune", count: n(34, SQ, { estimate: true, note: PER }) },
    { id: "su30-bareilly", name: "Su-30MKI, 8 and 24 Squadrons", equipment: "su-30mki", base: "bareilly", count: n(34, SQ, { estimate: true, note: PER }) },
    { id: "su30-thanjavur", name: "Su-30MKI, 222 Squadron", equipment: "su-30mki", base: "thanjavur", count: n(17, SQ, { estimate: true, note: `${PER}. The first squadron with BrahMos` }) },
    { id: "su30-east", name: "Su-30MKI, 2 and 106 Squadrons", equipment: "su-30mki", base: "tezpur", count: n(34, SQ, { estimate: true, note: `${PER}. Facing China` }) },
    { id: "rafale-ambala", name: "Rafale, 17 Squadron", equipment: "rafale", base: "ambala", count: n(18, SQ, { note: "36 in two squadrons" }) },
    { id: "rafale-hasimara", name: "Rafale, 101 Squadron", equipment: "rafale", base: "hasimara", count: n(18, SQ, { note: "36 in two squadrons. In May 2025 most of these were moved west" }) },
    { id: "mirage", name: "Mirage 2000, 1, 7 and 9 Squadrons", equipment: "mirage-2000", base: "gwalior", count: n(44, FLEET, { estimate: true, note: "46 in all, 10 of them two-seat trainers" }) },
    { id: "mig29-adampur", name: "MiG-29UPG, 28 and 47 Squadrons", equipment: "mig-29upg", base: "adampur", count: n(36, SQ, { estimate: true, note: PER }) },
    { id: "mig29-srinagar", name: "MiG-29UPG, 223 Squadron", equipment: "mig-29upg", base: "srinagar", count: n(18, SQ, { estimate: true, note: PER }) },
    { id: "jaguar-ambala", name: "Jaguar, 5 and 14 Squadrons", equipment: "jaguar", base: "ambala", count: n(28, SQ, { estimate: true, note: PER }) },
    { id: "jaguar-jamnagar", name: "Jaguar, 6 and 224 Squadrons", equipment: "jaguar", base: "jamnagar", count: n(28, SQ, { estimate: true, note: PER }) },
    { id: "jaguar-gorakhpur", name: "Jaguar, 16 and 27 Squadrons", equipment: "jaguar", base: "gorakhpur", count: n(28, SQ, { estimate: true, note: PER }) },
    { id: "tejas-naliya", name: "Tejas Mk1, 18 Squadron", equipment: "tejas", base: "naliya", count: n(16, SQ, { estimate: true, note: PER }) },
    { id: "tejas-sulur", name: "Tejas Mk1, 45 Squadron", equipment: "tejas", base: "sulur", count: n(16, SQ, { estimate: true, note: PER }) },
    // Support aircraft and drones
    { id: "a50", name: "A-50EI flying radars, 50 Squadron", equipment: "a-50ei", base: "agra", count: n(3, FLEET) },
    { id: "netra", name: "Netra flying radars, 200 Squadron", equipment: "netra", base: "bathinda", count: n(3, FLEET, { note: "Moved back from the border in a war" }) },
    { id: "il78", name: "Il-78MKI tankers, 78 Squadron", equipment: "il-78", base: "agra", count: n(6, FLEET) },
    { id: "kc135", name: "KC-135R tanker (leased)", equipment: "kc-135r", base: "agra", count: n(1, FLEET, { note: "leased with its crew, for training" }) },
    { id: "c17", name: "C-17A transport squadron", equipment: "c-17a", base: "hindon", count: n(11, FLEET) },
    { id: "c130", name: "C-130J transport squadron", equipment: "c-130", base: "hindon", count: n(12, FLEET) },
    { id: "heron-north", name: "Heron drones, Kashmir", equipment: "heron", base: "awantipur", count: r(8, 16, FLEET, { estimate: true, note: "About 80 in all three services, 9 of them the new Mark 2; the split is a game value" }) },
    { id: "heron-west", name: "Heron drones, Rajasthan", equipment: "heron", base: "nal", count: r(8, 16, FLEET, { estimate: true, note: "About 80 in all three services; the split is a game value" }) },
    { id: "heron-kutch", name: "Heron drones, Kutch", equipment: "heron", base: "bhuj", count: r(6, 12, FLEET, { estimate: true, note: "About 80 in all three services; the split is a game value" }) },
    // Missiles, rockets and one-way drones: launchers
    { id: "brahmos-beas", name: "BrahMos regiment, Punjab", equipment: "brahmos-land", base: "beas", count: n(5, BRAHMOS, { estimate: true, note: "A regiment has 5 launchers with 3 missiles each. Four regiments, at least one of them in the east" }) },
    { id: "brahmos-bikaner", name: "BrahMos regiment, north Rajasthan", equipment: "brahmos-land", base: "bikaner-missiles", count: n(5, BRAHMOS, { estimate: true, note: "A regiment has 5 launchers with 3 missiles each" }) },
    { id: "brahmos-barmer", name: "BrahMos regiment, south Rajasthan", equipment: "brahmos-land", base: "barmer-missiles", count: n(5, BRAHMOS, { estimate: true, note: "A regiment has 5 launchers with 3 missiles each" }) },
    { id: "brahmos-iaf", name: "Air Force BrahMos squadron", equipment: "brahmos-land", base: "kutch-missiles", count: r(2, 6, BRAHMOS, { estimate: true, note: "The Air Force has launchers on trucks too; how many is not published" }) },
    { id: "smerch-north", name: "Smerch regiment, Jammu", equipment: "smerch", base: "nagrota", count: n(14, ARMY, { estimate: true, note: "42 launchers in three regiments" }) },
    { id: "smerch-punjab", name: "Smerch regiment, Punjab", equipment: "smerch", base: "faridkot", count: n(14, ARMY, { estimate: true, note: "42 launchers in three regiments" }) },
    { id: "pinaka-north", name: "Pinaka regiment, Jammu", equipment: "pinaka", base: "nagrota", count: n(18, PINAKA, { estimate: true, note: "18 launchers in a regiment; seven regiments in March 2026" }) },
    { id: "pinaka-punjab", name: "Pinaka regiment, Punjab", equipment: "pinaka", base: "beas", count: n(18, PINAKA, { estimate: true, note: "18 launchers in a regiment; seven regiments in March 2026" }) },
    { id: "pinaka-south", name: "Pinaka regiment, Punjab border", equipment: "pinaka", base: "faridkot", count: n(18, PINAKA, { estimate: true, note: "18 launchers in a regiment; seven regiments in March 2026" }) },
    { id: "harop-punjab", name: "Harop drone unit, Punjab", equipment: "harop", base: "beas", count: r(8, 16, W("IAI_Harop"), { estimate: true, note: `${TOTAL}; launchers` }) },
    { id: "harop-rajasthan", name: "Harop drone unit, Rajasthan", equipment: "harop", base: "barmer-missiles", count: r(6, 12, W("IAI_Harop"), { estimate: true, note: `${TOTAL}; launchers` }) },
    { id: "harop-kutch", name: "Harop drone unit, Kutch", equipment: "harop", base: "kutch-missiles", count: r(4, 8, W("IAI_Harop"), { estimate: true, note: `${TOTAL}; launchers` }) },
    { id: "sky-north", name: "SkyStriker drone unit, Jammu", equipment: "skystriker", base: "nagrota", count: r(8, 16, ARMY, { estimate: true, note: "More than 100 drones bought in 2021; launchers are a game value" }) },
    // Air defence
    { id: "s400-punjab", name: "S-400 squadron, Punjab", equipment: "s-400", base: "adampur", count: n(2, S400, { note: "Two batteries" }) },
    { id: "s400-gujarat", name: "S-400 squadron, Gujarat", equipment: "s-400", base: "bhuj", count: n(2, S400, { note: "Two batteries" }) },
    { id: "s400-rajasthan", name: "S-400 squadron, Rajasthan", equipment: "s-400", base: "nal", count: n(2, S400, { estimate: true, note: "The fourth squadron, delivered in 2026. The state is published, the place is a game choice" }) },
    { id: "s400-east", name: "S-400 squadron, east", equipment: "s-400", base: "hasimara", count: n(2, S400, { estimate: true, note: "Near Siliguri, facing China" }) },
    { id: "mrsam-jaisalmer", name: "MRSAM squadron, Jaisalmer", equipment: "mrsam", base: "jaisalmer", count: n(2, BARAK, { estimate: true, note: "Two firing units in a squadron" }) },
    { id: "mrsam-adampur", name: "MRSAM squadron, Adampur", equipment: "mrsam", base: "adampur", count: n(2, BARAK, { estimate: true, note: "Two firing units in a squadron" }) },
    { id: "mrsam-sirsa", name: "MRSAM squadron, Sirsa", equipment: "mrsam", base: "sirsa", count: n(2, BARAK, { estimate: true, note: "Two firing units in a squadron" }) },
    { id: "mrsam-army", name: "Army MRSAM regiment, Jammu", equipment: "mrsam", base: "udhampur", count: n(2, BARAK, { estimate: true, note: "Game position; 40 launchers in five regiments, most of them facing China" }) },
    ...([
      ["srinagar", "Srinagar"], ["pathankot", "Pathankot"], ["halwara", "Halwara"], ["ambala", "Ambala"], ["bathinda", "Bathinda"], ["suratgarh", "Suratgarh"], ["jodhpur", "Jodhpur"], ["gwalior", "Gwalior"], ["pune", "Pune"],
    ] as const).map(([base, name]) => ({
      id: `akash-${base}`, name: `Akash squadron, ${name}`, equipment: "akash", base,
      count: n(2, AKASH, { estimate: true, note: "Two batteries of four launchers. 15 squadrons, six of them in the east; only Gwalior and Pune are published among those in the west" }),
    })),
    ...([["awantipur", "Awantipur"], ["uttarlai", "Uttarlai"], ["naliya", "Naliya"], ["jamnagar", "Jamnagar"]] as const).map(([base, name]) => ({
      id: `spyder-${base}`, name: `SPYDER battery, ${name}`, equipment: "spyder", base,
      count: n(1, W("SPYDER"), { estimate: true, note: "18 systems bought; the places are a game choice" }),
    })),
    // Navy
    { id: "vikrant", name: "Aircraft carrier", equipment: "vikrant", base: "vikrant-csg", count: n(1, NAVY), names: ["INS Vikrant"] },
    { id: "vikrant-destroyers", name: "Destroyers with the carrier", equipment: "kolkata", base: "vikrant-csg", count: n(3, NAVY, { estimate: true, note: "Which ships sail with it changes" }), names: ["INS Mormugao", "INS Chennai", "INS Surat"] },
    { id: "vikrant-frigates", name: "Frigates with the carrier", equipment: "talwar", base: "vikrant-csg", count: n(2, NAVY, { estimate: true, note: "Which ships sail with it changes" }), names: ["INS Tushil", "INS Tamal"] },
    { id: "vikrant-air", name: "MiG-29K on INS Vikrant", equipment: "mig-29k", base: "vikrant-csg", count: r(12, 18, W("INS_Vikrant_(2013)"), { estimate: true }) },
    { id: "destroyers", name: "Western Fleet destroyers", equipment: "kolkata", base: "mumbai", count: n(2, NAVY, { estimate: true, note: "Which ships are at sea changes" }), names: ["INS Visakhapatnam", "INS Imphal"] },
    { id: "destroyers-sea", name: "Western Fleet destroyers at sea", equipment: "kolkata", base: "western-fleet", count: n(2, NAVY, { estimate: true, note: "Which ships are at sea changes" }), names: ["INS Kolkata", "INS Kochi"] },
    { id: "frigates", name: "Western Fleet frigates", equipment: "talwar", base: "mumbai", count: n(5, NAVY, { estimate: true, note: "Which ships are at sea changes" }), names: ["INS Trishul", "INS Tabar", "INS Teg", "INS Tarkash", "INS Trikand"] },
    { id: "frigates-sea", name: "Western Fleet frigate at sea", equipment: "talwar", base: "western-fleet", count: n(1, NAVY, { estimate: true, note: "Which ships are at sea changes" }), names: ["INS Talwar"] },
    { id: "veer", name: "Missile corvettes, Mumbai", equipment: "veer", base: "mumbai", count: n(7, NAVY) },
    { id: "ssk-kutch", name: "Kalvari-class submarine at sea", equipment: "kalvari", base: "ssk-kutch", count: n(1, KALVARI, { estimate: true, note: "Game estimate: six in all" }) },
    { id: "kalvari", name: "Kalvari-class submarines, Mumbai", equipment: "kalvari", base: "mumbai", count: r(2, 4, KALVARI, { estimate: true, note: "Game estimate: six in all, one of them at sea, some in repair" }) },
    { id: "shishumar", name: "Shishumar-class submarines, Mumbai", equipment: "shishumar", base: "mumbai", count: r(1, 3, W("Shishumar-class_submarine"), { estimate: true, note: "Game estimate: four in all, some in repair" }) },
    { id: "sindhughosh", name: "Sindhughosh-class submarines, Mumbai", equipment: "kilo", base: "mumbai", count: r(1, 2, W("Sindhughosh-class_submarine"), { estimate: true, note: "Game estimate: six are left, split between Mumbai and the east coast" }) },
    { id: "vikramaditya", name: "Aircraft carrier in port", equipment: "vikramaditya", base: "karwar", count: n(1, NAVY), names: ["INS Vikramaditya"] },
    { id: "mig29k-goa", name: "MiG-29K, naval air base Goa", equipment: "mig-29k", base: "goa", count: r(16, 24, W("Indian_Naval_Air_Arm"), { estimate: true, note: "About 40 in all, less those on the carrier" }) },
    { id: "p8-goa", name: "P-8I sea patrol, Goa", equipment: "p-8a", base: "goa", count: n(4, W("Indian_Naval_Air_Arm"), { estimate: true, note: "12 in all, in two squadrons. The Indian version is almost the same as the P-8A" }) },
    { id: "p8-rajali", name: "P-8I sea patrol, Rajali", equipment: "p-8a", base: "rajali", count: n(8, W("Indian_Naval_Air_Arm"), { estimate: true, note: "12 in all, in two squadrons" }) },
    // Satellites
    { id: "cartosat", name: "Cartosat-3 and Cartosat-2 series", equipment: "cartosat", base: "hassan", count: n(1, W("Cartosat-3"), { note: "The game counts the group as one" }) },
    { id: "risat", name: "RISAT-2B and 2BR1", equipment: "risat", base: "hassan", count: n(1, W("RISAT-2BR1"), { note: "The game counts the group as one" }) },
    { id: "emisat", name: "EMISAT", equipment: "emisat", base: "hassan", count: n(1, W("EMISAT")) },
    ...IND_ARMY.units,
  ],
  stocks: [
    { equipment: "brahmos-land", count: r(200, 340, BRAHMOS, { estimate: true, note: "65 to 100 missiles in a regiment; three regiments and the Air Force's launchers" }) },
    { equipment: "brahmos-ship", count: n(112, BRAHMOS, { note: "16 on each of seven destroyers" }) },
    { equipment: "brahmos-antiship", count: r(80, 140, BRAHMOS, { estimate: true, note: "8 on each frigate, some for the corvettes" }) },
    { equipment: "brahmos-a", count: r(80, 200, BRAHMOS, { estimate: true, note: "15 to 18 were fired in May 2025. More than 1,200 BrahMos have been made for all services" }) },
    { equipment: "storm-shadow", count: r(60, 150, W("Storm_Shadow"), { estimate: true, note: `${TOTAL}; India calls it SCALP` }) },
    { equipment: "hammer", count: r(200, 600, W("AASM_Hammer"), { estimate: true, note: TOTAL }) },
    { equipment: "rampage", count: r(100, 250, W("Rampage_(missile)"), { estimate: true, note: TOTAL }) },
    { equipment: "spice-2000", count: r(60, 200, W("Spice_(bomb)"), { estimate: true, note: TOTAL }) },
    { equipment: "kh-31p", count: r(60, 90, W("Kh-31"), { estimate: true, note: "90 bought from 2001" }) },
    { equipment: "harpoon", count: r(20, 45, W("Harpoon_(missile)"), { estimate: true, note: "For the P-8I" }) },
    { equipment: "pinaka", count: r(1500, 4000, PINAKA, { estimate: true, note: `${TOTAL}; guided rockets` }) },
    { equipment: "smerch", count: r(500, 1500, W("BM-30_Smerch"), { estimate: true, note: TOTAL }) },
    { equipment: "harop", count: r(80, 200, W("IAI_Harop"), { estimate: true, note: TOTAL }) },
    { equipment: "skystriker", count: r(100, 250, ARMY, { estimate: true, note: "More than 100 bought in 2021, more since" }) },
    { equipment: "s-400", count: r(130, 260, S400, { estimate: true, note: ROUNDS }) },
    { equipment: "mrsam", count: r(200, 500, BARAK, { estimate: true, note: ROUNDS }) },
    { equipment: "akash", count: r(600, 1500, AKASH, { estimate: true, note: ROUNDS }) },
    { equipment: "spyder", count: r(300, 700, W("SPYDER"), { estimate: true, note: "750 Python-5 and 750 Derby bought, shared with fighters" }) },
    { equipment: "barak-8", count: r(256, 288, BARAK, { estimate: true, note: "32 on each destroyer and 64 cells on the carrier, not all of them full" }) },
    { equipment: "shtil-1", count: n(192, W("Talwar-class_frigate"), { note: "24 on each of eight frigates" }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "brahmos-land", perDay: r(0.2, 0.3, MADE, { estimate: true, note: "The new factory in Lucknow makes 80 to 100 a year" }) },
    { equipment: "akash", perDay: n(2, AKASH, { estimate: true, note: "Game estimate; made in India" }) },
    { equipment: "pinaka", perDay: n(10, PINAKA, { estimate: true, note: "Game estimate; made in India" }) },
    { equipment: "skystriker", perDay: n(1, ARMY, { estimate: true, note: "Game estimate; made in Bengaluru" }) },
  ],
  strengths: [
    "The BrahMos flies at almost three times the speed of sound and hits within metres: little of Pakistan's air defence can stop it. It comes from trucks, destroyers and fighters.",
    "About twice as many fighters as Pakistan, with tankers and large flying radars.",
    "S-400 batteries that reach 240 km and more, over most of Pakistan's border bases.",
    "Air defence in many layers, joined in one network. India says it stopped most of Pakistan's drones in May 2025.",
    "A navy with two carriers and seven modern destroyers, each with 16 cruise missiles that reach Karachi and far inland.",
  ],
  weaknesses: [
    "29 fighter squadrons instead of the 42 it plans for, and the new Tejas Mk1A comes years late.",
    "Part of its aircraft, S-400s and army must stay in the east, facing China.",
    "Only about five launchers in each BrahMos regiment, and few of them against Pakistan.",
    "Air bases in Punjab and Kashmir lie within minutes of Pakistani rockets and missiles.",
    "Few flying radars: six for a border of 3,300 km.",
  ],
  doctrine: [
    "Strikes first at air bases, launchers and air defence, from its own airspace, with missiles that fly far.",
    "Sends one-way drones ahead so that air defence radars switch on, then fast missiles.",
    "Moves its fighters and flying radars back out of reach of rockets, and spreads them over many bases.",
    "Sends the Western Fleet into the northern Arabian Sea, within reach of Karachi.",
    "Keeps the fight short and limited: military targets only, and it says so.",
  ],
  playbook: {
    posture: "attack", submarines: { answerH: 0, gapH: 8, most: 5 }, scouts: 2, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 2, saveBelow: 0.5,
    waves: { answerH: 1, gapH: 6, share: 0.4, targets: 3, dronesFirstMin: 20, reserve: 0.2 },
    air: { gapH: 4, baseGapH: 5, groups: 2, maxRisk: 0.25 },
    boats: { answerH: 2, gapH: 12, flotillas: 2 },
    ground: { from: 1.5, most: 1, answerH: 12 },
    wants: { front: 1, missile: 3, "air-defence": 2, air: 2.5, naval: 1.5, command: 1, army: 1, ships: 1.5 },
    guards: ["air", "missile", "command"],
  },
  politics: { stays: true, support: 100, why: "It fights this war on its own." },
  network: {
    joins: "India's air command and control network", aircraftLink: true,
    how: "The Integrated Air Command and Control System joins the radars of the Air Force, the Army and civil aviation, the flying radars and the air defence batteries in one picture. Since 2023 all radars are in it. Aircraft get it over data links and software radios.",
    source: NET,
    post: { base: "IND:iaccs", what: "Joins the radars, flying radars and batteries of the western border in one picture. In reality it is one of five such centres; in the game the network hangs on this one.", ifCut: "alone", source: NET, estimate: true },
  },
  sinceThen: [
    "7 to 10 May 2025: India struck in Pakistan after an attack that killed 26 people in Pahalgam in Kashmir. Both sides fired missiles and drones at each other's air bases for four days, until a ceasefire. Each side gives very different figures for its own and the other's losses.",
    "India struck Pakistani air bases, among them Nur Khan, Rafiqui, Murid and Rahim Yar Khan, with BrahMos, SCALP and Rampage missiles. It admits limited damage at four of its own bases.",
    "Since then: a fourth S-400 squadron, more Pinaka and BrahMos, Rafales for the navy on order, and the Tejas Mk1A cleared for service in December 2026.",
    "December 2026: tension again. Indian border forces killed a Pakistani man, and both countries called in each other's diplomats on 20 and 21 December.",
    "The war in the game did not happen. It starts from this situation.",
  ],
  sources: [
    { title: "2025 India-Pakistan conflict (Wikipedia)", url: WAR25, date: D },
    { title: "Active Indian military aircraft (Wikipedia)", url: FLEET, date: D },
    { title: "Active Indian Air Force squadrons and their bases (Wikipedia)", url: SQ, date: D },
    { title: "Indian Air Force stations, positions (Wikipedia)", url: STATIONS, date: D },
    { title: "Active Indian Navy ships (Wikipedia)", url: NAVY, date: D },
    { title: "Equipment of the Indian Army (Wikipedia)", url: ARMY, date: D },
    { title: "BrahMos (Wikipedia)", url: BRAHMOS, date: D },
    { title: "Air Force Network and IACCS (Wikipedia)", url: NET, date: D },
    { title: "All India Radio, 2 Dec 2026: 20 Indian Navy ships in the western Arabian Sea", url: SHIPS20, date: D },
    { title: "Al Jazeera, 21 Dec 2026: diplomatic tension after a death at the border", url: DEC21, date: D },
  ],
  approved: "2026-12-26",
};
