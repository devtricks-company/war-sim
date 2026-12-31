import { RUS_ARMY } from "../armies/baltic";
import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W } from "./sources";

/**
 * Russia on 20 Dec 2026, as it could fight around the Baltic. Most of its army and a large part of its
 * aircraft, air defence and missiles have been used in Ukraine since 2022, so what is really at each base
 * now is seldom published: the totals come from trackers and Ukrainian and Western reports, and the split
 * between bases is our estimate and marked as one.
 */
const READ = "2026-12-25";
const FLEET = W("Baltic_Fleet");
const CORVETTES = "https://militarnyi.com/en/news/russian-corvette-stoykiy-escorting-shadow-fleet-baltic-sea/";
const LMD = W("Leningrad_Military_District");
const ARMY6 = W("6th_Air_and_Air_Defence_Forces_Army");
const TOTALS = "https://www.globalmilitary.net/air_forces/rus/";
const STOCKS = "https://www.pravda.com.ua/eng/news/2026/10/21/8058998/";
const DRONES = "https://militarnyi.com/en/news/russia-expands-shahed-drone-sites/";
const RAILS = "https://www.twz.com/news-features/russia-is-expanding-its-long-range-strike-drone-network";
const TU95 = "https://militarnyi.com/en/news/24-of-55-russian-pre-war-tu-95ms-bombers-operational/";
const TU22 = "https://euromaidanpress.com/2026/06/16/russia-started-war-with-41-tu-22m3-irreplaceble-bombers-it-may-have-nine-left/";
const MIG31K = "https://militarnyi.com/en/news/russia-loses-three-mig-31i-and-su-34-savasleyka-airbase/";
const KALININGRAD = "https://armyrecognition.com/news/aerospace-news/2026/russia-rehearses-baltic-strike-operations-from-kaliningrad-with-su-24m-bombers-and-su-30sm2-fighters";
const SAMS = "https://staticbrief.substack.com/p/static-assessments-the-kaliningrad";
const ISKANDER = "https://defenceukraine.com/en/insights/iskander-m-production-cadence-2026/";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });
const BATTALION = "A brigade has three battalions of four launchers, which can fire ballistic or cruise missiles; the split between the two is a game estimate";
const STORE = "Game estimate of what could be used here: Ukrainian intelligence figures for the whole country (Oct 2026), less what is kept for elsewhere";

