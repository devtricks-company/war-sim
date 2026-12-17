/**
 * Deterministic maths for the engine (CLAUDE.md rule 3). Math.sin, Math.cos and friends may give
 * slightly different results in different browsers, so the engine uses these instead. They use
 * only +, -, *, / and Math.sqrt, which IEEE 754 makes the same everywhere.
 */
const PI = 3.141592653589793;
const TWO_PI = 6.283185307179586;
const HALF_PI = 1.5707963267948966;
const QUARTER_PI = 0.7853981633974483;

/** sin on [-pi/4, pi/4] by its Taylor series (error below 1e-16). */
function sinCore(x: number): number {
  const x2 = x * x;
  let term = x, sum = x;
  for (let n = 1; n <= 9; n++) {
    term *= -x2 / ((2 * n) * (2 * n + 1));
    sum += term;
  }
  return sum;
}
function cosCore(x: number): number {
  const x2 = x * x;
  let term = 1, sum = 1;
  for (let n = 1; n <= 9; n++) {
    term *= -x2 / ((2 * n - 1) * (2 * n));
    sum += term;
  }
  return sum;
}

export function dsin(x: number): number {
  const r = x - Math.round(x / TWO_PI) * TWO_PI; // [-pi, pi]
  const q = Math.round(r / HALF_PI); // -2..2
  const y = r - q * HALF_PI; // [-pi/4, pi/4]
  switch (((q % 4) + 4) % 4) {
    case 0: return sinCore(y);
    case 1: return cosCore(y);
    case 2: return -sinCore(y);
    default: return -cosCore(y);
  }
}

export function dcos(x: number): number {
  return dsin(x + HALF_PI);
}

/** atan for |x| <= tan(pi/8), by its Taylor series. */
function atanCore(x: number): number {
  const x2 = x * x;
  let term = x, sum = x;
  for (let n = 1; n <= 30; n++) {
    term *= -x2;
    sum += term / (2 * n + 1);
  }
  return sum;
}

export function datan(x: number): number {
  if (x !== x) return NaN;
  if (x < 0) return -datan(-x);
  if (x > 1) return HALF_PI - datan(1 / x);
  // Halve the angle once: atan(x) = 2 atan(x / (1 + sqrt(1 + x^2))), so |x| <= tan(pi/8).
  const h = x / (1 + Math.sqrt(1 + x * x));
  return 2 * atanCore(h);
}

export function datan2(y: number, x: number): number {
  if (x > 0) return datan(y / x);
  if (x < 0) return y >= 0 ? datan(y / x) + PI : datan(y / x) - PI;
  if (y > 0) return HALF_PI;
  if (y < 0) return -HALF_PI;
  return 0;
}

export function dasin(x: number): number {
  return datan2(x, Math.sqrt(Math.max(0, 1 - x * x)));
}

export const DEG = PI / 180;
export { PI, QUARTER_PI };

/** Mean Earth radius, metres. Same as src/shared/geo.ts. */
const R = 6_371_008.8;

/** Great-circle distance on a sphere, metres (haversine). Close enough for travel times. */
export function distanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = (b.lat - a.lat) * DEG, dLon = (b.lon - a.lon) * DEG;
  const s1 = dsin(dLat / 2), s2 = dsin(dLon / 2);
  const h = s1 * s1 + dcos(a.lat * DEG) * dcos(b.lat * DEG) * s2 * s2;
  return 2 * R * dasin(Math.min(1, Math.sqrt(h)));
}

/** The point a share `f` of the way from a to b along the great circle (deterministic). */
export function intermediate(a: { lat: number; lon: number }, b: { lat: number; lon: number }, f: number): { lat: number; lon: number } {
  const p1 = a.lat * DEG, l1 = a.lon * DEG, p2 = b.lat * DEG, l2 = b.lon * DEG;
  const d = distanceM(a, b) / R;
  if (d < 1e-12) return { lat: a.lat, lon: a.lon };
  const sd = dsin(d);
  const A = dsin((1 - f) * d) / sd, B = dsin(f * d) / sd;
  const cp1 = dcos(p1), cp2 = dcos(p2);
  const x = A * cp1 * dcos(l1) + B * cp2 * dcos(l2);
  const y = A * cp1 * dsin(l1) + B * cp2 * dsin(l2);
  const z = A * dsin(p1) + B * dsin(p2);
  return { lat: datan2(z, Math.sqrt(x * x + y * y)) / DEG, lon: datan2(y, x) / DEG };
}
