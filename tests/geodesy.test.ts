import { describe, expect, it } from "vitest";
import { direct, inverse, rangeRing } from "../src/shared";

const dms = (d: number, m: number, s: number) => Math.sign(d) * (Math.abs(d) + m / 60 + s / 3600);

describe("WGS84 distances (Vincenty)", () => {
  // Vincenty's own published test line: Flinders Peak to Buninyong, Australia.
  const flinders = { lat: dms(-37, 57, 3.7203), lon: dms(144, 25, 29.5244) };
  const buninyong = { lat: dms(-37, 39, 10.1561), lon: dms(143, 55, 35.3839) };

  it("matches the published Flinders Peak to Buninyong distance to the millimetre", () => {
    const r = inverse(flinders, buninyong);
    expect(r.distanceM).toBeCloseTo(54972.271, 3);
    expect(r.initialBearingDeg).toBeCloseTo(dms(306, 52, 5.37), 4);
    // Published as the reverse azimuth 127°10'25.07"; our final bearing points onward, so +180°.
    expect(r.finalBearingDeg).toBeCloseTo(dms(127, 10, 25.07) + 180, 4);
  });

  it("direct is the reverse of inverse", () => {
    const r = inverse(flinders, buninyong);
    const p = direct(flinders, r.initialBearingDeg, r.distanceM);
    expect(p.lat).toBeCloseTo(buninyong.lat, 9);
    expect(p.lon).toBeCloseTo(buninyong.lon, 9);
  });

  it("one degree of longitude on the equator is 111.319 km on WGS84", () => {
    expect(inverse({ lat: 0, lon: 0 }, { lat: 0, lon: 1 }).distanceM).toBeCloseTo(111_319.49, 1);
  });

  it("returns zero for the same point and handles nearly opposite points", () => {
    expect(inverse({ lat: 25, lon: 55 }, { lat: 25, lon: 55 }).distanceM).toBe(0);
    const far = inverse({ lat: 0, lon: 0 }, { lat: 0.5, lon: 179.7 });
    expect(far.distanceM).toBeGreaterThan(19_900_000);
    expect(far.distanceM).toBeLessThan(20_040_000);
  });

  it("every point of a range ring is at the ring's radius", () => {
    const center = { lat: 24.248, lon: 54.547 };
    for (const p of rangeRing(center, 1_000_000, 36)) {
      expect(inverse(center, p).distanceM).toBeCloseTo(1_000_000, 2);
    }
  });
});
