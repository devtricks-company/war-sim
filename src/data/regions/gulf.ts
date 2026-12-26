import { GULF_CAMPAIGN, GULF_WEEK } from "../campaigns";
import { FORCES } from "../countries";
import { CLOUD_BANDS } from "../weather";
import type { Region } from "./region";

/** The example war of steps 2 to 11: the US-led coalition against Iran and its partners. */
export const GULF: Region = {
  id: "gulf",
  name: "The Gulf",
  about: "The US, Israel and seven Arab partners against Iran, Yemen, Iraq and Lebanon.",
  view: { lat: 29, lon: 48, altitude: 1.1 },
  forces: FORCES,
  clouds: CLOUD_BANDS,
  dated: "20 Dec 2026, ten months into the war",
  sinceHeading: "The war so far",
  campaigns: [GULF_CAMPAIGN, GULF_WEEK],
};
