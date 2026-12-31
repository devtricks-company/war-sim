import type { Campaign } from "../campaigns";
import { AUS } from "../countries/aus";
import { CHN } from "../countries/chn";
import { JPN } from "../countries/jpn";
import { PHL } from "../countries/phl";
import { HIMARS_READ, MADE, NE, OA, W } from "../countries/sources";
import { TWN } from "../countries/twn";
import { USA } from "../countries/usa";
import type { CountryForces, Unit } from "../countries/schema";
import type { WarSetup } from "../scenario";
import { n, r } from "../sourced";
import type { CloudBand } from "../weather";
import { checked, inPlay, type Region } from "./region";

/**
 * A made-up war around the Taiwan Strait in December 2026 (roadmap step 12): China, which starts a landing,
 * against Taiwan, the US, Japan, the Philippines and Australia. The forces are today's; the war is not.
 */
const D = "2026-12-25";
const YOKOTA = "https://www.stripes.com/theaters/asia_pacific/2026-12-03/us-forces-japan-modern-command-center-23648012.html";
const KADENA_OCT = "https://www.stripes.com/branches/air_force/2026-10-27/fighter-squadron-rotations-kadena-okinawa-23274756.html";
const KADENA_EX = "https://www.defensenews.com/air/2026/11/16/first-permanently-assigned-f-15exs-touch-down-at-kadena-air-base/?nb=1";
const PULSE = "https://news.usni.org/2026/12/04/usni-news-western-pacific-pulse-dec-4-2026";
const FLEET = "https://news.usni.org/2026/12/14/usni-news-fleet-and-marine-tracker-dec-14-2026";
const TYPHON = "https://thedefensepost.com/2026/12/22/typhon-missile-system-guide/";
const CSIS_NOV = "https://www.csis.org/index.php/analysis/munition-inventories-update-amid-renewed-war-risk";
const SUBRON15 = W("Submarine_Squadron_15");
const SSGN = "https://www.twz.com/sea/prized-ohio-class-guided-missile-submarine-uss-georgia-heading-into-retirement";
const LRASM = "https://thedefensepost.com/2026/12/03/us-navy-500th-lrasm/";
const NMESIS = "https://www.navalnews.com/naval-news/2026/06/u-s-stations-marine-anti-ship-missiles-in-the-western-pacific/";
const KADENA = W("Kadena_Air_Base");
const est = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: D, note });
/** What the war with Iran left, less what must stay in the Middle East and at home. */
const LEFT = "Game estimate: this war's part of what is left after the war with Iran, which used up two-thirds of the Patriot missiles, half of the THAAD ones and a third of the Tomahawks and JASSMs (CSIS, Nov 2026)";

const ER_GMLRS = "https://news.lockheedmartin.com/2026-10-19-ER-GMLRS-Advances-Toward-Operational-Fielding-and-Expanded-Production";
const FIRES_LEFT = "Game estimate: this war's part of a stock that the war with Iran nearly emptied";
const fires = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: HIMARS_READ, note });

/** US bases in and around the Pacific, and the bombers and cargo planes at home. Korea is left out: it is neutral here. */
const US_BASES = [
  "kadena", "misawa", "iwakuni", "yokosuka", "washington-csg", "tripoli-arg", "andersen", "guam-naval", "pearl-harbor", "san-diego", "vinson-csg", "boxer-arg",
  "elmendorf", "eielson", "hill", "whiteman", "barksdale", "dyess", "ellsworth", "creech", "holloman", "cannon", "travis", "mcchord", "home",
];
/** Units that are somewhere else now, or that this war needs in another number. */
const replaced: Record<string, Unit | null> = {
  "f35-kadena": { id: "f22-kadena", name: "F-22A squadrons, Kadena (27th and 525th)", equipment: "f-22a", base: "kadena", count: est(18, 30, KADENA_OCT, "Two squadrons take turns here since May 2026; the number is not published. A few F-15C and the first two F-15EX are here too and not in the game") },
  "f22-elmendorf": { id: "f22-elmendorf", name: "F-22A wing (Alaska)", equipment: "f-22a", base: "elmendorf", count: est(12, 24, KADENA_OCT, "Game estimate: one of its squadrons is at Kadena") },
  "ddg-yokosuka": { id: "ddg-yokosuka", name: "Seventh Fleet destroyers (Yokosuka)", equipment: "arleigh-burke", base: "yokosuka", count: est(4, 8, FLEET, "Game estimate: destroyers at home in Yokosuka and ready to sail; three came back with the George Washington on 12 Dec 2026") },
};

