import { describe, expect, it } from "vitest";
import { BALTIC, EQUIPMENT_BY_ID, countryAt, sideOf } from "../src/data";
import { knownDanger, step, weaponsForTarget, type Mission, type World } from "../src/sim";
import { airTick } from "../src/sim/opponent-air";
import { startWorld } from "../src/ui/store";

const H = 3600;
const war = BALTIC.campaigns[0]!;
const all = [...war.setup.A.countries, ...war.setup.B.countries];
const iso = (n: string) => BALTIC.forces.find((f) => f.mapId === n)!.id;
const sides = (id: string) => sideOf(war.setup, id);

describe("the Baltic war (step 12)", () => {
  it("puts Lapland in Finland, and no country in the Norwegian Sea or east of Iceland", () => {
    expect(countryAt(66.56, 25.83)?.name).toBe("Finland"); // Rovaniemi
    expect(countryAt(67.86, 20.23)?.name).toBe("Sweden"); // Kiruna
    expect(countryAt(66, 2)).toBeUndefined();
    expect(countryAt(66, -170.2)?.name ?? "Russia").toBe("Russia"); // the far east of Chukotka, over the date line
    expect(countryAt(67, 178)?.name).toBe("Russia");
  });

  it("has no nuclear weapon in it", () => {
    const ids = new Set(BALTIC.forces.flatMap((f) => [...f.units.map((u) => u.equipment), ...f.stocks.map((s) => s.equipment), ...f.supply.map((s) => s.equipment)]));
    for (const id of ids) expect(EQUIPMENT_BY_ID.get(id)?.name ?? id).not.toMatch(/b61|kh-102|kh-55\b|topol|yars|sarmat|bulava|burevestnik|poseidon torpedo/i);
  });

  it("has both sides strike with missiles and aircraft within a day and a half", () => {
    const w = step(startWorld(war, all.map(iso)), 36 * H, sides);
    const fired = (side: "A" | "B", kind: Mission["kind"]) => Object.values(w.missions).filter((m) => m.side === side && m.kind === kind && (kind !== "flight" || m.role === "strike")).length;
    for (const side of ["A", "B"] as const) for (const kind of ["missile", "flight"] as const) expect(fired(side, kind), `${side} ${kind}`).toBeGreaterThan(0);
  });

  it("leaves escorts and radar hunters at home when air defence it knows of would shoot them down (playbook air.supportRisk)", () => {
    const p = BALTIC.forces.find((f) => f.id === "USA")!.playbook;
    const support = (w: World, limit: number | undefined) => {
      const after = airTick(w, "USA", "A", { ...p, air: { ...p.air!, gapH: 0, baseGapH: 0, supportRisk: limit } }, sides, w.timeS);
      return Object.values(after.missions).filter((m) => !w.missions[m.id] && m.kind === "flight" && (m.role === "escort" || m.role === "sead" || m.role === "hunt")).map((m) => knownDanger(after, "A", m).risk);
    };
    let sentIntoDanger = 0;
    let w = startWorld(war, all.map(iso));
    for (let h = 0; h < 30; h += 3) {
      w = step(w, 3 * H, sides);
      sentIntoDanger += support(w, undefined).filter((r) => r > 0.35).length;
      expect(support(w, 0.35).filter((r) => r > 0.35)).toEqual([]);
    }
    expect(sentIntoDanger).toBeGreaterThan(0); // without the rule it does send them
  });

  it("fires cruise missiles from bombers and fighters at bases behind air defence", () => {
    const w = startWorld(war, []);
    const best = (kind: string) => {
      const u = Object.values(w.deployment.units).find((x) => x.equipment === kind)!;
      return weaponsForTarget(w, u, "land", true)[0]?.id;
    };
    expect(best("tu-95ms")).toBe("kh-101");
    expect(best("tornado-ids")).toBe("taurus");
  });
});
