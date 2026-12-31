import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { EQUIPMENT, WORLD } from "../src/data";
import { GROUND_LAND, GROUND_PICTURE, GROUND_PLACES } from "../src/data/ground-list";
import { CLIP, makeClip, threatOffset, togetherWith } from "../src/render/base3d/clip";
import { groundPlace, unpackMask, type LandFile } from "../src/render/base3d/land";
import { isShipModel, modelFor } from "../src/render/base3d/models";
import { sunAt } from "../src/render/base3d/sky";
import type { Mission } from "../src/sim";
import { baseNear, canWatch, clipOf, clockOf, shownPlace, weatherAt } from "../src/ui/placeView";
import { useUi } from "../src/ui/store";

const state = () => useUi.getState();
const missions = () => Object.values(state().world.missions);

/** A day of war with only Kuwait's forces in the player's hands, so that both sides attack. */
beforeAll(() => {
  state().startWar("gulf-1", { player: "A", control: { mode: "countries", countries: ["414"] } });
  state().beginWar();
  for (let i = 0; i < 5; i++) state().advanceTime(4 * 3600);
});

describe("the ground of the bases", () => {
  it("has a place for every base on land (army groups at a front move about, so they have none), and its files are there", () => {
    const missing = WORLD.forces.flatMap((f) => f.bases).filter((b) => !b.atSea && b.kind !== "front" && groundPlace(b.lat, b.lon) < 0).map((b) => b.id);
    expect(missing).toEqual([]);
    const perPicture = GROUND_PICTURE.across ** 2;
    for (let i = 0; i < Math.ceil(GROUND_PLACES.length / perPicture); i++) expect(existsSync(`public/ground/pictures-${i}.jpg`)).toBe(true);
    for (let i = 0; i < Math.ceil(GROUND_PLACES.length / GROUND_LAND.perFile); i++) expect(existsSync(`public/ground/land-${i}.json`)).toBe(true);
  });
  it("finds nothing at a place far from any base", () => expect(groundPlace(-45, -140)).toBe(-1));
  it("unpacks land and water, and every mask fills its square", () => {
    expect([...unpackMask([1, 2, 1], 2)]).toEqual([0, 1, 1, 0]);
    let n = 0;
    for (let i = 0; i < Math.ceil(GROUND_PLACES.length / GROUND_LAND.perFile); i++) {
      const list = JSON.parse(readFileSync(`public/ground/land-${i}.json`, "utf8")) as LandFile[];
      n += list.length;
      for (const p of list) {
        expect(p.height.data.length).toBe(Math.ceil(GROUND_LAND.grid ** 2 / 3) * 4);
        for (const [runs, side] of p.water ? ([[p.water.near, GROUND_LAND.near], [p.water.far, GROUND_LAND.far]] as const) : []) expect(runs.reduce((a, b) => a + b, 0)).toBe(side * side);
      }
    }
    expect(n).toBe(GROUND_PLACES.length);
  });
});

describe("the shapes", () => {
  it("every type of equipment has a solid shape with real numbers in it", () => {
    for (const e of EQUIPMENT) {
      const m = modelFor(e.id, "grey", true), p = m.geometry.getAttribute("position");
      expect(p.count, e.id).toBeGreaterThan(10);
      expect([...p.array].every(Number.isFinite), e.id).toBe(true);
      expect(m.length, e.id).toBeGreaterThan(0.5);
      expect(m.length, e.id).toBeLessThan(360);
    }
    expect(isShipModel("nimitz")).toBe(true);
    expect(isShipModel("f-15e")).toBe(false);
  });
});

describe("the sun", () => {
  it("is high at noon, below the ground at midnight, and in the east in the morning", () => {
    const doha = { lat: 25, day: 354, cloudy: false };
    expect(sunAt({ ...doha, hour: 12 }).alt).toBeCloseTo(90 - 25 - 23.4, 0);
    expect(sunAt({ ...doha, hour: 0 }).alt).toBeLessThan(-60);
    const morning = sunAt({ ...doha, hour: 8 });
    expect(morning.az).toBeGreaterThan(90);
    expect(morning.az).toBeLessThan(180);
    expect(clockOf(23.999)).toBe("00:00");
    expect(weatherAt(state().world, { lat: 25, lon: 51 }, 6 * 3600).hour).toBeCloseTo(6.4, 1);
  });
});

/** What the war wrote down about an attack: weapons, broken down on the way, shot down, got through and hit. */
function told(all: readonly Mission[]) {
  let sent = 0, failed = 0, down = 0, hits = 0;
  for (const { mission: m, child } of all.map((m) => ({ mission: m, child: missions().find((x) => x.parent === m.id && x.intercepts) }))) {
    const x = child?.intercepts ?? m.intercepts;
    sent += Math.max(1, x?.weapons ?? child?.count ?? (m.kind === "missile" ? m.count : m.aim!.weapons));
    failed += x?.failed.length ?? 0;
    down += new Set((x?.groups ?? []).flatMap((g) => g.shots.filter((s) => s.hit).map((s) => s.threat))).size;
    hits += m.report?.hits ?? 0;
  }
  return { sent, failed, down, hits };
}
const watchable = () => missions().filter(canWatch);
const nameOf = (m: Mission) => shownPlace(state(), m.aim!.targetId, m)?.name ?? "target";

