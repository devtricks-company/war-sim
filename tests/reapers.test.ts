import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, REGIONS, WORLD, sideOf, type CheckedForces } from "../src/data";
import { applyOrder, createGame, type SideOf } from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const usa = (forces: readonly CheckedForces[]) => forces.find((f) => f.id === "USA");
const added = ["mq9-salti", "mq9-dhafra", "mq9-creech", "mq9-holloman", "mq9-cannon"];
const reapers = (f: CheckedForces) => f.units.filter((u) => u.equipment === "mq-9a");
const count = (f: CheckedForces) => reapers(f).reduce((n, u) => n + Math.round(u.count.value), 0);

describe("the 120 MQ-9 Reapers added to the US", () => {
  it("are 120 more, 135 in all in the Persian Gulf war: the size of the Air Force's fleet in May 2026", () => {
    const f = usa(FORCES)!;
    expect(reapers(f).filter((u) => added.includes(u.id)).reduce((n, u) => n + u.count.value, 0)).toBe(120);
    expect(count(f)).toBe(135);
    for (const u of reapers(f).filter((x) => added.includes(x.id))) expect(u.count.estimate, u.id).toBe(true);
  });

  it("are all there in free play, and the 80 at home can come to every war the US is in", () => {
    expect(added.every((id) => usa(WORLD.forces)!.units.some((u) => u.id === id))).toBe(true);
    for (const r of REGIONS) {
      const f = usa(r.forces);
      if (f) expect(["creech", "holloman", "cannon"].every((b) => reapers(f).some((u) => u.base === b)), r.id).toBe(true);
    }
  });

  it("fly from home to a base near the war in about two days", () => {
    const r = applyOrder(createGame(1, FORCES), { t: 0, kind: "move", unit: "USA:mq9-creech", base: "USA:al-udeid", count: 5 }, sides);
    if (!r.ok) throw new Error(r.reason);
    const group = Object.values(r.value.deployment.units).find((u) => u.id.startsWith("USA:mq9-creech.d"))!;
    expect(group.count).toBe(5);
    expect(group.move!.arriveS / 3600).toBeGreaterThan(36);
    expect(group.move!.arriveS / 3600).toBeLessThan(48);
  });
});
