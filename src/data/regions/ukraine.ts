import type { Campaign } from "../campaigns";
import { RUS_UKRAINE } from "../countries/rus-ukraine";
import { UKR } from "../countries/ukr";
import type { FrontSector } from "../fronts";
import type { HeldLand } from "../held";
import { n } from "../sourced";
import type { CloudBand } from "../weather";
import { checked, type Region } from "./region";

/**
 * Russia and Ukraine (roadmap step 12): the long-range part of a war that is really going on. Drones, missiles
 * and aircraft against launchers, air bases and air defence, from the end of December 2026 on.
 * The armies at the front came with step 14. The game has no nuclear weapons and no attacks on cities, power plants
 * or oil: only military targets, for both sides.
 */
const WEATHER = "https://weatherspark.com/y/96633/Average-Weather-in-Kiev-Ukraine-Year-Round";
const EST = { estimate: true, date: "2026-12-26" } as const;

/** December and January. Kyiv is published, the other latitudes are estimates beside it. */
const CLOUDS: readonly CloudBand[] = [
  { fromLat: -90, chance: n(0.6, WEATHER, { ...EST, note: "The Black Sea coast and Crimea: a little clearer than Kyiv" }) },
  { fromLat: 47.5, chance: n(0.7, WEATHER, { date: "2026-12-26", note: "Kyiv is cloudy 71% of the time in December and 69% in January" }) },
  { fromLat: 53, chance: n(0.8, WEATHER, { ...EST, note: "Central Russia: cloudier than Kyiv in winter" }) },
];

/**
 * The front line as it was around 20 Dec 2026, drawn by us from the towns that the daily reports of the Institute for
 * the Study of War name as held by one side or fought over. It is a rough line for a game map, exact to 10 or 20 km
 * at best. Small strips along the border in the Kharkiv and Sumy regions are left out.
 */
const HELD: HeldLand = {
  by: RUS_UKRAINE.mapId,
  of: UKR.mapId,
  name: "Held by Russia, about 20 Dec 2026",
  labelAt: { lat: 47.0, lon: 36.1 },
  front: [
    [50.0, 37.75], [49.82, 37.68], [49.71, 37.75], [49.52, 37.88], [49.35, 37.85], [49.18, 37.93], [49.03, 37.98], [48.88, 38.0], // Kupyansk, Borova, Lyman
    [48.72, 37.88], [48.56, 37.75], [48.45, 37.6], [48.38, 37.42], [48.4, 37.2], [48.35, 37.02], [48.2, 36.95], // Kostiantynivka, Dobropillia, Pokrovsk
    [48.03, 36.75], [47.88, 36.5], [47.7, 36.28], [47.55, 36.05], [47.46, 35.85], [47.46, 35.6], [47.56, 35.4], [47.55, 35.2], // Novopavlivka, Huliaipole, Orikhiv
    [47.55, 34.75], [47.5, 34.4], [47.32, 34.05], [47.05, 33.75], [46.85, 33.5], [46.76, 33.35], [46.71, 33.1], [46.66, 32.85], [46.6, 32.6], [46.55, 32.3], [46.57, 31.95], [46.53, 31.55], // the Dnipro
  ],
  inside: { lat: 47.0, lon: 35.5 },
  date: "2026-12-20",
  sources: [
    { title: "Institute for the Study of War, 20 Dec 2026", url: "https://www.criticalthreats.org/analysis/russian-offensive-campaign-assessment-december-20-2026" },
    { title: "Institute for the Study of War, 17 Dec 2026", url: "https://www.criticalthreats.org/analysis/russian-offensive-campaign-assessment-december-17-2026" },
    { title: "UN General Assembly resolution 68/262 on Crimea", url: "https://en.wikipedia.org/wiki/United_Nations_General_Assembly_Resolution_68/262" },
  ],
  note: "Approximate, about 20 December 2026. Russia holds the shaded part of Ukraine: Crimea since 2014, the rest since 2022 or, in the Donbas, partly through forces it backed since 2014. In the game the line moves when an army group attacks with enough strength.",
};

