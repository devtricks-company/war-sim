import { GULF_CAMPAIGN, GULF_WEEK } from "../campaigns";
import { FORCES } from "../countries";
import type { FrontSector } from "../fronts";
import type { HeldLand } from "../held";
import { CLOUD_BANDS } from "../weather";
import type { Region } from "./region";

/**
 * The strip of southern Lebanon that Israel holds (step 14, land part), drawn by us from descriptions of the map that
 * its army showed in June 2026: about 10 km deep in the south-west, 6 km in the east, with the ridges of
 * Beaufort and Ali al-Taher. A rough line for a game map, exact to a few kilometres at best.
 */
const ZONE: HeldLand = {
  by: "376",
  of: "422",
  name: "Held by Israel, June 2026",
  labelAt: { lat: 33.14, lon: 35.33 },
  front: [[33.17, 35.16], [33.18, 35.25], [33.17, 35.34], [33.2, 35.43], [33.26, 35.48], [33.34, 35.5], [33.34, 35.56], [33.3, 35.63], [33.33, 35.72]],
  inside: { lat: 33.13, lon: 35.4 },
  date: "2026-06-18",
  sources: [
    { title: "Israel's army shows a map of the security zone (JNS, 18 June 2026)", url: "https://www.jns.org/news/israel-news/idf-shares-updated-map-of-lebanon-security-zone" },
    { title: "2026 Lebanon war (Wikipedia)", url: "https://en.wikipedia.org/wiki/2026_Lebanon_war" },
  ],
  note: "Approximate, June 2026. Israel's army holds this strip of southern Lebanon.",
};

/** Southern Lebanon is the only border in this war where two armies in the game face each other. Game values. */
const FRONTS: readonly FrontSector[] = [
  { id: "me-lebanon", name: "Southern Lebanon", groups: ["ISR:front-lebanon", "LBN:front-south"], push: 180, line: ZONE.front, defence: 2.6, pace: 5, why: "Hills, villages and tunnels that Hezbollah has prepared for years." },
];

/** The example war of steps 2 to 11: the US-led coalition against Iran and its partners. */
export const GULF: Region = {
  id: "gulf",
  name: "The Persian Gulf",
  about: "The US, Israel and seven Arab partners against Iran, Yemen, Iraq and Lebanon.",
  view: { lat: 29, lon: 48, altitude: 1.1 },
  forces: FORCES,
  clouds: CLOUD_BANDS,
  dated: "20 Dec 2026, ten months into the war",
  sinceHeading: "The war so far",
  held: [ZONE],
  fronts: FRONTS,
  campaigns: [GULF_CAMPAIGN, GULF_WEEK],
};