const usa = inPlay(USA, US_BASES);
const usPacific: CountryForces = {
  ...usa,
  forces: "US Indo-Pacific Command: forces in Japan, on Guam and in the Philippines, and those in Hawaii, Alaska and the mainland that can be sent",
  summary:
    "The strongest partner, but far from home and tired: ten months of war with Iran used up many of its missiles, its only carrier " +
    "in Asia is in port for months, and two others are in the Arabian Sea. What it has near Taiwan is F-22s and radar planes at Kadena, " +
    "F-35s and the George Washington's aircraft at Iwakuni, destroyers in Japan, bombers on Guam, and long-range missiles against ships.",
  bases: [
    ...usa.bases,
    { id: "yokota", name: "US Forces Japan command centre (Yokota Air Base)", lat: 35.7485, lon: 139.348, kind: "command", host: "JPN", source: YOKOTA, note: "Headquarters of US Forces Japan. Where its new command centre is has not been published: a game position. Runs the coalition's network here." },
    { id: "philsea-ddg", name: "Destroyers east of Okinawa", lat: 25.6, lon: 129.0, kind: "naval", atSea: true, source: PULSE, note: "USS Howard sailed from White Beach on Okinawa on 2 Dec 2026. Position approximate." },
    { id: "ssn-taiwan-east", name: "Attack submarine east of Taiwan", lat: 24.2, lon: 123.4, kind: "naval", atSea: true, source: SUBRON15, note: "Game position: where submarines are is secret." },
    { id: "ssgn-philsea", name: "Cruise missile submarine in the Philippine Sea", lat: 19.2, lon: 128.4, kind: "naval", atSea: true, source: SSGN, note: "Game position: where submarines are is secret." },
    { id: "typhon-luzon", name: "Typhon battery, northern Luzon", lat: 17.6, lon: 120.75, kind: "army", host: "PHL", source: TYPHON, note: "On Luzon since April 2024; it left Laoag airfield in January 2025 and where it is now is not published. Game position." },
    { id: "hansen", name: "Camp Hansen, Okinawa", lat: 26.46, lon: 127.92, kind: "army", host: "JPN", source: NMESIS, note: "Position approximate." },
    { id: "kyogamisaki", name: "Warning radar, Kyogamisaki", lat: 35.766, lon: 135.196, kind: "air-defence", host: "JPN", source: W("AN/TPY-2_transportable_radar"), note: "Position approximate." },
  ],
  units: [
    ...usa.units.flatMap((u) => (u.id in replaced ? (replaced[u.id] ? [replaced[u.id]!] : []) : [u])),
    { id: "e3-kadena", name: "E-3 Sentry, Kadena (961st)", equipment: "e-3", base: "kadena", count: est(2, 3, KADENA, "Game estimate") },
    { id: "rc135-kadena", name: "RC-135 Rivet Joint detachment, Kadena", equipment: "rc-135", base: "kadena", count: est(1, 3, KADENA, "Game estimate: aircraft from home take turns here") },
    { id: "mq9-kadena", name: "MQ-9A Reaper squadron, Kadena", equipment: "mq-9a", base: "kadena", count: est(4, 8, KADENA, "Game estimate: moved here from Kanoya in 2023") },
    { id: "triton-kadena", name: "MQ-4C Triton detachment, Kadena", equipment: "mq-4c", base: "kadena", count: est(1, 2, KADENA, "Game estimate: on Okinawa since 2024") },
    { id: "kc46-guam", name: "Tankers sent to Guam", equipment: "kc-46a", base: "andersen", count: est(8, 16, W("Andersen_Air_Force_Base"), "Game estimate: tankers take turns on Guam; in a crisis more would come") },
    { id: "patriot-kadena", name: "Patriot batteries, Kadena (1-1 ADA)", equipment: "patriot-pac3", base: "kadena", count: est(3, 4, KADENA, "Game estimate: one battalion; a part of it was sent to the Middle East in 2026") },
    { id: "thaad-guam", name: "THAAD battery, Guam", equipment: "thaad", base: "andersen", count: n(1, W("Terminal_High_Altitude_Area_Defense"), { date: D, note: "On Guam since 2013" }) },
    { id: "tpy2-japan", name: "AN/TPY-2 radar, Kyogamisaki", equipment: "tpy-2", base: "kyogamisaki", count: n(1, W("AN/TPY-2_transportable_radar"), { date: D }) },
    { id: "ddg-philsea", name: "Destroyers at sea", names: ["USS Howard", "USS Higgins"], equipment: "arleigh-burke", base: "philsea-ddg", count: n(2, PULSE, { date: D, estimate: true, note: "USS Howard left Okinawa on 2 Dec 2026; that a second one sails with it is a game choice" }) },
    { id: "ssn-taiwan-east", name: "Attack submarine east of Taiwan", equipment: "virginia", base: "ssn-taiwan-east", count: n(1, SUBRON15, { date: D, estimate: true, note: "Game estimate: several US submarines are in the western Pacific at any time" }) },
    { id: "ssgn-philsea", name: "USS Ohio", equipment: "ohio-ssgn", base: "ssgn-philsea", count: n(1, SSGN, { date: D, estimate: true, note: "Game estimate: one of three left in service; that it is here is a game choice" }) },
    { id: "nmesis", name: "12th Marine Littoral Regiment, NMESIS launchers", equipment: "nsm", base: "hansen", count: est(12, 18, NMESIS, "One battery of 18 launchers, on Okinawa since 16 June 2026; the Marines do not say how many have arrived") },
    { id: "himars-okinawa", name: "HIMARS batteries, 12th Marines (Okinawa)", equipment: "himars", base: "hansen", count: fires(6, 12, W("3rd_Battalion,_12th_Marines"), "Game estimate: batteries from home take turns here. From Okinawa they reach nothing: they must first go to an island nearer to Taiwan") },
    { id: "typhon", name: "Typhon battery", equipment: "typhon", base: "typhon-luzon", count: n(4, TYPHON, { date: D, note: "Four launchers in a battery" }) },
  ],
  stocks: [
    { equipment: "patriot-pac3", count: est(120, 260, CSIS_NOV, LEFT) },
    { equipment: "thaad", count: est(30, 70, CSIS_NOV, LEFT) },
    { equipment: "sm-3", count: est(80, 160, CSIS_NOV, LEFT) },
    { equipment: "sm-6", count: est(150, 300, CSIS_NOV, LEFT) },
    { equipment: "sm-2", count: est(400, 900, CSIS_NOV, LEFT) },
    { equipment: "tomahawk", count: est(700, 1400, CSIS_NOV, LEFT) },
    { equipment: "typhon", count: est(16, 48, TYPHON, "Game estimate: one to three loads for the four launchers") },
    { equipment: "gmlrs", count: fires(1000, 4000, MADE.gmlrs, "Game estimate: this war's part of the US stock") },
    { equipment: "er-gmlrs", count: fires(6, 40, ER_GMLRS, "Game estimate: the first ones from the factory") },
    { equipment: "atacms", count: fires(10, 50, CSIS_NOV, FIRES_LEFT) },
    { equipment: "prsm", count: fires(4, 20, CSIS_NOV, FIRES_LEFT) },
    { equipment: "nsm", count: est(36, 100, NMESIS, "Game estimate: two missiles on each launcher, and one or two loads more") },
    { equipment: "jassm-er", count: est(700, 1400, CSIS_NOV, LEFT) },
    { equipment: "lrasm", count: est(250, 450, LRASM, "Game estimate: the 500th was built in December 2026; some were used up or sold") },
    { equipment: "gbu-57", count: est(2, 8, CSIS_NOV, LEFT) },
    { equipment: "gbu-31", count: est(4000, 12000, W("GBU-31"), "Game estimate: this war's part of the US stock") },
    { equipment: "gbu-38", count: est(4000, 12000, W("Joint_Direct_Attack_Munition"), "Game estimate: this war's part of the US stock") },
    { equipment: "gbu-39", count: est(2000, 6000, W("GBU-39_Small_Diameter_Bomb"), "Game estimate: this war's part of the US stock") },
    { equipment: "agm-88", count: est(400, 1200, W("AGM-88_HARM"), "Game estimate: this war's part of the US stock") },
    { equipment: "harpoon", count: est(150, 400, "https://www.navy.mil/Press-Office/News-Stories/display-news/Article/4582449/navy-completes-final-deliveries-of-300-harpoon-missiles/", "Game estimate: this war's part of the US stock") },
    { equipment: "harpoon-ship", count: est(50, 200, W("Harpoon_(missile)"), "Game estimate: eight on each of the older destroyers here, and some in store") },
    { equipment: "mald", count: est(400, 1200, W("ADM-160_MALD"), "Game estimate: this war's part of the US stock") },
  ],
  supply: [
    { equipment: "patriot-pac3", perDay: n(0.4, MADE.pac3, { date: D, estimate: true, note: "Game estimate: this war's part of the 620 built in 2025 for all buyers" }) },
    { equipment: "gmlrs", perDay: fires(3, 8, MADE.gmlrs, "Game estimate: this war's part of the 38 a day that the factory can build for all buyers") },
    { equipment: "prsm", perDay: fires(0.1, 0.3, CSIS_NOV, "Game estimate: 964 are on order from the budgets of 2024 to 2026; how many come each day is not published") },
    { equipment: "sm-6", perDay: r(0.34, 0.68, MADE.rtx, { date: D, estimate: true, note: "Worked out from the plan: more than 500 a year, two to four times what is built now" }) },
    { equipment: "tomahawk", perDay: r(0.7, 1.4, MADE.rtx, { date: D, estimate: true, note: "Worked out from the plan: more than 1,000 a year, two to four times what is built now" }) },
    { equipment: "lrasm", perDay: r(0.3, 0.8, "https://news.usni.org/2026/07/17/u-s-air-force-increases-stealthy-cruise-anti-ship-missile-production", { date: D, estimate: true, note: "Game estimate: production is being raised, the rate of today is not published" }) },
  ],
  strengths: [
    "Stealth aircraft that fight far from their bases: F-22s at Kadena, F-35s at Iwakuni, B-2s from home.",
    "LRASM and Tomahawk missiles, which reach ships, ports and airfields from beyond the reach of most defences.",
    "Tankers on Okinawa and Guam, and the best satellites and spy planes.",
    "Aegis destroyers that stop ballistic missiles, and a THAAD battery on Guam.",
    "Partners on every side of Taiwan.",
  ],
  weaknesses: [
    "Missiles are short after the war with Iran: two-thirds of the Patriot missiles were used (CSIS, Nov 2026).",
    "No carrier ready: the George Washington is in port until March 2027, two others are in the Arabian Sea.",
    "Kadena, its largest base near Taiwan, is within reach of hundreds of Chinese missiles.",
    "Guam is 2,700 km from Taiwan, Hawaii 8,000 km.",
    "Depends on Japan and the Philippines agreeing to the use of their bases.",
  ],
  doctrine: [
    "Protects first: its bases in Japan and on Guam, and its ships.",
    "Sinks the landing fleet with long-range missiles from bombers, fighters and ships, and strikes the ports it gathers in.",
    "Hunts the missile launchers that fire at Taiwan and Okinawa.",
    "Never strikes cities, oil or nuclear sites.",
  ],
  playbook: {
    posture: "attack", submarines: { answerH: 0, gapH: 8, most: 5 }, scouts: 4, patrols: { areas: 1, fighters: 2 }, hides: false, decoys: 0, saveBelow: 0.6,
    air: { gapH: 6, baseGapH: 8, groups: 2, maxRisk: 0.35, supportRisk: 0.35, joint: true },
    waves: { answerH: 1, gapH: 24, share: 1, targets: 1, dronesFirstMin: 0, reserve: 0 },
    wants: { naval: 5.5, missile: 2.5, "air-defence": 2, air: 1.5, ships: 2.5, command: 1, army: 1 },
    guards: ["air", "naval"],
  },
  politics: { stays: true, support: 100, why: "Leads the coalition." },
  network: {
    joins: "US-led coalition network", aircraftLink: true,
    how: "Link 16 on its aircraft, ships and air defence. CEC lets Aegis ships fire on what other ships and E-2D radar planes see, without seeing it themselves. Since December 2026 US and Japanese officers run one modern command centre in Japan day and night.",
    source: W("Cooperative_Engagement_Capability"),
    post: { base: "USA:yokota", what: "The command centre of US Forces Japan links US and Japanese forces, and in the game the other partners too. US command can also run from Hawaii, so US forces stay linked to each other.", ifCut: "own", source: YOKOTA, estimate: true },
  },
  sinceThen: [
    "The war with Iran, since 28 February 2026, took ships, aircraft and missiles away from Asia. The George Washington came home to Yokosuka on 12 December 2026 after fighting there.",
    "The first two F-15EX of a new squadron landed at Kadena on 15 November 2026; F-22s from Virginia and Alaska guard the island until it is ready.",
    "The Navy received its 500th LRASM missile in December 2026.",
    "A Typhon battery with Tomahawk missiles has stood on Luzon since April 2024.",
  ],
  sources: [
    { title: "Stars and Stripes, 27 Oct 2026: fighter squadrons at Kadena", url: KADENA_OCT, date: D },
    { title: "Defense News, 16 Nov 2026: the first F-15EX at Kadena", url: KADENA_EX, date: D },
    { title: "Stars and Stripes, 3 Dec 2026: the new command centre of US Forces Japan", url: YOKOTA, date: D },
    { title: "USNI News Fleet and Marine Tracker, 14 Dec 2026", url: FLEET, date: D },
    { title: "USNI News, 4 Dec 2026: week in the western Pacific", url: PULSE, date: D },
    { title: "CSIS, 10 Nov 2026: what is left of US missile stocks", url: CSIS_NOV, date: D },
    { title: "The Defense Post, 3 Dec 2026: the 500th LRASM", url: LRASM, date: D },
    { title: "The Defense Post, 22 Dec 2026: the Typhon launcher and where it is", url: TYPHON, date: D },
    { title: "OurAirports (air base positions)", url: OA("RODN"), date: D },
    { title: "Natural Earth (city positions)", url: NE, date: D },
  ],
  /** New on 25 Dec 2026, waiting for Jay. */
  approved: null,
};

