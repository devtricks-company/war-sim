import { describe, expect, it } from "vitest";
import { PlatformSchema } from "../src/data";
import { clampLat, normalizeLon } from "../src/shared";
import { createWorld, ENGINE_VERSION } from "../src/sim";

describe("sim", () => {
  it("creates an empty world that records the engine version and seed", () => {
    expect(createWorld(42)).toEqual({ engineVersion: ENGINE_VERSION, timeS: 0, seed: 42 });
  });
  it("rejects seeds that are not 32-bit unsigned integers", () => {
    expect(() => createWorld(-1)).toThrow(RangeError);
    expect(() => createWorld(1.5)).toThrow(RangeError);
    expect(() => createWorld(2 ** 32)).toThrow(RangeError);
  });
});

describe("shared geo", () => {
  it.each([
    [0, 0], [180, 180], [-180, -180], [190, -170], [-190, 170], [540, 180], [360, 0], [-725, -5],
  ])("normalizeLon(%d) = %d", (input, expected) => {
    expect(normalizeLon(input)).toBeCloseTo(expected, 9);
  });
  it("clamps latitude", () => {
    expect(clampLat(95)).toBe(90);
    expect(clampLat(-91)).toBe(-90);
    expect(clampLat(12.5)).toBe(12.5);
  });
});

describe("equipment data", () => {
  it("accepts a valid platform file", () => {
    const ok = PlatformSchema.safeParse({ id: "frigate-a", name: "Frigate A", domain: "surface", maxSpeedKn: 29 });
    expect(ok.success).toBe(true);
  });
  it("rejects a platform with a bad id and a negative speed", () => {
    const bad = PlatformSchema.safeParse({ id: "Frigate A", name: "x", domain: "surface", maxSpeedKn: -1 });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues).toHaveLength(2);
  });
});