/**
 * The parts of the front where the armies can move (step 14, land part). Russia pushes west and north-west, Ukraine the
 * other way. In reality the whole line moves by a few hundred metres on a good day: Russia took between 83 and 113 km²
 * in all of 2026 by the counts of independent observers, 8,350 by its own. The game lets a much stronger side move
 * faster than anybody has since 2023, so that three days can matter. The Dnipro and the northern border stand still.
 */
const PACE = "Trenches, mines and drones on both sides stop nearly every attack. In 2026 the line hardly moved.";
const FRONTS: readonly FrontSector[] = [
  { id: "ua-kupiansk", name: "Kupiansk", groups: ["UKR:front-kupiansk", "RUS:front-kupiansk"], push: 270, line: HELD.front.slice(0, 5), defence: 2, pace: 5, why: `${PACE} Here the Oskil river lies behind Ukraine's lines.` },
  { id: "ua-lyman", name: "Lyman and Sloviansk", groups: ["UKR:front-lyman", "RUS:front-lyman"], push: 265, line: HELD.front.slice(4, 9), defence: 2, pace: 5, why: `${PACE} Here are woods and the Donets river.` },
  { id: "ua-kostiantynivka", name: "Kostiantynivka", groups: ["UKR:front-kostiantynivka", "RUS:front-kostiantynivka"], push: 305, line: HELD.front.slice(8, 12), defence: 1.8, pace: 5, why: `${PACE} Here the fighting goes from house to house, in towns.` },
  { id: "ua-pokrovsk", name: "Dobropillia and Pokrovsk", groups: ["UKR:front-pokrovsk", "RUS:front-pokrovsk"], push: 320, line: HELD.front.slice(11, 16), defence: 1.7, pace: 6, why: `${PACE} Here is open land behind the mining towns.` },
  { id: "ua-zaporizhzhia", name: "Huliaipole and Orikhiv", groups: ["UKR:front-huliaipole", "RUS:front-huliaipole"], push: 325, line: HELD.front.slice(15), defence: 1.6, pace: 8, why: `${PACE} Here is open steppe, and Ukraine has been attacking since February 2026.` },
];

const REAL = "This war began when Russia invaded Ukraine on 24 February 2022. It is really going on, and people die in it every day. The game shows only its long-range part, with simplified rules and many estimates. It is not a prediction.";
const LAND = {
  A: "The armies face each other in five sectors, listed under The front on land on the left. Russia has more troops at every one of them, but trenches, mines and drones favour the defender: hold, and hit the army groups that attack you. If Russia pushes the front back too far, you lose the war.",
  B: "The armies face each other in five sectors, listed under The front on land on the left. You have more troops at every one of them, but trenches, mines and drones favour the defender. Hit Ukraine's groups with bombs and drones first, bring up your reserves, and attack where you are clearly stronger.",
} as const;
const RULES = "In reality the front hardly moves; in the game a much stronger attack can push it a few kilometres a day. There are no nuclear weapons. In reality Russia also strikes homes and power plants, and Ukraine strikes oil refineries: in the game only military targets count, for both sides.";