/** Share of possible sunshine in December: Taipei 24%, Fuzhou 31%, Shanghai 41%, Kaohsiung about half (Wikipedia climate tables). */
const cloud = (fromLat: number, chance: number, page: string, note: string): CloudBand => ({ fromLat, chance: n(chance, W(page), { date: D, estimate: true, note: `Game estimate from the sunshine hours of December. ${note}` }) });
const CLOUDS: readonly CloudBand[] = [
  cloud(-90, 0.25, "Laoag", "Northern Luzon has its dry season: 243 hours of sunshine"),
  cloud(20, 0.45, "Kaohsiung", "Southern Taiwan is drier than the north: 157 hours of sunshine"),
  cloud(23.3, 0.65, "Taipei", "The winter monsoon brings cloud to northern Taiwan, Fujian and Okinawa: 24% of the possible sunshine in Taipei, 31% in Fuzhou"),
  cloud(28, 0.55, "Shanghai", "41% of the possible sunshine in Shanghai"),
];

const SETUP: WarSetup = {
  A: { name: "US-led coalition", countries: ["840", "158", "392", "608", "036"] }, // United States, Taiwan, Japan, Philippines, Australia
  B: { name: "China", countries: ["156"] },
  control: { mode: "A" },
};
const MADE_UP = "This war is made up. The forces are those of December 2026, but there is no war there. The game is a simplified model with game rules, not a prediction.";

