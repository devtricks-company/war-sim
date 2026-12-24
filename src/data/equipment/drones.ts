import { n, r } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/** Reconnaissance, armed and one-way attack drones. Read 16 Dec 2026. */
const kn = (x: number) => Math.round(x * 1.852);

const AF_MQ9 = "https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104470/mq-9-reaper/";
const AFM_MQ9 = "https://www.airandspaceforces.com/weapons-platforms/mq-9/";

/**
 * Armed reconnaissance drones carry two external fuel tanks and fly 3,000 km in all (Jay's choice,
 * 23 Dec 2026). Only the MQ-9A is known to carry such tanks. The rule is the same for both sides:
 * every drone of this class that flew less than 3,000 km and can stay up long enough to fly it
 * (endurance x cruise speed). That leaves out the Mohajer-6: 12 hours at 130 km/h is 1,560 km.
 */
export const TANK_RANGE_KM = 3000;
const TANKS_ON = "2026-12-23";
const withTanks = (source: string) => n(TANK_RANGE_KM, source, {
  estimate: true, date: TANKS_ON, note: "game choice: with two external fuel tanks; no public source shows this drone with them",
});
const twoTanks = (source: string) => n(2, source, { estimate: true, date: TANKS_ON, note: "game choice" });

export const DRONES: Equipment[] = [
  {
    id: "mq-9a", kind: "drone", name: "MQ-9A Reaper", origin: "USA", role: "isr-strike", signature: "conventional",
    summary: "Armed reconnaissance drone. Watches a target for a day and can strike it. Slow and easy to shoot down.",
    sources: [W("General_Atomics_MQ-9_Reaper"), AF_MQ9, AFM_MQ9],
    maxSpeedKmh: n(482, W("General_Atomics_MQ-9_Reaper")),
    cruiseSpeedKmh: n(313, W("General_Atomics_MQ-9_Reaper")),
    rangeKm: n(TANK_RANGE_KM, AF_MQ9, {
      estimate: true, date: TANKS_ON,
      note: "game choice: with two external fuel tanks; the US Air Force gives 1,400 nmi (2,593 km) for its Extended Range model with tanks",
    }),
    enduranceH: n(34, AFM_MQ9, { date: TANKS_ON, note: "Extended Range model with external tanks; 27 hours without" }),
    externalTanks: {
      count: n(2, W("General_Atomics_MQ-9_Reaper"), { date: TANKS_ON, note: "one under each wing, on the inner pylons" }),
      fuelKg: n(907, AF_MQ9, { date: TANKS_ON, note: "6,000 lb of fuel in all instead of 4,000 lb" }),
      rangeWithoutKm: n(kn(1000), AF_MQ9, { date: TANKS_ON, note: "1,000 nmi" }),
    },
    sensorRangeKm: n(25, W("General_Atomics_MQ-9_Reaper"), { estimate: true, note: "camera and radar detail range; not published" }),
  },
  {
    id: "rq-4b", kind: "drone", name: "RQ-4B Global Hawk", origin: "USA", role: "isr", signature: "large",
    summary: "High-altitude reconnaissance drone with radar and cameras over large areas.",
    sources: [W("Northrop_Grumman_RQ-4_Global_Hawk")],
    maxSpeedKmh: n(629, W("Northrop_Grumman_RQ-4_Global_Hawk")),
    cruiseSpeedKmh: n(570, W("Northrop_Grumman_RQ-4_Global_Hawk")),
    rangeKm: n(22780, W("Northrop_Grumman_RQ-4_Global_Hawk")),
    enduranceH: n(34, W("Northrop_Grumman_RQ-4_Global_Hawk")),
    sensorRangeKm: n(100, W("Northrop_Grumman_RQ-4_Global_Hawk"), { estimate: true, note: "side-looking radar from 60,000 ft" }),
  },
  {
    id: "heron-tp", kind: "drone", name: "Heron TP (Eitan)", origin: "ISR", role: "isr-strike", signature: "conventional",
    summary: "Israel's large long-endurance drone, able to reach Iran.",
    sources: [W("IAI_Eitan")],
    maxSpeedKmh: n(407, W("IAI_Eitan")),
    cruiseSpeedKmh: n(300, W("IAI_Eitan"), { estimate: true }),
    rangeKm: n(7400, W("IAI_Eitan")),
    enduranceH: n(30, W("IAI_Eitan"), { note: "30+ hours" }),
    sensorRangeKm: n(25, W("IAI_Eitan"), { estimate: true }),
  },
  {
    id: "hermes-900", kind: "drone", name: "Hermes 900", origin: "ISR", role: "isr-strike", signature: "conventional",
    summary: "Israeli medium-altitude reconnaissance drone.",
    sources: [W("Elbit_Hermes_900")],
    maxSpeedKmh: n(220, W("Elbit_Hermes_900")),
    cruiseSpeedKmh: n(112, W("Elbit_Hermes_900")),
    rangeKm: withTanks(W("Elbit_Hermes_900")),
    enduranceH: n(36, W("Elbit_Hermes_900")),
    externalTanks: {
      count: twoTanks(W("Elbit_Hermes_900")),
      rangeWithoutKm: n(2000, W("Elbit_Hermes_900"), { estimate: true, note: "36 hours at cruise speed; limited by satellite link" }),
    },
    sensorRangeKm: n(20, W("Elbit_Hermes_900"), { estimate: true }),
  },
  {
    id: "wing-loong-2", kind: "drone", name: "Wing Loong II", origin: "CHN", role: "isr-strike", signature: "conventional",
    summary: "Chinese armed drone flown by the UAE and Saudi Arabia.",
    sources: [W("CAIG_Wing_Loong_II")],
    maxSpeedKmh: n(370, W("CAIG_Wing_Loong_II")),
    cruiseSpeedKmh: n(200, W("CAIG_Wing_Loong_II")),
    rangeKm: withTanks(W("CAIG_Wing_Loong_II")),
    enduranceH: n(32, W("CAIG_Wing_Loong_II")),
    externalTanks: {
      count: twoTanks(W("CAIG_Wing_Loong_II")),
      rangeWithoutKm: n(1500, W("CAIG_Wing_Loong_II"), { estimate: true, note: "satellite link; endurance 32 hours" }),
    },
    sensorRangeKm: n(20, W("CAIG_Wing_Loong_II"), { estimate: true }),
  },
  {
    id: "shahed-129", kind: "drone", name: "Shahed 129", origin: "IRN", role: "isr-strike", signature: "conventional",
    summary: "Iran's armed reconnaissance drone, similar in size to the old US Predator.",
    sources: [W("Shahed_129")],
    maxSpeedKmh: n(150, W("Shahed_129"), { estimate: true, note: "cruise figure; no maximum published" }),
    cruiseSpeedKmh: n(150, W("Shahed_129")),
    rangeKm: withTanks(W("Shahed_129")),
    enduranceH: n(24, W("Shahed_129")),
    externalTanks: {
      count: twoTanks(W("Shahed_129")),
      rangeWithoutKm: n(1700, W("Shahed_129")),
    },
    sensorRangeKm: n(15, W("Shahed_129"), { estimate: true }),
  },
  {
    id: "mohajer-6", kind: "drone", name: "Mohajer-6", origin: "IRN", role: "isr-strike", signature: "conventional",
    summary: "Iranian armed reconnaissance drone. Figures come from Iranian media only.",
    sources: [W("Qods_Mohajer-6")],
    maxSpeedKmh: n(200, W("Qods_Mohajer-6")),
    cruiseSpeedKmh: n(130, W("Qods_Mohajer-6")),
    rangeKm: r(2000, 2400, W("Qods_Mohajer-6"), { note: "Iranian claim, radius of action" }),
    enduranceH: n(12, W("Qods_Mohajer-6")),
    sensorRangeKm: n(15, W("Qods_Mohajer-6"), { estimate: true }),
  },
  {
    id: "shahed-136", kind: "drone", name: "Shahed 136", origin: "IRN", role: "one-way-attack", signature: "reduced",
    summary: "Cheap propeller attack drone launched in swarms. Slow and loud, but there are many of them.",
    sources: [W("HESA_Shahed_136")],
    maxSpeedKmh: n(185, W("HESA_Shahed_136"), { note: "over 185 km/h" }),
    cruiseSpeedKmh: n(180, W("HESA_Shahed_136"), { estimate: true }),
    rangeKm: r(970, 2500, W("HESA_Shahed_136"), { note: "estimates vary; 650 km with the 90 kg warhead" }),
    warheadKg: r(30, 50, W("HESA_Shahed_136")),
  },
  {
    id: "shahed-238", kind: "drone", name: "Shahed 238", origin: "IRN", role: "one-way-attack", signature: "reduced",
    summary: "Jet-powered Shahed: three times faster, so harder to catch with guns and helicopters.",
    sources: [W("Shahed_238")],
    maxSpeedKmh: r(500, 600, W("Shahed_238"), { note: "Iran claims 500 km/h; 600 km/h reported in a demonstration" }),
    cruiseSpeedKmh: n(500, W("Shahed_238"), { estimate: true }),
    rangeKm: r(1000, 1500, W("Shahed_238"), { estimate: true, note: "not published; jet engine burns more fuel than the Shahed 136" }),
    warheadKg: r(30, 50, W("Shahed_238"), { estimate: true, note: "assumed like the Shahed 136" }),
  },
  {
    id: "samad-3", kind: "drone", name: "Samad-3", origin: "YEM", role: "one-way-attack", signature: "reduced",
    summary: "Houthi long-range attack drone, probably of Iranian origin.",
    sources: [W("Samad_(UAV)")],
    maxSpeedKmh: r(200, 250, W("Samad_(UAV)")),
    cruiseSpeedKmh: n(200, W("Samad_(UAV)"), { estimate: true }),
    rangeKm: r(1500, 1800, W("Samad_(UAV)"), { note: "Houthi claim 1,500 km; analysts estimate about 1,800 km" }),
    warheadKg: r(18, 40, W("Samad_(UAV)"), { estimate: true, note: "Samad-2 carries 18 kg; Samad-3 load not published" }),
  },
];
