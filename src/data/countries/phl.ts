import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { OA, TODAY, W } from "./sources";

/**
 * The Philippines on 20 Dec 2026, for the war around the Taiwan Strait (roadmap step 12). This war is
 * made up: whether the Philippines would fight in it is not known.
 */
const D = "2026-12-25";
const PAF = W("Philippine_Air_Force");
const EDCA = W("Enhanced_Defense_Cooperation_Agreement");
const BRAHMOS = "https://www.navalnews.com/?p=90828";
const AIR = "https://aerocorner.com/blog/philippine-air-force/";
const est = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: D, note });

export const PHL: CountryForces = {
  id: "PHL",
  mapId: "608",
  name: "Philippines",
  forces: "Armed Forces of the Philippines: air force, navy and marines",
  asOf: TODAY,
  summary:
    "A small military in the most important place: the north of Luzon looks over the strait that Chinese ships must pass to " +
    "get behind Taiwan. It has a handful of light fighters, three new air defence batteries and BrahMos missiles " +
    "against ships, and it lets US forces use nine of its bases.",
  bases: [
    { id: "basa", name: "Basa Air Base (Luzon)", lat: 14.987, lon: 120.493, kind: "air", source: OA("RPUF") },
    { id: "lal-lo", name: "Lal-lo airfield (northern Luzon)", lat: 18.13, lon: 121.687, kind: "air", source: OA("PH-0074"), note: "One of the nine bases US forces may use." },
    { id: "camilo-osias", name: "Naval Base Camilo Osias (Santa Ana)", lat: 18.504, lon: 122.149, kind: "naval", source: W("Naval_Base_Camilo_Osias"), note: "At the northern tip of Luzon. One of the nine bases US forces may use." },
    { id: "zambales", name: "BrahMos base, Zambales", lat: 15.35, lon: 120.0, kind: "army", source: BRAHMOS, note: "Position approximate." },
    { id: "north-luzon", name: "BrahMos position, north-western Luzon", lat: 18.4, lon: 120.62, kind: "army", source: BRAHMOS, note: "Position approximate." },
  ],
  units: [
    { id: "fa50", name: "FA-50PH light fighters", equipment: "fa-50ph", base: "basa", count: n(11, AIR, { date: D, note: "12 more are ordered, from 2028" }) },
    { id: "spyder", name: "SPYDER batteries", equipment: "spyder", base: "basa", count: n(3, PAF, { date: D }) },
    { id: "brahmos-zambales", name: "BrahMos battery, Zambales", equipment: "brahmos", base: "zambales", count: n(2, BRAHMOS, { date: D, note: "Two launchers in a battery" }) },
    { id: "brahmos-north", name: "BrahMos batteries, northern Luzon", equipment: "brahmos", base: "north-luzon", count: est(2, 4, BRAHMOS, "Two launchers in a battery; three batteries ordered in all, how many are ready is not certain") },
  ],
  stocks: [
    { equipment: "brahmos", count: est(16, 28, BRAHMOS, "Game estimate: two missiles on each launcher and one reload") },
    { equipment: "spyder", count: est(60, 140, W("SPYDER"), "Game estimate: interceptors with the three batteries") },
    { equipment: "gbu-38", count: est(20, 80, PAF, "Game estimate") },
  ],
  supply: [],
  strengths: [
    "Its northern islands stand right on the Luzon Strait, 200 km from Taiwan.",
    "BrahMos missiles fly at three times the speed of sound and are hard to stop.",
    "Nine bases that US forces may use.",
  ],
  weaknesses: [
    "Eleven light fighters, no radar planes and no defence against ballistic missiles outside Basa.",
    "Two dozen BrahMos missiles are soon used up.",
    "Many of its people fear being drawn into a war between larger countries.",
  ],
  doctrine: [
    "Protects first: its own bases and islands.",
    "Lets its allies use its bases, and keeps ships away from its coast. It does not strike China.",
  ],
  playbook: { posture: "defend", scouts: 0, hides: true, decoys: 0, saveBelow: 0.6, wants: {}, guards: ["air", "naval"] },
  politics: { stays: false, support: 55, why: "Allied with the US since 1951, and at odds with China over reefs and islands every week. But trade with China is large, and a war so close frightens many." },
  network: {
    joins: "US-led coalition network", aircraftLink: true,
    how: "It has shared secret military information with the US since an agreement of November 2024, and US and Philippine officers run joint watches. How much of the live picture it would get is not known.",
    source: EDCA, estimate: true,
    post: { base: "USA:yokota", what: "In the game its link to the coalition runs through the US command centre in Japan. In reality US forces in the Philippines report to Hawaii.", ifCut: "own", source: EDCA, estimate: true },
  },
  sinceThen: [
    "Chinese ships and aircraft drive Philippine ones away from Scarborough Shoal almost every week, last on 29 November 2026.",
    "US Typhon launchers with Tomahawk missiles have stood on Luzon since April 2024.",
    "The third SPYDER battery and the first BrahMos batteries are in place.",
  ],
  sources: [
    { title: "Philippine Air Force (Wikipedia)", url: PAF, date: D },
    { title: "Aerocorner, 2026: aircraft of the Philippine Air Force", url: AIR, date: D },
    { title: "Naval News, 2026: BrahMos batteries in the Philippines", url: BRAHMOS, date: D },
    { title: "Enhanced Defense Cooperation Agreement: the nine bases (Wikipedia)", url: EDCA, date: D },
    { title: "USNI News, 4 Dec 2026: week in the western Pacific", url: "https://news.usni.org/2026/12/04/usni-news-western-pacific-pulse-dec-4-2026", date: D },
    { title: "The Defense Post, 22 Dec 2026: the Typhon launcher and where it is", url: "https://thedefensepost.com/2026/12/22/typhon-missile-system-guide/", date: D },
  ],
  airlift: false,
  /** New on 25 Dec 2026, waiting for Jay. */
  approved: null,
};
