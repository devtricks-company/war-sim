import { W } from "../countries/sources";
import { army } from "../countries/army";

/**
 * The army groups along the border of India and Pakistan (step 14, land part). Read 26 Dec 2026. Corps, their places
 * and the totals of each type are published; how many vehicles are in each sector is a game estimate. Both sides
 * also have many towed guns, which are counted with the howitzers here.
 */
const READ = "2026-12-26";
const IND_LIST = W("List_of_equipment_of_the_Indian_Army"), PAK_LIST = W("List_of_equipment_of_the_Pakistan_Army");
const PAK_CORPS = "https://www.globalsecurity.org/military/world/pakistan/army-orbat.htm";

export const IND_ARMY = army(READ, [
  { id: "front-kashmir", name: "Indian XV and XVI Corps, Kashmir", short: "Kashmir", at: [33.99, 74.37], source: W("XVI_Corps_(India)"), note: "Mostly infantry in the mountains along the Line of Control.",
    troops: [["bmp-2", 60, 100], ["m777", 60, 90], ["kornet-team", 260, 360], ["spike-team", 80, 140]] },
  { id: "front-jammu", name: "Indian IX Corps, Jammu", short: "Jammu", at: [32.53, 74.88], source: W("Western_Command_(India)"), note: "Between the Chenab and the Ravi.",
    troops: [["t-90s", 60, 100], ["t-72", 110, 170], ["bmp-2", 120, 180], ["k9", 18, 30], ["m777", 30, 50], ["kornet-team", 160, 250]] },
  { id: "front-amritsar", name: "Indian XI Corps, Amritsar", short: "XI Corps", at: [31.52, 74.72], source: W("XI_Corps_(India)"), note: "Holds the Punjab, with the 55th Mechanised and the 23rd Armoured Brigade.",
    troops: [["t-90s", 110, 160], ["t-72", 80, 120], ["bmp-2", 150, 220], ["k9", 36, 54], ["kornet-team", 220, 320]] },
  { id: "front-rajasthan", name: "Indian X and XII Corps, Rajasthan", short: "Rajasthan", at: [28.81, 72.73], source: W("XII_Corps_(India)"), note: "The 140th Armoured Brigade here has Arjun tanks.",
    troops: [["arjun", 70, 110], ["t-90s", 130, 180], ["bmp-2", 150, 220], ["k9", 36, 54], ["kornet-team", 110, 170]] },
  { id: "strike-patiala", name: "Indian II Corps (Patiala)", short: "II Corps", at: [30.35, 76.4], kind: "army", source: W("II_Corps_(India)"), note: "A strike corps: made to attack, with the 1st Armoured Division.",
    troops: [["t-90s", 130, 190], ["bmp-2", 120, 180], ["k9", 30, 50]] },
  { id: "strike-bathinda", name: "Indian armoured reserves (Bathinda)", short: "reserve", at: [30.2, 74.95], kind: "army", source: IND_LIST, note: "Armoured brigades behind the border of the Punjab and Rajasthan.",
    troops: [["t-90s", 80, 120], ["bmp-2", 90, 130], ["m777", 18, 36]] },
]);

export const PAK_ARMY = army(READ, [
  { id: "front-kashmir", name: "Pakistani X Corps, Kashmir", short: "X Corps", at: [33.6, 73.75], source: PAK_CORPS, note: "Mostly infantry in the mountains along the Line of Control.",
    troops: [["al-zarrar", 20, 40], ["m113", 60, 100], ["sh-15", 30, 50], ["m109", 40, 70], ["hj-8-team", 340, 460]] },
  { id: "front-sialkot", name: "Pakistani XXX Corps, Sialkot", short: "XXX Corps", at: [32.41, 74.62], source: PAK_CORPS, note: "The 8th and 15th Infantry Division, with armoured brigades.",
    troops: [["al-khalid", 80, 120], ["al-zarrar", 60, 100], ["m113", 170, 250], ["m109", 70, 110], ["hj-8-team", 240, 340]] },
  { id: "front-lahore", name: "Pakistani IV Corps, Lahore", short: "IV Corps", at: [31.55, 74.43], source: PAK_CORPS, note: "The 10th and 11th Infantry Division, behind a canal that was dug to stop tanks.",
    troops: [["t-80ud", 70, 110], ["al-zarrar", 70, 110], ["m113", 170, 250], ["sh-15", 36, 54], ["m109", 60, 90], ["hj-8-team", 260, 360]] },
  { id: "front-bahawalpur", name: "Pakistani XXXI Corps, Bahawalpur", short: "XXXI Corps", at: [28.98, 72.52], source: PAK_CORPS, note: "The 26th Mechanised and the 35th Infantry Division in the desert.",
    troops: [["al-khalid", 90, 130], ["t-80ud", 40, 70], ["m113", 150, 220], ["sh-15", 30, 50], ["m109", 50, 80], ["hj-8-team", 160, 240]] },
  { id: "strike-mangla", name: "Pakistani I Corps (Mangla)", short: "I Corps", at: [32.8, 73.85], kind: "army", source: PAK_CORPS, note: "A strike corps with the 6th Armoured Division.",
    troops: [["vt-4", 110, 170], ["m113", 120, 180], ["sh-15", 36, 54]] },
  { id: "strike-multan", name: "Pakistani II Corps (Multan)", short: "II Corps", at: [30.2, 71.6], kind: "army", source: PAK_LIST, note: "A strike corps with the 1st Armoured Division.",
    troops: [["al-khalid", 100, 150], ["m113", 120, 180], ["m109", 40, 60]] },
]);
