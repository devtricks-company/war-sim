import { n, r } from "../sourced";
import type { CountryForces } from "./schema";
import { OA, TODAY, W } from "./sources";

/**
 * Australia on 20 Dec 2026, for the war around the Taiwan Strait (roadmap step 12). This war is made up:
 * whether Australia would fight in it is not known. Its forces start at home, more than 4,000 km away:
 * whoever commands them can send them north.
 */
const D = "2026-12-25";
const RAAF = W("Royal_Australian_Air_Force");
const NAVY = "https://aerocorner.com/blog/royal-australian-navy/";
const HOME = "Game estimate: one squadron at this base, less aircraft in repair";
const est = (lo: number, hi: number, src: string, note: string) => r(lo, hi, src, { estimate: true, date: D, note });

export const AUS: CountryForces = {
  id: "AUS",
  mapId: "036",
  name: "Australia",
  forces: "Australian Defence Force: Royal Australian Air Force and Navy",
  asOf: TODAY,
  summary:
    "A small but very modern air force and navy, far from the fighting. Its F-35s, radar planes and tankers can be over the " +
    "Philippines or Okinawa within a day, its three air defence destroyers within ten.",
  bases: [
    { id: "tindal", name: "RAAF Base Tindal", lat: -14.521, lon: 132.378, kind: "air", source: OA("YPTN") },
    { id: "darwin", name: "RAAF Base Darwin", lat: -12.415, lon: 130.882, kind: "air", source: OA("YPDN") },
    { id: "williamtown", name: "RAAF Base Williamtown", lat: -32.796, lon: 151.835, kind: "air", source: OA("YWLM") },
    { id: "amberley", name: "RAAF Base Amberley", lat: -27.635, lon: 152.711, kind: "air", source: OA("YAMB") },
    { id: "coonawarra", name: "HMAS Coonawarra (Darwin)", lat: -12.459, lon: 130.822, kind: "naval", source: W("HMAS_Coonawarra") },
  ],
  units: [
    { id: "f35-tindal", name: "F-35A squadron, Tindal (75)", equipment: "f-35a", base: "tindal", count: est(18, 24, RAAF, `${HOME}. 72 F-35A in all`) },
    { id: "f35-williamtown", name: "F-35A squadrons, Williamtown (3 and 77)", equipment: "f-35a", base: "williamtown", count: est(30, 44, RAAF, "Game estimate: two squadrons and the training unit. 72 F-35A in all") },
    { id: "f18-amberley", name: "F/A-18F squadron, Amberley (1)", equipment: "fa-18ef", base: "amberley", count: est(18, 24, RAAF, `${HOME}. 24 F/A-18F in all`) },
    { id: "ea18-amberley", name: "EA-18G squadron, Amberley (6)", equipment: "ea-18g", base: "amberley", count: est(8, 12, RAAF, `${HOME}. 12 EA-18G in all`) },
    { id: "e7", name: "E-7A Wedgetail radar planes", equipment: "e-7a", base: "darwin", count: est(2, 5, W("Boeing_E-7_Wedgetail"), "6 in all, at home at Williamtown; a detachment in Darwin is a game choice") },
    { id: "kc30", name: "KC-30A tankers", equipment: "a330-mrtt", base: "darwin", count: est(3, 6, RAAF, "7 in all, at home at Amberley; a detachment in Darwin is a game choice") },
    { id: "p8-darwin", name: "P-8A Poseidon detachment", equipment: "p-8a", base: "darwin", count: est(2, 6, RAAF, "14 in all, at home at Edinburgh; a detachment in Darwin is a game choice") },
    { id: "triton", name: "MQ-4C Triton drones, Tindal", equipment: "mq-4c", base: "tindal", count: n(3, RAAF, { date: D, estimate: true, note: "4 ordered" }) },
    { id: "c17", name: "C-17A cargo planes", equipment: "c-17a", base: "amberley", count: n(8, RAAF, { date: D }) },
    { id: "hobart", name: "Hobart-class destroyers", names: ["HMAS Hobart", "HMAS Brisbane"], equipment: "hobart", base: "coonawarra", count: n(2, NAVY, { date: D, estimate: true, note: "Three in all; that two of them start from Darwin is a game choice, their home is Sydney" }) },
    { id: "collins", name: "Collins-class submarine", equipment: "collins", base: "coonawarra", count: n(1, W("Collins-class_submarine"), { date: D, estimate: true, note: "Six in all, at home near Perth; that one starts from Darwin is a game choice" }) },
  ],
  stocks: [
    { equipment: "sm-2", count: est(80, 180, NAVY, "Game estimate") },
    { equipment: "sm-6", count: est(10, 40, NAVY, "Game estimate: first deliveries") },
    { equipment: "tomahawk", count: est(20, 80, NAVY, "Game estimate: more than 200 planned, the first arrived in 2025") },
    { equipment: "jassm-er", count: est(20, 80, W("AGM-158_JASSM"), "Game estimate: 80 approved") },
    { equipment: "lrasm", count: est(40, 150, W("AGM-158C_LRASM"), "Game estimate: up to 200 approved") },
    { equipment: "harpoon", count: est(60, 150, RAAF, "Game estimate") },
    { equipment: "harpoon-ship", count: est(20, 60, W("Harpoon_(missile)"), "Game estimate: eight on each destroyer, and some in store") },
    { equipment: "agm-88", count: est(50, 120, RAAF, "Game estimate") },
    { equipment: "gbu-31", count: est(300, 1000, RAAF, "Game estimate") },
    { equipment: "gbu-39", count: est(500, 2000, RAAF, "Game estimate") },
  ],
  supply: [],
  strengths: [
    "F-35s, Growlers, radar planes and tankers that work with US forces every year.",
    "Its bases are out of reach of nearly all Chinese missiles.",
  ],
  weaknesses: [
    "More than 4,000 km from Taiwan: it must use the bases of others.",
    "Small numbers: what it loses it cannot replace for years.",
  ],
  doctrine: [
    "Protects first: its own aircraft and ships.",
    "Fights together with the US: its aircraft join strikes that an ally plans.",
  ],
  playbook: { posture: "defend", submarines: { answerH: 2, gapH: 12, most: 1 }, joins: true, scouts: 1, hides: false, decoys: 0, saveBelow: 0.5, wants: {}, guards: ["air", "naval"] },
  politics: { stays: false, support: 80, why: "A close ally of the US since 1951, far from the missiles. China is its largest customer." },
  network: {
    joins: "US-led coalition network", aircraftLink: true,
    how: "Link 16 on its aircraft and ships, and CEC on its destroyers, the same links as the US.",
    source: W("Cooperative_Engagement_Capability"),
    post: { base: "USA:yokota", what: "In the game its link to the coalition runs through the US command centre in Japan. Australia keeps its own joint command near Canberra.", ifCut: "own", source: W("Cooperative_Engagement_Capability"), estimate: true },
  },
  sinceThen: [
    "In July and August 2026 Australian, US and Japanese F-35s trained together at Tindal and Darwin.",
    "HMAS Hobart is back from a long upgrade, and the destroyers get Tomahawk missiles.",
  ],
  sources: [
    { title: "Royal Australian Air Force (Wikipedia)", url: RAAF, date: D },
    { title: "Aerocorner, 2026: ships of the Royal Australian Navy", url: NAVY, date: D },
    { title: "Australian Department of Defence, 7 Aug 2026: exercise Pitch Black 2026", url: "https://www.defence.gov.au/news-events/releases/2026-08-07/exercise-pitch-black-2026-concludes", date: D },
    { title: "OurAirports (air base positions)", url: "https://ourairports.com/countries/AU/", date: D },
  ],
  /** New on 25 Dec 2026, waiting for Jay. */
  approved: null,
};