const TAIWAN_CAMPAIGN: Campaign = {
  id: "taiwan-1",
  region: "taiwan",
  name: "Taiwan Strait war game",
  length: "3 days",
  about: "Stop the landing fleet before it sails.",
  setup: SETUP,
  attacker: "A",
  player: "A",
  seed: 1,
  lengthH: 72,
  speed: 600,
  playMin: "30 to 45",
  briefing: {
    A: [
      "December 2026. China gathers a landing fleet in its ports, and its missiles are ready to fire at Taiwan and Okinawa. You command the coalition that stands in its way: Taiwan, the United States, Japan, the Philippines and Australia.",
      "China has some 370 missile launchers here and hundreds of modern fighters, minutes from Taiwan. Your interceptors are few after the war with Iran, no US carrier is ready to sail, and Kadena, your best base, lies within reach of its missiles.",
      "You have three days. Hit the ports before the fleet can sail, and destroy the launchers that fire at you. Fighters from Okinawa need tankers. Long-range missiles from bombers and ships reach the ports from far outside China's air defence.",
      MADE_UP,
    ],
    B: [
      "December 2026. You command China's forces around the Taiwan Strait. The landing fleet gathers in your ports and needs three days to load. Taiwan, the United States, Japan, the Philippines and Australia want to stop it.",
      "You have the most missiles, and your bases are close. But everything you have on the coast lies within reach of Taiwan's missiles and US bombers, and your launchers are found if they stay in one place in the open.",
      "You have three days. Keep your ports and launchers safe until the time runs out, or force the other side to stop: hit so many of their bases, or destroy so many aircraft, that they can no longer go on.",
      MADE_UP,
    ],
  },
  goals: [
    { kind: "bases", baseKinds: ["naval"], count: 3, share: 0.5 },
    { kind: "launchers", count: 18 }, // 20 before fighters on patrol met strikes (engine 0.43.0)
    { kind: "defend", count: 8, countVsPerson: 13, share: 0.5 },
    { kind: "aircraft", max: 55 }, // more since fighters on patrol meet strikes (engine 0.43.0)
  ],
};