export const UKRAINE_CAMPAIGN: Campaign = {
  id: "ukraine-3",
  region: "ukraine",
  name: "Russia-Ukraine war",
  length: "3 days",
  about: "Drones by the hundred, few interceptors: hunt the launchers.",
  setup: {
    A: { name: "Ukraine", countries: [UKR.mapId] },
    B: { name: "Russia", countries: [RUS_UKRAINE.mapId] },
    control: { mode: "A" },
  },
  attacker: "A",
  player: "A",
  seed: 1,
  lengthH: 72,
  speed: 600,
  playMin: "30 to 45",
  briefing: {
    A: [
      "Late December 2026, the fifth winter of the war. A short holiday truce has just ended, and the strikes have begun again. You command Ukraine's long-range war: hundreds of FP-1 and Liutyi drones, Neptune and Flamingo cruise missiles, about 100 fighters and strike aircraft, and an air defence with very few Patriot interceptors left.",
      "Russia fires jet drones by the hundred, cruise missiles from bombers far away, and Iskander ballistic missiles that arrive within minutes. Its launchers stand in the woods behind the border, and its aircraft on fields within reach of your drones. Its air defence is strong, but thin in many places, most of all in Crimea.",
      "You have three days. Find the launchers and destroy them, and hit the air bases. Send cheap drones first, so that the few missiles you have get through. Keep the Patriots for ballistic missiles. Your jets fly low, so air defence sees them only from about 40 km off: send them round the batteries you have found, not over them.",
      LAND.A,
      REAL,
      RULES,
    ],
    B: [
      "Late December 2026, the fifth winter of the war. A short holiday truce has just ended, and the strikes have begun again. You command Russia's long-range forces against Ukraine: jet drones and Geran-2, Iskander missiles, bombers with cruise missiles, and about 200 fighters and strike aircraft near the front.",
      "Ukraine is short of interceptors for ballistic missiles, but it stops most drones, and it hits back: its drones and Neptune missiles reach your launch areas and nearly all your air bases. Your air defence has lost much this year and cannot be everywhere.",
      "You have three days. Hold out until the time runs out, or hit so many of Ukraine's bases, or destroy so many of its aircraft, that its campaign fails. Move your launchers after they fire, and spread your aircraft: what stands in the open is found.",
      LAND.B,
      REAL,
      RULES,
    ],
  },
  goals: [
    { kind: "launchers", count: 14 },
    { kind: "bases", baseKinds: ["air"], count: 5, share: 0.5 },
    { kind: "defend", count: 8, countVsPerson: 14, share: 0.5 },
    { kind: "aircraft", max: 55 }, // more since fighters on patrol meet strikes (engine 0.43.0)
    { kind: "line", km: 5 },
  ],
};

/** The same war over seven days: bases are repaired and stocks run down. */
export const UKRAINE_WEEK: Campaign = {
  ...UKRAINE_CAMPAIGN,
  id: "ukraine-7",
  name: "Russia-Ukraine war, seven days",
  length: "7 days",
  about: "Bases are repaired and interceptors run out: plan ahead.",
  lengthH: 168,
  playMin: "60 to 90",
  briefing: {
    A: [
      UKRAINE_CAMPAIGN.briefing.A[0]!,
      UKRAINE_CAMPAIGN.briefing.A[1]!,
      "You have seven days, and the first strikes will not decide it. Bases you hit are repaired within a day or two and work again. New drones come every day, but only a handful of missiles and hardly any Patriot interceptors: decide what they are for.",
      LAND.A,
      REAL,
      RULES,
    ],
    B: [
      UKRAINE_CAMPAIGN.briefing.B[0]!,
      UKRAINE_CAMPAIGN.briefing.B[1]!,
      "You have seven days. New drones come every day, but you fire missiles faster than they are made. Runways and roads to your launchers can be repaired, but only a few at a time, so choose which base to repair first.",
      LAND.B,
      REAL,
      RULES,
    ],
  },
  goals: [
    { kind: "launchers", count: 16 },
    { kind: "bases", baseKinds: ["air"], count: 8, share: 0.5 },
    { kind: "defend", count: 14, countVsPerson: 20, share: 0.5 },
    { kind: "aircraft", max: 90 }, // more since fighters on patrol meet strikes (engine 0.43.0)
    { kind: "line", km: 10 },
  ],
};

export const UKRAINE: Region = {
  id: "ukraine",
  name: "Russia and Ukraine",
  about: "The real war's long-range part: drones by the hundred, launchers in the woods, and very few interceptors.",
  view: { lat: 48.6, lon: 35.5, altitude: 0.42 },
  forces: [checked(UKR), checked(RUS_UKRAINE)],
  clouds: CLOUDS,
  daylight: [7.9, 16.1],
  dated: "20 Dec 2026, in the fifth year of the war",
  sinceHeading: "What has happened so far",
  held: [HELD],
  fronts: FRONTS,
  campaigns: [UKRAINE_CAMPAIGN, UKRAINE_WEEK],
};
