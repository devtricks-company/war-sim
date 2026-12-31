import { beforeAll, describe, expect, it } from "vitest";
import { EQUIPMENT_BY_ID } from "../src/data";
import { Wardrobe } from "../src/render/model3d/film/cut";
import { filmOf } from "../src/render/model3d/film/films";
import type { Mission } from "../src/sim";
import { doingNow, engagementsOf, type Engagement, type EngagementState } from "../src/ui/engagements";
import { knownType } from "../src/ui/intelView";
import { useUi } from "../src/ui/store";
import { checkFilm } from "./film-check";

const state = () => useUi.getState();
/** The state with one item open. */
const open = (x: Partial<Pick<EngagementState, "specId" | "specUnit" | "specMission" | "specContact">>): EngagementState => ({ ...state(), specId: null, specUnit: null, specMission: null, specContact: null, ...x });
const sideA = new Set<string>();
const ownUnits = () => Object.values(state().world.deployment.units).filter((u) => sideA.has(u.country));
let all: { unit: string; list: Engagement[] }[] = [];

/** A day and a half of war in which both sides attack; the player leads Kuwait and sees what the coalition sees. */
beforeAll(() => {
  state().startWar("gulf-1", { player: "A", control: { mode: "countries", countries: ["414"] } });
  state().beginWar();
  for (let i = 0; i < 9; i++) state().advanceTime(4 * 3600);
  for (const c of ["USA", "ISR", "SAU", "ARE", "QAT", "BHR", "OMN", "KWT", "JOR"]) sideA.add(c);
  all = ownUnits().map((u) => ({ unit: u.id, list: engagementsOf(open({ specId: u.equipment, specUnit: u.id })) }));
}, 300_000);

const missionOf = (e: Engagement): Mission => state().world.missions[e.id.split(":")[0]!]!;
const last = (m: Mission): Mission => Object.values(state().world.missions).find((c) => c.parent === m.id && c.aim) ?? m;