const TAIWAN_WEEK: Campaign = {
  ...TAIWAN_CAMPAIGN,
  id: "taiwan-7",
  name: "Taiwan Strait war game, seven days",
  length: "7 days",
  about: "Ports and runways are repaired, stocks run down and partners can leave: plan ahead.",
  lengthH: 168,
  playMin: "60 to 90",
  briefing: {
    A: [
      TAIWAN_CAMPAIGN.briefing.A[0]!,
      TAIWAN_CAMPAIGN.briefing.A[1]!,
      "You have seven days, and the first strikes will not decide it. Ports and runways are repaired within a day or two. Your crews need rest, your ships must go to port to reload, and what you fire is hardly replaced in a week.",
      "Look after your partners. Each hit on the soil of Japan or the Philippines makes them doubt, and a country that has had enough leaves the war and takes its bases with it. Without Japan you lose Kadena.",
      MADE_UP,
    ],
    B: [
      TAIWAN_CAMPAIGN.briefing.B[0]!.replace("three days", "seven days"),
      TAIWAN_CAMPAIGN.briefing.B[1]!,
      "You have seven days. You have many missiles, but not without end: at full speed they last a few days. What is hit gets repaired, a few places at a time, so choose which port to repair first.",
      "The other side is held together by countries that did not all want this war. Hit bases on Japan's soil often enough and it leaves, and the US loses Okinawa.",
      MADE_UP,
    ],
  },
  goals: [
    { kind: "bases", baseKinds: ["naval"], count: 6, share: 0.5 },
    // 34 launchers, 15 bases and 80 aircraft before fighters on patrol met strikes (engine 0.43.0): as hard as before.
    { kind: "launchers", count: 28 },
    { kind: "defend", count: 17, countVsPerson: 22, share: 0.5 },
    { kind: "aircraft", max: 125 },
    { kind: "coalition", max: 1 },
  ],
};

export const TAIWAN: Region = {
  id: "taiwan",
  name: "The Taiwan Strait",
  about: "Taiwan, the US, Japan, the Philippines and Australia against China. A made-up war with today's forces: short distances, many ships and aircraft on both sides.",
  view: { lat: 25, lon: 121.5, altitude: 0.55 },
  forces: [checked(usPacific), checked(TWN), checked(JPN), checked(PHL), checked(AUS), checked(CHN)],
  clouds: CLOUDS,
  // Late December at 24 degrees north.
  daylight: [6.7, 17.3],
  dated: "20 Dec 2026; there is no war here in reality",
  sinceHeading: "Before the war",
  campaigns: [TAIWAN_CAMPAIGN, TAIWAN_WEEK],
};
