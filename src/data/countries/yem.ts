import { r } from "../sourced";
import type { CountryForces } from "./schema";
import { NE, OA, TODAY, W, SUPPLY_READ } from "./sources";

/**
 * Yemen: the Houthi movement (Ansar Allah), which holds Sanaa and the Red Sea coast. Read 16 Dec 2026;
 * numbers describe 20 Dec 2026, ten months into the Iran war.
 * No public body publishes Houthi stock numbers; every count here is our estimate and marked so.
 */
const HOUTHI = W("Houthi_movement");
const USIP = "https://iranprimer.usip.org/node/12951";
const WILSON = "https://www.wilsoncenter.org/article/houthi-arsenal";
const EST = "Game estimate: no published figure";

export const YEM: CountryForces = {
  id: "YEM",
  mapId: "887",
  name: "Yemen (Houthis)",
  forces: "Houthi movement (Ansar Allah) armed forces; not the internationally recognised government",
  asOf: TODAY,
  airlift: false,
  summary:
    "An armed movement holding north-west Yemen, supplied by Iran. It fires ballistic and cruise " +
    "missiles and drones at Israel, Saudi Arabia and shipping in the Red Sea, from mobile launchers " +
    "hidden in mountains. It has no air force or real air defence.",
  bases: [
    { id: "sanaa", name: "Sanaa (leadership and airport)", lat: 15.476, lon: 44.22, kind: "command", source: OA("OYSN") },
    { id: "hodeidah", name: "Hodeidah port and launch areas", lat: 14.752, lon: 42.976, kind: "naval", source: NE },
    { id: "saada", name: "Saada mountains (Houthi heartland)", lat: 16.968, lon: 43.728, kind: "missile", source: NE, note: "Approximate." },
    { id: "dhamar", name: "Dhamar launch area", lat: 14.557, lon: 44.387, kind: "missile", source: NE, note: "Approximate." },
  ],
  units: [
    { id: "ballistic", name: "Missile forces: Burkan-3 launchers", equipment: "burkan-3", base: "saada", count: r(10, 30, USIP, { estimate: true, note: EST }) },
    { id: "toufan", name: "Missile forces: Toufan launchers", equipment: "toufan", base: "dhamar", count: r(5, 20, USIP, { estimate: true, note: EST }) },
    { id: "palestine", name: "Missile forces: Palestine-2 launchers", equipment: "palestine-2", base: "dhamar", count: r(3, 10, USIP, { estimate: true, note: EST }) },
    { id: "quds", name: "Quds-4 cruise missile launchers", equipment: "quds-4", base: "saada", count: r(5, 15, USIP, { estimate: true, note: EST }) },
    { id: "drones", name: "Drone units (Samad-3, Waid)", equipment: "samad-3", base: "sanaa", count: r(10, 30, USIP, { estimate: true, note: `${EST}; launch teams` }) },
    { id: "anti-ship", name: "Coastal anti-ship missile teams", equipment: "noor", base: "hodeidah", count: r(5, 20, USIP, { estimate: true, note: "Houthi C-802 copies, modelled with Noor" }) },
  ],
  stocks: [
    { equipment: "burkan-3", count: r(30, 150, WILSON, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
    { equipment: "toufan", count: r(10, 70, WILSON, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
    { equipment: "palestine-2", count: r(5, 40, WILSON, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
    { equipment: "quds-4", count: r(20, 110, WILSON, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
    { equipment: "samad-3", count: r(70, 350, WILSON, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed" }) },
    { equipment: "shahed-136", count: r(70, 350, WILSON, { estimate: true, date: "2026-12-20", note: "Game estimate for Dec 2026: what was there before the war, less what was fired or destroyed; Waid, the Houthi Shahed-136" }) },
    { equipment: "noor", count: r(50, 200, WILSON, { estimate: true, note: EST }) },
  ],
  /** What comes in each day (step 11). */
  supply: [
    { equipment: "samad-3", perDay: r(0.5, 2, WILSON, { estimate: true, date: SUPPLY_READ, note: "Game estimate: drones put together in Yemen from smuggled parts" }) },
  ],
  strengths: [
    "Mobile launchers hidden in mountains: years of Saudi, US and Israeli strikes did not stop the firing.",
    "Reaches Israel (about 2,000 km) and all of Saudi Arabia.",
    "Can shut the Red Sea to shipping with drones and anti-ship missiles.",
  ],
  weaknesses: [
    "Small stocks that depend on parts smuggled from Iran.",
    "No air force and almost no air defence.",
    "Missiles to Israel fly long and slow enough for Arrow and THAAD to catch most of them.",
  ],
  doctrine: [
    "Fires at Israel and at shipping when Iran is attacked; keeps going whatever the losses.",
    "Spreads launches over time rather than firing big salvos.",
    "Hits Saudi oil sites if Saudi Arabia joins the war.",
  ],
  /** Decoys: Houthi mock-ups of missiles were filmed in the Yemen war (Armament Research Services, 7 Jan 2019). One group is a game value. */
  playbook: {
    posture: "answer", scouts: 0, hides: true, decoys: 1, saveBelow: 1,
    waves: { answerH: 2, gapH: 8, share: 0.15, targets: 1, dronesFirstMin: 0, reserve: 0.3 },
    wants: { ships: 3, air: 2, naval: 1.5, "air-defence": 1, command: 1, army: 0.5 },
    against: { ISR: 1.8, USA: 1.3 }, guards: ["missile", "naval", "command"],
  },
  politics: { stays: false, support: 95, why: "The Houthis keep going whatever the losses." },
  network: { joins: null, aircraftLink: false, how: "The Houthis fight with their own sensors. Their picture of ships at sea is thought to come from Iran (2024), but not over a live link.", source: "https://lowyinstitute.org/the-interpreter/iran-s-shadow-hand-houthi-red-sea-attacks", post: null },
  sinceThen: [
    "The Houthis have fired missiles and drones at Israel since 28 Mar 2026, attacked Saudi airports in Oct 2026, and started a new crisis in the Bab al-Mandab in Sep 2026.",
  ],
  sources: [
    { title: "2026 Iran war (Wikipedia, what happened from 28 Feb to Dec 2026)", url: W("2026_Iran_war"), date: TODAY },
    { title: "Houthi movement (Wikipedia)", url: HOUTHI, date: "2026-12-16" },
    { title: "USIP Iran Primer: Houthi explainer, military arsenal", url: USIP, date: "2026-12-16" },
    { title: "Wilson Center: Houthi arsenal", url: WILSON, date: "2026-12-16" },
  ],
  /** Approved 16 Dec 2026 for 27 Feb 2026; moved to Dec 2026 on 20 Dec 2026 and approved again on 23 Dec 2026. */
  approved: "2026-12-23",
};
