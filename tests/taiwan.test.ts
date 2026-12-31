import { describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID, TAIWAN, sideOf } from "../src/data";
import { step, warStatus, weaponsFor, type Mission, type World } from "../src/sim";
import { startWorld } from "../src/ui/store";

const H = 3600;
const war = TAIWAN.campaigns[0]!;
const sides = (id: string) => sideOf(war.setup, id);
const launched = (w: World, side: "A" | "B"): Mission[] =>
  Object.values(w.missions).filter((m) => m.side === side && m.kind === "missile").sort((a, b) => a.leaveS[0]! - b.leaveS[0]!);

describe("the Taiwan Strait war (step 12)", () => {
  it("starts with China: Taiwan alone does not fire until it is struck", () => {
    expect(launched(step(startWorld(war, ["TWN"]), 24 * H, sides), "A")).toEqual([]);
  });

  it("lets China fire first, and Taiwan answer", () => {
    let w = startWorld(war, ["CHN", "TWN"]);
    for (let h = 0; h < 30 && !launched(w, "A").length; h++) w = step(w, H, sides);
    const first = launched(w, "B")[0], answer = launched(w, "A")[0];
    expect(first).toBeDefined();
    expect(answer).toBeDefined();
    expect(answer!.leaveS[0]!).toBeGreaterThan(first!.arriveS.at(-1)!);
  });

  it("has no weapon in it that only carries a nuclear warhead", () => {
    const ids = TAIWAN.forces.flatMap((f) => [...f.units.map((u) => u.equipment), ...f.stocks.map((s) => s.equipment), ...f.supply.map((s) => s.equipment)]);
    for (const id of ids) expect(EQUIPMENT_BY_ID.get(id)?.name ?? id).not.toMatch(/DF-?(4|5[ABC]?|27|31\w*|41)\b|\bJL-?\d|JL-1|trident|minuteman|B61|W76/i);
  });

  it("fires each Chinese ballistic missile only from its own launchers", () => {
    const w = startWorld(war, []);
    for (const id of ["df-11a", "df-15b", "df-16", "df-17", "df-21d", "df-26", "phl-16"]) {
      const u = Object.values(w.deployment.units).find((x) => x.equipment === id)!;
      expect(u, id).toBeDefined();
      expect(weaponsFor(w, u.id).map((x) => x.id)).toEqual([id]);
    }
  });

  it("counts ports for the coalition's goal, not ships hit at sea", () => {
    const w = startWorld(war, []);
    const china = Object.values(w.deployment.bases).filter((b) => b.country === "CHN" && b.kind === "naval");
    const port = china.find((b) => !b.atSea)!, ship = china.find((b) => b.atSea) ?? { ...port, id: "CHN:test-ship", atSea: true };
    const bases = { ...w.deployment.bases, [ship.id]: ship };
    const goal = (damage: Record<string, number>) => warStatus({ ...w, deployment: { ...w.deployment, bases }, damage }, war, sides, 0).goals.find((g) => g.kind === "bases")!.now;
    expect(goal({ [ship.id]: 1 })).toBe("0 of 3");
    expect(goal({ [ship.id]: 1, [port.id]: 0.6 })).toBe("1 of 3");
  });
});
