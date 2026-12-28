import { n as num, r as span } from "../sourced";
import type { Ground } from "./schema";
import { W } from "./sources";

/**
 * What army groups at the front are made of (roadmap step 14, land part): the main tanks, armoured vehicles,
 * artillery and infantry weapons of the countries that share a front in the game. Read 26 Dec 2026, from public
 * pages only.
 *
 * The game does not model a duel between two tanks. What counts in the fighting is how many there are, what kind
 * they are and their class: new, modern or old. The class is a game value, set by the same rule for every country:
 * new for types built or rebuilt since about 2005, old for types of before about 1980 without a full modernisation,
 * modern for all others. Reach, weight, speed and crew are shown in the drawer.
 */
const D = "2026-12-26";
type Opts = Parameters<typeof num>[2];
const n = (value: number, source: string, o: Opts = {}) => num(value, source, { date: D, ...o });
const r = (lo: number, hi: number, source: string, o: Omit<NonNullable<Opts>, "range"> = {}) => span(lo, hi, source, { date: D, ...o });
const KILL_ZONE = "https://oskarhallgrimsson.substack.com/p/1004-russian-tanks-in-2026-how-ukraines";

type Num = number | readonly [number, number];
interface Figures { gun?: number; reach: Num; reachNote?: string; t?: Num; kmh?: Num; crew?: Num }
const DIRECT = "Direct fire at what the crew can see. Game value for all tanks; tests claim more";
const GUN = "Direct fire at what the crew can see. Game value for all vehicles with a gun of this kind";

function ground(id: string, name: string, origin: string, role: Ground["role"], page: string, f: Figures, cls: Ground["class"], classWhy: string, summary: string, note?: string): Ground {
  const url = W(page);
  const val = (v: Num, o: Opts = {}) => (typeof v === "number" ? n(v, url, o) : r(v[0], v[1], url, o));
  return {
    id, name, origin, kind: "ground", role, summary, sources: [url], ...(note ? { note } : {}),
    ...(f.gun ? { gunMm: val(f.gun) } : {}),
    rangeKm: f.reachNote ? val(f.reach, { estimate: true, note: f.reachNote }) : val(f.reach),
    ...(f.t ? { weightT: val(f.t) } : {}), ...(f.kmh ? { roadKmh: val(f.kmh) } : {}), ...(f.crew ? { crew: val(f.crew) } : {}),
    class: cls, classWhy,
  };
}
const tank = (id: string, name: string, origin: string, page: string, gun: number, t: Num | undefined, kmh: Num | undefined, crew: Num, cls: Ground["class"], why: string, summary: string, note?: string) =>
  ground(id, name, origin, "tank", page, { gun, reach: 3, reachNote: DIRECT, ...(t ? { t } : {}), ...(kmh ? { kmh } : {}), crew }, cls, why, summary, note);
const vehicle = (id: string, name: string, origin: string, page: string, gun: number, t: Num | undefined, kmh: Num | undefined, crew: Num, cls: Ground["class"], why: string, summary: string, note?: string) =>
  ground(id, name, origin, "vehicle", page, { gun, reach: 2, reachNote: GUN, ...(t ? { t } : {}), ...(kmh ? { kmh } : {}), crew }, cls, why, summary, note);

