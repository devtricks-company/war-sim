import { USA_GUESTS } from "../armies/baltic";
import { n, r } from "../sourced";
import type { CheckedForces } from "./schema";
import { CountrySchema } from "./schema";
import { HIMARS_READ, NE, OA, TODAY, W } from "./sources";
import { USA } from "./usa";

/**
 * The United States in the war around the Baltic, 20 Dec 2026: its bases in Europe and the bombers and
 * satellites at home, from usa.ts, with what stands in Germany and Poland added. Two carrier groups, most
 * tankers and more than half of its fighters in Europe are tied to the war with Iran, so little is here.
 */
const READ = "2026-12-25";
const AIR_DEFENDERS = "https://stripes.com/branches/army/2026-12-20/army-air-defenders-deployment-homecoming-23811854.html";
const FIRES = "https://www.army.mil/article/292557/41st_fab_conducts_historic_gmlrs_lfx_raid_in_poland";
const HIMARS = "https://www.army.mil/article/282155/rotational_himars_unit_enhances_us_artillery_capabilities_in_european_theater";
const REDZIKOWO = "https://ac.nato.int/archive/2024/nato-assumes-command-of-aegis-ashore-site-in-poland";
const BALTIC_SKY = "https://defence-industry.eu/nato-upgrades-baltic-air-defence-into-integrated-shield-against-drones-aircraft-and-missiles/";
const est = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: READ, note });

/** Missiles for HIMARS and M270 that are left here. */
const FIRES_LEFT: Record<string, [number, number]> = { atacms: [10, 50], prsm: [4, 20], "er-gmlrs": [6, 40] };
const fires = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { estimate: true, date: HIMARS_READ, note });

/** From the full US file: Europe, the bomber bases, the Reapers at home, the satellites. */
const BASES = ["sigonella", "home", "whiteman", "barksdale", "dyess", "ellsworth", "creech", "holloman", "cannon", "lakenheath", "mildenhall", "spangdahlem", "aviano", "rota"];

