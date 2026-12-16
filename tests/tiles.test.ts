import { describe, expect, it } from "vitest";
import { latToY, lonToX, xToLon, yToLat } from "../src/shared";

describe("web map tiles", () => {
  it("finds the published OpenStreetMap tile for a known place", () => {
    // Zoom 14 tile holding central Abu Dhabi (checked against the OpenStreetMap tile scheme).
    expect(Math.floor(lonToX(54.37, 14))).toBe(10666);
    expect(Math.floor(latToY(24.47, 14))).toBe(7042);
  });

  it("converts tile coordinates back to the same longitude and latitude", () => {
    for (const [lat, lon] of [[25.29, 51.53], [35.7, 51.4], [-33.9, 151.2], [0, 0]] as const) {
      expect(yToLat(latToY(lat, 12), 12)).toBeCloseTo(lat, 9);
      expect(xToLon(lonToX(lon, 12), 12)).toBeCloseTo(lon, 9);
    }
  });

  it("tile 0/0/0 covers the whole Mercator world", () => {
    expect(xToLon(0, 0)).toBe(-180);
    expect(xToLon(1, 0)).toBe(180);
    expect(yToLat(0, 0)).toBeCloseTo(85.0511, 4);
  });
});
