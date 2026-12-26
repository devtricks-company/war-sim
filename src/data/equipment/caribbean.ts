import { n, r } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/**
 * Equipment added with Cuba and Venezuela (Jay asked 26 Dec 2026). Read 26 Dec 2026, from public pages only.
 * Most of it is Soviet or Russian. Figures are those of the type when it was new: how well old systems still
 * work is counted in the numbers of the country files, not here.
 *
 * Chances to intercept (pk) are game baselines, set the same way for every side: see air-defence.ts.
 */
const D = "2026-12-26";
const PK = "Game baseline, not a published figure; set the same way as for the other systems";
const s = (value: number, source: string, note?: string, estimate = false) => n(value, source, { date: D, ...(note ? { note } : {}), ...(estimate ? { estimate } : {}) });
const sr = (lo: number, hi: number, source: string, note?: string, estimate = false) => r(lo, hi, source, { date: D, ...(note ? { note } : {}), ...(estimate ? { estimate } : {}) });

const SU30 = W("Sukhoi_Su-30MKK");
const Y8 = W("Shaanxi_Y-8");
const KH31 = W("Kh-31");
const KH29 = W("Kh-29");
const P15 = W("P-15_Termit");
const S75 = W("S-75_Dvina");
const S125 = W("S-125_Neva/Pechora");
const KUB = W("2K12_Kub");
const S300V = W("S-300VM_missile_system");
const DAMUJI = W("Rio_Damuji-class_frigate");
const OSA = W("Osa-class_missile_boat");
const GUAIQUERI = "https://aerocorner.com/blog/venezuelan-navy/";
const ESB = W("Expeditionary_Transfer_Dock");
const LOW = "shorter against small, low flyers";