export const RUS: CountryForces = {
  id: "RUS",
  mapId: "643",
  name: "Russia",
  forces: "Russian Aerospace Forces, Baltic Fleet and the missile brigades of the Leningrad Military District and Kaliningrad",
  asOf: TODAY,
  summary:
    "The only country here with cruise missile bombers, ballistic missiles, a fleet and long-range air defence all " +
    "at once. Nearly five years of war in Ukraine have worn it down: about half its Tu-95 and most of its Tu-22M3 " +
    "bombers are gone and missiles are used about as fast as they are made. But it makes far more missiles and drones " +
    "than before, and its crews have more practice in using them than anyone else's. Kaliningrad, cut off between " +
    "Poland and Lithuania, is its strongest and its most exposed place.",
  bases: [
    { id: "chkalovsk", name: "Chkalovsk air base (Kaliningrad)", lat: 54.767, lon: 20.397, kind: "air", source: OA("RU-0028") },
    { id: "chernyakhovsk", name: "Chernyakhovsk air base (Kaliningrad)", lat: 54.602, lon: 21.782, kind: "air", source: OA("RU-0060") },
    { id: "chernyakhovsk-msl", name: "152nd Missile Brigade (Chernyakhovsk)", lat: 54.63, lon: 21.86, kind: "missile", source: NE, note: "Approximate: position of the town." },
    { id: "donskoye", name: "25th Coastal Missile Brigade (Donskoye)", lat: 54.935, lon: 19.98, kind: "missile", source: FLEET, note: "Approximate: position of the village." },
    { id: "ad-kaliningrad", name: "Air defence sites, Kaliningrad region", lat: 54.67, lon: 20.95, kind: "air-defence", source: NE, note: "Game position between the towns where the regiments are based." },
    { id: "baltiysk", name: "Baltiysk naval base (Baltic Fleet)", lat: 54.65, lon: 19.9, kind: "naval", source: FLEET },
    { id: "corvettes-sea", name: "Corvettes at sea off Kaliningrad", lat: 55.45, lon: 19.1, kind: "naval", atSea: true, source: CORVETTES, note: "Game position. In November 2026 the corvette Stoikiy sailed with convoys of cargo ships between Baltiysk and the Danish straits." },
    { id: "pionersky", name: "Voronezh-DM early-warning radar (Pionersky)", lat: 54.857, lon: 20.182, kind: "command", source: W("Voronezh_radar") },
    { id: "luga", name: "26th Missile Brigade (Luga)", lat: 58.74, lon: 29.85, kind: "missile", source: NE, note: "Approximate: position of the town." },
    { id: "kronstadt", name: "Kronstadt naval base", lat: 59.985, lon: 29.77, kind: "naval", source: W("Kronstadt") },
    { id: "pushkin", name: "6th Air and Air Defence Army headquarters (Pushkin)", lat: 59.685, lon: 30.338, kind: "command", source: OA("ULLP"), note: "Game position at the airfield. Runs air operations and air defence in the north-west." },
    { id: "ad-leningrad", name: "Air defence sites, Leningrad region", lat: 59.63, lon: 30.75, kind: "air-defence", source: LMD, note: "Game position for four regiments around the region." },
    { id: "ad-pskov", name: "Air defence sites, Pskov region", lat: 58.2, lon: 28.75, kind: "air-defence", source: LMD, note: "Game position." },
    { id: "besovets", name: "Besovets air base (Petrozavodsk)", lat: 61.885, lon: 34.155, kind: "air", source: OA("ULPB") },
    { id: "khotilovo", name: "Khotilovo air base", lat: 57.655, lon: 34.1, kind: "air", source: OA("RU-0015") },
    { id: "shatalovo", name: "Shatalovo air base (Smolensk region)", lat: 54.34, lon: 32.473, kind: "air", source: OA("RU-4609") },
    { id: "drones-smolensk", name: "Drone launch area, Smolensk region", lat: 54.35, lon: 32.55, kind: "missile", source: DRONES, note: "Game position near Shatalovo, one of about ten places in Russia that launch long-range drones." },
    { id: "drones-oryol", name: "Drone launch area, Oryol region", lat: 52.9, lon: 35.6, kind: "missile", source: RAILS, note: "Game position in the region, not that of the site." },
    { id: "shaykovka", name: "Shaykovka air base (Tu-22M3)", lat: 54.227, lon: 34.372, kind: "air", source: OA("RU-9942") },
    { id: "voronezh", name: "Voronezh air base (Su-34)", lat: 51.615, lon: 39.14, kind: "air", source: W("Voronezh_Malshevo_(air_base)"), note: "Approximate." },
    { id: "savasleyka", name: "Savasleyka air base (MiG-31K)", lat: 55.44, lon: 42.309, kind: "air", source: OA("RU-6878") },
    { id: "ivanovo", name: "Ivanovo Severny air base (radar planes)", lat: 57.058, lon: 40.982, kind: "air", source: OA("RU-5672") },
    { id: "dyagilevo", name: "Dyagilevo air base (tankers)", lat: 54.642, lon: 39.569, kind: "air", source: OA("RU-10059") },
    { id: "olenya", name: "Olenya air base (Kola peninsula)", lat: 68.152, lon: 33.464, kind: "air", source: OA("RU-4464") },
    { id: "ukrainka", name: "Ukrainka air base (Tu-95MS, Far East)", lat: 51.17, lon: 128.445, kind: "air", source: OA("RU-2244"), note: "The bombers were moved here, 6,000 km away, after drones hit bases in the west in June 2025." },
    { id: "space", name: "Satellite control centre (Krasnoznamensk)", lat: 55.6, lon: 37.04, kind: "command", source: W("Titov_Main_Test_and_Space_Systems_Control_Centre"), note: "Approximate. Holds the satellites." },
    ...RUS_ARMY.bases,
  ],
  units: [
    // Kaliningrad
    { id: "su27-kal", name: "689th Fighter Regiment, Su-27", equipment: "su-27", base: "chkalovsk", count: est(10, 18, FLEET, "10 Su-27P, 8 Su-27SM and 4 Su-27UB in 2023; being replaced by Su-30SM2 and Su-35S") },
    { id: "su35-kal", name: "Su-35S detachment, Kaliningrad", equipment: "su-35s", base: "chkalovsk", count: est(3, 6, FLEET, "Su-35S come in turns; the number is not published") },
    { id: "su30-kal", name: "4th Naval Attack Regiment, Su-30SM", equipment: "su-30sm", base: "chernyakhovsk", count: est(8, 14, KALININGRAD, "Su-30SM and SM2 at Chernyakhovsk and Chkalovsk together; one crashed on 21 Oct 2026") },
    { id: "su24-kal", name: "4th Naval Attack Regiment, Su-24M", equipment: "su-24mk", base: "chernyakhovsk", count: est(8, 12, KALININGRAD, "about 12 Su-24M and MR; the MRs carry cameras, not bombs") },
    { id: "il20", name: "Il-20M signals aircraft", equipment: "il-20m", base: "chkalovsk", count: est(1, 2, W("Ilyushin_Il-20M"), "often met over the Baltic by NATO fighters") },
    { id: "orion", name: "Orion drones", equipment: "orion", base: "chkalovsk", count: est(3, 8, W("Kronshtadt_Orion"), "Where they are is not published") },
    { id: "iskander-kal", name: "152nd Missile Brigade, 1st battalion, Iskander-M", equipment: "iskander-m", base: "chernyakhovsk-msl", count: est(3, 5, ISKANDER, BATTALION) },
    { id: "iskander-kal-2", name: "152nd Missile Brigade, 2nd battalion, Iskander-M", equipment: "iskander-m", base: "chernyakhovsk-msl", count: est(3, 5, ISKANDER, BATTALION) },
    { id: "iskander-k-kal", name: "152nd Missile Brigade, 3rd battalion, Iskander-K", equipment: "iskander-k", base: "chernyakhovsk-msl", count: est(3, 5, ISKANDER, BATTALION) },
    { id: "bastion", name: "Bastion-P coastal battery", equipment: "oniks", base: "donskoye", count: est(3, 6, FLEET, "launchers of the 25th Coastal Missile Brigade") },
    { id: "bal", name: "Bal coastal battery", equipment: "kh-35", base: "donskoye", count: est(4, 8, FLEET, "launchers of the 25th Coastal Missile Brigade") },
    { id: "s400-kal", name: "S-400 battalions, Kaliningrad", equipment: "s-400", base: "ad-kaliningrad", count: est(3, 6, SAMS, "Six in 2020 (CNA); some were moved out from Nov 2023") },
    { id: "s300-kal", name: "S-300PS battalions, Kaliningrad", equipment: "s-300ps", base: "ad-kaliningrad", count: est(1, 2, SAMS, "Two in 2020 (CNA)") },
    { id: "tor-kal", name: "22nd Air Defence Regiment, Tor", equipment: "tor-m2", base: "chernyakhovsk-msl", count: est(4, 10, FLEET, "launchers near the missile brigade; older Tor-M1 and newer M2 counted together") },
    { id: "pantsir-kal", name: "Pantsir-S1, Kaliningrad", equipment: "pantsir-s1", base: "chkalovsk", count: est(4, 6, FLEET, "Six at Gvardeysk (Wikipedia)") },
    { id: "voronezh-radar", name: "Voronezh-DM radar", equipment: "voronezh-dm", base: "pionersky", count: n(1, W("Voronezh_radar"), { date: READ }) },
    // Baltic Fleet
    { id: "corvettes", name: "Steregushchiy corvettes", names: ["Soobrazitelnyy", "Stoikiy"], equipment: "steregushchiy", base: "corvettes-sea", count: n(2, FLEET, { date: READ, note: "Two active in 2026, both counted as at sea; Boikiy was hit in dry dock in June 2026 and Steregushchiy is in refit" }) },
    { id: "frigate", name: "Neustrashimy", names: ["Neustrashimy"], equipment: "neustrashimy", base: "baltiysk", count: n(1, FLEET, { date: READ, note: "Its sister Yaroslav Mudry is often away or in repair" }) },
    { id: "dmitrov", name: "Dmitrov (B-806)", names: ["Dmitrov (B-806)"], equipment: "kilo", base: "baltiysk", count: n(1, W("Baltic_Fleet"), { date: READ, estimate: true, note: "The only submarine of the Baltic Fleet itself; new ones for other fleets are tested here" }) },
    { id: "buyan", name: "Buyan-M missile corvettes", names: ["Serpukhov", "Zelenyy Dol", "Grad"], equipment: "buyan-m", base: "baltiysk", count: est(3, 3, FLEET, "Five are listed; how many can sail is not published") },
    { id: "karakurt", name: "Karakurt missile corvettes", names: ["Mytishchi", "Sovetsk", "Odintsovo"], equipment: "karakurt", base: "baltiysk", count: est(3, 3, FLEET, "Five or six are listed; how many can sail is not published") },
    { id: "karakurt-kron", name: "Karakurt missile corvettes, Kronstadt", names: ["Amur", "Burya"], equipment: "karakurt", base: "kronstadt", count: est(2, 2, FLEET, "The newest ships; the port is a game estimate") },
    // North-west
    { id: "iskander-luga", name: "26th Missile Brigade, 1st battalion, Iskander-M", equipment: "iskander-m", base: "luga", count: est(3, 5, LMD, `${BATTALION}. Part of it has fought in Ukraine`) },
    { id: "iskander-luga-2", name: "26th Missile Brigade, 2nd battalion, Iskander-M", equipment: "iskander-m", base: "luga", count: est(2, 4, LMD, `${BATTALION}. Part of it has fought in Ukraine`) },
    { id: "iskander-k-luga", name: "26th Missile Brigade, 3rd battalion, Iskander-K", equipment: "iskander-k", base: "luga", count: est(3, 5, LMD, `${BATTALION}. Part of it has fought in Ukraine`) },
    { id: "s400-len", name: "S-400 battalions, Leningrad region", equipment: "s-400", base: "ad-leningrad", count: est(4, 8, LMD, "Four regiments; some battalions were sent to Ukraine and the oil ports") },
    { id: "s400-pskov", name: "S-400 battalions, Pskov region", equipment: "s-400", base: "ad-pskov", count: est(1, 2, LMD, "1544th Air Defence Regiment") },
    { id: "buk", name: "Buk batteries, Leningrad district", equipment: "buk-m3", base: "luga", count: est(2, 4, LMD, "Most army air defence is in Ukraine") },
    { id: "su35-bes", name: "159th Fighter Regiment, Su-35S", equipment: "su-35s", base: "besovets", count: est(16, 24, ARMY6, "Two squadrons") },
    { id: "mig31", name: "790th Fighter Regiment, MiG-31BM", equipment: "mig-31bm", base: "khotilovo", count: est(14, 24, ARMY6, "Two squadrons") },
    { id: "su35-kho", name: "790th Fighter Regiment, Su-35S", equipment: "su-35s", base: "khotilovo", count: est(8, 12, ARMY6, "One squadron") },
    { id: "geran-smolensk", name: "Geran launch platforms, Smolensk region", equipment: "geran-2", base: "drones-smolensk", count: est(8, 14, DRONES, "At least 22 drones can be sent at once from its 4 fixed platforms and 4 vehicles; half of them counted here") },
    { id: "geran-smolensk-2", name: "Geran launch vehicles, Smolensk region", equipment: "geran-2", base: "drones-smolensk", count: est(8, 14, DRONES, "The other half of the 22") },
    { id: "geran-oryol", name: "Geran launch platforms, Oryol region", equipment: "geran-2", base: "drones-oryol", count: est(8, 16, RAILS, "16 launch positions at one site here; at least 59 rails at ten sites in Russia. The split is a game estimate") },
    { id: "geran-oryol-2", name: "Geran launch vehicles, Oryol region", equipment: "geran-2", base: "drones-oryol", count: est(8, 16, RAILS, "Game estimate: vehicles besides the fixed positions") },
    // Further back
    { id: "su34", name: "47th Bomber Regiment, Su-34", equipment: "su-34", base: "voronezh", count: est(14, 24, TOTALS, "140 in service in all, most of them used against Ukraine") },
    { id: "mig31k", name: "MiG-31K with Kinzhal", equipment: "mig-31k", base: "savasleyka", count: est(4, 10, MIG31K, "Three were hit on 25 Nov 2026. How many are left is not published") },
    { id: "tu22", name: "Tu-22M3 bombers", equipment: "tu-22m3", base: "shaykovka", count: est(5, 10, TU22, "Nine or ten may still fly; they move between bases") },
    { id: "tu95", name: "Tu-95MS bombers", equipment: "tu-95ms", base: "ukrainka", count: est(16, 22, TU95, "24 look active on satellite pictures, 22 of them here (Dec 2026)") },
    { id: "a50", name: "A-50 radar planes", equipment: "a-50", base: "ivanovo", count: est(3, 6, TOTALS, "12 are listed, but far fewer fly; at least two were shot down in 2024") },
    { id: "il78", name: "Il-78 tankers", equipment: "il-78", base: "dyagilevo", count: est(8, 14, TOTALS, "20 in service in all") },
    // Space
    { id: "persona", name: "Persona camera satellites", equipment: "persona", base: "space", count: est(1, 2, W("Persona_(satellite)"), "Two were launched in 2013 and 2015; whether both still work is not published") },
    { id: "kondor", name: "Kondor-FKA radar satellites", equipment: "kondor-fka", base: "space", count: n(2, W("Kondor_(satellite)"), { date: READ, note: "Launched in May 2023 and Nov 2024" }) },
    { id: "tundra", name: "Tundra missile-warning satellites", equipment: "tundra-eks", base: "space", count: est(1, 4, W("EKS_(satellite_system)"), "Six were launched by 2022; independent observers think several no longer work") },
    ...RUS_ARMY.units,
  ],
  stocks: [
    { equipment: "iskander-m", count: n(260, STOCKS, { estimate: true, date: READ, range: [115, 630], note: "About 115 in stock, 600 to 630 with those in depots; about 65 made a month" }) },
    { equipment: "iskander-k", count: est(100, 260, STOCKS, STORE) },
    { equipment: "kalibr", count: est(120, 300, STOCKS, `${STORE}. 450 or more in all, for every fleet`) },
    { equipment: "oniks", count: est(60, 160, STOCKS, `${STORE}. 600 or more in all, most for other fleets`) },
    { equipment: "kh-35", count: est(100, 300, W("Kh-35"), "Game estimate: not published") },
    { equipment: "kh-101", count: est(60, 160, STOCKS, `${STORE}. 80 or more made a month`) },
    { equipment: "kinzhal", count: est(20, 60, STOCKS, `${STORE}. Production is reported to be suspended`) },
    { equipment: "kh-32", count: est(40, 120, W("Kh-22"), "Game estimate: old Kh-22 and new Kh-32 together") },
    { equipment: "kh-59", count: est(100, 300, W("Kh-59"), "Game estimate: not published") },
    { equipment: "kh-31p", count: est(100, 300, W("Kh-31"), "Game estimate: not published") },
    { equipment: "umpk", count: est(800, 2500, W("UMPK_(bomb_kit)"), "Game estimate: thousands are made a month and most are used in Ukraine") },
    { equipment: "geran-2", count: est(1500, 4000, STOCKS, `${STORE}. A reserve of about 6,200, and up to 2,000 made a month`) },
    { equipment: "s-400", count: est(300, 800, SAMS, "Game estimate: interceptors for the battalions here, about two loads") },
    { equipment: "s-300ps", count: est(40, 120, SAMS, "Game estimate: interceptors, about two loads") },
    { equipment: "buk-m3", count: est(60, 160, LMD, "Game estimate: interceptors, about two loads") },
    { equipment: "tor-m2", count: est(80, 240, FLEET, "Game estimate: interceptors, about two loads") },
    { equipment: "pantsir-s1", count: est(80, 200, FLEET, "Game estimate: interceptors for land and ships") },
    { equipment: "redut", count: est(40, 100, FLEET, "Game estimate: interceptors for the corvettes") },
  ],
  supply: [
    { equipment: "iskander-m", perDay: est(0.5, 1.5, STOCKS, "Game estimate: about half of the 65 made a month") },
    { equipment: "kalibr", perDay: est(0.3, 0.7, STOCKS, "Game estimate: about half of the 29 made a month") },
    { equipment: "kh-101", perDay: est(0.8, 2, STOCKS, "Game estimate: about half of the 80 or more made a month") },
    { equipment: "geran-2", perDay: est(15, 45, STOCKS, "Game estimate: about half of the up to 2,000 made a month") },
  ],
  strengths: [
    "Every kind of long-range weapon: ballistic missiles, cruise missiles from land, ships and bombers, and thousands of drones.",
    "S-400 and S-300 in Kaliningrad and around St Petersburg reach far over Poland, the Baltic states and the sea.",
    "Fighters with very long-range missiles (MiG-31BM, Su-35S).",
    "Crews and staffs with almost five years of practice in large mixed attacks.",
    "Bombers fire from deep inside Russia, 2,500 km and more from their targets.",
  ],
  weaknesses: [
    "Kaliningrad is cut off: everything there is within reach of artillery rockets and short-range missiles from Poland and Lithuania.",
    "Few radar planes, tankers and bombers are left, and new ones are hardly built.",
    "Its missile stocks are low after years of attacks on Ukraine; it fires about what it makes.",
    "Much of its army air defence and many aircraft are tied to Ukraine.",
    "Air defence on the ground sees low-flying cruise missiles late, as Ukraine has shown.",
  ],
  doctrine: [
    "Fires drones first, then cruise and ballistic missiles that arrive together, to use up interceptors.",
    "Goes for air bases, air defence and command posts before anything else.",
    "Hides its missile launchers in the woods between launches and moves them after they fire.",
    "Protects first: the command posts and radar in the north-west, then Kaliningrad's air and missile bases.",
    "The game leaves out nuclear weapons for both sides.",
  ],
  playbook: {
    posture: "answer", submarines: { answerH: 1, gapH: 12, most: 1 }, scouts: 2, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 3, saveBelow: 0.8,
    waves: { answerH: 1, gapH: 8, share: 0.4, targets: 3, dronesFirstMin: 20, reserve: 0.2 },
    air: { gapH: 9, baseGapH: 14, groups: 1, maxRisk: 0.3, supportRisk: 0.35 },
    boats: { answerH: 3, gapH: 14, flotillas: 2 },
    wants: { air: 3, "air-defence": 2, command: 1.5, missile: 2, naval: 1.5, ships: 1.5, army: 1, front: 2 },
    ground: { from: 1.4, most: 1, answerH: 12 },
    against: { POL: 1.3, LTU: 1.2, LVA: 1.1, EST: 1.1, USA: 0.7 }, guards: ["command", "missile", "air-defence", "air"],
  },
  politics: { stays: true, support: 100, why: "Leads its side and fights at home." },
  network: {
    joins: "Russia and Belarus's joint air defence system", aircraftLink: false,
    how: "Russia's radars, S-400 regiments and fighters in the north-west are run by the 6th Air and Air Defence Army. With Belarus it has had a joint regional air defence system since 2012, which both call a priority. Its fighters have a data link of their own, but few of its missiles in flight can be sent a new place.",
    source: "https://tass.com/defense/2030197",
    post: { base: "RUS:pushkin", what: "The headquarters of the 6th Air and Air Defence Army joins the radars and batteries from Kaliningrad to Karelia into one picture. Without it each battery fights on its own radar.", ifCut: "alone", source: ARMY6, estimate: true },
    estimate: true,
  },
  sinceThen: [
    "Russia has fought in Ukraine since 24 Feb 2022. A ceasefire over Christmas was announced from 24 Dec 2026.",
    "Drones hit its bomber bases on 1 Jun 2025. The Tu-95MS that are left moved to the Far East; 24 look active in Dec 2026, of 55 before the war.",
    "The corvette Boikiy was hit in dry dock in June 2026.",
    "Three MiG-31s and a Su-34 were hit at Savasleyka on 25 Nov 2026.",
  ],
  sources: [
    { title: "Baltic Fleet (Wikipedia): ships, regiments and bases", url: FLEET, date: READ },
    { title: "Leningrad Military District (Wikipedia)", url: LMD, date: READ },
    { title: "6th Air and Air Defence Forces Army (Wikipedia)", url: ARMY6, date: READ },
    { title: "Russian Air Force, totals (Global Military, 20 Dec 2026)", url: TOTALS, date: READ },
    { title: "Ukrainian intelligence on Russia's missile stocks and production (Ukrainska Pravda, 21 Oct 2026)", url: STOCKS, date: READ },
    { title: "Tu-95MS that still fly (Militarnyi, Dec 2026)", url: TU95, date: READ },
    { title: "Tu-22M3 that still fly (Euromaidan Press, 16 Jun 2026)", url: TU22, date: READ },
    { title: "Drone launch sites (Militarnyi, 5 Feb 2026)", url: DRONES, date: READ },
    { title: "Drone launch network (The War Zone, 2026)", url: RAILS, date: READ },
    { title: "Air defence in Kaliningrad (Static Brief, from CNA 2020)", url: SAMS, date: READ },
    { title: "Exercises from Kaliningrad with Su-24M and Su-30SM2 (Army Recognition, 2026)", url: KALININGRAD, date: READ },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/RU/", date: READ },
  ],
  approved: null,
};
