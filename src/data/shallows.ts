import { n, type Sourced } from "./sourced";
import { W } from "./equipment/sources";

/**
 * Shallow seas (step 14). Under water, sound travels far in deep, quiet water. In a shallow sea it is
 * thrown back and forth between the surface and the bottom, and busy shipping adds noise, so sonar hears
 * much less far. That is why small submarines hide in such places. What the game does with it is in
 * src/sim/undersea.ts. The boxes are drawn roughly around each sea. Read 26 Dec 2026.
 */
export interface Shallow {
  name: string;
  /** South, north, west and east edge, degrees. */
  box: readonly [s: number, n: number, w: number, e: number];
  /** Average depth, metres. */
  depthM: Sourced;
}
const D = "2026-12-26";
const depth = (value: number, page: string, note?: string): Sourced => n(value, W(page), { date: D, ...(note ? { note } : {}) });

export const SHALLOWS: readonly Shallow[] = [
  { name: "the Persian Gulf", box: [23.8, 30.5, 47.8, 56.0], depthM: depth(50, "Persian_Gulf", "average; 90 m at most") },
  { name: "the Strait of Hormuz", box: [25.6, 27.3, 56.0, 57.2], depthM: depth(50, "Persian_Gulf", "the narrow end of the Persian Gulf") },
  { name: "the Baltic Sea", box: [53.5, 66.0, 9.4, 30.5], depthM: depth(55, "Baltic_Sea", "average") },
  { name: "the Taiwan Strait", box: [22.8, 25.9, 116.8, 120.9], depthM: depth(60, "Taiwan_Strait", "average; less than 150 m everywhere") },
  { name: "the East China Sea near China", box: [25.9, 33.0, 119.0, 125.0], depthM: n(100, W("East_China_Sea"), { date: D, estimate: true, note: "three quarters of this sea is less than 200 m deep; the deep trough is near Okinawa" }) },
  { name: "the Yellow Sea", box: [33.0, 41.0, 117.0, 126.6], depthM: depth(44, "Yellow_Sea", "average") },
];

/** The shallow sea a point is in, if any. */
export function shallowAt(lat: number, lon: number): Shallow | undefined {
  return SHALLOWS.find(({ box: [s, no, w, e] }) => lat >= s && lat < no && lon >= w && lon < e);
}
