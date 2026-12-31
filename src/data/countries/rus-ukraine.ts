import { RUS_UKRAINE_ARMY } from "../armies/ukraine";
import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W } from "./sources";

/**
 * Russia on 20 Dec 2026, with the forces it uses against Ukraine (roadmap step 12). The other file on Russia
 * (rus.ts) holds what could fight around the Baltic, and leaves most of this out. Read 26 Dec 2026, from public
 * pages only.
 *
 * Totals come from trackers and from Ukrainian and Western reports, which count Russia's losses high; Russia
 * itself publishes almost nothing. How the totals are split over the bases is our estimate. Launch areas are
 * game positions in the regions that reports name, not the sites themselves.
 *
 * Bases in Crimea and Donetsk stand on Ukrainian land that Russia holds: they are marked `occupied`.
 *
 * The army at the front is in armies/ukraine.ts. Left out: the Oreshnik and Zircon missiles, everything nuclear, and
 * strikes on cities and power plants, which are a large part of what Russia really does.
 */
const READ = "2026-12-26";
const TOTALS = "https://www.globalmilitary.net/air_forces/rus/";
const ARMY4 = W("4th_Air_and_Air_Defence_Forces_Command");
const REGIMENTS = W("List_of_regiments_of_the_Russian_Air_Force");
const STOCKS = "https://www.pravda.com.ua/eng/news/2026/10/21/8058998/";
const SITES = "https://militarnyi.com/en/news/russia-set-up-nine-iskander-m-k-launch-sites-near-the-ukrainian-border/";
const LAUNCHERS = "https://united24media.com/war-in-ukraine/ukraine-may-have-wiped-out-20-of-russias-deployed-iskander-fleet-in-just-four-months-25225";
const OUT_OF_CRIMEA = "https://unn.ua/en/news/russia-withdrew-iskander-m-launchers-from-occupied-crimea-drapatyi";
const PORTS = "https://www.pravda.com.ua/eng/articles/2026/10/01/8055931/";
const DRONES = "https://militarnyi.com/en/news/russia-expands-shahed-drone-sites/";
const TSYMBULOVA = "https://euromaidanpress.com/2026/05/22/russia-is-building-10-more-launch-pads-at-its-tsymbulova-base-for-jet-powered-missile-drones-with-1000-km-range";
const JETS = "https://www.pravda.com.ua/eng/news/2026/11/02/8060826/";
const TU95 = "https://militarnyi.com/en/news/24-of-55-russian-pre-war-tu-95ms-bombers-operational/";
const TU160 = "https://unn.ua/en/news/the-russian-federation-has-18-tu-160s-in-service-but-uses-only-seven-for-strikes-against-ukraine-defense-express";
const TU22 = "https://euromaidanpress.com/2026/06/16/russia-started-war-with-41-tu-22m3-irreplaceble-bombers-it-may-have-nine-left/";
const MIG31K = "https://militarnyi.com/en/news/russia-loses-three-mig-31i-and-su-34-savasleyka-airbase/";
const NEPTUNE_HITS = "https://en.defence-ua.com/weapon_and_tech/five_successful_neptune_cruise_missile_strikes_in_30_days_how_many_su_34s_and_defense_industry_facilities_were_hit-20442.html";
const BASTION = "https://euromaidanpress.com/2026/08/16/ukraine-strikes-russian-bastion-system-used-to-attack-ukrainian-cities-from-crimea/";
const FLEET = "https://militarnyi.com/en/news/buyan-m-out-of-commission-in-novorossiysk/";
const CRIMEA_SAMS = "https://newsukraine.rbc.ua/news/heavy-air-defense-losses-in-crimea-command-1773124891.html";
const KN23 = W("Hwasong-11A");
const TRUCE = "https://meduza.io/en/feature/2026/12/26/russia-attacks-kyiv-immediately-after-first-christmas-ceasefire-ends";
const ISW = "https://www.criticalthreats.org/analysis/russian-offensive-campaign-assessment-december-20-2026";
const SUBS = "https://www.armyrecognition.com/news/navy-news/2026/russia-fits-3-black-sea-kilo-submarines-with-drone-cages-to-sustain-ukraine-strike-capability";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });
const FIELD = "Runway position, from Wikipedia.";
const NEAR = "Approximate.";
const AREA = "Game position in the region that reports name, not that of a launch site.";
const SPLIT = "The totals are published (about 140 Su-34, 140 Su-30 and 135 Su-35S), how many are at each base is not";
const TRUCKS = "About 70 Iskander launchers were used against Ukraine, and 13 or more have been hit since August 2026; the split is a game estimate";
const RAILS = "Game estimate from the launch rails and vehicles reported at the site; some launch many more in one night, one after another";
const SPOTTERS = "Game estimate: many hundreds fly along the front; these look for aircraft and launchers behind it";
const STORE = "Ukrainian intelligence, October 2026";
const LOADS = "Game estimate: interceptors for the batteries here, about two loads";
const SAMS = "Game estimate: more than 460 Russian air defence vehicles and radars were reported destroyed or damaged in 2026; what is left and where is not published";

