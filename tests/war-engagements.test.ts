import { beforeAll, describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID } from "../src/data";
import { Wardrobe } from "../src/render/model3d/film/cut";
import { filmOf } from "../src/render/model3d/film/films";
import { missionEndS, type Mission, type World } from "../src/sim";
import type { EngagementState } from "../src/ui/engagements";
import { decided, LIVE, lineUp } from "../src/ui/live";
import { useUi } from "../src/ui/store";
import { goingOn, warEngagements, type Fight } from "../src/ui/warEngagements";
import { checkFilm } from "./film-check";

const state = () => useUi.getState();
const ENEMIES = ["IRN", "YEM", "IRQ", "LBN"];
/** Each step of the clock of a day and a half: what was new, and whether the quick look saw it. */
const steps: { news: Fight[]; quick: boolean; t: number }[] = [];
const ever = new Map<string, Fight>();
let nows: ReturnType<typeof goingOn>[] = [];

/** The player leads Kuwait and sees what the coalition sees. The clock runs as at 1 hour a second: six minutes a step. */
beforeAll(() => {
  state().startWar("gulf-1", { player: "A", control: { mode: "countries", countries: ["414"] } });
  state().beginWar();
  const known = new Set<string>();
  for (let i = 0; i < 360; i++) {
    const before = state().world;
    state().advanceTime(360);
    const news = warEngagements(state()).filter((f) => !known.has(f.id));
    for (const f of news) { known.add(f.id); ever.set(f.id, f); }
    steps.push({ news, quick: decided(before, state().world), t: state().world.timeS });
    if (i % 12 === 0) nows.push(goingOn(state()));
  }
}, 300_000);

const missions = (): Mission[] => Object.values(state().world.missions);
const last = (m: Mission): Mission => missions().find((c) => c.parent === m.id && c.aim) ?? m;
const sum = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0);

describe("every engagement of the war", () => {
  it("is found at the very step of the clock that decided it, once, and never again", () => {
    expect(ever.size).toBeGreaterThan(30);
    for (const { news, quick, t } of steps) for (const f of news) {
      expect(quick, `${f.id} ${f.title}`).toBe(true);
      expect(f.s, f.id).toBeLessThanOrEqual(t);
      expect(t - f.s, f.title).toBeLessThanOrEqual(360 + 300); // decided at the five-minute tick after it arrived
    }
    expect(sum(steps.map((x) => x.news.length))).toBe(ever.size);
  });
  it("covers strikes, attacks on own bases, and aircraft shot down on both sides, each in one film", () => {
    const all = [...ever.values()], attacks = all.flatMap((f) => (f.act.kind === "attack" ? [f.act] : []));
    expect(attacks.some((a) => a.theirs && a.guards.length && a.stopped > 0)).toBe(true);
    expect(attacks.some((a) => !a.theirs && a.hits > 0)).toBe(true);
    expect(all.some((f) => f.act.kind === "defend" && EQUIPMENT_BY_ID.get(f.act.threat.id)?.kind !== "missile")).toBe(true);
    // Every strike of the coalition and every attack on it that was decided is in exactly one of them.
    const count = new Map<string, number>();
    for (const f of all) if (f.act.kind === "attack" || f.act.kind === "torpedo") for (const id of f.of) count.set(id, (count.get(id) ?? 0) + 1);
    let n = 0;
    for (const m of missions()) {
      if (!m.aim || m.parent || m.cancelled || m.cargo || m.kind === "tanker" || !last(m).result || last(m).aim!.weapons < 1 || (m.lost && m.lost.s < m.arriveS[m.targetIndex]! && last(m) === m)) continue;
      if (m.side === "B" && !m.aim.targetId.startsWith("base:")) continue;
      expect(count.get(m.id), `${m.id} ${m.name}`).toBe(1); n++;
    }
    expect(n).toBeGreaterThan(40);
  });
  it("adds up to the numbers of the war", () => {
    for (const f of ever.values()) {
      if (f.act.kind !== "attack" || !f.of.length) continue;
      const a = f.act, l = f.of.map((id) => last(state().world.missions[id]!));
      expect(a.stopped + a.hits + a.missed + a.lost, f.title).toBe(a.fired);
      expect(a.fired, f.title).toBe(sum(l.map((m) => m.aim!.weapons)));
      expect(sum(a.volleys.map((v) => v.fired)), f.title).toBe(a.fired);
      expect(sum(a.guards.map((g) => g.down)), f.title).toBe(sum(l.map((m) => sum((m.intercepts?.groups ?? []).map((g) => g.shots.filter((x) => x.hit).length)))));
      expect(sum(a.guards.map((g) => g.fired)), f.title).toBe(sum(l.map((m) => sum((m.intercepts?.groups ?? []).map((g) => sum(g.shots.map((x) => x.fired)))))));
    }
  });
  it("makes a film that shows the whole fight: what comes in, who shoots at it, and what is hit", () => {
    const w = new Wardrobe();
    for (const f of ever.values()) {
      const film = filmOf(f.act, w), names = film.cuts.map((c) => c.name);
      checkFilm(film, `${f.id}, ${f.title}`);
      expect(film.loop, f.title).toBe(false);
      expect(sum(film.cuts.map((c) => c.length)), f.title).toBeLessThan(60);
      expect(`${f.title} ${f.result}`).not.toMatch(/undefined|NaN|@|__|null/);
      if (f.act.kind !== "attack") continue;
      if (f.act.theirs) expect(names[0], f.title).toBe("Coming in"); else expect(names.some((x) => x === "Weapons away" || x === "Launch"), f.title).toBe(true);
      expect(names.includes("On target"), f.title).toBe(f.act.hits + f.act.missed > 0);
      if (f.act.theirs && f.act.stopped > 0) expect(names, f.title).toContain("Hit");
    }
    w.dispose();
  }, 300_000);
  it("tells of an enemy attack only what the player's side knows", () => {
    for (const f of ever.values()) {
      if (f.act.kind !== "attack" || !f.act.theirs) continue;
      // Who fired it, and from where, is not told: only the weapons that were seen coming in.
      for (const v of f.act.volleys) expect(v.who.id, f.title).toBe(v.weapon);
      for (const id of f.of) { const m = state().world.missions[id]!, b = state().world.deployment.bases[m.aim!.targetId.slice(5)]!; expect(ENEMIES, f.title).not.toContain(b.country); }
    }
  });
});

