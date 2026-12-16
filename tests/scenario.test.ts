import { describe, expect, it } from "vitest";
import { assign, EMPTY_SETUP, GULF_EXAMPLE, isControlled, sideOf, toggleControl, WarSetupSchema } from "../src/data";

describe("coalition setup", () => {
  it("the example war is a valid setup with 9 against 4 countries", () => {
    expect(WarSetupSchema.safeParse(GULF_EXAMPLE).success).toBe(true);
    expect(GULF_EXAMPLE.A.countries).toHaveLength(9);
    expect(GULF_EXAMPLE.B.countries).toHaveLength(4);
  });

  it("moving a country to the other side removes it from the first", () => {
    const s = assign(GULF_EXAMPLE, "368", "A"); // Iraq
    expect(sideOf(s, "368")).toBe("A");
    expect(s.B.countries).not.toContain("368");
    expect(WarSetupSchema.safeParse(s).success).toBe(true);
  });

  it("making a country neutral removes it from both sides", () => {
    expect(sideOf(assign(GULF_EXAMPLE, "634", "neutral"), "634")).toBeUndefined();
  });

  it("rejects a setup with a country on both sides", () => {
    const bad = { ...EMPTY_SETUP, A: { name: "A", countries: ["1"] }, B: { name: "B", countries: ["1"] } };
    expect(WarSetupSchema.safeParse(bad).success).toBe(false);
  });

  it("control: one side, both sides, or single countries", () => {
    expect(isControlled(GULF_EXAMPLE, "840")).toBe(true);
    expect(isControlled(GULF_EXAMPLE, "364")).toBe(false);
    expect(isControlled(GULF_EXAMPLE, "356")).toBe(false); // India: neutral
    const both = { ...GULF_EXAMPLE, control: { mode: "both" as const } };
    expect(isControlled(both, "364")).toBe(true);

    const s = toggleControl(GULF_EXAMPLE, "364"); // also take Iran
    expect(isControlled(s, "364")).toBe(true);
    expect(isControlled(s, "840")).toBe(true);
    const t = toggleControl(s, "840"); // hand the US to the computer
    expect(isControlled(t, "840")).toBe(false);
    expect(isControlled(t, "784")).toBe(true);
  });
});
