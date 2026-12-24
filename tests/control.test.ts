import { beforeEach, describe, expect, it } from "vitest";
import { EMPTY_SETUP, FORCES, GULF_CAMPAIGN, GULF_EXAMPLE, campaignFor, isControlled, sideOf } from "../src/data";
import { createGame, replay, suggestPackage, targetFromBase, type SideOf } from "../src/sim";
import { visibleSides } from "../src/ui/deployView";
import { enemyTrackDots } from "../src/ui/intelView";
import { aiCountriesOf, decodeWar, encodeWar, enemyMissionName, incomingAt, intelSideOf, useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const RED = ["IRN", "IRQ", "LBN", "YEM"];
const [USA, ISR] = GULF_EXAMPLE.A.countries as [string, string];
const IRN = GULF_EXAMPLE.B.countries[0]!;
const st = () => useUi.getState();
const fire = (base: string) => { st().addStrikeTargetById(`base:${base}`); expect(st().strike?.plan?.ok).toBe(true); st().launchStrike(); };

beforeEach(() => {
  const w = createGame(1, FORCES);
  useUi.setState({ world: w, deployment: w.deployment, setup: EMPTY_SETUP, war: null, turns: null, welcome: true, strike: null, draft: null, photoDraft: null, notice: null, playing: false });
  Object.defineProperty(globalThis, "location", { value: { origin: "http://x", pathname: "/", hash: "" }, configurable: true });
});

describe("who commands what", () => {
  it("the computer plays every country in the war that nobody commands, and nothing while a side is empty", () => {
    const set = (control: typeof GULF_EXAMPLE.control) => aiCountriesOf({ setup: { ...GULF_EXAMPLE, control }, turns: null });
    expect(set({ mode: "A" })).toEqual(RED);
    expect(set({ mode: "both" })).toEqual([]);
    expect(set({ mode: "countries", countries: [USA, IRN] })).toEqual(FORCES.map((f) => f.id).filter((x) => x !== "USA" && x !== "IRN").sort());
    expect(aiCountriesOf({ setup: { ...GULF_EXAMPLE, B: { ...GULF_EXAMPLE.B, countries: [] } }, turns: null })).toEqual([]);
  });

  it("a war can be played as the other side, with that side's briefing, goals and view", () => {
    st().startWar("gulf-1", { player: "B", control: { mode: "B" } });
    expect(st().world.ai).toEqual(FORCES.map((f) => f.id).filter((x) => !RED.includes(x)).sort());
    expect(intelSideOf(st())).toBe("B");
    expect(st().war!.status.goals.filter((g) => g.enemy)).toHaveLength(2);
    expect(st().war!.campaign.goals.find((g) => g.kind === "defend")!.count).toBe(12); // more bases when a person fires
    st().startWar("gulf-1");
    expect(st().war!.campaign.player).toBe("B"); // "Start again" keeps who you command
  });

  it("the ordinary war is unchanged: you command side A, the computer side B, limit six bases", () => {
    st().startWar("gulf-1", { player: "A", control: { mode: "A" } });
    expect(st().world.ai).toEqual(RED);
    expect(st().war!.campaign.goals).toEqual(GULF_CAMPAIGN.goals);
    expect(campaignFor(GULF_CAMPAIGN, "A", { mode: "A" }).goals).toEqual(GULF_CAMPAIGN.goals);
  });

  it("in a war you can take over and hand over countries of your side, always keep one, and the replay knows", () => {
    st().startWar("gulf-1", { player: "A", control: { mode: "countries", countries: [USA] } });
    st().beginWar();
    expect(st().world.ai).toContain("ISR");
    st().toggleCountryControl(USA);
    expect(isControlled(st().setup, USA)).toBe(true); // the last one stays yours
    expect(st().notice?.text).toMatch(/at least one/);
    st().toggleCountryControl(IRN);
    expect(isControlled(st().setup, IRN)).toBe(false);
    st().advanceTime(3 * 3600);
    st().toggleCountryControl(ISR);
    expect(st().world.ai).not.toContain("ISR");
    st().hideLaunchers(["IRN:mrbm-west"], true); // not yours
    expect(st().world.cover?.["IRN:mrbm-west"]?.sinceS ?? -1).not.toBe(st().world.timeS);
    st().setFireMode(["USA"], "save");
    st().advanceTime(5 * 3600);
    const w = st().war!;
    expect(w.orders.map((o) => o.kind)).toEqual(["control", "fire"]);
    const again = replay(w.snaps[0]!, w.orders, st().world.timeS, sides);
    expect(again.damage).toEqual(st().world.damage);
    expect(Object.keys(again.missions)).toEqual(Object.keys(st().world.missions));
    expect(again.ai).toEqual(st().world.ai);
  });

  it("commanding countries on both sides shows both, and lets you switch reports", () => {
    useUi.setState({ setup: { ...GULF_EXAMPLE, control: { mode: "countries", countries: [USA, IRN] } }, intelView: "B" });
    expect(visibleSides(st().setup).size).toBe(2);
    expect(intelSideOf(st())).toBe("B");
  });

  it("the sides stay fixed during a war", () => {
    st().startWar("gulf-1", { player: "A", control: { mode: "A" } });
    st().assignCountry(IRN, "A");
    expect(sideOf(st().setup, IRN)).toBe("B");
  });
});

describe("two players taking turns", () => {
  const start = (hours = 3) => { st().startWar("gulf-1", { player: "A", control: { mode: "A" }, turnHours: hours }); st().beginWar(); };
  const ready = () => { while (st().turns && st().turns!.phase !== "plan") st().turnReady(); };

  it("covers the screen at each change, and runs the clock only after both have planned", () => {
    start(3);
    expect(st().world.ai).toEqual([]);
    expect(st().turns).toMatchObject({ who: "A", phase: "cover", round: 1 });
    st().endTurn();
    expect(st().turns!.who).toBe("A"); // nothing happens behind the cover
    ready();
    expect([...visibleSides(st().setup)]).toEqual(["A"]);
    st().advanceTime(3600); st().setPlaying(true);
    expect(st().world.timeS).toBe(0);
    expect(st().playing).toBe(false);
    st().endTurn();
    expect(st().turns).toMatchObject({ who: "B", phase: "cover", round: 1 });
    expect(st().world.timeS).toBe(0);
    ready();
    expect([...visibleSides(st().setup)]).toEqual(["B"]);
    expect(st().war!.status.goals.some((g) => g.enemy)).toBe(true);
    st().endTurn();
    expect(st().turns).toMatchObject({ who: "A", phase: "cover", round: 2, sinceS: 0 });
    expect(st().world.timeS).toBe(3 * 3600);
  });

  it("keeps the first player's plans secret from the second", () => {
    start(3); ready();
    fire("IRN:kermanshah");
    expect(Object.keys(st().world.missions).length).toBeGreaterThan(0);
    st().endTurn(); ready();
    expect(st().strike).toBeNull();
    expect(st().notice).toBeNull();
    expect(incomingAt(st().world, "B", sides)).toEqual([]);
    expect(enemyTrackDots(st(), st().world.timeS)).toEqual([]);
    // Orders for the other side's units are refused.
    const mine = Object.values(st().deployment.units).find((u) => u.country === "USA" && u.cls === "aircraft")!;
    st().startDraft(mine.id, "flight");
    expect(st().draft).toBeNull();
  });

  it("names enemy attacks by what came and where, not by the enemy's own plan", () => {
    start(3); ready(); st().endTurn(); ready();
    fire("QAT:al-udeid");
    st().endTurn(); ready();
    const m = Object.values(st().world.missions).find((x) => x.side === "B" && x.result)!;
    expect(enemyMissionName(m)).toMatch(/^\d+ × .+ at Al Udeid Air Base$/);
  });

  it("ends for both at once, opens both sides, and the link replays it", () => {
    start(12);
    for (let i = 0; i < 20 && st().war!.phase === "playing"; i++) { ready(); if (i === 0) fire("IRN:kermanshah"); st().endTurn(); }
    expect(st().war!.phase).toBe("ended");
    expect(st().turns).toBeNull();
    expect(visibleSides(st().setup).size).toBe(2);
    expect(st().war!.status.outcome).toBe("defeat"); // the attacker ran out of time
    const code = st().shareLink()!.split("#war=")[1]!;
    const { damage } = st().world;
    const status = st().war!.status;
    expect(decodeWar(code)).toMatchObject({ two: 12, ai: [] });
    st().loadShared(code);
    expect(st().world.damage).toEqual(damage);
    expect(st().war!.status).toEqual(status);
    expect(st().turns).toBeNull();
  });

  it("works in free play too, and can be stopped", () => {
    st().startTurns(1);
    expect(st().turns).toBeNull(); // two coalitions are needed first
    st().loadExample(); st().startTurns(1); ready(); st().endTurn(); ready(); st().endTurn();
    expect(st().world.timeS).toBe(3600);
    ready(); st().stopTurns();
    expect(st().turns).toBeNull();
    expect(st().setup.control).toEqual({ mode: "A" });
  });
});

describe("shared wars", () => {
  it("remember which countries the computer played and which side you commanded; old links still open", () => {
    st().startWar("gulf-1", { player: "B", control: { mode: "countries", countries: [IRN] } });
    const code = st().shareLink()!.split("#war=")[1]!;
    st().startWar("gulf-1", { player: "A", control: { mode: "A" } });
    st().loadShared(code);
    expect(st().war!.campaign.player).toBe("B");
    expect(st().setup.control).toEqual({ mode: "countries", countries: [IRN] });
    expect(st().world.ai).toContain("YEM");
    st().loadShared(encodeWar({ v: 1, e: "0.20.0", c: "gulf-1", o: [], end: null }));
    expect(st().war!.campaign.player).toBe("A");
    expect(st().world.ai).toEqual(RED);
  });
});

describe("a side without strike aircraft", () => {
  it("is offered its missile launchers for a strike", () => {
    const w = createGame(1, FORCES);
    const pkg = suggestPackage(w, "B", sides, () => true, [targetFromBase(w, "B", "QAT:al-udeid")!]);
    expect(pkg.elements.length).toBeGreaterThan(0);
    expect(w.deployment.units[pkg.elements[0]!.unit]!.cls).toBe("launcher");
  });
});
