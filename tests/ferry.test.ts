import { describe, expect, it } from "vitest";
import { along } from "../src/ui/deployView";
import { EQUIPMENT_BY_ID, FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import { RULES, arrivalsFor, busyCount, createGame, missionAt, progress, ferryNeed, orderUnitMove, replay, step, type Order, type SideOf, type World } from "../src/sim";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = () => createGame(1, FORCES);
const isTanker = (equipment: string) => { const e = EQUIPMENT_BY_ID.get(equipment); return e?.kind === "aircraft" && e.role === "tanker"; };

describe("long ferry flights need tankers", () => {
  it("6 F-15Es from North Carolina to Saudi Arabia take 2 tankers along", () => {
    const w = game();
    const r = orderUnitMove(w, "USA:f15e-sj", "USA:prince-sultan", sides, 6);
    if (!r.ok) throw new Error(r.reason);
    const tankers = Object.values(r.value.missions).filter((m) => m.kind === "tanker");
    expect(tankers).toHaveLength(1);
    const t = tankers[0]!;
    expect(t.count).toBe(2);
    expect(isTanker(t.equipment)).toBe(true);
    expect(busyCount(r.value, t.unit)).toBe(2);
    // The tankers are a detachment that moves to the new base with the fighters.
    expect(t.unit).toMatch(/\.d\d+$/);
    expect(r.value.deployment.units[t.unit]!.count).toBe(2);
    expect(r.value.deployment.units[t.unit]!.move?.to).toBe("USA:prince-sultan");
    expect(r.why).toMatch(/tankers fly with it and refuel it \d times? in the air/);
    const move = r.value.deployment.units["USA:f15e-sj.d1"]!.move!;
    // The tankers reach the new base with the fighters, then fly home.
    expect(t.arriveS[t.targetIndex]).toBe(move.arriveS);
    // The tankers go first: they reach the fighters' base, then both take off at the same moment.
    expect(t.leaveS[0]!).toBeLessThan(move.departS);
    expect(t.leaveS[t.targetIndex - 1]).toBe(move.departS);
    expect(t.arriveS[t.targetIndex - 1]!).toBeLessThanOrEqual(move.departS);
    // On the way they are in the same place, hour after hour.
    for (let k = 1; k < 10; k++) {
      const at = move.departS + ((move.arriveS - move.departS) * k) / 10;
      const tp = missionAt(t, at).position;
      const fp = along(move.fromPos, move.toPos, progress(move, at));
      expect(Math.abs(tp.lat - fp.lat) + Math.abs(tp.lon - fp.lon)).toBeLessThan(0.05);
    }
    const later = step(r.value, move.arriveS - r.value.timeS + 600, sides);
    expect(later.deployment.units["USA:f15e-sj.d1"]!.base).toBe("USA:prince-sultan");
    // ...and stay there, free, until the player moves them.
    const tk = later.deployment.units[t.unit]!;
    expect(tk.base).toBe("USA:prince-sultan");
    expect(tk.move).toBeNull();
    expect(busyCount(later, tk.id)).toBe(0);
    const muchLater = step(later, 48 * 3600, sides);
    expect(muchLater.deployment.units[t.unit]!.base).toBe("USA:prince-sultan");
  });
  it("a short hop inside the Persian Gulf needs no tanker", () => {
    const w = game();
    const r = orderUnitMove(w, "USA:f15e-sj", "USA:seymour-johnson", sides);
    expect(r.ok).toBe(false); // already there
    const gulf = Object.values(w.deployment.units).find((u) => u.base === "USA:prince-sultan" && u.cls === "aircraft" && EQUIPMENT_BY_ID.get(u.equipment)?.kind === "aircraft")!;
    const r2 = orderUnitMove(w, gulf.id, "USA:al-udeid", sides, 2);
    if (!r2.ok) throw new Error(r2.reason);
    expect(Object.values(r2.value.missions)).toHaveLength(0);
  });
  it("is refused when no tanker of the side is free", () => {
    const w = game();
    const units = Object.fromEntries(Object.entries(w.deployment.units).filter(([, u]) => !isTanker(u.equipment)));
    const noTankers: World = { ...w, deployment: { ...w.deployment, units } };
    const r = orderUnitMove(noTankers, "USA:f15e-sj", "USA:prince-sultan", sides, 6);
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining("needs 2 tankers") });
    expect(arrivalsFor(noTankers, "USA:prince-sultan", sides, () => true).some((a) => a.unit.id === "USA:f15e-sj")).toBe(false);
  });
  it("cargo aircraft hop between airfields instead of taking tankers", () => {
    const w = game();
    const c17 = w.deployment.units["USA:c17-charleston"]!;
    const p = orderUnitMove(w, c17.id, "USA:al-udeid", sides, 4);
    if (!p.ok) throw new Error(p.reason);
    expect(Object.values(p.value.missions)).toHaveLength(0);
    expect(p.why).toMatch(/lands \d times? on the way to refuel/);
    expect(ferryNeed(c17, 11_000_000)!.tankers).toBe(0);
    expect(RULES.ferryReceiversPerTanker).toBe(4);
  });
  it("replays a ferry move with tankers the same way", () => {
    const w = game();
    const orders: Order[] = [{ t: 3600, kind: "move", unit: "USA:f15e-sj", base: "USA:prince-sultan", count: 6 }];
    const a = replay(w, orders, 30 * 3600, sides);
    const b = replay(w, orders, 30 * 3600, sides);
    expect(Object.values(a.missions).filter((m) => m.kind === "tanker")).toHaveLength(1);
    expect(JSON.stringify(a.missions)).toBe(JSON.stringify(b.missions));
  });
});

describe("a full base", () => {
  it("asks to confirm a move over its room, and sends them when confirmed", async () => {
    const { moveRoomWarning } = await import("../src/sim");
    const w = game();
    // Israel's F-16 wing does not fit next to the F-15Is at Hatzerim.
    const warn = moveRoomWarning(w, "ISR:f16-ramat", "ISR:hatzerim", sides);
    expect(warn).toMatch(/has room for \d+ aircraft; with this move it would have \d+/);
    expect(orderUnitMove(w, "ISR:f16-ramat", "ISR:hatzerim", sides)).toMatchObject({ ok: false, reason: expect.stringContaining("Confirm") });
    const r = orderUnitMove(w, "ISR:f16-ramat", "ISR:hatzerim", sides, undefined, true);
    if (!r.ok) throw new Error(r.reason);
    expect(r.value.deployment.units["ISR:f16-ramat"]!.move?.to).toBe("ISR:hatzerim");
    expect(moveRoomWarning(w, "ISR:f16-ramat", "ISR:hatzerim", sides, 1)).toBeNull();
  });
});
