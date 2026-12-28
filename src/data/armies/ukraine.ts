import { W } from "../countries/sources";
import { army } from "../countries/army";

/**
 * The army groups at the front in Ukraine (step 14, land part), both sides side by side. Read 26 Dec 2026.
 *
 * Published: about 712,000 Russian soldiers along 1,200 km (Ukraine's commander, February 2026), about 3,460 working
 * Russian tanks and 1,120 Ukrainian ones, and which parts of the front the Institute for the Study of War reports
 * on. Everything else here is a game estimate. The groups stand at game positions behind the middle of their
 * sector, not where any headquarters or unit really is.
 */
const READ = "2026-12-26";
const ISW = "https://www.criticalthreats.org/analysis/russian-offensive-campaign-assessment-december-17-2026";
const LENGTH = "https://www.ukrinform.net/rubric-ato/4088438-frontline-spans-about-1200-km-syrskyi-names-size-of-russian-forces.html";
const TANKS = "https://defenseandtech.com/how-many-tanks-does-russia-have/";
const ARMS = W("List_of_equipment_of_the_Armed_Forces_of_Ukraine");
const SIDE = "The number of soldiers along the whole front is published, their split over the sectors is not.";

export const UKR_ARMY = army(READ, [
  { id: "front-kupiansk", name: "Ukrainian army group, Kupiansk", short: "Kupiansk", at: [49.68, 37.58], source: ISW, note: SIDE,
    troops: [["t-64", 40, 70], ["bmp-2", 120, 200], ["bohdana", 35, 60], ["akatsiya", 40, 70], ["fpv-team", 260, 360]] },
  { id: "front-lyman", name: "Ukrainian army group, Lyman", short: "Lyman", at: [49.02, 37.79], source: ISW, note: SIDE,
    troops: [["t-72", 50, 80], ["bmp-2", 130, 210], ["krab", 30, 50], ["akatsiya", 40, 70], ["fpv-team", 300, 400]] },
  { id: "front-kostiantynivka", name: "Ukrainian army group, Kostiantynivka", short: "Kostiantynivka", at: [48.59, 37.54], source: ISW, note: SIDE,
    troops: [["t-72", 60, 90], ["bradley", 50, 80], ["m113", 120, 200], ["bohdana", 50, 80], ["m109", 40, 60], ["fpv-team", 320, 440]] },
  { id: "front-pokrovsk", name: "Ukrainian army group, Dobropillia", short: "Dobropillia", at: [48.4, 36.88], source: ISW, note: SIDE,
    troops: [["t-72", 60, 100], ["t-64", 30, 50], ["bradley", 40, 70], ["bmp-2", 140, 220], ["bohdana", 50, 80], ["caesar", 25, 45], ["fpv-team", 340, 460]] },
  { id: "front-huliaipole", name: "Ukrainian army group, Zaporizhzhia", short: "Zaporizhzhia", at: [47.67, 35.96], source: ISW, note: `Ukraine has been attacking in this part since February 2026. ${SIDE}`,
    troops: [["leopard-2", 25, 45], ["t-72", 70, 110], ["bradley", 40, 70], ["bmp-2", 140, 220], ["krab", 30, 50], ["bohdana", 50, 80], ["fpv-team", 260, 360]] },
  { id: "reserve-east", name: "Ukrainian reserves, east", short: "reserve east", at: [48.95, 36.35], kind: "army", source: ARMS, note: "How many reserves Ukraine has is secret.",
    troops: [["t-64", 40, 60], ["m113", 60, 100], ["m109", 20, 36]] },
  { id: "reserve-south", name: "Ukrainian reserves, south", short: "reserve south", at: [48.15, 34.95], kind: "army", source: ARMS, note: "How many reserves Ukraine has is secret.",
    troops: [["t-72", 60, 90], ["bradley", 40, 60], ["caesar", 20, 36]] },
]);

export const RUS_UKRAINE_ARMY = army(READ, [
  { id: "front-kupiansk", name: "Russian army group, Kupiansk", short: "Kupiansk", at: [49.68, 37.97], host: "UKR", occupied: true, source: LENGTH, note: SIDE,
    troops: [["t-80bvm", 60, 100], ["bmp-2", 140, 220], ["btr-80", 80, 140], ["msta-s", 60, 100], ["fpv-team", 320, 440]] },
  { id: "front-lyman", name: "Russian army group, Lyman", short: "Lyman", at: [49.04, 38.17], host: "UKR", occupied: true, source: ISW, note: SIDE,
    troops: [["t-90m", 30, 50], ["t-72b3", 90, 130], ["bmp-3", 110, 170], ["btr-80", 80, 140], ["msta-s", 80, 120], ["fpv-team", 380, 500]] },
  { id: "front-kostiantynivka", name: "Russian army group, Kostiantynivka", short: "Kostiantynivka", at: [48.45, 37.85], host: "UKR", occupied: true, source: ISW, note: SIDE,
    troops: [["t-80bvm", 40, 70], ["t-72b3", 120, 180], ["bmp-3", 90, 140], ["bmp-2", 160, 240], ["msta-s", 100, 150], ["akatsiya", 60, 90], ["fpv-team", 440, 580]] },
  { id: "front-pokrovsk", name: "Russian army group, Pokrovsk", short: "Pokrovsk", at: [48.21, 37.12], host: "UKR", occupied: true, source: ISW, note: SIDE,
    troops: [["t-90m", 70, 110], ["t-72b3", 110, 160], ["bmp-3", 130, 190], ["bmp-2", 140, 210], ["msta-s", 120, 170], ["akatsiya", 50, 80], ["fpv-team", 460, 620]] },
  { id: "front-huliaipole", name: "Russian army group, Zaporizhzhia", short: "Zaporizhzhia", at: [47.46, 36.18], host: "UKR", occupied: true, source: ISW, note: SIDE,
    troops: [["t-72b3", 80, 120], ["bmp-2", 150, 230], ["btr-80", 80, 130], ["akatsiya", 80, 120], ["fpv-team", 320, 420]] },
  { id: "reserve-donetsk", name: "Russian reserves, Donetsk region", short: "reserve", at: [47.95, 38.25], kind: "army", host: "UKR", occupied: true, source: TANKS, note: "How many reserves Russia has here is not published.",
    troops: [["t-90m", 40, 60], ["bmp-3", 80, 120], ["msta-s", 36, 54]] },
]);