describe("what an item did in the war", () => {
  it("finds strikes, interceptions, losses and refuelling, newest first and never from the future", () => {
    const kinds = new Set(all.flatMap((x) => x.list.map((e) => e.act.kind)));
    for (const k of ["strike", "defend", "struck", "look"] as const) expect(kinds, k).toContain(k);
    for (const { unit, list } of all) {
      expect(new Set(list.map((e) => e.id)).size, unit).toBe(list.length);
      list.forEach((e, i) => {
        expect(e.s, e.id).toBeLessThanOrEqual(state().world.timeS);
        if (i) expect(e.s, e.id).toBeLessThanOrEqual(list[i - 1]!.s);
        expect(`${e.title} ${e.result}`).not.toMatch(/undefined|NaN|@|__|null/);
      });
    }
  });
  it("shows the numbers of the war: every weapon hit, missed, was shot down or failed", () => {
    let n = 0;
    for (const { list } of all) for (const e of list) {
      if (e.act.kind === "strike" && !e.act.underway && e.id.endsWith(":strike")) {
        const a = e.act, m = last(missionOf(e)), stopped = (m.intercepts?.groups ?? []).reduce((x, g) => x + g.shots.filter((s) => s.hit).length, 0);
        expect(a.stopped + a.hits + a.missed + (a.lost ?? 0), `${e.id} ${e.title}`).toBe(a.fired);
        expect(a.fired, e.id).toBe(m.aim!.weapons);
        expect(a.stopped, e.id).toBe(Math.min(stopped, a.fired));
        if ((m.report?.hits ?? 0) <= a.fired - a.stopped) expect(a.hits, e.id).toBe(m.report?.hits ?? 0);
        n++;
      }
      if (e.id.endsWith(":fight")) continue; // fighters on patrol: tests/cap.test.ts
      if (e.act.kind === "defend" && e.id.includes(":down:")) {
        // An enemy aircraft that this battery shot down.
        const m = missionOf(e);
        expect(m.side, e.id).toBe("B");
        expect([...(m.downed ?? []), ...(m.lost ? [m.lost] : [])].filter((d) => d.why === e.result), e.id).toHaveLength(e.act.down);
        expect(e.result, e.id).toContain(EQUIPMENT_BY_ID.get(e.act.who.id)!.name);
        n++;
      } else if (e.act.kind === "defend") {
        const m = last(missionOf(e)), g = m.intercepts!.groups.find((x) => `${missionOf(e).id}:def:${x.key}` === e.id)!;
        expect([e.act.threats, e.act.down, e.act.fired], e.id).toEqual([g.shots.length, g.shots.filter((x) => x.hit).length, g.shots.reduce((x, y) => x + y.fired, 0)]);
        n++;
      }
    }
    expect(n).toBeGreaterThan(20);
  });
  it("makes a film of every kind of engagement, with the item in it", () => {
    const w = new Wardrobe(), seen = new Set<string>();
    for (const { unit, list } of all) for (const e of list) {
      const id = state().world.deployment.units[unit]!.equipment, key = `${e.act.kind}:${id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const film = filmOf(e.act, w);
      checkFilm(film, `${e.id}, ${e.title}`);
      expect(film.cuts.some((c) => c.actors.some((a) => a.id === id)), `${id} in "${e.title}"`).toBe(true);
    }
    for (const u of ownUnits()) {
      const now = doingNow(open({ specId: u.equipment, specUnit: u.id })), key = now && `${now.act.kind}:${u.equipment}`;
      if (!now || seen.has(key!)) continue;
      seen.add(key!);
      const film = filmOf(now.act, w);
      checkFilm(film, `${u.id}, ${now.text}`);
      expect(film.loop, now.text).toBe(true);
    }
    expect(seen.size).toBeGreaterThan(25);
    w.dispose();
  }, 300_000);
  it("counts a weapon wherever it was fired, and a type over all its own units", () => {
    const one = all.find((x) => x.list.some((e) => e.act.kind === "defend"))!, id = state().world.deployment.units[one.unit]!.equipment, type = engagementsOf(open({ specId: id }));
    expect(type.length).toBeGreaterThanOrEqual(Math.min(40, one.list.filter((e) => e.act.kind === "defend").length));
    const strike = all.flatMap((x) => x.list).find((e) => e.act.kind === "strike" && EQUIPMENT_BY_ID.get(e.act.weapon)?.kind === "missile")!;
    if (strike.act.kind !== "strike") throw new Error("a strike");
    expect(engagementsOf(open({ specId: strike.act.weapon })).length).toBeGreaterThan(0);
  });
});

describe("what the player's side does not know stays hidden", () => {
  it("says nothing about enemy units", () => {
    const theirs = Object.values(state().world.deployment.units).filter((u) => ["IRN", "YEM", "IRQ", "LBN"].includes(u.country));
    expect(theirs.length).toBeGreaterThan(20);
    for (const u of theirs) { const s = open({ specId: u.equipment, specUnit: u.id }); expect(engagementsOf(s), u.id).toEqual([]); expect(doingNow(s), u.id).toBeNull(); }
  });
  it("shows an enemy flight only in the air, without its target or its weapon", () => {
    const w = state().world;
    let n = 0;
    for (const m of Object.values(w.missions).filter((x) => x.side === "B" && x.aim)) {
      const s = open({ specId: m.equipment, specMission: m.id }), now = doingNow({ ...s, world: { ...w, timeS: m.leaveS[0]! + 60 } });
      expect(engagementsOf(s), m.id).toEqual([]);
      if (!now) continue;
      n++;
      expect(JSON.stringify(now), m.id).not.toContain(m.aim!.name);
      if (now.act.kind === "fly") expect(now.act.weapon, m.id).toBeNull(); else expect(now.act.kind, m.id).toBe("cruise");
    }
    expect(n).toBeGreaterThan(5);
  });
  it("shows of an enemy group only the own strikes on it, and nothing before it is identified", () => {
    const contacts = Object.values(state().world.intel.A.contacts);
    let struck = 0;
    for (const c of contacts) {
      const list = engagementsOf(open({ specId: knownType(c), specContact: c.id }));
      expect(doingNow(open({ specId: knownType(c), specContact: c.id })), c.id).toBeNull();
      if (!knownType(c)) { expect(list, c.id).toEqual([]); continue; }
      for (const e of list) { struck++; const m = missionOf(e); expect(m.side, e.id).toBe("A"); expect(m.aim!.targetId, e.id).toBe(c.id); }
    }
    expect(struck).toBeGreaterThan(0);
  });
});