describe("what goes on between engagements", () => {
  it("always has something to look at, and its film goes with the war", () => {
    const w = new Wardrobe(), seen = new Set<string>();
    for (const l of nows) {
      expect(l.length).toBeGreaterThan(0);
      expect(new Set(l.map((d) => d.id)).size).toBe(l.length);
      for (const d of l) { expect(d.text).not.toMatch(/undefined|NaN|@|__|null/); if (seen.has(d.act.kind)) continue; seen.add(d.act.kind); checkFilm(filmOf(d.act, w), d.text); }
    }
    expect(seen.size).toBeGreaterThan(3);
    w.dispose();
  }, 120_000);
  it("shows enemy weapons only when the warning of the player's side has them", () => {
    for (const l of nows) for (const d of l) if (d.act.kind === "cruise" && ENEMIES.includes(d.act.weapon.country)) expect(d.text).toMatch(/^Enemy: /);
    const s: EngagementState = state(), flying = missions().filter((m) => m.side === "B" && m.kind === "flight" && missionEndS(m) > s.world.timeS);
    for (const m of flying) expect(goingOn(s).some((d) => d.id.includes(m.id)), m.id).toBe(false);
  });
});

describe("the line of engagements that wait", () => {
  const x = (key: string, s: number, weight: number) => ({ key, s, weight });
  it("keeps the greatest when there are too many, and shows them in the order they happened", () => {
    const news = [x("a", 10, 1), x("b", 20, 5), x("c", 30, 3), x("d", 40, 7), x("e", 50, 5), x("f", 60, 1)];
    expect(lineUp([], news).map((y) => y.key)).toEqual(["b", "c", "d", "e"]);
    expect(lineUp([], news)).toHaveLength(LIVE.most);
    expect(lineUp([x("d", 40, 7)], [x("d", 40, 7), x("g", 70, 2)]).map((y) => y.key)).toEqual(["d", "g"]);
  });
  it("sees nothing new when nothing was decided", () => {
    const w: World = state().world;
    expect(decided(w, w)).toBe(false);
    expect(decided(w, { ...w, timeS: w.timeS + 60 })).toBe(false);
  });
});
