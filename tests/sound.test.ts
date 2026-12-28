import { statSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { fromAfar, heardAfter } from "../src/audio/effects";
import { BPM, MIX, MOODS } from "../src/audio/music";
import { RADIO_LINES } from "../src/audio/radio-lines";
import { readSettings, SOUND_START } from "../src/audio/settings";
import { cuesBetween, moodOf } from "../src/ui/soundCues";
import { incomingAt, sidesOf, useUi } from "../src/ui/store";

const state = () => useUi.getState();
const war = () => { state().startWar("gulf-1", { player: "A", control: { mode: "countries", countries: ["414"] } }); state().beginWar(); };

describe("the volume settings", () => {
  it("start with sound on, and survive nonsense in the store", () => {
    expect(readSettings(null)).toEqual(SOUND_START);
    expect(readSettings("{broken")).toEqual(SOUND_START);
    expect(readSettings("null")).toEqual(SOUND_START);
    expect(readSettings('{"on":"yes","music":7,"radio":-1,"sounds":"loud"}')).toEqual(SOUND_START);
  });
  it("keep what the player chose", () => expect(readSettings('{"on":false,"music":0,"radio":0.3,"sounds":1}')).toEqual({ on: false, music: 0, radio: 0.3, sounds: 1 }));
});

describe("the radio calls", () => {
  it("follow each other in the recording without overlap, and the recording holds them all", () => {
    const all = Object.values(RADIO_LINES).flat().map(([at, len]) => [at, len] as const).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < all.length; i++) expect(all[i]![0]).toBeGreaterThanOrEqual(all[i - 1]![0] + all[i - 1]![1]);
    const end = all.at(-1)![0] + all.at(-1)![1];
    expect(statSync("public/audio/radio.mp3").size).toBeGreaterThan(end * 4000);
    for (const l of Object.values(RADIO_LINES).flat()) { expect(l[1]).toBeGreaterThan(0.5); expect(l[1]).toBeLessThan(6); expect(l[2]).toMatch(/[.!]$/); }
  });
});

describe("distance", () => {
  it("makes a sound later, quieter and duller", () => {
    expect(heardAfter(343)).toBeCloseTo(1);
    const near = fromAfar(30, 300), far = fromAfar(30, 4000);
    expect(far.gain).toBeLessThan(near.gain);
    expect(far.tone).toBeLessThan(near.tone);
  });
});

describe("the music", () => {
  it("has a mix and a speed for every mood, and drums only when it is serious", () => {
    for (const m of MOODS) { expect(BPM[m]).toBeGreaterThan(40); expect(Object.values(MIX[m]).some((v) => v > 0)).toBe(true); }
    expect(MIX.calm.drums).toBe(0);
    expect(MIX.combat.drums).toBeGreaterThan(MIX.tension.drums);
  });
});

describe("what is heard of a war", () => {
  beforeEach(war);
  it("the start of the war, then an alarm with the right call when an attack is on its way, and drums after the hits", () => {
    state().startWar("gulf-1", { player: "A", control: { mode: "countries", countries: ["414"] } });
    expect(moodOf(state(), 1e9)).toBe("quiet");
    const briefing = state();
    state().beginWar();
    expect(cuesBetween(briefing, state())).toEqual({ alarm: false, calls: ["start"] });
    expect(moodOf(state(), 1e9)).toBe("calm");
    const calls = new Set<string>();
    let alarms = 0;
    for (let i = 0; i < 14 * 4; i++) {
      const before = state();
      state().advanceTime(900);
      const c = cuesBetween(before, state());
      c.calls.forEach((x) => calls.add(x));
      if (c.alarm) { alarms++; expect(moodOf(state(), 1e9)).toBe("tension"); expect(["ballistic", "cruise", "drone", "aircraft", "boats", "torpedo"]).toContain(c.calls.find((x) => ["ballistic", "cruise", "drone", "aircraft", "boats", "torpedo"].includes(x))); }
    }
    expect(alarms).toBeGreaterThan(1);
    expect(calls.has("allstopped") || calls.has("impact") || calls.has("shiphit")).toBe(true);
    expect(moodOf(state(), 5)).toBe("combat");
  });
  it("nothing when time has not moved, and an alarm only for an attack that the player's side has seen", () => {
    expect(cuesBetween(state(), state())).toEqual({ alarm: false, calls: [] });
    const seen = () => new Set(incomingAt(state().world, "A", sidesOf(state().setup)).map((m) => m.id));
    let alarms = 0;
    for (let i = 0; i < 14; i++) {
      const before = state(), known = seen();
      state().advanceTime(1800);
      const { alarm } = cuesBetween(before, state());
      expect(alarm).toBe([...seen()].some((id) => !known.has(id)));
      if (alarm) alarms++;
    }
    expect(alarms).toBeGreaterThan(0);
  });
  it("silence for two players at one computer: a sound would tell the other one something", () => {
    const a = state();
    state().advanceTime(12 * 3600);
    const b = { ...state(), turns: { phase: "plan" } as never };
    expect(cuesBetween({ ...a, turns: { phase: "plan" } as never }, b)).toEqual({ alarm: false, calls: [] });
  });
});