const TANKS: readonly Ground[] = [
  tank("t-90m", "T-90M", "RUS", "T-90", 125, [46, 48], 60, 3, "new", "The newest tank Russia builds, in service since 2020.", "Russia's best tank: a T-90 with a new turret, better armour and night sights."),
  tank("t-80bvm", "T-80BVM", "RUS", "T-80", 125, 46, 70, 3, "modern", "A tank of the 1980s, modernised since 2017.", "A fast Russian tank with a turbine engine, modernised with new sights and extra armour."),
  tank("t-72b3", "T-72B3", "RUS", "T-72", 125, 44.5, 60, 3, "modern", "A tank of the 1980s, modernised since 2010.", "Russia's most common tank, an old design with new sights, a new gun and extra armour."),
  tank("t-72", "T-72", "RUS", "T-72", 125, [41, 44.5], 60, 3, "old", "Built from 1973 on, without a full modernisation.", "The most common tank of the Soviet army and its successors. Armies on both sides of today's fronts use it."),
  tank("t-64", "T-64BV", "UKR", "T-64", 125, 38, [45, 60], 3, "old", "Built in Kharkiv from the 1960s to 1987, with small modernisations.", "Ukraine's own main tank of Soviet times, built in Kharkiv."),
  tank("leopard-2", "Leopard 2", "DEU", "Leopard_2", 120, [62.3, 66.5], 70, 4, "new", "The A6, A7 and later versions are from after 2001.", "Germany's main battle tank, used by more European armies than any other."),
  tank("challenger-2", "Challenger 2", "GBR", "Challenger_2", 120, [64, 75], 59, 4, "modern", "Built from 1993 to 2002; the new version is not in service yet.", "The British main battle tank: heavy, slow and well armoured."),
  tank("abrams", "M1A2 Abrams", "USA", "M1_Abrams", 120, [57, 67], 67, 4, "new", "The M1A2 SEPv3 has been built since 2017.", "The American main battle tank, heavy and fast, and thirsty for fuel."),
  tank("k2", "K2 Black Panther", "KOR", "K2_Black_Panther", 120, 55, 70, 3, "new", "In service since 2014.", "A new South Korean tank that loads its gun by itself. Poland is its largest buyer abroad."),
  tank("t-90s", "T-90S Bhishma", "RUS", "T-90", 125, [46, 48], 60, 3, "modern", "In service in India since 2001; most have not been modernised.", "India's main modern tank, a Russian design built in India."),
  tank("arjun", "Arjun", "IND", "Arjun_(tank)", 120, [58.5, 68], 70, 4, "modern", "In service since 2004, with a design of the 1980s and 1990s.", "India's own heavy tank, used in the desert of Rajasthan."),
  tank("al-khalid", "Al-Khalid", "PAK", "Al-Khalid_tank", 125, undefined, 72, 3, "modern", "In service since 2001.", "Pakistan's own main tank, developed with China."),
  tank("al-zarrar", "Al-Zarrar", "PAK", "Al-Zarrar_tank", 125, undefined, 65, 4, "old", "A Chinese copy of the T-54 of the 1950s, rebuilt since 2004 with a larger gun.", "An old tank that Pakistan rebuilt with a large gun and more armour."),
  tank("vt-4", "VT-4 (Haider)", "CHN", "VT-4", 125, 52, 70, 3, "new", "In service in Pakistan since 2021.", "A new Chinese tank that Pakistan buys and builds under the name Haider."),
  tank("t-80ud", "T-80UD", "UKR", "T-80", 125, undefined, undefined, 3, "modern", "Built from 1987 on; Pakistan got its own in 1997 to 2002.", "A tank from Kharkiv with a diesel engine. Pakistan bought 320 of them from Ukraine."),
  tank("merkava-4", "Merkava Mk 4", "ISR", "Merkava", 120, 65, 64, 4, "new", "In service since 2004, with a system that shoots down anti-tank missiles since 2009.", "Israel's own tank, with the engine in front to protect the crew."),
];

