import { beforeEach, describe, expect, it } from "vitest";
import { FORCES, GULF_CAMPAIGN, GULF_EXAMPLE, sideOf } from "../src/data";
import {
  RULES, busyCount, createGame, depotAt, missionAt, orderMoveBack, orderUnitMove, planMoveBack, progress, replay, step, storeOf,
  type DUnit, type Order, type SideOf, type World,
} from "../src/sim";
import { distanceM } from "../src/sim/detmath";
import { useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");
const H = 3600, PAC3 = "patriot-pac3";
const game = (): World => createGame(1, FORCES);
const at = (w: World, t: number) => step(w, t - w.timeS);
const store = (w: World, base: string) => depotAt(w, base, "USA", PAC3);
const patriots = (w: World, base: string): DUnit => Object.values(w.deployment.units).find((u) => u.country === "USA" && u.base === base && u.equipment === PAC3)!;
/** One Patriot battery from Kuwait to Qatar, by road round the bay. */
const send = (w: World, count = 1) => {
  const u = patriots(w, "USA:arifjan");
  const moved = ok(orderUnitMove(w, u.id, "USA:al-udeid", sides, count, true));
  return { w: moved, whole: u, id: count < u.count ? `${u.id}.d1` : u.id };
};

describe("cancelling the move of a battery", () => {
  it("cancelled at once, everything is as it was", () => {
    const w0 = game(), { w, id, whole } = send(w0);
    expect(whole.count).toBeGreaterThan(1);
    expect(store(w, "USA:arifjan")).toBeLessThan(store(w0, "USA:arifjan"));
    const back = ok(orderMoveBack(w, id, sides));
    expect(back.deployment.units).toEqual(w0.deployment.units);
    expect(store(back, "USA:arifjan")).toBe(store(w0, "USA:arifjan"));
    expect(back.depots[storeOf(id)]?.USA?.[PAC3] ?? 0).toBe(0);
    // ...and it can be sent off again.
    expect(orderUnitMove(back, whole.id, "USA:al-udeid", sides, 1, true).ok).toBe(true);
  });

  it("while it packs up, it is ready again after as long as it packed", () => {
    const { w, id, whole } = send(game());
    const t = 2 * H, p = ok(planMoveBack(at(w, t), id, sides));
    expect(w.deployment.units[id]!.move!.leaveS).toBe(RULES.roadSetupH / 2 * H);
    expect(p.readyS).toBe(2 * t);
    expect(p.lines[0]).toMatch(/not left yet and stays at .*Arifjan.*, ready again at Day 1, 04:00/);
    const back = ok(orderMoveBack(at(w, t), id, sides));
    expect(back.deployment.units[id]!.move).toMatchObject({ back: true, arriveS: 2 * t });
    const there = at(back, 2 * t);
    expect(there.deployment.units[id]).toBeUndefined(); // one unit with the others again
    expect(there.deployment.units[whole.id]).toEqual(whole);
  });

  it("on the road it turns round, goes back the way it came and brings its missiles back", () => {
    const w0 = game(), { w, id, whole } = send(w0);
    const m = w.deployment.units[id]!.move!, t = m.leaveS + 5 * H;
    const load = w.depots[storeOf(id)]!.USA![PAC3]!;
    expect(load).toBeGreaterThan(0);
    const on = at(w, t), p = planMoveBack(on, id, sides);
    expect(p).toMatchObject({ ok: true, why: expect.stringContaining(`${load} interceptors come back with it`) });
    // Five hours back, and three hours to set up again.
    expect(ok(p).readyS).toBe(t + 5 * H + RULES.roadSetupH / 2 * H);
    const back = ok(orderMoveBack(on, id, sides)), b = back.deployment.units[id]!.move!;
    expect(b).toMatchObject({ from: "USA:al-udeid", to: "USA:arifjan", back: true });
    expect(b.route).toEqual(m.route && [...m.route].reverse());
    // It is still where it was, now going the other way.
    expect(progress(b, t)).toBeCloseTo(1 - progress(m, t), 9);
    expect(progress(b, t + 5 * H)).toBe(1);
    expect(store(back, "USA:arifjan")).toBe(store(w0, "USA:arifjan") - load);
    expect(why(orderMoveBack(back, id, sides))).toMatch(/already on its way back to .*Arifjan/);
    expect(why(orderUnitMove(back, id, "USA:al-udeid", sides, undefined, true))).toMatch(/on its way back to/);
    const there = at(back, b.arriveS);
    expect(there.deployment.units[whole.id]).toEqual(whole);
    expect(store(there, "USA:arifjan")).toBe(store(w0, "USA:arifjan"));
    expect(there.deployment.units[id]).toBeUndefined();
    expect(there.stocks).toEqual(w0.stocks);
  });

  it("while it sets up at the new base, it packs again first", () => {
    const { w, id } = send(game());
    const m = w.deployment.units[id]!.move!, t = m.reachS + H;
    const p = ok(planMoveBack(at(w, t), id, sides));
    expect(p.readyS).toBeGreaterThanOrEqual(t + H + (m.reachS - m.leaveS) + 3 * H);
    expect(progress(p.move!, t + H / 2)).toBe(0);
  });

  it("a battery that still waits for its transport aircraft is ready at once", () => {
    const w0 = game(), u = Object.values(w0.deployment.units).find((x) => x.country === "USA" && x.equipment === "thaad" && !w0.deployment.bases[x.base]!.atSea)!;
    const far = Object.values(w0.deployment.bases).find((b) => b.country === "USA" && b.kind === "air" && b.capacity.airDefence > 0 && distanceM(b, w0.deployment.bases[u.base]!) > 5_000_000)!;
    const w = ok(orderUnitMove(w0, u.id, far.id, sides, undefined, true)), m = w.deployment.units[u.id]!.move!;
    expect(m.why).toMatch(/transport aircraft/);
    expect(m.leaveS).toBe((RULES.airliftSetupH - RULES.roadSetupH / 2) * H);
    expect(progress(m, 20 * H)).toBe(0); // it is still at home then
    expect(ok(planMoveBack(at(w, 20 * H), u.id, sides))).toMatchObject({ readyS: 20 * H, move: null });
    expect(ok(planMoveBack(at(w, 26 * H), u.id, sides)).readyS).toBe(28 * H);
    expect(ok(orderMoveBack(at(w, 20 * H), u.id, sides)).deployment.units[u.id]).toEqual(u);
  });

  it("is refused when there is nothing to cancel or nowhere to go back to", () => {
    const w0 = game(), { w, id, whole } = send(w0);
    expect(why(planMoveBack(w0, whole.id, sides))).toMatch(/is not on the move/);
    expect(why(planMoveBack(w0, "USA:none", sides))).toMatch(/no longer exists/);
    const m = w.deployment.units[id]!.move!;
    expect(why(planMoveBack(at(w, m.arriveS), id, sides))).toMatch(/is not on the move: it is at .*Al Udeid/);
    const lost: World = { ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, "USA:arifjan": { ...w.deployment.bases["USA:arifjan"]!, fallen: true } } } };
    expect(why(planMoveBack(lost, id, sides))).toMatch(/in the enemy's hands now/);
    const away: World = { ...w, deployment: { ...w.deployment, bases: { ...w.deployment.bases, "USA:arifjan": { ...w.deployment.bases["USA:arifjan"]!, lat: 20 } } } };
    expect(why(planMoveBack(away, id, sides))).toMatch(/has sailed on/);
  });

  it("gives the same war however long the steps of the clock are", () => {
    const { w, id } = send(game());
    const on = step(w, 8 * H + 77, sides), back = ok(orderMoveBack(on, id, sides));
    const one = step(back, 20 * H, sides);
    let many = back;
    for (let k = 0; k < 200; k++) many = step(many, 360, sides);
    expect(JSON.stringify(many)).toBe(JSON.stringify(one));
  });
});

