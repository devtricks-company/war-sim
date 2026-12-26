import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, SOUTH_ASIA, sideOf } from "../src/data";
import { step, weaponsForTarget, type Mission, type World } from "../src/sim";
import { startWorld } from "../src/ui/store";

const H = 3600;
const war = SOUTH_ASIA.campaigns[0]!;
const sides = (id: string) => sideOf(war.setup, id);
/** Every weapon fired and every flight with a target to strike, of one side, by start time. */
const attacks = (w: World, side: "A" | "B"): Mission[] =>
  Object.values(w.missions).filter((m) => m.side === side && (m.kind === "missile" || (m.kind === "flight" && m.role === "strike"))).sort((a, b) => a.leaveS[0]! - b.leaveS[0]!);

describe("the India-Pakistan war (step 12)", () => {
  it("leaves Pakistan's missiles and aircraft at home until its side is struck", () => {
    const w = step(startWorld(war, ["PAK"]), 48 * H, sides);
    expect(attacks(w, "B")).toEqual([]);
  });

  it("then answers with drones, missiles and its own air strikes", () => {
    let w = startWorld(war, ["IND", "PAK"]);
    let flew: number | undefined, fired: number | undefined, struck: number | undefined;
    for (let h = 0; h < 30 && (flew === undefined || fired === undefined); h++) {
      w = step(w, H, sides);
      const a = attacks(w, "A").filter((m) => m.kind === "missile").map((m) => m.arriveS[m.arriveS.length - 1]!).filter((t) => t <= w.timeS);
      if (struck === undefined && a.length) struck = Math.min(...a);
      const b = attacks(w, "B");
      flew ??= b.find((m) => m.kind === "flight")?.leaveS[0];
      fired ??= b.find((m) => m.kind === "missile")?.leaveS[0];
    }
    expect(struck).toBeDefined();
    expect(fired).toBeGreaterThan(struck!);
    expect(flew).toBeGreaterThan(struck!);
  });

  it("has no weapon in it that is known to carry a nuclear warhead", () => {
    const ids = SOUTH_ASIA.forces.flatMap((f) => [...f.units.map((u) => u.equipment), ...f.stocks.map((s) => s.equipment), ...f.supply.map((s) => s.equipment)]);
    for (const id of ids) expect(EQUIPMENT_BY_ID.get(id)?.name ?? id).not.toMatch(/agni|prithvi|shaurya|nirbhay|sagarika|shaheen|ghauri|ghaznavi|abdali|nasr|babur-?\s?[123]\b|ra'?ad/i);
  });

  it("lets a Su-30MKI fire the BrahMos from outside air defence, and glide bombs where there is none", () => {
    const w = startWorld(war, []);
    const su = Object.values(w.deployment.units).find((u) => u.equipment === "su-30mki" && weaponsForTarget(w, u, "land", true).some((x) => x.id === "brahmos-a"))!;
    expect(su).toBeDefined();
    expect(weaponsForTarget(w, su, "land", true)[0]!.id).toBe("brahmos-a");
    expect(weaponsForTarget(w, su, "land", false)[0]!.id).toBe("spice-2000");
  });
});
