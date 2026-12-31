import { n, r, type Sourced } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/**
 * Sea patrol aircraft of other countries than the US: Japan's P-1, the P-3C Orion that Taiwan and Pakistan
 * fly, and China's KQ-200. They search the sea and hunt submarines like the P-8A. Read 26 Dec 2026.
 */
const D = "2026-12-26";
const s = (value: number, source: string, note?: string): Sourced => n(value, source, { date: D, ...(note ? { note } : {}) });
const e = (value: number, source: string, note: string): Sourced => n(value, source, { date: D, estimate: true, note });
const P1 = W("Kawasaki_P-1"), P3 = W("Lockheed_P-3_Orion"), KQ = W("Shaanxi_KQ-200");
const KQ_ARMY = "https://www.armyrecognition.com/news/navy-news/2026/china-trains-kq-200-aircraft-for-continuous-submarine-hunts-in-contested-waters-near-taiwan";
const AS_P8 = "not published; the game takes somewhat less than for the P-8A";
const BUOYS = (many: string, source: string) => ({ name: "Sonobuoys", does: `${many} Floating microphones that it drops into the sea to hear submarines. Each one listens for a few hours.`, source });
const TAIL = (source: string) => ({ name: "Magnetic detector in the tail", does: "Feels the steel of a submarine right below it. Used at the end, from very low, to be sure before a torpedo is dropped.", source });