export const RUS_UKRAINE: CountryForces = {
  id: "RUS",
  mapId: "643",
  name: "Russia",
  forces: "Russian Aerospace Forces, missile brigades, drone units and Black Sea Fleet in the war against Ukraine",
  asOf: TODAY,
  summary:
    "The side with more of nearly everything: about 600 modern combat aircraft, ballistic missiles that Ukraine can " +
    "hardly stop any more, bombers that fire from thousands of kilometres away, and up to 7,000 attack drones a month, " +
    "most of them now jets. But it has to guard a front and a border of 2,500 km and a huge country behind it, its air " +
    "defence has thinned out, above all in Crimea, and its launchers and aircraft are hit on their own ground.",
  bases: [
    // Crimea and Donetsk: Ukrainian land held by Russia
    { id: "belbek", name: "Belbek air base (Crimea)", lat: 44.691, lon: 33.577, kind: "air", host: "UKR", occupied: true, source: W("Sevastopol_International_Airport"), note: FIELD },
    { id: "saky", name: "Saky air base (Crimea)", lat: 45.093, lon: 33.595, kind: "air", host: "UKR", occupied: true, source: W("Saky_(air_base)"), note: FIELD },
    { id: "hvardiiske", name: "Hvardiiske air base (Crimea)", lat: 45.116, lon: 33.979, kind: "air", host: "UKR", occupied: true, source: W("Gvardeyskoye_(air_base)"), note: `${FIELD} Russia also launches drones from here.` },
    { id: "ad-crimea", name: "Air defence sites, Crimea", lat: 45.25, lon: 34.35, kind: "air-defence", host: "UKR", occupied: true, source: ARMY4, note: "Game position for what is left of the 31st Air Defence Division." },
    { id: "chauda", name: "Drone launch area, Chauda (Crimea)", lat: 45.06, lon: 35.8, kind: "missile", host: "UKR", occupied: true, source: PORTS, note: AREA },
    { id: "coast-crimea", name: "Coastal missiles, Crimea (Rezervne)", lat: 44.49, lon: 33.7, kind: "missile", host: "UKR", occupied: true, source: BASTION, note: "Position of the village near Sevastopol where Ukraine hit launchers on 16 August 2026. The trucks move." },
    { id: "drones-donetsk", name: "Drone launch area, Donetsk airport", lat: 48.074, lon: 37.74, kind: "missile", host: "UKR", occupied: true, source: PORTS, note: "Position of the ruined airport." },
    // Air bases in the south and along the border
    { id: "krymsk", name: "Krymsk air base", lat: 44.97, lon: 38.0, kind: "air", source: ARMY4, note: NEAR },
    { id: "primorsko-akhtarsk", name: "Primorsko-Akhtarsk air base", lat: 46.06, lon: 38.24, kind: "air", source: ARMY4, note: NEAR },
    { id: "yeysk", name: "Yeysk air base", lat: 46.68, lon: 38.21, kind: "air", source: W("Yeysk_Airport"), note: NEAR },
    { id: "morozovsk", name: "Morozovsk air base", lat: 48.314, lon: 41.786, kind: "air", source: W("Morozovsk_(air_base)"), note: FIELD },
    { id: "millerovo", name: "Millerovo air base", lat: 48.95, lon: 40.3, kind: "air", source: W("Millerovo_(air_base)"), note: NEAR },
    { id: "marinovka", name: "Marinovka air base (Volgograd region)", lat: 48.636, lon: 43.788, kind: "air", source: W("Marinovka_(air_base)"), note: `${FIELD} Neptune missiles hit Su-34s here on 29 October 2026.` },
    { id: "akhtubinsk", name: "Akhtubinsk air base (Su-57)", lat: 48.309, lon: 46.204, kind: "air", source: W("Akhtubinsk_(air_base)"), note: FIELD },
    { id: "voronezh", name: "Voronezh air base", lat: 51.615, lon: 39.14, kind: "air", source: W("Voronezh_Malshevo_(air_base)"), note: NEAR },
    { id: "borisoglebsk", name: "Borisoglebsk air base", lat: 51.367, lon: 42.178, kind: "air", source: W("Borisoglebsk_(air_base)"), note: `${FIELD} Neptune missiles hit Su-34s here on 15 October 2026.` },
    { id: "lipetsk", name: "Lipetsk air base", lat: 52.635, lon: 39.445, kind: "air", source: W("Lipetsk_(air_base)"), note: FIELD },
    { id: "kursk", name: "Kursk Vostochny air base", lat: 51.75, lon: 36.3, kind: "air", source: W("Kursk_Vostochny_Airport"), note: NEAR },
    // Further back
    { id: "savasleyka", name: "Savasleyka air base (MiG-31K)", lat: 55.44, lon: 42.309, kind: "air", source: OA("RU-6878") },
    { id: "shaykovka", name: "Shaykovka air base (Tu-22M3)", lat: 54.227, lon: 34.372, kind: "air", source: OA("RU-9942") },
    { id: "ivanovo", name: "Ivanovo Severny air base (radar planes)", lat: 57.058, lon: 40.982, kind: "air", source: OA("RU-5672") },
    { id: "dyagilevo", name: "Dyagilevo air base (tankers)", lat: 54.642, lon: 39.569, kind: "air", source: OA("RU-10059") },
    { id: "engels", name: "Engels air base (Tu-160)", lat: 51.48, lon: 46.21, kind: "air", source: W("Engels-2_(air_base)"), note: NEAR },
    { id: "ukrainka", name: "Ukrainka air base (bombers, Far East)", lat: 51.17, lon: 128.445, kind: "air", source: OA("RU-2244"), note: "Most bombers were moved here, 6,000 km away, after drones hit bases in the west in June 2025." },
    // Missiles and drones
    { id: "iskander-kursk", name: "Iskander launch area, Kursk region", lat: 51.7, lon: 36.95, kind: "missile", source: SITES, note: AREA },
    { id: "iskander-bryansk", name: "Iskander launch area, Bryansk region", lat: 52.75, lon: 32.4, kind: "missile", source: SITES, note: AREA },
    { id: "iskander-voronezh", name: "Ballistic missile area, Voronezh region", lat: 50.75, lon: 39.6, kind: "missile", source: KN23, note: "Game position. Where the North Korean missiles are fired from is only known roughly." },
    { id: "iskander-rostov", name: "Iskander launch area, Rostov region", lat: 47.55, lon: 39.3, kind: "missile", source: SITES, note: AREA },
    { id: "iskander-krasnodar", name: "Iskander launch area, Krasnodar region", lat: 44.85, lon: 38.75, kind: "missile", source: OUT_OF_CRIMEA, note: `${AREA} The launchers from Crimea were moved here in 2026.` },
    { id: "drones-bryansk", name: "Drone launch area, Bryansk region", lat: 52.85, lon: 34.5, kind: "missile", source: PORTS, note: AREA },
    { id: "drones-oryol", name: "Drone launch area, Oryol region", lat: 52.9, lon: 35.75, kind: "missile", source: TSYMBULOVA, note: `${AREA} The largest base for jet drones is in this region.` },
    { id: "drones-smolensk", name: "Drone launch area, Smolensk region", lat: 54.35, lon: 32.55, kind: "missile", source: DRONES, note: AREA },
    { id: "drones-rostov", name: "Drone launch area, Rostov region", lat: 48.85, lon: 40.45, kind: "missile", source: PORTS, note: AREA },
    { id: "drones-krasnodar", name: "Drone launch area, Krasnodar region", lat: 46.05, lon: 38.4, kind: "missile", source: PORTS, note: AREA },
    // Air defence
    { id: "ad-krasnodar", name: "Air defence sites, Krasnodar region and Kerch", lat: 45.15, lon: 37.45, kind: "air-defence", source: ARMY4, note: "Game position for the regiments that guard Novorossiysk and the Kerch bridge." },
    { id: "ad-rostov", name: "Air defence sites, Rostov region", lat: 47.4, lon: 39.95, kind: "air-defence", source: ARMY4, note: "Game position for the 51st Air Defence Division." },
    { id: "ad-belgorod", name: "Air defence sites, Belgorod and Kursk regions", lat: 51.05, lon: 37.35, kind: "air-defence", source: NE, note: "Game position." },
    { id: "ad-voronezh", name: "Air defence sites, Voronezh region", lat: 51.5, lon: 39.6, kind: "air-defence", source: NE, note: "Game position." },
    // Navy
    { id: "novorossiysk", name: "Novorossiysk naval base", lat: 44.73, lon: 37.79, kind: "naval", source: FLEET, note: "Only the navy's part: the oil and grain port next to it is not a target." },
    { id: "ssk-blacksea", name: "Submarine in the Black Sea", lat: 43.9, lon: 36.4, kind: "naval", atSea: true, source: SUBS, note: "Game position: where submarines are is secret." },
    // Command
    { id: "rostov-command", name: "4th Air and Air Defence Army headquarters (Rostov)", lat: 47.28, lon: 39.63, kind: "command", source: ARMY4, note: "Approximate, outside the city centre. Runs the air war and the air defence in the south." },
    { id: "armavir", name: "Voronezh-DM early-warning radar (Armavir)", lat: 44.925, lon: 40.984, kind: "command", source: W("Voronezh_radar"), note: "Ukrainian drones hit it in May 2024." },
    { id: "space", name: "Satellite control centre (Krasnoznamensk)", lat: 55.6, lon: 37.04, kind: "command", source: W("Titov_Main_Test_and_Space_Systems_Control_Centre"), note: "Approximate. Holds the satellites." },
    ...RUS_UKRAINE_ARMY.bases,
  ],
  units: [
    // Crimea
    { id: "su27-belbek", name: "38th Fighter Regiment, Su-27 and Su-30M2", equipment: "su-27", base: "belbek", count: est(4, 10, REGIMENTS, "Many aircraft were hit here or moved away") },
    { id: "su30-saky", name: "43rd Naval Attack Regiment, Su-30SM", equipment: "su-30sm", base: "saky", count: est(5, 10, REGIMENTS, "It lost many aircraft since 2022, some of them to sea drones") },
    { id: "su24-hvardiiske", name: "37th Mixed Regiment, Su-24M", equipment: "su-24mk", base: "hvardiiske", count: est(5, 10, REGIMENTS, "Many aircraft were hit here or moved away") },
    { id: "orion-crimea", name: "Orion drones, Crimea", equipment: "orion", base: "hvardiiske", count: est(3, 8, W("Kronshtadt_Orion"), "Where they are is not published") },
    { id: "bastion-crimea", name: "Bastion-P launchers, Crimea", equipment: "oniks", base: "coast-crimea", count: est(1, 6, BASTION, "What Ukraine's strikes of 2026 left. In March its intelligence service said that perhaps one launcher was left that fires the Tsirkon") },
    { id: "bal-crimea", name: "Bal launchers, Crimea", equipment: "kh-35", base: "coast-crimea", count: est(2, 8, W("Black_Sea_Fleet"), "Game estimate: the number is not published") },
    // South and border
    { id: "su35-krymsk", name: "3rd Mixed Regiment, Su-35S and Su-27SM3", equipment: "su-35s", base: "krymsk", count: est(12, 20, REGIMENTS, SPLIT) },
    { id: "su30-krymsk", name: "3rd Mixed Regiment, Su-30SM", equipment: "su-30sm", base: "krymsk", count: est(6, 12, REGIMENTS, SPLIT) },
    { id: "su25-primorsko", name: "960th Attack Regiment, Su-25", equipment: "su-25", base: "primorsko-akhtarsk", count: est(10, 18, REGIMENTS, "It works over the front; the game does not fly such missions") },
    { id: "su30-yeysk", name: "Naval training centre, Su-30SM", equipment: "su-30sm", base: "yeysk", count: est(4, 8, W("Yeysk_Airport"), SPLIT) },
    { id: "su34-morozovsk", name: "559th Bomber Regiment, Su-34", equipment: "su-34", base: "morozovsk", count: est(18, 30, REGIMENTS, `Three squadrons. ${SPLIT}`) },
    { id: "su30-millerovo", name: "31st Fighter Regiment, Su-30SM", equipment: "su-30sm", base: "millerovo", count: est(14, 24, REGIMENTS, `Two squadrons. ${SPLIT}`) },
    { id: "su34-marinovka", name: "11th Mixed Regiment, Su-34", equipment: "su-34", base: "marinovka", count: est(8, 14, NEPTUNE_HITS, SPLIT) },
    { id: "su24-marinovka", name: "11th Mixed Regiment, Su-24M", equipment: "su-24mk", base: "marinovka", count: est(6, 12, REGIMENTS, "Being replaced by the Su-34") },
    { id: "su57", name: "Su-57 test and combat unit", equipment: "su-57", base: "akhtubinsk", count: est(5, 12, W("Sukhoi_Su-57"), "20 to 30 were built; one was hit here in June 2024") },
    { id: "su34-voronezh", name: "47th Bomber Regiment, Su-34", equipment: "su-34", base: "voronezh", count: est(18, 28, TOTALS, SPLIT) },
    { id: "su35-voronezh", name: "Su-35S detachment, Voronezh", equipment: "su-35s", base: "voronezh", count: est(8, 14, TOTALS, SPLIT) },
    { id: "su34-borisoglebsk", name: "Training regiment, Su-34", equipment: "su-34", base: "borisoglebsk", count: est(6, 12, NEPTUNE_HITS, "Four or more were hit here on 15 October 2026") },
    { id: "su35-lipetsk", name: "Combat training centre, Su-35S and Su-30SM", equipment: "su-35s", base: "lipetsk", count: est(10, 18, TOTALS, SPLIT) },
    { id: "su30-kursk", name: "14th Fighter Regiment, Su-30SM", equipment: "su-30sm", base: "kursk", count: est(8, 14, REGIMENTS, "Its base is 100 km from the border, so most of its aircraft often fly from elsewhere") },
    // Bombers and support aircraft
    { id: "mig31k", name: "MiG-31K with Kinzhal", equipment: "mig-31k", base: "savasleyka", count: est(4, 10, MIG31K, "Three were hit on 25 Nov 2026. How many are left is not published") },
    { id: "mig31bm", name: "MiG-31BM patrol", equipment: "mig-31bm", base: "savasleyka", count: est(6, 12, TOTALS, "They patrol behind the front with very long-range missiles; the number is a game estimate") },
    { id: "tu22", name: "Tu-22M3 bombers", equipment: "tu-22m3", base: "shaykovka", count: est(5, 10, TU22, "Nine or ten may still fly; they move between bases") },
    { id: "tu160-engels", name: "Tu-160 bombers, Engels", equipment: "tu-160", base: "engels", count: est(2, 5, TU160, "18 are in service, but only about seven fire at Ukraine, from Engels and Ukrainka") },
    { id: "tu160-ukrainka", name: "Tu-160 bombers, Ukrainka", equipment: "tu-160", base: "ukrainka", count: est(2, 5, TU160, "18 are in service, but only about seven fire at Ukraine, from Engels and Ukrainka") },
    { id: "tu95", name: "Tu-95MS bombers", equipment: "tu-95ms", base: "ukrainka", count: est(16, 22, TU95, "24 look active on satellite pictures, 22 of them here (Dec 2026)") },
    { id: "a50", name: "A-50 radar planes", equipment: "a-50", base: "ivanovo", count: est(3, 6, TOTALS, "12 are listed, but far fewer fly; at least two were shot down in 2024") },
    { id: "il20", name: "Il-20M signals aircraft", equipment: "il-20m", base: "krymsk", count: est(1, 2, W("Ilyushin_Il-20M"), "One was damaged by Ukraine in January 2024; where the others are is not published") },
    { id: "il78", name: "Il-78 tankers", equipment: "il-78", base: "dyagilevo", count: est(8, 14, TOTALS, "20 in service in all") },
    { id: "il76", name: "Il-76 transports", equipment: "il-76", base: "ivanovo", count: est(10, 20, W("Ilyushin_Il-76"), "About 130 in all; this is a game choice") },
    { id: "orion-krymsk", name: "Orion drones, Krasnodar region", equipment: "orion", base: "krymsk", count: est(3, 8, W("Kronshtadt_Orion"), "Where they are is not published") },
    { id: "orlan-kursk", name: "Orlan-10 crews, Kursk region", equipment: "orlan-10", base: "kursk", count: est(8, 20, W("Orlan-10"), SPOTTERS) },
    { id: "orlan-donetsk", name: "Orlan-10 crews, Donetsk", equipment: "orlan-10", base: "drones-donetsk", count: est(8, 20, W("Orlan-10"), SPOTTERS) },
    // Ballistic and cruise missiles: launchers
    { id: "iskander-kursk", name: "Iskander-M battalions, Kursk region", equipment: "iskander-m", base: "iskander-kursk", count: est(8, 12, LAUNCHERS, TRUCKS) },
    { id: "iskander-k-kursk", name: "Iskander-K battalion, Kursk region", equipment: "iskander-k", base: "iskander-kursk", count: est(4, 8, LAUNCHERS, TRUCKS) },
    { id: "iskander-bryansk", name: "Iskander-M battalion, Bryansk region", equipment: "iskander-m", base: "iskander-bryansk", count: est(6, 10, LAUNCHERS, TRUCKS) },
    { id: "iskander-rostov", name: "Iskander-M battalion, Rostov region", equipment: "iskander-m", base: "iskander-rostov", count: est(6, 10, LAUNCHERS, TRUCKS) },
    { id: "iskander-krasnodar", name: "Iskander-M battalions, Krasnodar region", equipment: "iskander-m", base: "iskander-krasnodar", count: est(8, 14, OUT_OF_CRIMEA, TRUCKS) },
    { id: "iskander-k-krasnodar", name: "Iskander-K battalion, Krasnodar region", equipment: "iskander-k", base: "iskander-krasnodar", count: est(4, 6, OUT_OF_CRIMEA, TRUCKS) },
    { id: "kn23", name: "KN-23 launchers", equipment: "kn-23", base: "iskander-voronezh", count: est(4, 8, KN23, "Game estimate: North Korea sent launchers with the missiles; how many is not published") },
    // One-way drones: launch rails and vehicles
    { id: "geran-oryol", name: "Jet Geran launchers, Oryol region", equipment: "geran-5", base: "drones-oryol", count: est(20, 36, TSYMBULOVA, RAILS) },
    { id: "geran-oryol-2", name: "Geran-2 launchers, Oryol region", equipment: "geran-2", base: "drones-oryol", count: est(8, 16, DRONES, RAILS) },
    { id: "geran-bryansk", name: "Jet Geran launchers, Bryansk region", equipment: "geran-5", base: "drones-bryansk", count: est(12, 24, PORTS, RAILS) },
    { id: "geran-smolensk", name: "Geran-2 launchers, Smolensk region", equipment: "geran-2", base: "drones-smolensk", count: est(16, 26, DRONES, "At least 22 drones can be sent at once from its 4 fixed platforms and 4 vehicles") },
    { id: "geran-rostov", name: "Geran-2 launchers, Rostov region", equipment: "geran-2", base: "drones-rostov", count: est(20, 36, PORTS, RAILS) },
    { id: "geran-krasnodar", name: "Geran-2 launchers, Krasnodar region", equipment: "geran-2", base: "drones-krasnodar", count: est(14, 26, PORTS, RAILS) },
    { id: "geran-krasnodar-2", name: "Jet Geran launchers, Krasnodar region", equipment: "geran-5", base: "drones-krasnodar", count: est(8, 16, PORTS, RAILS) },
    { id: "geran-donetsk", name: "Jet Geran launchers, Donetsk", equipment: "geran-5", base: "drones-donetsk", count: est(6, 14, PORTS, RAILS) },
    { id: "geran-chauda", name: "Geran-2 launchers, Crimea", equipment: "geran-2", base: "chauda", count: est(8, 16, PORTS, RAILS) },
    // Air defence
    { id: "s400-crimea", name: "S-400 battalions, Crimea", equipment: "s-400", base: "ad-crimea", count: est(1, 3, CRIMEA_SAMS, "Several were destroyed or withdrawn in 2026; what is left is not published") },
    { id: "s400-krasnodar", name: "S-400 battalions, Krasnodar region", equipment: "s-400", base: "ad-krasnodar", count: est(3, 5, ARMY4, SAMS) },
    { id: "s400-rostov", name: "S-400 battalions, Rostov region", equipment: "s-400", base: "ad-rostov", count: est(3, 5, ARMY4, SAMS) },
    { id: "s400-belgorod", name: "S-400 battalions, Belgorod and Kursk regions", equipment: "s-400", base: "ad-belgorod", count: est(2, 5, ARMY4, SAMS) },
    { id: "s400-voronezh", name: "S-400 battalions, Voronezh region", equipment: "s-400", base: "ad-voronezh", count: est(2, 4, ARMY4, SAMS) },
    { id: "s400-moscow", name: "S-400 battalion near Moscow", equipment: "s-400", base: "space", count: est(1, 2, W("S-400_missile_system"), "Moscow has many more, which stay there; the game counts those that guard this place") },
    ...([
      ["ad-crimea", "Crimea", 2], ["ad-krasnodar", "Krasnodar region", 2], ["ad-rostov", "Rostov region", 2], ["ad-belgorod", "Belgorod region", 3], ["iskander-kursk", "Kursk region", 1],
      ["iskander-bryansk", "Bryansk region", 1], ["drones-oryol", "Oryol region", 1], ["drones-donetsk", "Donetsk", 1],
    ] as const).map(([base, name, count]) => ({
      id: `buk-${base}`, name: `Buk-M2 and M3 batteries, ${name}`, equipment: "buk-m3", base, count: n(count, W("Buk_missile_system"), { date: READ, estimate: true, note: SAMS }),
    })),
    ...([
      ["iskander-krasnodar", "Krasnodar region", 3], ["iskander-rostov", "Rostov region", 3], ["iskander-kursk", "Kursk region", 3], ["iskander-voronezh", "Voronezh region", 3], ["drones-bryansk", "Bryansk region", 3],
      ["drones-rostov", "Millerovo area", 3], ["saky", "Saky", 3],
    ] as const).map(([base, name, count]) => ({
      id: `tor-${base}`, name: `Tor-M2 battery, ${name}`, equipment: "tor-m2", base, count: n(count, W("Tor_missile_system"), { date: READ, estimate: true, note: SAMS }),
    })),
    ...([
      ["belbek", "Belbek", 2], ["hvardiiske", "Hvardiiske", 2], ["chauda", "Chauda", 2], ["krymsk", "Krymsk", 2], ["primorsko-akhtarsk", "Primorsko-Akhtarsk", 2], ["yeysk", "Yeysk", 1], ["morozovsk", "Morozovsk", 3],
      ["millerovo", "Millerovo", 2], ["marinovka", "Marinovka", 3], ["akhtubinsk", "Akhtubinsk", 2], ["voronezh", "Voronezh", 2], ["borisoglebsk", "Borisoglebsk", 2], ["lipetsk", "Lipetsk", 3], ["kursk", "Kursk", 2],
      ["savasleyka", "Savasleyka", 3], ["shaykovka", "Shaykovka", 3], ["ivanovo", "Ivanovo", 2], ["dyagilevo", "Dyagilevo", 3], ["engels", "Engels", 4], ["drones-oryol", "Oryol region", 3], ["drones-smolensk", "Smolensk region", 2],
      ["drones-krasnodar", "Krasnodar region", 2], ["novorossiysk", "Novorossiysk", 4], ["rostov-command", "Rostov headquarters", 3], ["armavir", "Armavir", 3], ["space", "Krasnoznamensk", 4],
    ] as const).map(([base, name, count]) => ({
      id: `pantsir-${base}`, name: `Pantsir vehicles, ${name}`, equipment: "pantsir-s1", base, count: n(count, W("Pantsir_missile_system"), { date: READ, estimate: true, note: SAMS }),
    })),
    { id: "voronezh-radar", name: "Voronezh-DM radar", equipment: "voronezh-dm", base: "armavir", count: n(1, W("Voronezh_radar"), { date: READ }) },
    // Black Sea Fleet
    { id: "frigate", name: "Admiral Makarov", names: ["Admiral Makarov"], equipment: "admiral-grigorovich", base: "novorossiysk", count: n(1, FLEET, { date: READ, estimate: true, note: "Damaged in August 2026; whether it can fire again is not published. Its sister Admiral Essen was put out of action" }) },
    { id: "buyan", name: "Buyan-M missile corvettes", equipment: "buyan-m", base: "novorossiysk", count: est(1, 2, FLEET, "One was put out of action in September 2026; one or two still fire") },
    { id: "ssk-blacksea", name: "Kilo-class submarine at sea", equipment: "kilo-636", base: "ssk-blacksea", count: n(1, SUBS, { date: READ, estimate: true, note: "Game estimate: up to four are left of six" }) },
    { id: "kilo", name: "Kilo-class submarines, Novorossiysk", equipment: "kilo-636", base: "novorossiysk", count: est(1, 3, SUBS, "Game estimate: up to four are left of six, one of them at sea. Three have a cage against drones over the tower (Aug 2026)") },
    // Space
    { id: "persona", name: "Persona camera satellites", equipment: "persona", base: "space", count: est(1, 2, W("Persona_(satellite)"), "Two were launched in 2013 and 2015; whether both still work is not published") },
    { id: "kondor", name: "Kondor-FKA radar satellites", equipment: "kondor-fka", base: "space", count: n(2, W("Kondor_(satellite)"), { date: READ, note: "Launched in May 2023 and Nov 2024" }) },
    { id: "tundra", name: "Tundra missile-warning satellites", equipment: "tundra-eks", base: "space", count: est(1, 4, W("EKS_(satellite_system)"), "Six were launched by 2022; independent observers think several no longer work") },
    ...RUS_UKRAINE_ARMY.units,
  ],
  stocks: [
    { equipment: "iskander-m", count: n(180, STOCKS, { estimate: true, date: READ, range: [115, 300], note: `${STORE}: about 115 new ones, and up to 400 older target missiles (RM-48U) that are fired as well` }) },
    { equipment: "iskander-k", count: est(80, 200, STOCKS, "Game estimate: not given on its own") },
    { equipment: "kn-23", count: est(40, 90, KN23, "Game estimate: about 50 were left in July 2026 and 40 more came") },
    { equipment: "kh-101", count: est(80, 200, STOCKS, `${STORE}: 80 to 87 made a month, fired about as fast`) },
    { equipment: "kalibr", count: est(60, 200, STOCKS, `${STORE}: 450 or more in all, for every fleet; few ships here are left to fire them`) },
    { equipment: "oniks", count: est(20, 80, BASTION, "Game estimate: kept for ships, and fired at Odesa too") },
    { equipment: "kh-35", count: est(30, 100, W("Kh-35"), "Game estimate: not published") },
    { equipment: "kinzhal", count: est(15, 50, STOCKS, `${STORE}: production has stopped`) },
    { equipment: "kh-32", count: est(40, 120, W("Kh-22"), "Game estimate: old Kh-22 and new Kh-32 together") },
    { equipment: "kh-59", count: est(150, 450, W("Kh-59"), "Game estimate: not published") },
    { equipment: "kh-31p", count: est(100, 300, W("Kh-31"), "Game estimate: not published") },
    { equipment: "umpk", count: est(3000, 8000, W("UMPK_(bomb_kit)"), "Game estimate: more than a hundred are dropped every day, nearly all of them on the front") },
    { equipment: "geran-2", count: est(1500, 4000, STOCKS, `${STORE}: a reserve of about 6,200 of all types`) },
    { equipment: "geran-5", count: est(1000, 3000, JETS, "Game estimate: more than 4,000 jet drones were launched in October 2026") },
    { equipment: "s-400", count: est(400, 900, ARMY4, LOADS) },
    { equipment: "buk-m3", count: est(250, 600, W("Buk_missile_system"), LOADS) },
    { equipment: "tor-m2", count: est(400, 900, W("Tor_missile_system"), LOADS) },
    { equipment: "pantsir-s1", count: est(900, 2200, W("Pantsir_missile_system"), LOADS) },
    { equipment: "shtil-1", count: n(24, W("Admiral_Grigorovich-class_frigate"), { date: READ, note: "24 on the frigate" }) },
  ],
  supply: [
    { equipment: "iskander-m", perDay: est(2, 3.5, STOCKS, "65 a month and 40 target missiles, nearly all for this war") },
    { equipment: "kn-23", perDay: est(0.2, 1, KN23, "Game estimate: they come by train in batches") },
    { equipment: "kh-101", perDay: est(2.2, 2.9, STOCKS, "80 to 87 a month") },
    { equipment: "kalibr", perDay: est(0.5, 1, STOCKS, "29 a month, for every fleet") },
    { equipment: "kh-59", perDay: est(0.5, 2, W("Kh-59"), "Game estimate: no rate is published") },
    { equipment: "geran-2", perDay: est(65, 95, STOCKS, "2,000 to 2,800 a month") },
    { equipment: "geran-5", perDay: est(90, 130, STOCKS, "Up to 3,000 to 4,000 a month (Geran-4 and Geran-5)") },
    { equipment: "pantsir-s1", perDay: est(5, 15, W("Pantsir_missile_system"), "Game estimate: no rate is published") },
    { equipment: "s-400", perDay: est(2, 5, W("S-400_missile_system"), "Game estimate: no rate is published") },
  ],
  strengths: [
    "Ballistic missiles that arrive within minutes, from launchers in the woods behind the border. Ukraine has few interceptors left for them.",
    "Up to 7,000 attack drones a month, two thirds of them jets that are hard to catch.",
    "About 600 modern combat aircraft that strike from far behind their own lines.",
    "Bombers that fire cruise missiles from deep inside Russia, where little can reach them.",
    "It makes new missiles and drones faster than before the war.",
  ],
  weaknesses: [
    "Air bases and launch areas lie within reach of Ukraine's drones and missiles. Aircraft stand in the open on most of them.",
    "Its air defence lost hundreds of vehicles and radars in 2026 and cannot cover a country this large. Crimea is the weakest place.",
    "It sees low-flying cruise missiles and drones late.",
    "Few radar planes, bombers and Black Sea Fleet ships are left.",
    "Its ballistic and cruise missiles are fired about as fast as they are made.",
  ],
  doctrine: [
    "Fires drones by the hundred, then cruise and ballistic missiles that arrive together, to use up interceptors.",
    "In the game it goes for air bases, launch areas, air defence and command posts. In reality it also strikes power plants, railways and homes: the game leaves these out for both sides.",
    "Fires ballistic missiles at batteries and aircraft that its drones have just seen.",
    "Hides its missile launchers in the woods between launches and moves them after they fire.",
    "Keeps its fighters and bombers out of reach of Ukraine's air defence.",
  ],
  playbook: {
    posture: "attack", submarines: { answerH: 1, gapH: 24, most: 1 }, scouts: 2, patrols: { areas: 1, fighters: 2 }, hides: true, decoys: 3, saveBelow: 0.7,
    waves: { answerH: 1, gapH: 10, share: 0.35, targets: 3, dronesFirstMin: 20, reserve: 0.2 },
    air: { gapH: 10, baseGapH: 16, groups: 1, maxRisk: 0.1, supportRisk: 0.1 },
    boats: { answerH: 6, gapH: 24, flotillas: 1 },
    wants: { air: 3, "air-defence": 2, command: 1.5, missile: 2.5, naval: 1, ships: 1, army: 1, front: 1.2 },
    ground: { from: 1.05, most: 2, answerH: 0 },
    guards: ["command", "missile", "air", "air-defence"],
  },
  politics: { stays: true, support: 100, why: "It began this war and fights it from its own country." },
  network: {
    joins: "Russia's air defence in the south and west", aircraftLink: false,
    how: "Radars, S-400 regiments and fighters are run by the headquarters of the air and air defence armies; for the south that is the 4th, in Rostov. Its fighters have a data link of their own, but few of its missiles in flight can be sent a new place.",
    source: ARMY4,
    post: { base: "RUS:rostov-command", what: "The headquarters of the 4th Air and Air Defence Army joins the radars and batteries from Crimea to the border into one picture. Without it each battery fights on its own radar. In reality other armies run the parts further north; in the game the network hangs on this one.", ifCut: "alone", source: ARMY4, estimate: true },
    estimate: true,
  },
  lowFlight: {
    how: "Where Ukraine's air defence can reach them, its jets fly low too. Ground radars see them only from about 40 km off. The game leaves out what this costs: more fuel, and a shorter reach for missiles let go from low down.",
    source: "https://ca.news.yahoo.com/neither-russia-nor-ukraine-control-151000276.html",
  },
  sinceThen: [
    "Russia took Crimea in 2014 and invaded the rest of Ukraine on 24 February 2022. The UN General Assembly condemned both and calls on it to withdraw. Russia calls the war a special military operation.",
    "June 2025: drones carried in on trucks hit bomber bases as far away as Siberia. The bombers that are left moved to the Far East.",
    "2026: Ukrainian drones and missiles hit air defence in Crimea, the ships at Novorossiysk, and Su-34 bombers at Borisoglebsk and Marinovka. The Iskander launchers were taken out of Crimea.",
    "25 November 2026: three MiG-31s and a Su-34 were hit at Savasleyka.",
    "December 2026: 36 ballistic missiles, 40 cruise missiles and 243 drones in one attack on Ukraine on 22 and 23 December.",
    "The first of three short holiday truces ended on the night of 25 to 26 December 2026. Both sides say that the other broke it.",
  ],
  sources: [
    { title: "Meduza, 26 Dec 2026: strikes on Kyiv as the first holiday truce ends", url: TRUCE, date: READ },
    { title: "Institute for the Study of War, 20 Dec 2026: the front and the strikes of both sides", url: ISW, date: READ },
    { title: "Russian Air Force, totals (Global Military, 20 Dec 2026)", url: TOTALS, date: READ },
    { title: "Regiments of the Russian Air Force (Wikipedia)", url: REGIMENTS, date: READ },
    { title: "4th Air and Air Defence Army (Wikipedia)", url: ARMY4, date: READ },
    { title: "Ukrainian intelligence on Russia's missile stocks and production (Ukrainska Pravda, 21 Oct 2026)", url: STOCKS, date: READ },
    { title: "Militarnyi: nine Iskander launch sites near the border", url: SITES, date: READ },
    { title: "United24: how many Iskander launchers were hit since August 2026", url: LAUNCHERS, date: READ },
    { title: "Ukrainska Pravda, 1 Oct 2026: inside Russia's drone bases", url: PORTS, date: READ },
    { title: "Tu-95MS that still fly (Militarnyi, Dec 2026)", url: TU95, date: READ },
    { title: "Tu-160 used against Ukraine (UNN, from Defense Express)", url: TU160, date: READ },
    { title: "Militarnyi: missile ships out of action at Novorossiysk", url: FLEET, date: READ },
    { title: "RBC-Ukraine: air defence losses in Crimea", url: CRIMEA_SAMS, date: READ },
  ],
  approved: null,
};