export const CARIBBEAN_EQUIPMENT: Equipment[] = [
  // ---------------------------------------------------------------- aircraft
  {
    id: "su-30mk2", kind: "aircraft", name: "Su-30MK2 Flanker", origin: "RUS", role: "fighter", carrier: false, signature: "large",
    summary: "Heavy two-seat fighter that also attacks ships, radars and ground targets. The best aircraft Venezuela has.",
    sources: [SU30],
    maxSpeedKmh: s(2120, SU30, "at altitude"),
    cruiseSpeedKmh: s(900, SU30, "not given on the page", true),
    combatRadiusKm: s(1300, SU30, "less than half of the 3,000 km range, with weapons", true),
    airRefuel: true,
  },
  {
    id: "y-8", kind: "aircraft", name: "Y-8", origin: "CHN", role: "transport", carrier: false, signature: "large",
    summary: "Chinese cargo plane with four propellers, built after the Soviet An-12. Venezuela bought eight.",
    sources: [Y8],
    maxSpeedKmh: s(660, Y8),
    cruiseSpeedKmh: s(550, Y8),
    combatRadiusKm: s(1600, Y8, "the 5,615 km range is without cargo; much less with a full load", true),
    airRefuel: false,
    payloadKg: s(20000, Y8),
  },

  // ---------------------------------------------------------------- missiles
  {
    id: "kh-31a", kind: "missile", name: "Kh-31A", origin: "RUS", threat: "cruise", launch: "air", target: "ship",
    summary: "Russian missile against ships, faster than sound and low over the waves. Fighters fire it.",
    sources: [KH31],
    weightKg: s(610, KH31),
    rangeKm: s(70, KH31),
    speedKmh: sr(2160, 2520, KH31),
    warheadKg: s(94, KH31),
    guidance: "Inertial with radar seeker",
    jammable: true, manoeuvring: false,
  },
  {
    id: "kh-29t", kind: "missile", name: "Kh-29T", origin: "RUS", threat: "cruise", launch: "air", target: "land",
    summary: "Heavy Russian missile that sees its target with a television camera. The aircraft must come close.",
    sources: [KH29],
    weightKg: s(685, KH29),
    rangeKm: sr(12, 30, KH29, "12 km for the first version, 30 km for the Kh-29TE"),
    speedKmh: s(1500, KH29, "up to 2,200 km/h after launch", true),
    warheadKg: s(320, KH29),
    cepM: s(6, KH29, "not published for sure", true),
    guidance: "Television camera",
    jammable: false, manoeuvring: false,
  },
  {
    id: "p-15m", kind: "missile", name: "P-15M Termit (Styx)", origin: "RUS", threat: "cruise", launch: "ground", target: "ship",
    summary: "Large Soviet missile against ships from the 1970s. Slow and easy to see on radar, but its warhead is half a ton. Cuba fires it from trucks and ships, and has made its own launcher, the Bandera.",
    sources: [P15, W("4K51_Rubezh")],
    rangeKm: s(80, P15),
    speedKmh: s(1100, P15, "Mach 0.9 to 0.95"),
    warheadKg: sr(454, 513, P15),
    guidance: "Autopilot with radar or heat seeker",
    jammable: true, manoeuvring: false,
    ownLauncher: true,
  },

  // ---------------------------------------------------------------- air defence
  {
    id: "s-75", kind: "air-defence", name: "S-75 Dvina (SA-2)", origin: "RUS", layer: "medium", platform: "ground",
    summary: "The missile that shot down a U-2 over Cuba in 1962. Large and old: it engages one target at a time, and jamming works well against it.",
    sources: [S75],
    envelopes: [
      { threat: "aircraft", rangeKm: s(45, S75), pk: s(0.35, S75, PK, true) },
      { threat: "cruise", rangeKm: s(20, S75, LOW, true), pk: s(0.1, S75, PK, true) },
      { threat: "drone", rangeKm: s(30, S75, LOW, true), pk: s(0.25, S75, PK, true) },
    ],
    maxAltitudeKm: sr(20, 25, S75),
    radarRangeKm: s(120, S75, "the fire control radar; the P-12 search radar sees out to 275 km", true),
    launchersPerBattery: s(6, S75),
    interceptorsPerLauncher: s(1, S75),
    reloadMin: s(20, S75, "one spare missile waits beside each launcher", true),
    targetsAtOnce: s(1, S75, "one target, with up to three missiles"),
  },
  {
    id: "s-125", kind: "air-defence", name: "S-125 Pechora (SA-3)", origin: "RUS", layer: "short", platform: "ground",
    summary: "Soviet system against aircraft that fly low. Cuba has put its launchers on old tanks so that they can move. One shot down an F-117 over Serbia in 1999.",
    sources: [S125],
    envelopes: [
      { threat: "aircraft", rangeKm: sr(15, 25, S125, "15 km for the first missile, 25 km and more for the 5V27"), pk: s(0.45, S125, PK, true) },
      { threat: "cruise", rangeKm: s(12, S125, LOW, true), pk: s(0.25, S125, PK, true) },
      { threat: "drone", rangeKm: s(15, S125, LOW, true), pk: s(0.4, S125, PK, true) },
    ],
    maxAltitudeKm: sr(14, 18, S125),
    radarRangeKm: sr(40, 80, S125, "Low Blow fire control radar"),
    launchersPerBattery: s(4, S125),
    interceptorsPerLauncher: sr(2, 4, S125),
    reloadMin: s(20, S125, "not published", true),
    targetsAtOnce: s(1, S125),
  },
  {
    id: "pechora-2m", kind: "air-defence", name: "Pechora-2M / 2BM", origin: "RUS", layer: "short", platform: "ground",
    summary: "The old S-125 made modern: on trucks, with digital electronics and a camera that works without radar. Venezuela has the Russian version, Cuba the one from Belarus.",
    sources: [S125],
    envelopes: [
      { threat: "aircraft", rangeKm: sr(25, 35, S125), pk: s(0.6, S125, `${PK}. The maker claims 0.72 to 0.99`, true) },
      { threat: "cruise", rangeKm: s(18, S125, LOW, true), pk: s(0.45, S125, PK, true) },
      { threat: "drone", rangeKm: s(20, S125, LOW, true), pk: s(0.55, S125, PK, true) },
    ],
    maxAltitudeKm: s(20, S125, "14 to 18 km for the older missiles", true),
    radarRangeKm: s(80, S125),
    launchersPerBattery: s(4, S125, "how many launchers work with one radar differs", true),
    interceptorsPerLauncher: s(2, S125),
    reloadMin: s(15, S125, "not published", true),
    targetsAtOnce: s(2, S125, "one or two, by version", true),
  },
  {
    id: "kub", kind: "air-defence", name: "2K12 Kub (SA-6)", origin: "RUS", layer: "short", platform: "ground",
    summary: "Soviet system on tracks that drives with the army. Four launchers share one radar, so the battery is blind when that is gone.",
    sources: [KUB],
    envelopes: [
      { threat: "aircraft", rangeKm: s(24, KUB), pk: s(0.5, KUB, `${PK}. Its designers planned 0.7`, true) },
      { threat: "cruise", rangeKm: s(15, KUB, LOW, true), pk: s(0.3, KUB, PK, true) },
      { threat: "drone", rangeKm: s(15, KUB, LOW, true), pk: s(0.4, KUB, PK, true) },
    ],
    maxAltitudeKm: s(14, KUB),
    radarRangeKm: s(75, KUB),
    launchersPerBattery: s(4, KUB),
    interceptorsPerLauncher: s(3, KUB),
    reloadMin: s(15, KUB, "about 10 minutes for one launcher", true),
    targetsAtOnce: s(1, KUB),
  },
  {
    id: "s-300vm", kind: "air-defence", name: "S-300VM (Antey-2500)", origin: "RUS", layer: "upper", platform: "ground",
    summary: "Long-range Russian system on tracks, made to stop ballistic missiles as well as aircraft. Venezuela has the only ones in Latin America.",
    sources: [S300V],
    envelopes: [
      { threat: "aircraft", rangeKm: sr(200, 250, S300V), pk: s(0.65, S300V, PK, true) },
      { threat: "cruise", rangeKm: s(80, S300V, "low flyers are seen late, behind the horizon", true), pk: s(0.5, S300V, PK, true) },
      { threat: "drone", rangeKm: s(80, S300V, "like cruise missiles", true), pk: s(0.5, S300V, PK, true) },
      { threat: "ballistic", rangeKm: s(40, S300V, undefined, true), pk: s(0.45, S300V, PK, true) },
    ],
    maxAltitudeKm: s(30, S300V),
    radarRangeKm: s(250, S300V, "search radar", true),
    launchersPerBattery: s(6, S300V, "launchers with four smaller or two larger missiles", true),
    interceptorsPerLauncher: sr(2, 4, S300V),
    reloadMin: s(60, S300V, "not published", true),
    targetsAtOnce: s(6, S300V, "up to 24 for a whole battalion", true),
  },

  // ---------------------------------------------------------------- ships
  {
    id: "rio-damuji", kind: "ship", name: "Río Damují class", origin: "CUB", role: "frigate",
    summary: "Two old Spanish fishing ships that Cuba made into warships, with Styx missiles behind the bridge. Its largest ships, and slow.",
    sources: [DAMUJI],
    maxSpeedKn: s(15, DAMUJI), missileCells: s(2, DAMUJI, "two launchers with one Styx missile each"),
    airDefence: [],
    antiShip: { weapon: "p-15m", perShip: s(2, DAMUJI) },
  },
  {
    id: "osa-ii", kind: "ship", name: "Osa II missile boat", origin: "RUS", role: "corvette",
    summary: "Small, fast Soviet boat with four Styx missiles. India attacked Karachi with boats of this class in 1971.",
    sources: [OSA],
    maxSpeedKn: s(42, OSA), missileCells: s(4, OSA, "four Styx missiles"),
    airDefence: [],
    antiShip: { weapon: "p-15m", perShip: s(4, OSA) },
  },
  {
    id: "guaiqueri", kind: "ship", name: "Guaiquerí-class patrol ship", origin: "ESP", role: "corvette",
    summary: "Modern patrol ship built in Spain. Since 2023 Venezuela has fitted some with Iranian missiles against ships.",
    sources: [GUAIQUERI],
    maxSpeedKn: s(24, GUAIQUERI), missileCells: s(8, GUAIQUERI, "two launchers with four missiles each on two of the three ships"),
    airDefence: [],
    antiShip: { weapon: "noor", perShip: s(4, GUAIQUERI, "Game estimate: half of the eight missiles in one attack. They are CM-90 or C-802 missiles, the family of Iran's Noor", true) },
  },
  {
    id: "lewis-puller", kind: "ship", name: "Lewis B. Puller-class base ship (ESB)", origin: "USA", role: "amphibious",
    summary: "A tanker design made into a floating base for helicopters, boats and special forces. Large and slow, with only machine guns of its own.",
    sources: [ESB],
    maxSpeedKn: s(15, ESB), missileCells: s(0, ESB, "none"),
    airDefence: [],
    helicopters: {
      name: "MH-60S Seahawk", count: s(2, ESB, "Game estimate: the deck has room for four large helicopters and a hangar for more", true), missiles: s(4, W("Sikorsky_SH-60_Seahawk"), "Game estimate: as on the Navy's other ships", true),
      weapon: "Hellfire", reachKm: s(150, W("Sikorsky_SH-60_Seahawk"), "Game estimate: as on the Navy's other ships", true), source: ESB,
    },
  },
];
