import { W } from "../countries/sources";
import { army, guests } from "../countries/army";

/**
 * The army groups along the borders of the Baltic states, Poland and Finland with Russia and Belarus (step 14, land
 * part). Read 26 Dec 2026. There is no fighting here: this is an invented war, with the peacetime armies of
 * December 2026 moved up to the border.
 *
 * Nearly all Russian ground forces of this area are fighting in Ukraine, says Finland's army commander
 * (December 2026), so few are here. How many vehicles stand in each place is a game estimate from published totals.
 */
const READ = "2026-12-26";
const EST_LF = W("Estonian_Land_Forces"), LVA_LF = W("Latvian_Land_Forces"), LTU_LF = W("Lithuanian_Land_Forces"), FIN_A = W("Finnish_Army");
const POL_LIST = W("List_of_equipment_of_the_Polish_Land_Forces"), POL_ORDER = W("Polish_Army_order_of_battle");
const BLR_LIST = W("List_of_equipment_of_the_Belarusian_Ground_Forces");
const LATVIA_BRIGADE = "https://militarnyi.com/en/news/nato-multinational-brigade-latvia-readiness/";
const GERMAN_BRIGADE = W("45th_Panzer_Brigade");
const US_BRIGADE = "https://militaeraktuell.at/en/the-u-s-is-withdrawing-an-entire-tank-brigade-back-to-the-united-states/";
const FINNISH_K9 = "https://armyrecognition.com/news/army-news/2026/finland-doubles-k9-artillery-fleet-with-112-new-systems-as-nato-strengthens-russia-border-firepower";
const AWAY = "https://thedefensepost.com/2026/12/13/finnish-army-chief-says-russia-is-building-bases-near-border-surprisingly-fast/";
const DISTRICT = W("Leningrad_Military_District"), KALININGRAD = "https://www.vsd.lt/en/?p=8051", BRIGADE_6 = W("Armed_Forces_of_Belarus");
const THIN = "Most Russian soldiers of this district are in Ukraine.";

export const EST_ARMY = army(READ, [
  { id: "front-narva", name: "Estonian Division, Narva front", short: "Estonian Division", at: [59.3, 27.7], source: EST_LF, note: "1st Infantry Brigade (Tapa) and the reserves of the division, with NATO's British-led battle group.",
    troops: [["cv90", 38, 44], ["k9", 18, 30], ["javelin-team", 120, 200]] },
]);
export const LVA_ARMY = army(READ, [
  { id: "front-latgale", name: "Latvian and NATO brigades, Latgale front", short: "Latgale", at: [56.85, 27.42], source: LVA_LF, note: "Latvia's Mechanised Infantry Brigade and NATO's Canadian-led brigade of 14 countries, with Spanish, Canadian and other tanks.",
    troops: [["cvrt", 80, 130], ["m109", 30, 47], ["spike-team", 110, 180]] },
]);
/** Tanks, vehicles and guns that other countries keep in the brigade in Latvia. They fight there under one command, so they are in Latvia's file. */
export const LVA_GUESTS = guests(READ, "front-latgale", "Canadian-led brigade", LATVIA_BRIGADE, [["leopard-2", 25, 45], ["cv90", 30, 60]]);
export const LTU_ARMY = army(READ, [
  { id: "front-vilnius", name: "Lithuanian and German brigades, Vilnius front", short: "Lithuania", at: [54.47, 25.35], source: LTU_LF, note: "Lithuania's brigade Iron Wolf and other brigades, with Germany's Panzer Brigade 45, which is moving in until the end of 2027.",
    troops: [["boxer", 70, 88], ["pzh-2000", 14, 18], ["caesar", 6, 18], ["javelin-team", 160, 240]] },
]);
export const DEU_GUESTS = guests(READ, "LTU:front-vilnius", "Panzer Brigade 45", GERMAN_BRIGADE, [["puma", 36, 44]]);
export const DEU_TANKS = guests(READ, "LTU:front-vilnius", "Panzer Battalion 203", GERMAN_BRIGADE, [["leopard-2", 36, 44]]);
export const POL_ARMY = army(READ, [
  { id: "front-suwalki", name: "Polish 18th Division, Podlasie front", short: "18th Division", at: [53.44, 23.49], source: POL_ORDER, note: "The 18th Mechanised Division, with its Abrams tanks, and the new 1st Infantry Division.",
    troops: [["abrams", 90, 140], ["rosomak", 120, 180], ["krab", 48, 72], ["spike-team", 160, 240]] },
  { id: "front-masuria", name: "Polish 16th Division, Masuria front", short: "16th Division", at: [54.26, 21.21], source: POL_ORDER, note: "The 16th Mechanised Division, which got the first K2 tanks and K9 howitzers.",
    troops: [["k2", 110, 170], ["bmp-2", 120, 190], ["k9", 60, 96], ["spike-team", 180, 260]] },
  { id: "reserve-mazovia", name: "Polish reserves, Mazovia", short: "11th Division", at: [52.75, 21.3], kind: "army", source: POL_LIST, note: "Part of the 11th Armoured Cavalry Division, moved up from western Poland.",
    troops: [["leopard-2", 80, 120], ["rosomak", 60, 100], ["krab", 24, 36]] },
]);
export const USA_GUESTS = guests(READ, "bemowo", "US armoured brigade", US_BRIGADE, [["abrams", 50, 87], ["bradley", 70, 130], ["m109", 12, 18]]);
export const FIN_ARMY = army(READ, [
  { id: "front-karelia", name: "Finnish army, south-eastern front", short: "Karelia", at: [61.13, 28.52], source: FIN_A, note: "The Karelia Brigade and the Armoured Brigade with their reserves. Finland's wartime army is 280,000 soldiers.",
    troops: [["leopard-2", 80, 120], ["cv90", 80, 102], ["spike-team", 260, 380]] },
]);
export const FIN_GUNS = guests(READ, "front-karelia", "Karelia", FINNISH_K9, [["k9", 60, 96]]);

