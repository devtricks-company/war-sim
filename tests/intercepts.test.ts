import { beforeEach, describe, expect, it } from "vitest";
import { FORCES, GULF_EXAMPLE, sideOf } from "../src/data";
import { createGame, defend, distanceM, launch, missionAt, planLaunch, step, type Mission, type SideOf, type World } from "../src/sim";
import { aliveAt, interceptPlayer, planScene } from "../src/ui/interceptView";
import { missionDots } from "../src/ui/missionView";
import { useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const arrive = (m: Mission) => m.arriveS[m.targetIndex]!;

/** Missiles from a launcher unit at a base, aimed like the computer aims them. */
function salvo(unit: string, weapon: string, count: number, baseId: string, seed = 1): { w: World; m: Mission } {
  const w = createGame(seed, FORCES);
  const b = w.deployment.bases[baseId]!;
  const m0 = ok(planLaunch(w, { unit, weapon, count, target: { lat: b.lat, lon: b.lon } }, sides)).missions[0]!;
  const m = { ...m0, aim: { targetId: `base:${baseId}`, name: b.name, pos: { lat: b.lat, lon: b.lon }, weapon, weapons: count } };
  return { w: launch(w, { missions: [m], warnings: [], why: "" }), m };
}
const ATTACKS = [["IRN:mrbm-west", "ghadr", 10, "ISR:nevatim"], ["IRN:mrbm-west", "ghadr", 6, "USA:prince-sultan"], ["IRN:drones", "shahed-136", 8, "USA:al-udeid"]] as const;

describe("what the engine keeps of an air defence fight", () => {
  it.each(ATTACKS)("%s %s x%i at %s: every missile is accounted for, and the counts are those of the report", (unit, weapon, count, base) => {
    const { w, m } = salvo(unit, weapon, count, base);
    const r = defend(w, m, arrive(m), sides, new Map());
    const x = r.intercepts;
    const hits = x.groups.flatMap((g) => g.shots.filter((s) => s.hit).map((s) => s.threat));
    expect(new Set(hits).size).toBe(hits.length); // nothing is shot down twice
    expect(x.weapons).toBe(count);
    expect(count - x.failed.length - hits.length).toBe(r.through);
    const told = r.lines.reduce((n, l) => n + Number(/: (\d+) shots?, \d+ destroyed/.exec(l)?.[1] ?? 0), 0);
    expect(x.groups.flatMap((g) => g.shots).reduce((n, s) => n + s.fired, 0)).toBe(told);
    expect(told).toBeGreaterThan(0);
  });
});

describe("interceptors on the map", () => {
  it.each(ATTACKS)("%s %s x%i at %s: they fly from the launcher to the missile, inside the system's reach, before it arrives", (unit, weapon, count, base) => {
    const { w, m } = salvo(unit, weapon, count, base);
    const x = defend(w, m, arrive(m), sides, new Map()).intercepts;
    for (const speed of [1, 60, 600]) {
      const c = planScene(m, x, speed);
      expect(c.startS).toBeGreaterThanOrEqual(m.leaveS[0]!);
      expect(c.flights.length).toBeGreaterThan(0);
      for (const f of c.flights) {
        const g = x.groups.find((y) => y.equipment === c.groups[f.group]!.equipment && y.from === c.groups[f.group]!.from)!;
        expect(f.launchS).toBeGreaterThanOrEqual(c.startS);
        expect(f.launchS).toBeLessThan(f.meetS);
        expect(f.meetS).toBeLessThan(c.arriveS);
        if (g.layer !== "fighter") expect(distanceM(f.path[0]!, g.from)).toBeLessThan(1);
        expect(distanceM(f.path.at(-1)!, missionAt(m, f.meetS).position)).toBeLessThan(10);
        expect(distanceM(f.path.at(-1)!, g.from) / 1000).toBeLessThanOrEqual(g.reachKm + 1);
      }
      expect(aliveAt(c, c.startS)).toBe(count - x.failed.length);
      expect(aliveAt(c, c.arriveS - 0.001)).toBe(count - x.failed.length - c.kills.length);
      // On screen for at least a second, however fast the clock runs.
      const real = Math.max(...c.flights.map((f) => f.meetS - f.launchS)) / Math.min(speed, c.play);
      expect(real).toBeGreaterThan(1);
    }
  });
});

describe("following an attack on the map", () => {
  const show = (w: World, speed = 60, control: "A" | "B" = "A") =>
    useUi.setState({ world: w, deployment: w.deployment, setup: { ...GULF_EXAMPLE, control: { mode: control } }, war: null, turns: null, playing: true, speed, steppedAt: 0 });
  beforeEach(() => useUi.setState({ selectedMissionId: null, strike: null, draft: null, photoDraft: null }));

  /** Runs the clock and the map for some real seconds; gives what was drawn in each frame. */
  function run(frames: ReturnType<typeof interceptPlayer>, seconds: number, from = 0) {
    const out: { t: number; x: ReturnType<typeof frames>; rest: number }[] = [];
    for (let ms = from; ms < from + seconds * 1000; ms += 50) {
      const s = useUi.getState();
      if (s.playing && ms > from) { const w = step(s.world, s.speed * 0.05, sides); useUi.setState({ world: w, deployment: w.deployment, steppedAt: ms }); }
      const x = frames(useUi.getState(), ms);
      out.push({ t: useUi.getState().world.timeS, x, rest: missionDots(useUi.getState(), ms).filter((d) => d.id && !x.replaced.has(d.id)).length });
    }
    return out;
  }
  const interceptors = (x: ReturnType<ReturnType<typeof interceptPlayer>>) => x.dots.filter((d) => d.interceptor).length;

  it.each([60, 600])("at speed %i your interceptors rise before the missiles arrive, and end as the engine decides", (speed) => {
    const { w, m } = salvo("IRN:mrbm-west", "ghadr", 6, "USA:prince-sultan");
    const start = step(w, Math.floor(arrive(m) - 400), sides);
    show(start, speed);
    const seen = run(interceptPlayer(), 14);
    const first = seen.find((f) => interceptors(f.x) > 0)!;
    // The missiles they rise against are still on the map then (when the clock runs fast, the fight is played a little behind it).
    expect(first.x.dots.some((d) => d.id === m.id)).toBe(true);
    if (speed === 60) expect(first.t).toBeLessThan(arrive(m));
    expect(seen.filter((f) => interceptors(f.x) > 0).length * 0.05).toBeGreaterThan(1); // seconds on screen
    const real = useUi.getState().world.missions[m.id]!;
    expect(real.intercepts).toBeDefined();
    const plain = step(w, useUi.getState().world.timeS - w.timeS, sides);
    expect(real.intercepts).toEqual(plain.missions[m.id]!.intercepts); // looking ahead changed nothing
    const hits = Math.max(...seen.map((f) => new Set(f.x.drawing.bursts.filter((b) => b.kind === "hit").map((b) => `${b.lat}`)).size));
    expect(hits).toBeGreaterThan(0);
    expect(seen.some((f) => f.x.drawing.labels.some((l) => /Patriot|THAAD/.test(l.text)))).toBe(true);
    // Everything is gone afterwards.
    expect(seen.at(-1)!.x).toMatchObject({ dots: [], drawing: { trails: [], bursts: [], labels: [] } });
  });

  it("is drawn bigger than life on a wide map, and to scale when you zoom in before the first missile is met", () => {
    const { w, m } = salvo("IRN:mrbm-west", "ghadr", 6, "USA:prince-sultan");
    const x = defend(w, m, arrive(m), sides, new Map()).intercepts;
    const far = (km: number) => Math.max(...planScene(m, x, 60, km).flights.map((f) => distanceM(f.path[0]!, f.path.at(-1)!) / 1000));
    expect(far(4)).toBeGreaterThan(far(0));
    show(step(w, Math.floor(arrive(m) - 299), sides));
    useUi.setState({ playing: false });
    const frames = interceptPlayer();
    frames(useUi.getState(), 0, 4);
    frames(useUi.getState(), 50, 0.05);
    useUi.setState({ playing: true, steppedAt: 50 });
    let longest = 0;
    for (let ms = 100; ms < 6000; ms += 50) {
      const n = step(useUi.getState().world, 3, sides);
      useUi.setState({ world: n, deployment: n.deployment, steppedAt: ms });
      for (const t of frames(useUi.getState(), ms, 0.05).drawing.trails) longest = Math.max(longest, distanceM(t.points[0]!, t.points.at(-1)!) / 1000);
    }
    expect(longest).toBeGreaterThan(0);
    expect(longest).toBeLessThanOrEqual(far(0.05) + 1);
  });

  it("shows nothing of the enemy's air defence to the side that attacks", () => {
    const { w, m } = salvo("IRN:mrbm-west", "ghadr", 6, "USA:prince-sultan");
    show(step(w, Math.floor(arrive(m) - 200), sides), 60, "B");
    const seen = run(interceptPlayer(), 6);
    expect(seen.every((f) => f.x.dots.length === 0 && f.x.drawing.trails.length === 0 && f.x.drawing.labels.length === 0 && f.x.replaced.size === 0)).toBe(true);
    expect(seen[0]!.rest).toBeGreaterThan(0);
  });

  it("does not play attacks that were skipped over, and freezes with the clock", () => {
    const { w, m } = salvo("IRN:mrbm-west", "ghadr", 6, "USA:prince-sultan");
    show(w);
    const frames = interceptPlayer();
    run(frames, 0.2);
    const later = step(useUi.getState().world, 3600, sides);
    useUi.setState({ world: later, deployment: later.deployment, playing: false, steppedAt: 200 });
    expect(run(frames, 1, 200).every((f) => f.x.dots.length === 0 && f.x.drawing.bursts.length === 0)).toBe(true);

    show(step(w, Math.floor(arrive(m) - 90), sides));
    const f2 = interceptPlayer();
    run(f2, 1);
    useUi.setState({ playing: false });
    const held = run(f2, 1, 1000);
    expect(interceptors(held[0]!.x)).toBeGreaterThan(0);
    expect(held.at(-1)!.x.drawing).toEqual(held.at(-2)!.x.drawing);
  });

});