const VEHICLES: readonly Ground[] = [
  vehicle("bmp-2", "BMP-2", "RUS", "BMP-2", 30, 14.3, 65, 3, "old", "In service since 1980, with thin armour.", "A light tracked vehicle that carries seven soldiers and supports them with a 30 mm gun and missiles against tanks."),
  vehicle("bmp-3", "BMP-3", "RUS", "BMP-3", 100, 18.7, 72, 3, "modern", "In service since 1987, still being built.", "Carries seven soldiers. A gun of 100 mm that also fires missiles, and one of 30 mm beside it."),
  vehicle("btr-80", "BTR-80 and BTR-82A", "RUS", "BTR-80", 30, 13.6, [80, 90], 3, "old", "In service since 1986, with thin armour. The BTR-82A has a better gun.", "A Russian armoured carrier on eight wheels for seven soldiers."),
  vehicle("bradley", "M2 Bradley", "USA", "M2_Bradley", 25, 25, 64, 3, "modern", "In service since 1981 and modernised many times.", "The American infantry fighting vehicle, with a 25 mm gun and TOW missiles against tanks."),
  vehicle("stryker", "Stryker", "USA", "Stryker", 13, 16.5, 97, 2, "modern", "In service since 2002, with light armour.", "An American carrier on eight wheels that moves fast by road and carries nine soldiers."),
  vehicle("cv90", "CV90", "SWE", "Combat_Vehicle_90", 35, [23, 38], 70, 3, "modern", "In service since 1993; many have been modernised.", "A Swedish infantry fighting vehicle with a gun of 30 to 40 mm. Estonia, Finland and the other Nordic countries use it."),
  vehicle("puma", "Puma", "DEU", "Puma_(German_infantry_fighting_vehicle)", 30, [31.4, 43], 70, 3, "new", "In service since 2015.", "Germany's new infantry fighting vehicle, among the best protected of its kind."),
  vehicle("boxer", "Boxer (Vilkas)", "DEU", "Boxer_(armoured_fighting_vehicle)", 30, 38.5, 103, 3, "new", "In service in Lithuania since 2019.", "A heavy armoured vehicle on eight wheels. Lithuania's have a 30 mm gun and Spike missiles, and are called Vilkas, the wolf."),
  vehicle("rosomak", "KTO Rosomak", "POL", "KTO_Rosomak", 30, 22, 100, 3, "modern", "In service since 2004.", "Poland's armoured vehicle on eight wheels, built from a Finnish design."),
  vehicle("cvrt", "CVR(T) scout vehicles", "GBR", "Combat_Vehicle_Reconnaissance_(Tracked)", 30, 8, undefined, 3, "old", "Built in the 1970s; Latvia bought them used.", "Small and light British vehicles. Latvia's carry Spike missiles against tanks."),
  vehicle("m113", "M113", "USA", "M113_armored_personnel_carrier", 13, 12.3, 67.6, 2, "old", "In service since 1960, with thin armour and a machine gun.", "A simple American armoured box on tracks that carries eleven soldiers. Dozens of armies use it."),
  vehicle("namer", "Namer", "ISR", "Namer", 13, 60, 60, 3, "new", "In service since 2008.", "A carrier built from the Merkava tank, as heavy and as well armoured as a tank."),
];

const gun = (id: string, name: string, origin: string, page: string, mm: number, km: Num, t: Num, kmh: Num | undefined, crew: Num, cls: Ground["class"], why: string, summary: string) =>
  ground(id, name, origin, "artillery", page, { gun: mm, reach: km, t, ...(kmh ? { kmh } : {}), crew }, cls, why, summary, "The two ends of the range are normal shells and longer ones. Guns count for the fighting in their own sector only.");