export const RUS_ARMY = army(READ, [
  { id: "front-narva", name: "Russian army group, Ivangorod", short: "Ivangorod", at: [59.25, 28.11], source: AWAY, note: THIN,
    troops: [["t-72b3", 25, 45], ["bmp-2", 60, 100], ["msta-s", 24, 40], ["kornet-team", 90, 150]] },
  { id: "front-pskov", name: "Russian army group, Pskov", short: "Pskov", at: [56.9, 28.1], source: AWAY, note: `Parts of the 76th Airborne Division (Pskov) that are not in Ukraine. ${THIN}`,
    troops: [["t-72b3", 30, 50], ["btr-80", 80, 130], ["akatsiya", 24, 40], ["kornet-team", 110, 170]] },
  { id: "front-kaliningrad", name: "11th Army Corps, Kaliningrad", short: "Kaliningrad", at: [54.52, 21.21], source: KALININGRAD, note: "Lost many soldiers and vehicles in Ukraine, says Lithuania's intelligence service, and is being built up again.",
    troops: [["t-72b3", 50, 90], ["bmp-2", 90, 150], ["msta-s", 36, 54], ["akatsiya", 24, 40], ["kornet-team", 160, 240]] },
  { id: "front-vyborg", name: "44th Army Corps, Vyborg front", short: "Vyborg", at: [60.97, 28.92], source: DISTRICT, note: `A new corps in the area opposite Finland. ${THIN}`,
    troops: [["t-80bvm", 30, 50], ["bmp-2", 80, 130], ["msta-s", 30, 48], ["kornet-team", 130, 200]] },
  { id: "reserve-luga", name: "Russian reserves, Leningrad region", short: "reserve", at: [58.75, 29.85], kind: "army", source: AWAY, note: THIN,
    troops: [["t-80bvm", 20, 40], ["bmp-3", 50, 80], ["msta-s", 18, 36]] },
]);
export const BLR_ARMY = army(READ, [
  { id: "front-ashmyany", name: "120th Mechanised Brigade, Ashmyany front", short: "120th Brigade", at: [54.2, 26.05], source: BRIGADE_6, note: "From Minsk.",
    troops: [["t-72", 80, 120], ["bmp-2", 140, 200], ["akatsiya", 36, 54], ["kornet-team", 100, 160]] },
  { id: "front-grodno", name: "6th Mechanised Brigade, Grodno front", short: "6th Brigade", at: [53.4, 23.91], source: BRIGADE_6, note: "From Grodno.",
    troops: [["t-72", 80, 120], ["bmp-2", 140, 200], ["akatsiya", 36, 54], ["kornet-team", 100, 160]] },
  { id: "reserve-slonim", name: "11th Mechanised Brigade (Slonim)", short: "11th Brigade", at: [53.09, 25.32], kind: "army", source: BLR_LIST, note: "About 500 tanks were listed in the whole country.",
    troops: [["t-72", 70, 110], ["bmp-2", 100, 150], ["akatsiya", 24, 36]] },
]);
