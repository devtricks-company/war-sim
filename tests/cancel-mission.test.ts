import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  createGame, depotAt, missionAt, orderCancel, orderCargo, orderFlight, orderLaunch, orderPackage, orderUnitMove, planCancel, replay, singleAttack, step,
  targetFromPoint, busyCount, type Mission, type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { cancelByMission } from "../src/ui/CancelStrike";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const game = (seed = 1) => createGame(seed, FORCES);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const refused = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason!);
const at = (w: World, t: number) => (t > w.timeS ? step(w, t - w.timeS, sides) : w);
const H = 3600;
const SHIRAZ = { lat: 29.6, lon: 52.5 };
const TEHRAN = { lat: 35.69, lon: 51.31 };

const hawk = () => ok(orderFlight(game(), { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
const patrol = () => ok(orderFlight(game(), { unit: "USA:f15e-salti", count: 4, task: "patrol", target: TEHRAN, loiterH: 1 }, sides));

describe("cancelling a single mission", () => {
  it("before take-off (also at 00:00): the aircraft stay on the ground and are free at once", () => {
    const w = hawk();
    expect(w.timeS).toBe(0);
    const plan = ok(planCancel(w, { mission: "M1" }));
    expect(plan.what).toBe(w.missions["M1"]!.name);
    expect(plan.lines.join(" ")).toMatch(/1 aircraft not yet in the air stays at .* and is free again now/);
    expect(busyCount(w, "USA:rq4")).toBe(1);
    const after = ok(orderCancel(w, { mission: "M1" }));
    const m = after.missions["M1"]!;
    expect(m.cancelled).toMatchObject({ s: 0, back: false });
    expect(missionAt(m, 0).status).toBe("landed");
    expect(busyCount(after, "USA:rq4")).toBe(0);
    // It can be sent again straight away, and nothing more happens to the cancelled mission.
    ok(orderFlight(after, { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 }, sides));
    expect(refused(planCancel(after, { mission: "M1" }))).toMatch(/already cancelled/);
  });

  it("on the way or over its point: it turns for home from where it is; on the way home it is too late", () => {
    const w0 = hawk();
    const m0 = w0.missions["M1"]!;
    for (const t of [m0.leaveS[0]! + H, m0.arriveS[m0.targetIndex]! + H]) {
      const w = at(w0, t);
      const m1 = w.missions["M1"]!;
      const was = missionAt(m1, w.timeS);
      expect(["outbound", "holding"]).toContain(was.status);
      const after = ok(orderCancel(w, { mission: "M1" }));
      const m = after.missions["M1"]!;
      const is = missionAt(m, w.timeS);
      expect(is.status).toBe("returning");
      expect(distanceM(is.position, was.position)).toBeLessThan(500);
      expect(m.arriveS.at(-1)!).toBeLessThan(m1.arriveS.at(-1)!);
      expect(m.waypoints.at(-1)).toEqual(m1.waypoints.at(-1));
      expect(m.why).toMatch(/^Recon M1: .* cancelled at Day 1, .*Turns for home/);
      const done = at(after, m.arriveS.at(-1)! + 60);
      expect(missionAt(done.missions["M1"]!, done.timeS).status).toBe("landed");
    }
    const back = at(w0, m0.leaveS[m0.targetIndex]! + 600);
    expect(refused(planCancel(back, { mission: "M1" }))).toMatch(/already on its way home/);
    expect(refused(planCancel(at(w0, m0.arriveS.at(-1)! + 60), { mission: "M1" }))).toMatch(/already over/);
  });

  it("a patrol takes its tanker with it: cancelling either row cancels both", () => {
    const w = patrol();
    const flight = Object.values(w.missions).find((m) => m.kind === "flight")!;
    const tanker = Object.values(w.missions).find((m) => m.kind === "tanker")!;
    expect(flight.tanker).toBe(tanker.id);
    const viaFlight = ok(planCancel(w, { mission: flight.id }));
    const viaTanker = ok(planCancel(w, { mission: tanker.id }));
    expect(viaTanker).toEqual(viaFlight);
    expect(viaFlight.missions.map((m) => m.id).sort()).toEqual([flight.id, tanker.id].sort());
    expect(viaFlight.lines.join(" ")).toMatch(/4 aircraft not yet in the air stay .* and are free again now\. 1 tanker no longer needed goes home/);
    const after = ok(orderCancel(w, { mission: flight.id }));
    for (const id of [flight.id, tanker.id]) expect(missionAt(after.missions[id]!, after.timeS).status).toBe("landed");
    // In the air, near Tehran: home with enough fuel, by way of the tanker.
    const over = at(w, flight.arriveS[flight.targetIndex]! + 300);
    const home = ok(orderCancel(over, { mission: flight.id })).missions[flight.id]!;
    expect(home.minFuel!).toBeGreaterThan(0);
    expect(home.arriveS.at(-1)!).toBeLessThan(flight.arriveS.at(-1)!);
  });

  it("missiles: back in stock until the clock passes the launch, too late once in the air", () => {
    const w0 = game();
    const unit = w0.deployment.units["USA:ddg-med"]!;
    const w = ok(orderPackage(w0, "A", singleAttack(targetFromPoint({ lat: 34.35, lon: 47.15 }), unit, "tomahawk", 4), sides));
    const m = Object.values(w.missions)[0]!;
    // Fired (almost) the moment it is ordered; with the clock still at 00:00 it can be taken back.
    expect(m.leaveS[0]!).toBeLessThanOrEqual(60);
    const after = ok(orderCancel(w, { mission: m.id }));
    expect(after.stocks["USA"]!["tomahawk"]).toBe(w0.stocks["USA"]!["tomahawk"]);
    expect(busyCount(after, unit.id)).toBe(0);
    const later = at(after, 5 * H); // before the morning's delivery
    expect(later.missions[m.id]!.result).toBeNull();
    expect(later.stocks["USA"]!["tomahawk"]).toBe(w0.stocks["USA"]!["tomahawk"]);
    expect(refused(planCancel(at(w, 600), { mission: m.id }))).toMatch(/Too late to cancel: 4 .*Tomahawk.* already in the air/);
    // The same without a strike package.
    const plain = ok(orderLaunch(w0, { unit: unit.id, weapon: "tomahawk", count: 1, target: { lat: 34.35, lon: 47.15 } }, sides));
    expect(ok(planCancel(plain, { mission: "M1" })).lines[0]).toMatch(/1 .*Tomahawk.* not fired: it stays in stock/);
    expect(refused(planCancel(at(plain, 600), { mission: "M1" }))).toMatch(/cannot be called back/);
  });

  it("sends tankers that move to a new base with fighters home by cancelling the move of both", () => {
    const w0 = game();
    let moved: { w: World; m: Mission } | null = null;
    for (const u of Object.values(w0.deployment.units)) {
      if (u.country !== "USA" || !["f-15e", "f-16c", "f-35a", "f-22a"].includes(u.equipment)) continue;
      for (const b of ["USA:al-udeid", "USA:prince-sultan", "USA:lakenheath"]) {
        const r = orderUnitMove(w0, u.id, b, sides, 2, true);
        const m = r.ok ? Object.values(r.value.missions).find((x) => x.kind === "tanker" && x.oneWay) : undefined;
        if (r.ok && m) { moved = { w: r.value, m }; break; }
      }
      if (moved) break;
    }
    expect(moved).not.toBeNull();
    expect(refused(planCancel(moved!.w, { mission: moved!.m.id }))).toMatch(/Cancel the move of those aircraft/);
    expect(cancelByMission(moved!.w, [moved!.m]).get(moved!.m.id)).toMatchObject({ order: { unit: moved!.m.unit } });
  });
});

describe("cancelling a cargo flight", () => {
  const order = { unit: "USA:c17-charleston", count: 2, from: "USA:seymour-johnson", to: "USA:al-udeid", weapon: "gbu-31", amount: 80 };
  const setup = () => {
    const w0 = game();
    const w = ok(orderCargo(w0, order, sides));
    const m = Object.values(w.missions)[0]!;
    const store = (x: World, base: string) => depotAt(x, base, "USA", "gbu-31");
    expect(store(w, order.from)).toBe(store(w0, order.from) - 80);
    return { w0, w, m, store };
  };

  it("before it has picked the weapons up: they stay at the pick-up base and it flies home empty", () => {
    const { w0, w, m, store } = setup();
    for (const t of [0, m.leaveS[0]! + 600, m.arriveS[1]! + H]) {
      const now = at(w, t);
      const after = ok(orderCancel(now, { mission: m.id }));
      expect(store(after, order.from)).toBe(store(w0, order.from));
      expect(after.stocks["USA"]!["gbu-31"]).toBe(w0.stocks["USA"]!["gbu-31"]);
      const x = after.missions[m.id]!;
      expect(x.cargo).toBeUndefined();
      expect(x.waypoints.at(-1)).toEqual(m.waypoints.at(-1));
      const done = at(after, m.arriveS.at(-1)! + H);
      expect(store(done, order.to)).toBe(store(w0, order.to));
      expect(store(done, order.from)).toBe(store(w0, order.from));
      expect(done.stocks["USA"]!["gbu-31"]).toBe(w0.stocks["USA"]!["gbu-31"]);
      expect(done.missions[m.id]!.result).toBeNull();
    }
  });

  it("with the weapons on board: it takes them back to the pick-up base, unloads and flies home", () => {
    const { w0, w, m, store } = setup();
    const now = at(w, m.leaveS[1]! + 2 * H);
    const plan = ok(planCancel(now, { mission: m.id }));
    expect(plan.lines.join(" ")).toMatch(/2 aircraft turn back now with the 80 .* on board\. The weapons go back to Seymour Johnson/);
    const after = ok(orderCancel(now, { mission: m.id }));
    const x = after.missions[m.id]!;
    expect(distanceM(missionAt(x, now.timeS).position, missionAt(m, now.timeS).position)).toBeLessThan(500);
    // Not in the store before it gets there.
    expect(store(after, order.from)).toBe(store(w0, order.from) - 80);
    const done = at(after, x.arriveS.at(-1)! + 60);
    expect(store(done, order.from)).toBe(store(w0, order.from));
    expect(store(done, order.to)).toBe(store(w0, order.to));
    expect(done.stocks["USA"]!["gbu-31"]).toBe(w0.stocks["USA"]!["gbu-31"]);
    expect(done.missions[m.id]!.result).toMatch(/brought back 80 .* to Seymour Johnson/);
    expect(missionAt(done.missions[m.id]!, done.timeS).status).toBe("landed");
    expect(busyCount(done, order.unit, x.freeS + 1)).toBe(0);
    // Once delivered there is nothing left to cancel.
    expect(refused(planCancel(at(w, m.arriveS[m.targetIndex]! + 600), { mission: m.id }))).toMatch(/already delivered/);
  });
});

describe("cancel buttons and replay", () => {
  it("the Operations list offers a cancel on every mission row that can still be stopped", () => {
    let w = hawk();
    w = ok(orderFlight(w, { unit: "USA:f15e-salti", count: 4, task: "patrol", target: TEHRAN, loiterH: 1 }, sides));
    w = ok(orderCargo(w, { unit: "USA:c17-charleston", count: 2, from: "USA:seymour-johnson", to: "USA:al-udeid", weapon: "gbu-31", amount: 80 }, sides));
    w = ok(orderPackage(w, "A", singleAttack(targetFromPoint({ lat: 34.35, lon: 47.15 }), w.deployment.units["USA:ddg-med"]!, "tomahawk", 4), sides));
    const rows = cancelByMission(w, Object.values(w.missions));
    for (const m of Object.values(w.missions)) expect(rows.get(m.id), m.name).toHaveProperty("order");
    const later = at(w, 1200);
    const tom = Object.values(later.missions).find((m) => m.kind === "missile")!;
    expect(cancelByMission(later, Object.values(later.missions)).get(tom.id)).toMatchObject({ note: "Already fired" });
  });

  it("a war with cancelled missions replays the same", () => {
    const orders: Order[] = [
      { t: 0, kind: "flight", o: { unit: "USA:rq4", count: 1, task: "recon", target: SHIRAZ, loiterH: 4 } },
      { t: 0, kind: "flight", o: { unit: "USA:f15e-salti", count: 4, task: "patrol", target: TEHRAN, loiterH: 1 } },
      { t: 2 * H, kind: "cancel", o: { mission: "M1" } },
      { t: 2 * H, kind: "cancel", o: { mission: "M2" } },
    ];
    const a = replay(game(), orders, 8 * H, sides);
    const b = replay(game(), orders, 8 * H, sides);
    expect(a.missions["M1"]!.cancelled?.s).toBe(2 * H);
    expect(a.missions["M2"]!.cancelled?.s).toBe(2 * H);
    expect(a).toEqual(b);
  });
});