describe("cancelling the move of aircraft and ships", () => {
  const ferry = () => {
    const w = ok(orderUnitMove(game(), "USA:f15e-sj", "USA:prince-sultan", sides, 6));
    const m = Object.values(w.missions).find((x) => x.kind === "tanker")!;
    return { w, m, id: "USA:f15e-sj.d1", home: w.deployment.units[m.unit]!.base };
  };

  it("before they take off, fighters and their tankers are free again at once", () => {
    const w0 = game(), { w, id, m } = ferry();
    const back = ok(orderMoveBack(w, id, sides));
    expect(back.deployment.units).toEqual(w0.deployment.units);
    expect(back.missions).toEqual({});
    // The order given for the tankers does the same.
    expect(ok(orderMoveBack(w, m.unit, sides))).toEqual(back);
  });

  it("tankers that fly to the fighters go home, and the fighters stay", () => {
    const { w, m, id, home } = ferry();
    const t = Math.round((m.leaveS[0]! + m.arriveS[1]!) / 2), on = at(w, t);
    expect(missionAt(m, t).status).toBe("outbound");
    const back = ok(orderMoveBack(on, id, sides)), f = back.missions[m.id]!;
    expect(back.deployment.units[id]?.move ?? null).toBeNull();
    expect(back.deployment.units[m.unit]).toMatchObject({ base: home, move: null });
    expect(missionAt(f, t).status).toBe("returning");
    expect(f.cancelled?.s).toBe(t);
    expect(f.arriveS.at(-1)! - t).toBeGreaterThan(0);
    const later = at(back, f.freeS + 24 * H); // landed, and the crews have rested
    expect(missionAt(f, later.timeS).status).toBe("landed");
    expect(busyCount(later, m.unit)).toBe(0);
  });

  it("in the air both turn round together, and the tankers fly on to their own base", () => {
    const { w, m, id, home } = ferry();
    const mv = w.deployment.units[id]!.move!, t = mv.leaveS + 4 * H, on = at(w, t);
    const back = ok(orderMoveBack(on, id, sides)), b = back.deployment.units[id]!.move!, f = back.missions[m.id]!;
    expect(b.reachS).toBe(t + 4 * H);
    // The tankers are at the fighters' base when the fighters are.
    const start = back.deployment.bases[mv.from]!, own = back.deployment.bases[home]!;
    expect(distanceM(missionAt(f, b.reachS).position, start)).toBeLessThan(5000);
    expect(distanceM(f.waypoints.at(-1)!, own)).toBeLessThan(5000);
    const later = at(back, Math.max(b.arriveS, f.freeS));
    expect(later.deployment.units["USA:f15e-sj"]!.count).toBe(game().deployment.units["USA:f15e-sj"]!.count);
    expect(later.deployment.units[m.unit]).toMatchObject({ base: home, move: null });
  });

  it("a ship turns round on its way to port", () => {
    const w0 = game();
    const u = Object.values(w0.deployment.units).find((x) => x.cls === "ship" && x.country === "USA" && orderUnitMove(w0, x.id, "BHR:mina-salman", sides, undefined, true).ok)
      ?? Object.values(w0.deployment.units).find((x) => x.cls === "ship" && x.country === "USA" && Object.values(w0.deployment.bases).some((b) => b.kind === "naval" && orderUnitMove(w0, x.id, b.id, sides, undefined, true).ok))!;
    const port = Object.values(w0.deployment.bases).find((b) => b.kind === "naval" && orderUnitMove(w0, u.id, b.id, sides, undefined, true).ok)!;
    const w = ok(orderUnitMove(w0, u.id, port.id, sides, undefined, true)), m = w.deployment.units[u.id]!.move!;
    const t = m.leaveS + H, back = ok(orderMoveBack(at(w, t), u.id, sides));
    expect(back.deployment.units[u.id]!.move).toMatchObject({ to: u.base, arriveS: t + H, back: true });
    expect(at(back, t + H).deployment.units[u.id]).toMatchObject({ base: u.base, move: null });
  });
});

