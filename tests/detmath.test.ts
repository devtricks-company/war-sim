import { describe, expect, it } from "vitest";
import { dasin, datan, datan2, dcos, distanceM, dsin } from "../src/sim/detmath";
import { inverse } from "../src/shared";

describe("deterministic maths", () => {
  it("matches Math within 1e-14", () => {
    for (let x = -20; x <= 20; x += 0.0137) {
      expect(Math.abs(dsin(x) - Math.sin(x))).toBeLessThan(1e-14);
      expect(Math.abs(dcos(x) - Math.cos(x))).toBeLessThan(1e-14);
      expect(Math.abs(datan(x) - Math.atan(x))).toBeLessThan(1e-14);
      expect(Math.abs(datan2(x, 1.3 - x) - Math.atan2(x, 1.3 - x))).toBeLessThan(1e-14);
    }
    for (let x = -1; x <= 1; x += 0.001) expect(Math.abs(dasin(x) - Math.asin(x))).toBeLessThan(1e-12);
  });
  it("measures distances within 0.5% of the WGS84 ellipsoid", () => {
    const tehran = { lat: 35.69, lon: 51.31 }, telAviv = { lat: 32.08, lon: 34.78 }, doha = { lat: 25.29, lon: 51.53 };
    for (const [a, b] of [[tehran, telAviv], [tehran, doha], [doha, telAviv]] as const) {
      const exact = inverse(a, b).distanceM;
      expect(Math.abs(distanceM(a, b) - exact) / exact).toBeLessThan(0.005);
    }
  });
});

import { intermediate } from "../src/sim/detmath";
describe("great-circle interpolation", () => {
  it("starts at a, ends at b, and the middle is half way", () => {
    const a = { lat: 32.62, lon: 51.7 }, b = { lat: 31.21, lon: 35.01 };
    const s = intermediate(a, b, 0), e = intermediate(a, b, 1), m = intermediate(a, b, 0.5);
    expect(s.lat).toBeCloseTo(a.lat, 9); expect(e.lon).toBeCloseTo(b.lon, 9);
    expect(Math.abs(distanceM(a, m) - distanceM(m, b))).toBeLessThan(1);
  });
});
