import { n, type Sourced } from "./sourced";

/**
 * Weather for reconnaissance: how often the sky is cloudy, by latitude, in winter (the example
 * war starts in late December; until 20 Dec 2026 it started in late February, also winter).
 * Optical satellites cannot see through cloud. Read 17 Dec 2026.
 *
 * Public figures are coarse: Iran's long-term mean cloud fraction is about 27%, and winter is the
 * cloudiest season, more so in the north and over the Zagros and Alborz mountains than on the
 * Persian Gulf coast. The bands below are our estimates around those figures.
 */
const IRAN_CLOUD = "https://gdij.usb.ac.ir/article_9062_20015df68770e2441d58524847da4226.pdf?lang=en";
const NOTE = "Iran's long-term mean cloud fraction is 27.4%; winter (December to February) is cloudier, the north more than the south";

export interface CloudBand {
  /** The band covers latitudes from here (inclusive) up to the next band. */
  fromLat: number;
  /** Chance that a given place is under cloud at a given time. */
  chance: Sourced;
}

/** The Persian Gulf and the Middle East. Other regions have their own (regions/). */
export const CLOUD_BANDS: readonly CloudBand[] = [
  { fromLat: -90, chance: n(0.1, IRAN_CLOUD, { estimate: true, note: "Arabian Peninsula and Red Sea: mostly clear in winter" }) },
  { fromLat: 24, chance: n(0.2, IRAN_CLOUD, { estimate: true, note: `Persian Gulf coast and southern Iran. ${NOTE}` }) },
  { fromLat: 30, chance: n(0.35, IRAN_CLOUD, { estimate: true, note: `Central Iran, Zagros, Iraq, Jordan. ${NOTE}` }) },
  { fromLat: 34, chance: n(0.45, IRAN_CLOUD, { estimate: true, note: `Northern Iran, Levant, northern Iraq. ${NOTE}` }) },
];

/** Chance of cloud at a latitude. */
export function cloudChance(lat: number, bands: readonly CloudBand[] = CLOUD_BANDS): number {
  let c = bands[0]!.chance.value;
  for (const b of bands) if (lat >= b.fromLat) c = b.chance.value;
  return c;
}