describe("an attack to watch", () => {
  it("there are strikes and attacks of both sides in a day of war", () => {
    expect(watchable().filter((m) => m.side === "A").length).toBeGreaterThan(5);
    expect(watchable().filter((m) => m.side === "B").length).toBeGreaterThan(5);
  });
  it("shows as many shot down and as many hits as the war decided", () => {
    let whole = 0;
    for (const m of watchable()) {
      const c = clipOf(state(), m, nameOf(m));
      if (!c) continue;
      const t = told(togetherWith(m, missions()).map((s) => s.mission)), count = (f: string) => c.threats.filter((x) => x.fate === f).length;
      if (t.sent - t.failed > CLIP.maxThreats) { expect(c.threats.length).toBeLessThanOrEqual(CLIP.maxThreats + 8); expect(c.note).not.toBeNull(); continue; }
      whole++;
      expect(c.threats.length, m.id).toBe(t.sent - t.failed);
      expect(count("down"), m.id).toBe(t.down);
      expect(count("hit"), m.id).toBe(Math.min(t.hits, t.sent - t.failed - t.down));
    }
    expect(whole).toBeGreaterThan(20);
  });
  it("keeps its timetable: launch before meeting, everything inside the clip, one voice at a time", () => {
    for (const m of watchable()) {
      const c = clipOf(state(), m, nameOf(m));
      if (!c) continue;
      expect(c.length).toBeLessThan(75);
      for (const s of c.shots) { const t = c.threats[s.threat]!; expect(s.launch).toBeGreaterThanOrEqual(0); expect(s.meet).toBeGreaterThan(s.launch); expect(s.meet).toBeLessThanOrEqual(t.t); }
      for (const t of c.threats) { expect(t.t).toBeLessThan(c.length); if (t.fate === "down") expect(t.downAt).toBeLessThan(t.t); }
      for (let i = 1; i < c.lines.length; i++) expect(c.lines[i]!.t).toBeGreaterThan(c.lines[i - 1]!.t + 0.8);
    }
  });
  it("is the same every time it is watched", () => {
    const m = watchable()[0]!;
    expect(clipOf(state(), m, "x")).toEqual(clipOf(state(), m, "x"));
    expect(makeClip({ salvos: [], at: { lat: 0, lon: 0 }, atSea: false, own: false, title: "x" })).toBeNull();
  });
  it("weapons end where they aim, and ballistic ones come from high up", () => {
    expect(Math.hypot(...threatOffset("ballistic", 40, 0))).toBeCloseTo(0, 6);
    expect(threatOffset("ballistic", 90, 10)[1]).toBeGreaterThan(8000);
    expect(threatOffset("cruise", 90, 5)[0]).toBeGreaterThan(1000);
    expect(threatOffset("torpedo", 0, 5)[1]).toBeLessThan(0);
  });
});

describe("what the 3D view gives away", () => {
  it("shows at an enemy base only what reconnaissance saw there", () => {
    const s = state(), intel = s.world.intel.A;
    let unknown = 0;
    for (const b of Object.values(s.world.deployment.bases)) {
      if (b.country !== "IRN") continue;
      const p = shownPlace(s, `base:${b.id}`), seen = intel.contacts[`base:${b.id}`]?.contents ?? [];
      if (!p) { expect(b.atSea).toBe(true); continue; }
      expect(p.known).toBe(false);
      expect(p.spec.units).toEqual(seen.map((x) => ({ equipment: x.equipment, count: x.count })));
      if (!seen.length) unknown++;
    }
    expect(unknown).toBeGreaterThan(0);
  });
  it("does not put the enemy's batteries where they stand: their interceptors come from out of sight", () => {
    const m = watchable().find((x) => x.side === "B" && (clipOf(state(), x, "x")?.shots.length ?? 0) > 3)!;
    const as = (own: boolean) => makeClip({ salvos: [{ mission: m }], at: m.aim!.pos, atSea: false, own, title: "x" })!;
    for (const s of as(true).shots) expect(Math.hypot(...s.from!)).toBeCloseTo(5200, 0);
    expect(as(false).shots.map((s) => s.from)).not.toEqual(as(true).shots.map((s) => s.from));
  });
  it("shows an empty field when a strike found nobody there", () => {
    // A real strike on a group; whether this war has one that found nobody depends on every rule of the engine, so the test says so itself.
    const real = watchable().find((x) => x.side === "A" && x.report && x.aim!.targetId.startsWith("grp:"))!;
    const m: Mission = { ...real, report: { ...real.report!, missed: "Nobody was there.", hits: 0, parts: [], destroyed: [], damaged: [] } };
    const p = shownPlace(state(), m.aim!.targetId, m)!;
    expect(p.spec.units).toEqual([]);
    expect(p.at).toEqual(m.aim!.pos);
  });
  it("offers the base under the map's middle, and none over open desert", () => {
    expect(baseNear(state(), { lat: 25.117, lon: 51.315 }, 4)).toMatch(/al-udeid/);
    expect(baseNear(state(), { lat: 20.5, lon: 50.5 }, 4)).toBeNull();
  });
});
