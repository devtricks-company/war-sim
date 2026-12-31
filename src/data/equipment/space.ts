import { n, r } from "../sourced";
import type { Equipment } from "./schema";
import { W } from "./sources";

/** The satellites added with ISR (Jay asked, 25 Dec 2026) and the pages read for them. */
const ISR_READ = "2026-12-25";
const TOPAZ = W("Future_Imagery_Architecture");
const TEE = "https://www.irishtimes.com/world/middle-east/2026/04/15/iran-used-chinese-spy-satellite-to-target-us-bases/";
const SBIRS_AF = "https://www.airandspaceforces.com/weapons/sbirs/";

/** Reconnaissance satellites, missile-warning satellites and big radars. Read 16 Dec 2026. Revisit times are game estimates. */
export const SPACE: Equipment[] = [
  {
    id: "kh-11", kind: "satellite", name: "KH-11 KENNEN", origin: "USA", sensor: "optical",
    summary: "US photo reconnaissance satellites, sharp enough to see objects of a few centimetres. Blind under cloud and at night.",
    sources: [W("KH-11_KENNEN")],
    resolutionM: r(0.06, 0.15, W("KH-11_KENNEN"), { estimate: true, note: "6 cm is the theoretical limit; real detail is worse" }),
    revisitH: n(6, W("KH-11_KENNEN"), { estimate: true, note: "two orbit planes, morning and afternoon passes" }),
    blockedByCloud: true,
  },
  {
    id: "topaz", kind: "satellite", name: "Topaz radar satellite", origin: "USA", sensor: "radar",
    summary: "US radar reconnaissance satellites. They take pictures with radar: through cloud and at night.",
    sources: [TOPAZ],
    resolutionM: n(1, TOPAZ, { estimate: true, date: ISR_READ, note: "not published; the same as the game's other radar satellites" }),
    revisitH: n(6, TOPAZ, { estimate: true, date: ISR_READ, note: "game estimate for five satellites; not published" }),
    blockedByCloud: false,
  },
  {
    id: "sbirs", kind: "warning-satellite", name: "SBIRS missile-warning satellites", origin: "USA",
    summary: "US infrared satellites that watch the whole region all the time. They see the heat of every ballistic missile launch and tell roughly where it came from. They take no photos.",
    sources: [SBIRS_AF, "https://missilethreat.csis.org/defsys/sbirs/"],
    launchFixKm: n(5, SBIRS_AF, { estimate: true, date: ISR_READ, note: "game estimate: how closely they place a launch is not published" }),
    note: "They warned US and Israeli forces of the Iranian strikes of April and October 2024.",
  },
  {
    id: "ofek-optical", kind: "satellite", name: "Ofek (optical)", origin: "ISR", sensor: "optical",
    summary: "Israeli photo reconnaissance satellites, with several daylight passes over the region each day.",
    sources: [W("Ofek")],
    resolutionM: n(0.5, W("Ofek"), { estimate: true, note: "80 cm reported for Ofek-5; newer satellites are sharper" }),
    revisitH: n(4, W("Ofek"), { note: "a half-dozen or so daylight passes per day" }),
    blockedByCloud: true,
  },
  {
    id: "ofek-radar", kind: "satellite", name: "Ofek (radar)", origin: "ISR", sensor: "radar",
    summary: "Israeli radar satellites that see through cloud and at night.",
    sources: [W("Ofek")],
    resolutionM: n(1, W("Ofek"), { estimate: true, note: "not published" }),
    revisitH: n(8, W("Ofek"), { estimate: true }),
    blockedByCloud: false,
  },
  {
    id: "noor-3", kind: "satellite", name: "Noor-2 / Noor-3", origin: "IRN", sensor: "optical",
    summary: "Iran's military satellites. Coarse pictures that show bases and big ships, not single aircraft.",
    sources: [W("Noor_(satellite)")],
    resolutionM: r(5, 15, W("Noor_(satellite)"), { note: "Noor-3 about 5 m, Noor-2 12-15 m" }),
    revisitH: n(12, W("Noor_(satellite)"), { estimate: true }),
    blockedByCloud: true,
  },
  {
    id: "tee-01b", kind: "satellite", name: "TEE-01B", origin: "CHN", sensor: "optical",
    summary: "Chinese-built photo satellite that Iran's Revolutionary Guards bought in orbit in late 2024. Sharp enough to see single aircraft.",
    sources: [TEE],
    resolutionM: n(0.5, TEE, { date: ISR_READ, note: "about half a metre; Noor-3 sees about 5 m" }),
    revisitH: n(24, TEE, { estimate: true, date: ISR_READ, note: "it photographed Prince Sultan Air Base on 13, 14 and 15 March 2026: about once a day" }),
    blockedByCloud: true,
  },
  {
    id: "tpy-2", kind: "radar", name: "AN/TPY-2", origin: "USA", role: "early-warning",
    summary: "US missile-tracking radar. One stands in Israel's Negev and others serve THAAD batteries in the Persian Gulf.",
    sources: [W("AN/TPY-2_transportable_radar")],
    rangeKm: r(870, 3000, W("AN/TPY-2_transportable_radar"), { estimate: true, note: "terminal mode about 870-1,000 km, forward mode farther; classified" }),
  },
  {
    id: "green-pine", kind: "radar", name: "Green Pine / Super Green Pine", origin: "ISR", role: "early-warning",
    summary: "Israel's long-range missile warning radar, part of the Arrow system.",
    sources: [W("Arrow_2")],
    rangeKm: r(500, 900, W("Arrow_2"), { note: "Green Pine about 500 km, Super Green Pine 800-900 km" }),
  },
];
