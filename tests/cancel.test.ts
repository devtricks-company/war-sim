import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  createGame, depotAt, missionAt, orderCancel, orderPackage, planCancel, replay, retargetable, singleAttack, step, strikesOnTheWay,
  suggestPackage, targetFromBase, targetFromPoint, type Order, type Package, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const all = () => true;
const game = (seed = 1) => createGame(seed, FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const refused = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason!);
const H = 3600;
const KERMANSHAH = "base:IRN:kermanshah";
const BUSHEHR = "base:IRN:bushehr";
const TEHRAN = { lat: 35.69, lon: 51.31 };

/**
 * Op 1 against two targets: Kermanshah (Tomahawks from the Mediterranean, an F-15E from Jordan, two
 * Kuwaiti Typhoons as escort) and Bushehr (Tomahawks from the Gulf of Oman, an F-15E from Qatar, F-16 escort).
 */
function twoTargets(): { w: World; pkg: Package } {
  const w0 = game();
  const pkg = suggestPackage(w0, "A", sides, all, [targetFromBase(w0, "A", "IRN:kermanshah")!, targetFromBase(w0, "A", "IRN:bushehr")!]);
  return { w: ok(orderPackage(w0, "A", pkg, sides)), pkg };
}
const onTarget = (w: World, target: string) => Object.values(w.missions).filter((m) => m.opTarget === target);
const tot = (w: World) => Math.max(...Object.values(w.missions).filter((m) => m.aim && !m.aim.released).map((m) => m.arriveS[m.targetIndex]!));