describe("the player's order", () => {
  const st = () => useUi.getState();
  beforeEach(() => { st().startWar(GULF_CAMPAIGN, { control: { mode: "A" } } as never); st().beginWar(); });

  it("is asked first, with the clock paused, then carried out, recorded and replayed", () => {
    const w0 = st().world, u = patriots(w0, "USA:arifjan");
    st().moveUnitTo(u.id, "USA:al-udeid", 1, true);
    const id = `${u.id}.d1`;
    st().setPlaying(true);
    st().askCancel({ unit: id });
    expect(st()).toMatchObject({ playing: false, cancelAsk: { order: { unit: id }, where: "card" } });
    st().keepMission();
    expect(st().playing).toBe(true);
    expect(st().deployment.units[id]!.move).not.toBeNull();
    st().askCancel({ unit: id }, "ops");
    st().confirmCancel();
    expect(st().war!.orders.at(-1)).toEqual({ t: 0, kind: "moveBack", unit: id });
    expect(st().deployment.units).toEqual(w0.deployment.units);
    expect(st().notice?.text).toMatch(/Move cancelled at Day 1, 00:00/);
    const orders: Order[] = [{ t: 0, kind: "move", unit: u.id, base: "USA:al-udeid", count: 1, overRoom: true }, { t: 6 * H, kind: "moveBack", unit: id }];
    const a = replay(w0, orders, 20 * H, sides), b = replay(w0, orders, 20 * H, sides);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.deployment.units[id]).toBeUndefined();
  });

  it("is refused for a country the computer plays", () => {
    const u = patriots(st().world, "USA:arifjan");
    st().moveUnitTo(u.id, "USA:al-udeid", 1, true);
    useUi.setState({ setup: { ...st().setup, control: { mode: "countries" as const, countries: [st().deployment.countries.KWT!.mapId] } } });
    st().askCancel({ unit: `${u.id}.d1` });
    expect(st().cancelAsk).toBeNull();
    expect(st().notice?.text).toMatch(/Only the moves of your own forces/);
  });
});
