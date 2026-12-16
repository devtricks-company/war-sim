/**
 * Accurate distances and bearings on the real Earth (WGS84 ellipsoid), using Vincenty's formulae.
 * Accurate to well under a metre, which is what "measured distances match real ones" needs.
 *
 * Display and planning use. Step 5 adds deterministic versions for anything that decides results.
 */
import type { LatLon } from "./geo";
import { normalizeLon } from "./geo";

const A = 6_378_137; // WGS84 semi-major axis, metres
const F = 1 / 298.257223563; // WGS84 flattening
const B = A * (1 - F);
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export interface InverseResult {
  /** Distance along the surface in metres. */
  readonly distanceM: number;
  /** Bearing at the start, degrees clockwise from true north, 0 to 360. */
  readonly initialBearingDeg: number;
  /** Bearing on arrival, degrees, 0 to 360. */
  readonly finalBearingDeg: number;
}

/** Distance and bearings between two points. Falls back to a great circle for nearly antipodal points. */
export function inverse(p1: LatLon, p2: LatLon): InverseResult {
  const L = (p2.lon - p1.lon) * D2R;
  const U1 = Math.atan((1 - F) * Math.tan(p1.lat * D2R));
  const U2 = Math.atan((1 - F) * Math.tan(p2.lat * D2R));
  const sinU1 = Math.sin(U1), cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2), cosU2 = Math.cos(U2);

  let lambda = L;
  let sinSigma = 0, cosSigma = 0, sigma = 0, cosSqAlpha = 0, cos2SigmaM = 0;
  let sinLambda = 0, cosLambda = 0;
  let converged = false;

  for (let i = 0; i < 200; i++) {
    sinLambda = Math.sin(lambda);
    cosLambda = Math.cos(lambda);
    const t1 = cosU2 * sinLambda;
    const t2 = cosU1 * sinU2 - sinU1 * cosU2 * cosLambda;
    sinSigma = Math.sqrt(t1 * t1 + t2 * t2);
    if (sinSigma === 0) return { distanceM: 0, initialBearingDeg: 0, finalBearingDeg: 0 };
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
    cosSqAlpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cosSqAlpha !== 0 ? cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha : 0;
    const C = (F / 16) * cosSqAlpha * (4 + F * (4 - 3 * cosSqAlpha));
    const prev = lambda;
    lambda = L + (1 - C) * F * sinAlpha *
      (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
    if (Math.abs(lambda - prev) < 1e-12) { converged = true; break; }
  }
  if (!converged) return greatCircleInverse(p1, p2);

  const uSq = (cosSqAlpha * (A * A - B * B)) / (B * B);
  const bigA = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const bigB = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  const deltaSigma = bigB * sinSigma * (cos2SigmaM + (bigB / 4) *
    (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) -
      (bigB / 6) * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));

  const a1 = Math.atan2(cosU2 * sinLambda, cosU1 * sinU2 - sinU1 * cosU2 * cosLambda);
  const a2 = Math.atan2(cosU1 * sinLambda, -sinU1 * cosU2 + cosU1 * sinU2 * cosLambda);
  return {
    distanceM: B * bigA * (sigma - deltaSigma),
    initialBearingDeg: wrap360(a1 * R2D),
    finalBearingDeg: wrap360(a2 * R2D),
  };
}

/** The point reached from `start` after `distanceM` metres on `bearingDeg`. */
export function direct(start: LatLon, bearingDeg: number, distanceM: number): LatLon {
  const alpha1 = bearingDeg * D2R;
  const sinAlpha1 = Math.sin(alpha1), cosAlpha1 = Math.cos(alpha1);
  const tanU1 = (1 - F) * Math.tan(start.lat * D2R);
  const cosU1 = 1 / Math.sqrt(1 + tanU1 * tanU1), sinU1 = tanU1 * cosU1;
  const sigma1 = Math.atan2(tanU1, cosAlpha1);
  const sinAlpha = cosU1 * sinAlpha1;
  const cosSqAlpha = 1 - sinAlpha * sinAlpha;
  const uSq = (cosSqAlpha * (A * A - B * B)) / (B * B);
  const bigA = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const bigB = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));

  let sigma = distanceM / (B * bigA);
  let sinSigma = 0, cosSigma = 0, cos2SigmaM = 0;
  for (let i = 0; i < 200; i++) {
    cos2SigmaM = Math.cos(2 * sigma1 + sigma);
    sinSigma = Math.sin(sigma);
    cosSigma = Math.cos(sigma);
    const deltaSigma = bigB * sinSigma * (cos2SigmaM + (bigB / 4) *
      (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) -
        (bigB / 6) * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));
    const prev = sigma;
    sigma = distanceM / (B * bigA) + deltaSigma;
    if (Math.abs(sigma - prev) < 1e-12) break;
  }
  const x = sinU1 * sinSigma - cosU1 * cosSigma * cosAlpha1;
  const lat2 = Math.atan2(sinU1 * cosSigma + cosU1 * sinSigma * cosAlpha1, (1 - F) * Math.sqrt(sinAlpha * sinAlpha + x * x));
  const lambda = Math.atan2(sinSigma * sinAlpha1, cosU1 * cosSigma - sinU1 * sinSigma * cosAlpha1);
  const C = (F / 16) * cosSqAlpha * (4 + F * (4 - 3 * cosSqAlpha));
  const L = lambda - (1 - C) * F * sinAlpha *
    (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
  return { lat: lat2 * R2D, lon: normalizeLon(start.lon + L * R2D) };
}

/** Spherical fallback, used only when Vincenty does not converge (points almost opposite on Earth). */
function greatCircleInverse(p1: LatLon, p2: LatLon): InverseResult {
  const R = 6_371_008.8;
  const f1 = p1.lat * D2R, f2 = p2.lat * D2R, dl = (p2.lon - p1.lon) * D2R;
  const h = Math.sin((f2 - f1) / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
  const d = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  const b1 = Math.atan2(Math.sin(dl) * Math.cos(f2), Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl));
  const b2 = Math.atan2(Math.sin(-dl) * Math.cos(f1), Math.cos(f2) * Math.sin(f1) - Math.sin(f2) * Math.cos(f1) * Math.cos(dl));
  return { distanceM: d, initialBearingDeg: wrap360(b1 * R2D), finalBearingDeg: wrap360(b2 * R2D + 180) };
}

function wrap360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Points of a circle of `radiusM` around `center`, measured on the Earth. First point is repeated at the end. */
export function rangeRing(center: LatLon, radiusM: number, segments = 180): LatLon[] {
  const out: LatLon[] = [];
  for (let i = 0; i <= segments; i++) out.push(direct(center, (360 * i) / segments, radiusM));
  return out;
}

export const METRES_PER_NM = 1852;