export const USA_EUROPE: CheckedForces = CountrySchema.parse({
  ...USA,
  forces: "US European Command (forces based in Europe) and the bombers and satellites at home",
  asOf: TODAY,
  summary:
    "About 76,000 troops in Europe, and at home the only stealth bombers and the largest stock of cruise missiles in " +
    "the world. But the war with Iran comes first: carriers, most tankers and many of the fighters that belong in Europe " +
    "are in the Middle East, no US ship is in the Baltic, and Patriot missiles are short. The Patriot crews in Germany " +
    "came home from there a few days ago.",
  bases: [
    ...USA.bases.filter((b) => BASES.includes(b.id)),
    { id: "ramstein", name: "Ramstein Air Base (US Air Forces in Europe)", lat: 49.437, lon: 7.6, kind: "air", host: "DEU", source: OA("ETAR") },
    { id: "grafenwohr", name: "Grafenwöhr (41st Field Artillery Brigade)", lat: 49.699, lon: 11.94, kind: "army", host: "DEU", source: OA("ETIC") },
    { id: "bemowo", name: "US rocket artillery at Bemowo Piskie", lat: 53.7, lon: 21.98, kind: "army", host: "POL", source: NE, note: "Approximate: near the training area of the NATO battle group that the US leads." },
    { id: "redzikowo", name: "Aegis Ashore Redzikowo", lat: 54.479, lon: 17.108, kind: "air-defence", host: "POL", source: REDZIKOWO },
  ],
  units: [
    ...USA.units.filter((u) => BASES.includes(u.base) && u.id !== "f16-spang"),
    { id: "f16-spang", name: "F-16CM Wild Weasels (Spangdahlem)", equipment: "f-16cj", base: "spangdahlem", count: est(4, 8, W("Spangdahlem_Air_Base"), "Game estimate: most of the squadron is in the Middle East since July 2026") },
    { id: "rc135-mild", name: "RC-135 Rivet Joint (Mildenhall)", equipment: "rc-135", base: "mildenhall", count: est(1, 3, W("RAF_Mildenhall"), "They fly along Kaliningrad's border several times a week") },
    { id: "c17-ramstein", name: "C-17A transports (Ramstein)", equipment: "c-17a", base: "ramstein", count: est(4, 8, W("Ramstein_Air_Base"), "Game estimate: they pass through; none is based here for good") },
    { id: "patriot-ramstein", name: "Patriot battery, Ramstein", equipment: "patriot-pac3", base: "ramstein", count: est(1, 2, AIR_DEFENDERS, "5th Battalion, 7th Air Defense Artillery; the split of its batteries is a game estimate") },
    { id: "patriot-redzikowo", name: "Patriot battery, Redzikowo", equipment: "patriot-pac3", base: "redzikowo", count: est(1, 1, AIR_DEFENDERS, "Game estimate: one battery of the 5th Battalion, 7th Air Defense Artillery guards the site") },
    { id: "himars-poland", name: "HIMARS batteries, 41st Field Artillery Brigade", equipment: "himars", base: "bemowo", count: est(6, 10, HIMARS, "The brigade is at Grafenwöhr and sends launchers to Poland and the Baltic states in turns") },
    { id: "mlrs-graf", name: "M270 launchers, 41st Field Artillery Brigade", equipment: "m270", base: "grafenwohr", count: est(16, 32, FIRES, "two battalions; out of reach from here, they must move first or send their missiles ahead") },
    { id: "aegis-ashore", name: "SPY-1 radar, Redzikowo", equipment: "aegis-ashore", base: "redzikowo", count: n(1, REDZIKOWO, { date: READ }) },
    ...USA_GUESTS,
  ],
  stocks: USA.stocks.filter((s) => s.equipment !== "thaad").map((s) =>
    s.equipment === "patriot-pac3" ? { ...s, count: est(100, 250, AIR_DEFENDERS, "Game estimate: what is left for Europe of 600 to 1,100 in the whole army") }
    : s.equipment in FIRES_LEFT ? { ...s, count: fires(...FIRES_LEFT[s.equipment]!, s.count.source, "Game estimate: what is in Europe of a stock that the war with Iran nearly emptied") }
    : s.equipment === "gmlrs" ? { ...s, count: fires(1000, 4000, s.count.source, "Game estimate: what is in Europe") } : s),
  supply: (USA.supply ?? []).filter((s) => s.equipment !== "thaad").map((s) =>
    s.equipment === "gmlrs" ? { ...s, perDay: fires(3, 8, s.perDay.source, "Game estimate: the part that goes to Europe") }
    : s.equipment === "prsm" ? { ...s, perDay: fires(0.1, 0.3, s.perDay.source, "Game estimate: the part that goes to Europe") } : s),
  strengths: [
    "Stealth aircraft (B-2 at home, F-35A in England) that can fly over S-400 batteries.",
    "Thousands of cruise missiles: JASSM-ER from bombers and F-15Es, Tomahawks from the destroyers at Rota.",
    "The best eyes: photo and radar satellites, Rivet Joints and Tritons.",
    "Missile-warning satellites (SBIRS) see every ballistic missile launch, and roughly where it came from.",
    "Tankers in England that let everyone's aircraft fly far and long.",
  ],
  weaknesses: [
    "The war with Iran holds its carriers, most of its tankers and many of its fighters.",
    "Few Patriot missiles are left for Europe.",
    "Its bombers need about ten hours to get here.",
    "Its destroyers at Rota are days away from the Baltic.",
    "Depends on host countries agreeing to the use of their bases.",
  ],
  doctrine: [
    "Protects first: its own bases and NATO's command, then the partners at the front.",
    "Opens with stealth aircraft, HARMs and cruise missiles against air defence, then hunts launchers.",
    "Keeps nuclear weapons out: the game leaves them out for both sides.",
  ],
  playbook: {
    ...USA.playbook,
    air: { gapH: 5, baseGapH: 14, groups: 2, maxRisk: 0.3, joint: true, supportRisk: 0.35 },
    ground: { from: 2, most: 0 },
    wants: { front: 0.5, missile: 3, "air-defence": 2, air: 1.5, naval: 1, command: 1, army: 0.5, ships: 1.5 },
    against: { RUS: 1.2 }, guards: ["command", "air", "naval"],
  },
  politics: { stays: true, support: 100, why: "Leads NATO's air war." },
  network: {
    joins: "NATO's air and missile defence network", aircraftLink: true,
    how: "Link 16 on its aircraft, ships and air defence joins it to the NATO partners.",
    source: BALTIC_SKY,
    post: { base: "DEU:caoc-uedem", what: "The Combined Air Operations Centre at Uedem runs NATO's air policing and air defence north of the Alps. The US has an air operations centre of its own at Ramstein that keeps its forces linked without it.", ifCut: "own", source: "https://ac.nato.int/about/caoc/uedem" },
  },
  sinceThen: [
    "The US has been at war with Iran since 28 Feb 2026; most of its strength outside America is there.",
    "Two air defence battalions came home to Germany from the Middle East from 19 Dec 2026.",
    "The bombers at RAF Fairford in England went home in autumn 2026.",
  ],
  sources: [
    { title: "Army air defenders return to Germany (Stars and Stripes, 20 Dec 2026)", url: AIR_DEFENDERS, date: READ },
    { title: "41st Field Artillery Brigade in Poland (US Army, 2026)", url: FIRES, date: READ },
    { title: "HIMARS unit in Europe (US Army)", url: HIMARS, date: READ },
    { title: "NATO takes command of Aegis Ashore in Poland (NATO, 2024)", url: REDZIKOWO, date: READ },
    { title: "United States European Command (Wikipedia)", url: "https://en.wikipedia.org/wiki/United_States_European_Command", date: READ },
  ],
  approved: null,
} satisfies Record<string, unknown>);