describe("cancelling a strike on a target", () => {
  it("before take-off: flights stay on the ground, missiles stay in stock, weapons go back at once; the other target is still struck", () => {
    const { w } = twoTargets();
    const before = game();
    const kerm = onTarget(w, KERMANSHAH);
    const f15 = kerm.find((m) => m.role === "strike")!;
    const toms = kerm.find((m) => m.kind === "missile")!;
    expect(missionAt(f15, w.timeS).status).toBe("preparing");
    expect(missionAt(toms, w.timeS).status).toBe("preparing");
    const plan = ok(planCancel(w, { op: "Op 1", target: KERMANSHAH }));
    expect(plan.targetName).toMatch(/Kermanshah/);
    expect(plan.grounded.map((m) => m.id).sort()).toEqual(kerm.filter((m) => m.kind === "flight").map((m) => m.id).sort());
    expect(plan.notFired.map((m) => m.id)).toEqual([toms.id]);
    expect(plan.why).toMatch(/^Op 1's strike on .*Kermanshah.* cancelled at Day 1/);
    const after = ok(orderCancel(w, { op: "Op 1", target: KERMANSHAH }));
    // Aircraft free again now, weapons back in Salti's store and the US stock, Tomahawks back in stock.
    const u = after.deployment.units[f15.unit]!;
    for (const m of kerm.filter((x) => x.kind === "flight")) {
      const c = after.missions[m.id]!;
      expect(c.cancelled?.s).toBe(w.timeS);
      expect(c.freeS).toBe(w.timeS);
      expect(missionAt(c, w.timeS).status).toBe("landed");
    }
    expect(depotAt(after, u.base, "USA", "gbu-31")).toBe(depotAt(before, u.base, "USA", "gbu-31"));
    expect(after.stocks["USA"]!["gbu-31"]).toBe(w.stocks["USA"]!["gbu-31"]! + f15.aim!.weapons);
    expect(after.stocks["USA"]!["tomahawk"]).toBe(w.stocks["USA"]!["tomahawk"]! + toms.count);
    // The weapons are not counted twice when time moves on.
    const later = step(after, tot(w) + 3 * H - after.timeS, sides);
    expect(later.stocks["USA"]!["gbu-31"]).toBe(after.stocks["USA"]!["gbu-31"]);
    expect(depotAt(later, u.base, "USA", "gbu-31")).toBe(depotAt(after, u.base, "USA", "gbu-31"));
    // Nothing reached Kermanshah; Bushehr was struck as planned.
    for (const m of kerm) expect(later.missions[m.id]!.result).toBeNull();
    expect(later.damage["IRN:kermanshah"] ?? 0).toBe(0);
    expect(onTarget(later, BUSHEHR).filter((m) => m.aim && !m.aim.released).every((m) => m.result !== null)).toBe(true);
  });

  it("in the air: flights turn for home from where they are and bring their bombs back; Tomahawks already fired still arrive", () => {
    const { w } = twoTargets();
    const kerm = onTarget(w, KERMANSHAH);
    const f15 = kerm.find((m) => m.role === "strike")!;
    const toms = kerm.find((m) => m.kind === "missile")!;
    // Both the F-15E and the Tomahawks are on their way.
    const t = Math.max(f15.leaveS[0]!, toms.leaveS[0]!) + 600;
    const w1 = step(w, t - w.timeS, sides);
    const was = missionAt(w1.missions[f15.id]!, t);
    expect(was.status).toBe("outbound");
    expect(missionAt(w1.missions[toms.id]!, t).status).toBe("flying");
    const plan = ok(planCancel(w1, { op: "Op 1", target: KERMANSHAH }));
    expect(plan.turned.map((m) => m.id)).toContain(f15.id);
    expect(plan.tooLate.map((m) => m.id)).toEqual([toms.id]);
    expect(plan.lines.join(" ")).toMatch(/Too late for 3 Tomahawk.* already in the air/);
    const after = ok(orderCancel(w1, { op: "Op 1", target: KERMANSHAH }));
    const m = after.missions[f15.id]!;
    const now = missionAt(m, t);
    expect(now.status).toBe("returning");
    expect(distanceM(now.position, was.position)).toBeLessThan(500);
    expect(m.labels.at(-2)).toBe("Turns for home");
    expect(m.waypoints.at(-1)).toEqual(f15.waypoints.at(-1));
    expect(m.minFuel!).toBeGreaterThanOrEqual(0.1 - 1e-9);
    expect(m.cancelled).toEqual({ s: t, why: m.why, back: true });
    expect(m.why).toMatch(/brings its 4 .*GBU-31.* back to the store/);
    // The bombs are not back in the store until the aircraft lands.
    const u = after.deployment.units[f15.unit]!;
    const store0 = depotAt(after, u.base, "USA", "gbu-31");
    const landS = m.arriveS.at(-1)!;
    const before = step(after, landS - 60 - after.timeS, sides);
    expect(depotAt(before, u.base, "USA", "gbu-31")).toBe(store0);
    const landed = step(before, Math.max(landS + 600, tot(w) + 600) - before.timeS, sides);
    expect(missionAt(landed.missions[f15.id]!, landed.timeS).status).toBe("landed");
    expect(depotAt(landed, u.base, "USA", "gbu-31")).toBe(store0 + 4);
    expect(landed.missions[f15.id]!.cancelled!.back).toBe(false);
    // The F-15E never struck; the Tomahawks did.
    expect(landed.missions[f15.id]!.result).toBeNull();
    expect(landed.missions[toms.id]!.result).not.toBeNull();
  });

  it("removes stand-off missiles not yet released, so the aircraft brings them home", () => {
    const w0 = game();
    const t0 = targetFromBase(w0, "A", "IRN:kermanshah")!;
    const f15 = w0.deployment.units["USA:f15e-salti"]!;
    let w = ok(orderPackage(w0, "A", singleAttack(t0, f15, "jassm-er", 2), sides));
    const plane = Object.values(w.missions).find((m) => m.kind === "flight")!;
    const salvo = Object.values(w.missions).find((m) => m.parent === plane.id)!;
    expect(plane.aim?.released).toBe(true);
    w = step(w, plane.leaveS[0]! + 600 - w.timeS, sides);
    const after = ok(orderCancel(w, { op: "Op 1", target: t0.id }));
    expect(after.missions[salvo.id]).toBeUndefined();
    const end = step(after, salvo.arriveS[1]! + 2 * H - after.timeS, sides);
    expect(end.damage["IRN:kermanshah"] ?? 0).toBe(0);
    expect(depotAt(end, f15.base, "USA", "jassm-er")).toBe(depotAt(w0, f15.base, "USA", "jassm-er"));
  });

  it("sends a tanker home that is no longer needed, or keeps it on station for the flight's way home", () => {
    const w0 = game();
    const f15 = w0.deployment.units["USA:f15e-salti"]!;
    const w = ok(orderPackage(w0, "A", singleAttack(targetFromPoint(TEHRAN), f15, "gbu-31", 4), sides));
    const plane = Object.values(w.missions).find((m) => m.kind === "flight")!;
    const tk0 = w.missions[plane.tanker!]!;
    expect(plane.refuelAt).toEqual([1, 3]);
    // Called off before reaching the tanker: it can get home without it.
    const early = step(w, plane.leaveS[0]! + 600 - w.timeS, sides);
    const a = ok(orderCancel(early, { op: "Op 1", target: targetFromPoint(TEHRAN).id }));
    expect(a.missions[plane.id]!.tanker).toBeNull();
    expect(a.missions[tk0.id]!.why).toMatch(/Sent home early/);
    expect(a.missions[tk0.id]!.freeS).toBeLessThan(tk0.freeS);
    // Called off after refuelling on the way out, close to Tehran: if it needs the tanker on the way home, the tanker waits for it.
    const late = step(w, plane.arriveS[2]! - 300 - w.timeS, sides);
    const b = ok(orderCancel(late, { op: "Op 1", target: targetFromPoint(TEHRAN).id }));
    const m = b.missions[plane.id]!;
    expect(missionAt(m, late.timeS).status).toBe("returning");
    expect(m.minFuel!).toBeGreaterThanOrEqual(0.1 - 1e-9);
    if (m.refuelAt.some((i) => i > 1)) {
      const meet = m.arriveS[m.refuelAt.at(-1)!]!;
      expect(b.missions[tk0.id]!.leaveS[1]!).toBeGreaterThanOrEqual(meet);
    } else {
      expect(b.missions[tk0.id]!.why).toMatch(/Sent home early/);
    }
  });

  it("lists strikes on the way to a target, and refuses once they have struck", () => {
    const { w } = twoTargets();
    const list = strikesOnTheWay(w, "A", KERMANSHAH);
    expect(list).toHaveLength(1);
    expect(list[0]!.op).toBe("Op 1");
    expect(list[0]!.aircraft).toBe(3); // one F-15E and two Typhoons
    expect(list[0]!.weapons).toBe(3 + 4); // three Tomahawks and four bombs
    expect(strikesOnTheWay(w, "B", KERMANSHAH)).toHaveLength(0);
    const after = ok(orderCancel(w, { op: "Op 1", target: KERMANSHAH }));
    expect(strikesOnTheWay(after, "A", KERMANSHAH)).toHaveLength(0);
    expect(strikesOnTheWay(after, "A", BUSHEHR)).toHaveLength(1);
    expect(refused(planCancel(after, { op: "Op 1", target: KERMANSHAH }))).toMatch(/Nothing left to cancel/);
    // After the time on target, nothing is left to call off.
    const done = step(w, tot(w) + 600 - w.timeS, sides);
    expect(refused(planCancel(done, { op: "Op 1", target: BUSHEHR }))).toMatch(/Nothing left to cancel|Too late/);
    expect(refused(planCancel(w, { op: "Op 9", target: KERMANSHAH }))).toMatch(/no strike on that target/);
  });

  it("loses the bombs of a cancelled flight shot down on its way home", () => {
    const { w } = twoTargets();
    const f15 = onTarget(w, KERMANSHAH).find((m) => m.role === "strike")!;
    const w1 = step(w, f15.leaveS[0]! + 900 - w.timeS, sides);
    const after = ok(orderCancel(w1, { op: "Op 1", target: KERMANSHAH }));
    const m = after.missions[f15.id]!;
    const pos = missionAt(m, after.timeS + 60).position;
    const shot: World = { ...after, missions: { ...after.missions, [m.id]: { ...m, lost: { s: after.timeS + 60, pos, why: "test" }, freeS: after.timeS + 60 } } };
    const u = after.deployment.units[f15.unit]!;
    const end = step(shot, m.arriveS.at(-1)! + 600 - shot.timeS, sides);
    expect(depotAt(end, u.base, "USA", "gbu-31")).toBe(depotAt(after, u.base, "USA", "gbu-31"));
  });

  it("explains why a cancelled flight can't be given a new target", () => {
    const { w } = twoTargets();
    const f15 = onTarget(w, KERMANSHAH).find((m) => m.role === "strike")!;
    expect(refused(retargetable(w, f15.id))).toMatch(/cancel the strike instead/);
    const after = ok(orderCancel(step(w, f15.leaveS[0]! + 600, sides), { op: "Op 1", target: KERMANSHAH }));
    expect(refused(retargetable(after, f15.id))).toMatch(/strike was cancelled/);
  });

  it("replays a war with a cancelled strike the same way", () => {
    const { pkg } = twoTargets();
    const orders: Order[] = [
      { t: 0, kind: "package", side: "A", pkg },
      { t: 70 * 60, kind: "cancel", o: { op: "Op 1", target: KERMANSHAH } },
    ];
    const a = replay(game(), orders, 12 * H, sides);
    const b = replay(game(), orders, 12 * H, sides);
    // At 70 minutes the Tomahawks for Kermanshah are already in the air; the F-15E and its escort turn back.
    expect(Object.values(a.missions).filter((m) => m.cancelled).map((m) => m.role).sort()).toEqual(["escort", "strike"]);
    expect(Object.values(a.missions).find((m) => m.opTarget === KERMANSHAH && m.role === "strike")!.result).toBeNull();
    expect(Object.values(a.missions).find((m) => m.opTarget === KERMANSHAH && m.kind === "missile")!.result).not.toBeNull();
    expect(JSON.stringify(a.missions)).toBe(JSON.stringify(b.missions));
    expect(JSON.stringify(a.stocks)).toBe(JSON.stringify(b.stocks));
    expect(JSON.stringify(a.depots)).toBe(JSON.stringify(b.depots));
  });
});