export const SEA_PATROL_AIRCRAFT: Equipment[] = [
  {
    id: "p-1", kind: "aircraft", name: "Kawasaki P-1", origin: "JPN", role: "maritime", carrier: false, signature: "large",
    summary: "Japan's own sea patrol jet, built only for this job. It searches the sea by radar, listens for submarines and attacks them with torpedoes.",
    sources: [P1],
    maxSpeedKmh: s(996, P1), cruiseSpeedKmh: s(833, P1), combatRadiusKm: s(2500, P1), ferryRangeKm: s(8000, P1), airRefuel: false,
    sensorRangeKm: e(100, P1, "as the P-8A"),
    seaPatrol: {
      heightKm: s(11, P1, "highest 13.5 km"), climbMin: e(25, P1, "not published"), descendMin: e(20, P1, "not published"),
      radar: { name: "HPS-106 radar", source: P1, does: "Three flat antennas that see in almost all directions. It finds ships in any weather and even a periscope or a snorkel.", shipKm: e(400, P1, AS_P8), classKm: e(180, P1, AS_P8) },
      camera: { name: "HAQ-2 camera turret", source: P1, does: "Heat and daylight camera for a sure look from low down.", lowKm: e(1, P1, "not published"), rangeKm: e(30, P1, "not published") },
      maxWatchH: e(8, P1, "not published"), crew: s(11, P1, "three in the cockpit and eight at the screens"),
      kit: [
        BUOYS("More than 100.", P1), { name: "Type 97 and Type 12 torpedoes", does: "Light torpedoes against submarines, in the bay under the front of the aircraft.", source: P1 },
        { name: "Harpoon missiles", does: "Under the wings, against ships.", source: P1 }, TAIL(P1),
        { name: "Optical cables", does: "Its controls work by light instead of electricity, so they do not disturb its own magnetic detector.", source: P1 },
      ],
      size: { wingspanM: s(35.4, P1), lengthM: s(38, P1), tallM: s(12.1, P1), emptyKg: e(37000, P1, "not published"), takeoffKg: s(79700, P1), engine: "4 × IHI F7-10", thrustKn: s(60, P1) },
    },
  },
  {
    id: "p-3c", kind: "aircraft", name: "P-3C Orion", origin: "USA", role: "maritime", carrier: false, signature: "large",
    summary: "The best-known submarine hunter of the Cold War, with four propellers. The US has replaced it with the P-8A; Taiwan, Japan and Pakistan still fly it.",
    sources: [P3],
    maxSpeedKmh: s(761, P3, "411 knots"), cruiseSpeedKmh: s(607, P3, "328 knots"), combatRadiusKm: s(2491, P3, "1,345 nautical miles, with three hours over the point"), ferryRangeKm: e(7500, P3, "not on the page: enough for the radius and the three hours"), airRefuel: false,
    sensorRangeKm: e(80, P3, AS_P8),
    seaPatrol: {
      heightKm: s(7.6, P3, "cruises at 25,000 ft"), climbMin: e(25, P3, "not published"), descendMin: e(15, P3, "not published"),
      radar: { name: "AN/APS-137 radar", source: P3, does: "Finds ships in any weather, and draws a radar picture of one that tells its class.", shipKm: e(300, P3, AS_P8), classKm: e(140, P3, AS_P8) },
      camera: { name: "AN/ASX-4 camera turret", source: P3, does: "Heat and daylight camera for a sure look from low down.", lowKm: e(0.5, P3, "it often works a few hundred metres above the sea"), rangeKm: e(25, P3, "not published") },
      maxWatchH: e(9, P3, "it can stay in the air for more than 12 hours"), crew: s(11, P3),
      kit: [
        BUOYS("84 in the usual load.", P3), { name: "Mk 46 torpedoes", does: "Up to eight light torpedoes against submarines.", source: P3 },
        { name: "Harpoon missiles", does: "Under the wings, against ships.", source: P3 }, TAIL(P3),
        { name: "Two engines off", does: "On patrol it can switch off one or two engines to stay longer.", source: P3 },
      ],
      size: { wingspanM: s(30.4, P3, "99 ft 8 in"), lengthM: s(35.6, P3, "116 ft 10 in"), tallM: s(10.3, P3, "33 ft 8 in"), emptyKg: s(27890, P3, "61,491 lb"), takeoffKg: s(61235, P3, "135,000 lb"), engine: "4 × Allison T56 propeller engines", thrustKn: e(40, P3, "propeller engines of 4,910 hp each; the pull is an estimate") },
    },
  },
  {
    id: "kq-200", kind: "aircraft", name: "KQ-200 (Y-8Q)", origin: "CHN", role: "maritime", carrier: false, signature: "large",
    summary: "China's submarine hunter: a four-engine cargo aircraft with a radar under the nose, sonobuoys, torpedoes and a long tail with a magnetic detector.",
    sources: [KQ, KQ_ARMY],
    maxSpeedKmh: s(600, KQ), cruiseSpeedKmh: e(550, KQ, "not published; a little under its top speed"), combatRadiusKm: e(1500, KQ_ARMY, "range about 5,000 km; the rest is for hours over the sea"), ferryRangeKm: s(5000, KQ_ARMY), airRefuel: false,
    sensorRangeKm: e(80, KQ, AS_P8),
    seaPatrol: {
      heightKm: e(7, KQ, "not published"), climbMin: e(25, KQ, "not published"), descendMin: e(15, KQ, "not published"),
      radar: { name: "Radar under the nose", source: KQ, does: "Searches the sea all around for ships and snorkels.", shipKm: e(300, KQ, AS_P8), classKm: e(140, KQ, AS_P8) },
      camera: { name: "Camera turret in the belly", source: KQ, does: "Heat and daylight camera for a sure look from low down.", lowKm: e(0.5, KQ, "not published"), rangeKm: e(25, KQ, "not published") },
      maxWatchH: s(8, KQ, "more than eight hours in the air"), crew: s(13, KQ, "two pilots and eleven others"),
      kit: [BUOYS("About 100, in four turning racks.", KQ_ARMY), { name: "Yu-7 torpedoes", does: "Light torpedoes against submarines, in a bay in the belly.", source: KQ }, TAIL(KQ)],
      size: { wingspanM: e(38, W("Shaanxi_Y-8"), "as the Y-8"), lengthM: e(34, W("Shaanxi_Y-8"), "as the Y-8, without the tail boom"), tallM: e(11.2, W("Shaanxi_Y-8"), "as the Y-8"), emptyKg: e(38000, W("Shaanxi_Y-8"), "not published"), takeoffKg: r(61000, 81000, W("Shaanxi_Y-8"), { date: D, estimate: true, note: "61 tonnes for the Y-8, 77 to 81 for the newer Y-9" }), engine: "4 × WJ-6C propeller engines", thrustKn: e(40, KQ, "propeller engines; the pull is an estimate") },
    },
  },
];
