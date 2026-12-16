/** Geography shared by the simulation and the renderer. No browser or three.js code here. */

/** Mean Earth radius in metres (IUGG). */
export const EARTH_RADIUS_M = 6_371_008.8;

export interface LatLon {
  /** Degrees, -90 (south) to 90 (north). */
  readonly lat: number;
  /** Degrees, -180 (west) to 180 (east). */
  readonly lon: number;
}

/** Wraps any longitude into the range -180 to 180. */
export function normalizeLon(lon: number): number {
  const wrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 && lon > 0 ? 180 : wrapped;
}

/** Clamps a latitude into the range -90 to 90. */
export function clampLat(lat: number): number {
  return Math.max(-90, Math.min(90, lat));
}
