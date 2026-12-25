import { n, r } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/** Reconnaissance, armed and one-way attack drones. Read 16 Dec 2026. */
const kn = (x: number) => Math.round(x * 1.852);

const AF_MQ9 = "https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104470/mq-9-reaper/";
const AFM_MQ9 = "https://www.airandspaceforces.com/weapons-platforms/mq-9/";

/** The MQ-4C Triton (Jay asked, 25 Dec 2026): pages read that day. */
const TRITON = {
  wiki: W("Northrop_Grumman_MQ-4C_Triton"),
  navy: "https://www.navy.mil/Resources/Fact-Files/Display-FactFiles/article/2160569/mq-4c-triton/",
  navair: "https://www.navair.navy.mil/product/MQ-4C",
  maker: "https://www.northropgrumman.com/what-we-do/aircraft/triton",
  numbers: "https://cdn.northropgrumman.com/-/media/wp-content/uploads/Triton_By_The_Numbers.pdf",
  ex2: "https://www.ex2.com.au/news/in-detail-unpicking-the-mq-4c-triton/",
  tester: "https://www.dote.osd.mil/Portals/97/pub/reports/FY2016/navy/2016mq4c_uas.pdf",
  tester25: "https://www.dote.osd.mil/Portals/97/pub/reports/FY2025/navy/2025mq-4c.pdf",
  popsci: "https://www.popsci.com/technology/navy-triton-drone/",
  migflug: "https://migflug.com/aircraft/mq-4c-triton/",
} as const;
const tri = (value: number, source: string, note?: string, estimate = false) => n(value, source, { date: "2026-12-25", ...(note ? { note } : {}), ...(estimate ? { estimate } : {}) });
const triR = (lo: number, hi: number, source: string, note: string) => r(lo, hi, source, { date: "2026-12-25", note });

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
    movingTargetRadar: { how: "Lynx radar", source: W("General_Atomics_MQ-9_Reaper") },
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
    movingTargetRadar: { how: "MP-RTIP radar (Block 40)", source: "https://www.airandspaceforces.com/weapons/rq-4" },
  },
  {
    id: "mq-4c", kind: "drone", name: "MQ-4C Triton", origin: "USA", role: "isr", signature: "large",
    summary: "The US Navy's sea patrol drone, built from the Global Hawk. It stays up for a day, searches the sea hundreds of km around it by radar, listens for enemy radars, and can go down through bad weather to look closely. It carries no weapons.",
    sources: [TRITON.wiki, TRITON.navy, TRITON.maker],
    maxSpeedKmh: triR(kn(320), 610, TRITON.navy, "320 knots (US Navy); up to 330 knots elsewhere"),
    cruiseSpeedKmh: tri(kn(300), TRITON.ex2, "300 knots"),
    rangeKm: triR(kn(7400), kn(8200), TRITON.navair, "7,400 nmi (US Navy) to 8,200 nmi (Northrop Grumman)"),
    enduranceH: triR(24, 30, TRITON.navy, "24+ hours (US Navy), up to 30 (Northrop Grumman)"),
    sensorRangeKm: tri(100, TRITON.wiki, "its radar maps the shore and land too; how far is not published, so the same as the RQ-4B", true),
    listening: {
      name: "ESM and signals receivers", where: "Around the body", source: TRITON.tester,
      does: "Hear enemy radars without sending anything, tell the type and work out where they are. Aircraft of the IFC-4 standard also pick up radios. How well that part works is still unknown, say the Pentagon's testers (2025).",
      rangeKm: tri(300, TRITON.tester25, "not published; about the U-2's 280 km", true),
    },
    seaPatrol: {
      heightKm: triR(15.24, 16.76, TRITON.ex2, "50,000 to 55,000 ft"),
      climbMin: tri(45, TRITON.wiki, "not published", true),
      descendMin: tri(30, TRITON.popsci, "\"rapidly descend and ascend\"; the time is not published", true),
      radar: {
        name: "AN/ZPY-3 radar (MFAS)", source: TRITON.wiki,
        does: "Turns all the way round and finds ships in any weather, day and night. For a ship it picked out, it draws a radar picture (ISAR) from the way the ship rolls, which tells the class.",
        shipKm: tri(500, TRITON.ex2, "radar horizon over 500 km for most ships from 55,000 ft. At its speed that is about 4 million square nautical miles in 24 hours, as published"),
        classKm: tri(200, TRITON.ex2, "\"at long range\"; the distance is not published", true),
      },
      camera: {
        name: "MTS-B camera turret", source: TRITON.wiki,
        does: "Colour and heat camera with live video and a laser. It is used from low down, under the clouds, to see for certain what the radar found.",
        lowKm: tri(3, TRITON.popsci, "\"swoop in for a closer look\"; the height is not published", true),
        rangeKm: tri(30, TRITON.wiki, "not published; a little more than the 25 km of the MQ-9A, which carries the same turret", true),
        laserKm: tri(15, TRITON.wiki, "not published", true),
      },
      maxWatchH: tri(24, TRITON.maker, "\"a single 24-hour mission\""),
      groundCrew: tri(5, TRITON.navy, "pilot, tactical coordinator, two sensor operators and a signals coordinator; in shifts, so nobody has to rest before the next flight"),
      kit: [
        { name: "AIS receiver", does: "Merchant ships send their name and position by radio (AIS). A ship on the radar that sends nothing may be a warship.", source: TRITON.tester },
        { name: "De-icing", does: "Keeps ice off the wings and the engine inlet, so it can go down and up through cloud.", source: TRITON.numbers },
        { name: "Stronger body and wings", does: "Stand hail, birds, lightning and hard gusts, which the Global Hawk avoids by staying high.", source: TRITON.numbers },
        { name: "No crew on board", does: "Flown by satellite from a ground station. Nobody is lost when it is shot down.", source: TRITON.navy },
      ],
      size: {
        wingspanM: tri(39.9, TRITON.navy, "130.9 ft, wider than a Boeing 737"), lengthM: tri(14.5, TRITON.navy, "47.6 ft"), tallM: tri(4.7, TRITON.navy, "15.4 ft"),
        emptyKg: tri(6781, TRITON.migflug, "14,945 lb"), takeoffKg: tri(14628, TRITON.navy, "32,250 lb"),
        engine: "Rolls-Royce AE 3007H", thrustKn: triR(28.9, 39.7, TRITON.ex2, "6,495 to 8,917 lb"),
      },
    },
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
