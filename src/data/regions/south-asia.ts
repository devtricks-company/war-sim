import type { Campaign } from "../campaigns";
import { IND } from "../countries/ind";
import { PAK } from "../countries/pak";
import { n } from "../sourced";
import type { CloudBand } from "../weather";
import { checked, type Region } from "./region";

/**
 * India and Pakistan (roadmap step 12): a war of missiles, drones and aircraft across one long border.
 * The game has no nuclear weapons, no ground war and no attacks on cities: only military targets.
 */
const FOG = "https://science.nasa.gov/earth/earth-observatory/fog-blankets-the-indo-gangetic-plain-152337";
const WEST = "https://wcd.copernicus.org/articles/6/43/2025/";
const EST = { estimate: true, date: "2026-12-25" } as const;

/** December to January. No exact figures were found for each latitude: estimates that rest on what the two pages describe. */
const CLOUDS: readonly CloudBand[] = [
  { fromLat: -90, chance: n(0.15, WEST, { ...EST, note: "Southern and central India: the dry season, mostly clear" }) },
  { fromLat: 22, chance: n(0.2, WEST, { ...EST, note: "Sindh, Gujarat and Rajasthan: desert, mostly clear" }) },
  { fromLat: 28, chance: n(0.45, FOG, { ...EST, note: "Punjab: fog and low cloud lie over the plain for days in December and January" }) },
  { fromLat: 32.5, chance: n(0.55, WEST, { ...EST, note: "The hills and Kashmir: winter storms from the west bring cloud, rain and snow" }) },
];

const MODEL = "The game is a simplified model with game rules, and this war did not happen. It is not a prediction, and it takes no side. There are no nuclear weapons in it, and cities are never a target. Kashmir is claimed by both countries: the map only shows who holds which part today.";

export const SOUTH_ASIA_CAMPAIGN: Campaign = {
  id: "south-asia-3",
  region: "south-asia",
  name: "India-Pakistan war game",
  length: "3 days",
  about: "Fast missiles and short distances: minutes to react.",
  setup: {
    A: { name: "India", countries: [IND.mapId] },
    B: { name: "Pakistan", countries: [PAK.mapId] },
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
      "Late December 2026. A crisis at the border has turned into fighting. You command India: about 500 fighters, the BrahMos missile on trucks, ships and aircraft, long-range S-400 air defence, and a carrier group in the Arabian Sea.",
      "Pakistan's rocket force stands behind the border with rockets, ballistic missiles and cruise missiles. Its launchers hide between launches and move after they fire. Once you strike, it answers within hours, with drones first and then missiles at your air bases.",
      "You have three days. Find the launchers with drones, satellites and flying radars, and destroy them. Close its air bases with missiles from far away. Your bases in Punjab and Kashmir are only minutes from its rockets: keep your air defence there supplied, and do not lose too many aircraft: drones count too.",
      MODEL,
    ],
    B: [
      "Late December 2026. A crisis at the border has turned into fighting. You command Pakistan: J-10C, JF-17 and F-16 fighters, nine flying radars, hundreds of one-way drones, and a rocket force with missiles that reach up to 750 km.",
      "India's air force is about twice as large as yours, and its BrahMos missiles are too fast for most of your air defence. Almost all your bases are within their reach. A launcher that stays in one place, in the open, is found and struck.",
      "You have three days. Hold out until the time runs out, or make the war too costly: hit so many of India's bases, or destroy so many aircraft, that it cannot go on. Many weapons at once on one base get through, and drones that arrive first use up its interceptors.",
      MODEL,
    ],
  },
  goals: [
    { kind: "launchers", count: 50 },
    { kind: "bases", baseKinds: ["air"], count: 4, share: 0.5 },
    { kind: "defend", count: 5, countVsPerson: 10, share: 0.5 },
    { kind: "aircraft", max: 50 },
  ],
};

/** The same war over seven days: bases are repaired and stocks run down. */
export const SOUTH_ASIA_WEEK: Campaign = {
  ...SOUTH_ASIA_CAMPAIGN,
  id: "south-asia-7",
  name: "India-Pakistan war game, seven days",
  length: "7 days",
  about: "Runways are repaired and stocks run down: plan ahead.",
  lengthH: 168,
  playMin: "60 to 90",
  briefing: {
    A: [
      SOUTH_ASIA_CAMPAIGN.briefing.A[0]!,
      SOUTH_ASIA_CAMPAIGN.briefing.A[1]!,
      "You have seven days, and the first strikes will not decide it. Bases you hit are repaired within a day or two and work again. Your crews need rest, your ships must go to port to reload, and of the missiles you fire few are replaced in a week.",
      MODEL,
    ],
    B: [
      SOUTH_ASIA_CAMPAIGN.briefing.B[0]!,
      SOUTH_ASIA_CAMPAIGN.briefing.B[1]!,
      "You have seven days. Your missiles must last, because little new comes in. Runways and roads to your launchers can be repaired, but only a few at a time, so choose which base to repair first. Spread your aircraft over many bases.",
      MODEL,
    ],
  },
  goals: [
    { kind: "launchers", count: 65 },
    { kind: "bases", baseKinds: ["air"], count: 9, share: 0.5 },
    { kind: "defend", count: 11, countVsPerson: 18, share: 0.5 },
    { kind: "aircraft", max: 80 },
  ],
};

export const SOUTH_ASIA: Region = {
  id: "south-asia",
  name: "India and Pakistan",
  about: "Two countries, one long border: fast missiles, drones and large air forces, minutes apart.",
  view: { lat: 28.5, lon: 72, altitude: 0.75 },
  forces: [checked(IND), checked(PAK)],
  clouds: CLOUDS,
  daylight: [7, 17.3],
  dated: "20 Dec 2026, nineteen months after the fighting of May 2025",
  sinceHeading: "What happened before",
  campaigns: [SOUTH_ASIA_CAMPAIGN, SOUTH_ASIA_WEEK],
};
