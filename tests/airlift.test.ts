import { describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, countryAt, sideOf } from "../src/data";
import { RULES, createGame, orderMoveBack, orderUnitMove, planMove, progress, step, type SideOf, type World } from "../src/sim";
import { distanceM, intermediate } from "../src/sim/detmath";
import { equipmentIcon } from "../src/render";
import { movementMarkers, movingAs } from "../src/ui/deployView";
import { moveStage } from "../src/ui/Moves";
import { doingNow } from "../src/ui/engagements";
import { useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const H = 3600, KOREA = "USA:thaad-kor", JORDAN = "USA:muwaffaq-salti";
const game = (): World => createGame(1, FORCES);
const at = (w: World, t: number) => step(w, t - w.timeS);
const sent = () => ok(orderUnitMove(game(), KOREA, JORDAN, sides, undefined, true));
const move = (w: World, id = KOREA) => w.deployment.units[id]!.move!;

describe("a battery that is flown to another base (Jay asked on 29 Dec 2026)", () => {
  it("THAAD from Korea to Jordan goes with the country's own big cargo aircraft", () => {
    const m = move(sent());
    expect(["c-17a", "c-5m"]).toContain(m.byAir);
    expect(m.why).toMatch(/by transport aircraft \((C-17A Globemaster III|C-5M Super Galaxy)\), round enemy countries/);
  });

  it("flies round enemy countries, and the time counts the way it flies", () => {
    const m = move(sent()), way = m.route!;
    expect(way).toHaveLength(3);
    let length = 0, enemy = 0, straight = 0;
    for (let k = 1; k < way.length; k++) {
      length += distanceM(way[k - 1]!, way[k]!);
      for (let i = 0; i <= 100; i++) { const p = intermediate(way[k - 1]!, way[k]!, i / 100); if (sides(countryAt(p.lat, p.lon)?.id ?? "") === "B") enemy++; }
    }
    for (let i = 0; i <= 200; i++) { const p = intermediate(m.fromPos, m.toPos, i / 200); if (sides(countryAt(p.lat, p.lon)?.id ?? "") === "B") straight++; }
    expect(straight).toBeGreaterThan(0);
    expect(enemy).toBe(0);
    expect(m.reachS - m.leaveS).toBeCloseTo((length / 1000 / RULES.airliftKmh) * H, -1);
  });

  it("is drawn as the cargo aircraft until it has landed, then as the battery", () => {
    const w = sent(), m = move(w), svg = (x: World) => movementMarkers(x.deployment, GULF_EXAMPLE).find((k) => k.id === KOREA)!;
    const plane = equipmentIcon(m.byAir!);
    expect(plane).not.toBe(equipmentIcon("thaad"));
    expect(svg(w).svg).toBe(plane);
    const flying = at(w, m.leaveS + 4 * H);
    expect(svg(flying)).toMatchObject({ svg: plane, label: expect.stringMatching(/, by C-/) });
    expect(svg(flying).progress).toBeGreaterThan(0);
    const landed = at(w, m.reachS + H);
    expect(svg(landed)).toMatchObject({ svg: equipmentIcon("thaad"), progress: 1 });
    expect(movingAs(landed.deployment.units[KOREA]!, landed.timeS)).toBe("thaad");
    expect([1, 25, m.leaveS / H + 1, m.reachS / H + 1].map((h) => moveStage(m, h * H, "air-defence"))).toEqual(["Waiting for aircraft", "Packing up", "In the air", "Setting up"]);
  });

  it("comes back with the same aircraft and the same way when the move is cancelled", () => {
    const w = sent(), m = move(w), t = m.leaveS + 4 * H;
    const b = move(ok(orderMoveBack(at(w, t), KOREA, sides)));
    expect(b).toMatchObject({ byAir: m.byAir, back: true, route: [...m.route!].reverse() });
    expect(progress(b, t)).toBeCloseTo(1 - progress(m, t), 9);
    expect(moveStage(b, t, "air-defence")).toBe("Flying back");
  });

  it("in 3D the aircraft flies; the battery does not drive over the sea", () => {
    const w = sent(), m = move(w), flying = at(w, m.leaveS + H);
    const s = { ...useUi.getState(), world: flying, deployment: flying.deployment, setup: GULF_EXAMPLE, specId: "thaad", specUnit: KOREA, specMission: null, specContact: null };
    expect(doingNow(s)?.act).toMatchObject({ kind: "fly", who: { id: m.byAir } });
  });

  it("a partner's aircraft come for a country without big ones, and a battery that drives has none", () => {
    const w = game(), road = move(ok(orderUnitMove(w, "USA:patriot-psab", "USA:al-udeid", sides, undefined, true)), "USA:patriot-psab");
    expect(road.byAir).toBeUndefined();
    const own = new Set(Object.values(w.deployment.units).filter((u) => u.equipment === "c-17a" || u.equipment === "c-5m").map((u) => u.country));
    const flown = Object.values(w.deployment.units).filter((u) => u.cls === "air-defence" && !own.has(u.country) && sides(u.mapId) === "A")
      .flatMap((u) => Object.values(w.deployment.bases).filter((b) => b.kind === "air" && distanceM(b, w.deployment.bases[u.base]!) > 2_000_000).map((b) => planMove(w.deployment, u.id, b.id, sides, true)))
      .filter((r) => r.ok && r.value.byAir);
    expect(flown.length).toBeGreaterThan(0);
    for (const r of flown) if (r.ok) expect(["c-17a", "c-5m"]).toContain(r.value.byAir);
  });
});
