import { n as num, r as span } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/**
 * The American rocket launchers HIMARS and M270 and the guided rockets that only they fire (Jay asked 30 Dec 2026).
 * The larger missiles from the same launchers, ATACMS and PrSM, are in missiles.ts. Public pages only, read that day.
 */
const D = "2026-12-30";
type Opts = Parameters<typeof num>[2];
const n = (value: number, source: string, o: Opts = {}) => num(value, source, { date: D, ...o });
const r = (lo: number, hi: number, source: string, o: Omit<NonNullable<Opts>, "range"> = {}) => span(lo, hi, source, { date: D, ...o });

const HIMARS = W("M142_HIMARS"), MLRS = W("M270_Multiple_Launch_Rocket_System");
const ROCKETS = "https://www.designation-systems.net/dusrm/app4/mlrs.html";
const M31 = "https://www.globalsecurity.org/military/systems/munitions/m31.htm";
const HIMARS_SIZE = "https://www.army-technology.com/projects/himars/";
const ER = "https://news.lockheedmartin.com/2026-10-19-ER-GMLRS-Advances-Toward-Operational-Fielding-and-Expanded-Production";
const SUPPLY_TRUCK = "https://www.army.mil/article/261647";
const RAPID = "https://www.armyrecognition.com/news/army-news/2026/u-s-marines-rehearse-rapid-himars-insertion-in-u-s-central-command-area-of-responsibility";
const GLSDB = W("Ground_Launched_Small_Diameter_Bomb");

/** What one pod holds is the same on both launchers. */
const POD = (page: string) => [
  { weapon: "gmlrs", perPod: n(6, page) },
  { weapon: "er-gmlrs", perPod: n(6, page) },
  { weapon: "glsdb", perPod: n(6, GLSDB, { note: "two pods of six on an M270, one on a HIMARS" }) },
  { weapon: "atacms", perPod: n(1, page) },
  { weapon: "prsm", perPod: n(2, page) },
];

export const LAUNCHERS: readonly Equipment[] = [
  {
    id: "himars", kind: "launcher", name: "M142 HIMARS", origin: "USA",
    summary: "A truck with one missile pod: six guided rockets, two PrSM or one ATACMS. It fires, drives off within minutes, and fits in a C-130 cargo plane.",
    sources: [HIMARS, HIMARS_SIZE],
    pods: n(1, HIMARS), loads: POD(HIMARS),
    crew: n(3, HIMARS, { note: "driver, gunner and section chief" }), weightT: n(16.25, HIMARS, { note: "ready to fire; 13.5 t to 16.25 t by load" }),
    lengthM: n(7, HIMARS_SIZE), roadKmh: r(85, 94, HIMARS), roadRangeKm: n(480, HIMARS), reloadMin: n(5, HIMARS, { estimate: true, note: "a few minutes with its own crane, once the next pod is beside it" }),
    kit: [
      { name: "Shoot and drive off", does: "The crew fires from inside the cab and leaves at once, before the enemy can answer.", source: HIMARS },
      { name: "Its own crane", does: "Lowers the empty pod and lifts a full one on. All rockets in a pod are of the same type.", source: HIMARS },
      { name: "Supply truck and trailer", does: "Carry four more pods, so a launcher that moves takes one pod of each type along in the game.", source: SUPPLY_TRUCK },
      { name: "Flown by C-130, C-17 or C-5", does: "Rolls off, fires and flies away again. US Marines trained for this in the Middle East in 2026.", source: RAPID },
    ],
  },
  {
    id: "m270", kind: "launcher", name: "M270 MLRS", origin: "USA",
    summary: "The older, heavier launcher on tracks with two missile pods: twice the load of a HIMARS, but slower to send to another country.",
    sources: [MLRS],
    pods: n(2, MLRS), loads: POD(MLRS),
    crew: n(3, MLRS), weightT: r(24, 24.8, MLRS), lengthM: r(6.86, 6.97, MLRS), roadKmh: n(64, MLRS), roadRangeKm: n(480, MLRS), reloadMin: r(3, 4, MLRS, { note: "4 minutes, 3 for the M270A1" }),
    kit: [
      { name: "Two pods", does: "Fires twelve guided rockets in less than a minute, or four PrSM or two ATACMS. Both pods hold the same type.", source: MLRS },
      { name: "Tracks", does: "Leaves the road for its firing place. On long ways it goes by C-17 or C-5: it is too heavy for a C-130.", source: MLRS },
      { name: "Supply truck and trailer", does: "Carry four more pods for each launcher.", source: SUPPLY_TRUCK },
    ],
  },
  {
    id: "gmlrs", kind: "missile", name: "GMLRS M31", origin: "USA", threat: "rocket", launch: "ground", target: "land", ownLauncher: true,
    summary: "Guided rocket for HIMARS and M270 launchers, six in a pod. Very accurate, and by far the most common missile these launchers fire.",
    sources: [MLRS, ROCKETS, M31],
    weightKg: n(300, ROCKETS, { note: "about 300 kg" }), rangeKm: r(70, 92, HIMARS, { note: "more than 70 km; up to 92 km in tests" }),
    speedKmh: n(3000, M31, { note: "about Mach 2.5" }), warheadKg: n(90, MLRS, { note: "200 lb" }),
    cepM: n(5, M31, { estimate: true, note: "said to land within a few metres; no exact public figure" }),
    guidance: "Inertial with satellite navigation", jammable: true, manoeuvring: false,
  },
  {
    id: "er-gmlrs", kind: "missile", name: "ER GMLRS", origin: "USA", threat: "rocket", launch: "ground", target: "land", ownLauncher: true,
    summary: "The long-range version of the GMLRS rocket: 150 km, with a larger motor and the fins at the back. The first ones reach the troops at the end of 2026.",
    sources: [ER, HIMARS],
    weightKg: n(320, ROCKETS, { estimate: true, note: "no public figure: a little more than the standard rocket, with its larger motor" }), rangeKm: n(150, ER, { note: "150 km" }),
    speedKmh: n(3000, M31, { estimate: true, note: "as the standard rocket" }), warheadKg: n(90, MLRS, { note: "the same warhead" }),
    cepM: n(5, ER, { estimate: true, note: "as the standard rocket" }),
    guidance: "Inertial with satellite navigation", jammable: true, manoeuvring: false,
  },
  {
    id: "glsdb", kind: "missile", name: "GLSDB", origin: "USA", threat: "cruise", launch: "ground", target: "land", ownLauncher: true,
    summary: "A small gliding bomb on a rocket motor, made by Boeing and Saab and fired from HIMARS and M270. Ukraine uses it since 2024; Russian jamming often threw it off.",
    sources: [GLSDB],
    weightKg: n(270, GLSDB), rangeKm: n(150, GLSDB), speedKmh: n(800, GLSDB, { estimate: true, note: "gliding, as the same bomb dropped from an aircraft" }),
    warheadKg: n(93, GLSDB), cepM: n(1, GLSDB, { note: "without jamming" }),
    guidance: "Satellite navigation with inertial backup", jammable: true, manoeuvring: false,
  },
];