const ARTILLERY: readonly Ground[] = [
  gun("k9", "K9 Thunder", "KOR", "K9_Thunder", 155, [30, 41], 47, 67, 5, "new", "In service since 1999 and built for many countries since 2017.", "A South Korean howitzer on tracks that fires three shells in 15 seconds. Poland, Estonia, Finland and India (as Vajra) use it."),
  gun("krab", "Krab", "POL", "AHS_Krab", 155, [30, 40], 48, 60, 5, "new", "In service since 2016.", "Poland's own howitzer on tracks. Poland gave many to Ukraine."),
  gun("pzh-2000", "Panzerhaubitze 2000", "DEU", "Panzerhaubitze_2000", 155, [30, 40], 55.8, 67, 5, "new", "In service since 1998, still among the best of its kind.", "A heavy German howitzer on tracks that fires ten shells a minute."),
  gun("caesar", "CAESAR", "FRA", "CAESAR_self-propelled_howitzer", 155, [30, 40], 17.7, 100, [5, 6], "new", "In service since 2008.", "A French howitzer on a truck: light, fast and quick to leave after it fires."),
  gun("bohdana", "2S22 Bohdana", "UKR", "2S22_Bohdana", 155, [42, 60], 28, 80, 5, "new", "In service since 2022, built by the dozen each month.", "Ukraine's own howitzer on a truck, with the longest reach of the guns at its front."),
  gun("m109", "M109", "USA", "M109_howitzer", 155, [18, 30], 25, 56, [4, 6], "modern", "In service since 1963; the versions in use have been modernised.", "The most widely used Western howitzer on tracks."),
  gun("msta-s", "2S19 Msta-S", "RUS", "2S19_Msta-S", 152, [24.7, 36], 42, 60, 5, "modern", "In service since 1989, still being built.", "Russia's main modern howitzer on tracks."),
  gun("akatsiya", "2S3 Akatsiya", "RUS", "2S3_Akatsiya", 152, [18.5, 24], 28, 63, 4, "old", "In service since 1971.", "An old Soviet howitzer on tracks, still in use on both sides of the front in Ukraine and in Belarus."),
  gun("m777", "M777", "GBR", "M777_howitzer", 155, [21, 40], 4.2, undefined, 8, "new", "In service since 2005.", "A light towed howitzer that a helicopter can carry into the mountains. India and Ukraine use it."),
  gun("sh-15", "SH-15", "CHN", "PCL-181", 155, [20, 53], 25, 90, 6, "new", "In service since 2019.", "A Chinese howitzer on a truck. Pakistan bought a few hundred."),
];

const team = (id: string, name: string, origin: string, page: string, km: Num, cls: Ground["class"], why: string, summary: string) =>
  ground(id, name, origin, "infantry", page, { reach: km }, cls, why, summary, "One team stands for about a platoon of infantry, 30 to 40 soldiers with their weapons. Game value.");

const INFANTRY: readonly Ground[] = [
  team("javelin-team", "Infantry with Javelin", "USA", "FGM-148_Javelin", [2.5, 4], "new", "The missile finds its target by itself and hits from above.", "Soldiers on foot with American Javelin missiles, which hit tanks from above, where the armour is thin."),
  team("spike-team", "Infantry with Spike", "ISR", "Spike_(missile)", [4, 5.5], "new", "The gunner can steer the missile on the way.", "Soldiers on foot with Israeli Spike missiles, which many European armies and India use against tanks."),
  team("kornet-team", "Infantry with Kornet", "RUS", "9M133_Kornet", 5.5, "modern", "In service since 1998. The gunner has to keep the target in sight.", "Soldiers on foot with Russian Kornet missiles, which follow a laser beam to the tank."),
  team("hj-8-team", "Infantry with Baktar-Shikan", "CHN", "HJ-8", [3, 4], "old", "A missile of the 1980s on a wire, steered by the gunner.", "Pakistani soldiers on foot with the Baktar-Shikan, a Chinese HJ-8 missile built in Pakistan."),
  {
    id: "fpv-team", name: "Infantry with attack drones", origin: "UKR", kind: "ground", role: "infantry",
    summary: "Soldiers in trenches and cellars with small drones that they fly into tanks and guns, up to about 20 km away. They stop most attacks at the front in Ukraine.",
    sources: [KILL_ZONE], note: "One team stands for about a platoon of infantry, 30 to 40 soldiers with their weapons. Game value.",
    rangeKm: n(20, KILL_ZONE, { note: "The strip along the front where drones hit nearly everything that moves" }),
    class: "new", classWhy: "Drones of this kind have decided the fighting in Ukraine since 2023.",
  },
];

export const GROUND: readonly Ground[] = [...TANKS, ...VEHICLES, ...ARTILLERY, ...INFANTRY];
