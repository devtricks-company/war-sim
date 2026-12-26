import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CAMPAIGN_BY_ID, EMPTY_SCENARIO, EQUIPMENT_BY_ID, PICKED_SCENARIOS, ScenarioSchema, sideOf, type GoalDef, type Scenario,
} from "../src/data";
import {
  campaignOf, canAdd, countSide, endOf, fairGoals, goalTarget, scenarioFiles, scenarioFrom, scenarioPreview, scenarioProblems, scenarioStart, step, suggestGoals, trial, warStatus, type TrialRun, type World,
} from "../src/sim";
import { savedScenarios, deleteScenario } from "../src/ui/saved";
import { changesOf, unitRows, withAdded, withBase, withCountry, withPlace, withStock, withUnit, withoutAdded, withoutBase } from "../src/ui/scenarioEdit";
import { codeIn, readScenario, scenarioCode } from "../src/ui/share";
import { trialKey, useUi } from "../src/ui/store";

/** The scenario builder and sharing. Step 13. */
const H = 3600;
const st = () => useUi.getState();
const ok = <T>(r: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!r.ok) throw new Error(r.reason); return r.value; };
/** Saudi Arabia against Iran. */
const SMALL: Scenario = { ...EMPTY_SCENARIO, region: "gulf", A: { name: "Kingdom", countries: ["682"] }, B: { name: "Iran", countries: ["364"] }, goals: [{ kind: "launchers", count: 10 }] };
const sidesIn = (s: Scenario) => { const c = campaignOf(s); return (id: string) => sideOf(c.setup, id); };
const unit = (s: Scenario, iso: string, id: string) => [...scenarioFiles(s).A, ...scenarioFiles(s).B].find((f) => f.id === iso)!.units.find((u) => u.id === id);
const stock = (s: Scenario, iso: string, id: string) => [...scenarioFiles(s).A, ...scenarioFiles(s).B].find((f) => f.id === iso)!.stocks.find((x) => x.equipment === id)?.count.value ?? 0;

describe("a scenario as country files", () => {
  it("with nothing changed is the war it was made from", () => {
    const c = CAMPAIGN_BY_ID.get("gulf-1")!, s = scenarioFrom(c), files = scenarioFiles(s);
    expect(files.notes).toEqual([]);
    expect(scenarioProblems(s).stop).toEqual([]);
    expect(files.A.map((f) => f.mapId)).toEqual(c.setup.A.countries);
    const usa = files.A.find((f) => f.id === "USA")!;
    expect(countSide(files.B).launchers).toBeGreaterThan(200);
    expect(usa.units.length).toBeGreaterThan(50);
    expect(campaignOf(s).lengthH).toBe(c.lengthH);
    expect(campaignOf(s).briefing.A.slice(0, -1)).toEqual(c.briefing.A);
  });

  it("changes numbers, places and stocks, and leaves the original files alone", () => {
    const before = JSON.stringify(scenarioFiles(SMALL).A[0]!.units);
    let s = withUnit(SMALL, "SAU:e3", { n: 9, base: "SAU:dhahran" });
    s = ok(withAdded(s, "SAU", "f-35a", 24, "SAU:taif"));
    expect(unit(s, "SAU", "e3")).toMatchObject({ base: "dhahran", count: { value: 9 } });
    expect(unit(s, "SAU", "x1")).toMatchObject({ equipment: "f-35a", base: "taif", count: { value: 24 } });
    expect(JSON.stringify(scenarioFiles(SMALL).A[0]!.units)).toBe(before);
    const w = scenarioStart(s);
    expect(w.deployment.units["SAU:x1"]).toMatchObject({ count: 24, base: "SAU:taif" });
    expect(Object.keys(w.deployment.countries).sort()).toEqual(["IRN", "SAU"]);
    expect(withUnit(s, "SAU:e3", { n: 0 }).changes.SAU!.units!["SAU:e3"]!.n).toBe(0);
    expect(unit(withUnit(s, "SAU:e3", { n: 0 }), "SAU", "e3")).toBeUndefined();
  });

  it("a new type of aircraft brings weapons it can carry, and more launchers bring more missiles", () => {
    const bare = { ...SMALL, A: { name: "Oman", countries: ["512"] } };
    const base = scenarioFiles(bare).A[0]!.bases.find((b) => b.kind === "air")!.id;
    const s = ok(withAdded(bare, "OMN", "su-34", 12, `OMN:${base}`));
    expect(scenarioFiles(s).A[0]!.stocks.length).toBeGreaterThan(scenarioFiles(bare).A[0]!.stocks.length);
    const row = unitRows(SMALL, "IRN").find((u) => { const e = EQUIPMENT_BY_ID.get(u.equipment)!; return e.kind === "missile" && stock(SMALL, "IRN", u.equipment) > 0; })!;
    const more = withUnit(SMALL, row.ref, { n: row.n * 2 });
    expect(stock(more, "IRN", row.equipment)).toBeGreaterThan(stock(SMALL, "IRN", row.equipment));
    expect(stock(withStock(more, "IRN", row.equipment, 7), "IRN", row.equipment)).toBe(7);
  });

  it("undoing every change gives the scenario back as it was", () => {
    let s = withUnit(SMALL, "SAU:e3", { n: 9, base: "SAU:dhahran" });
    s = ok(withAdded(s, "SAU", "f-35a", 24, "SAU:taif"));
    s = withStock(s, "SAU", "jdam", 5);
    s = ok(withBase(s, scenarioPreview(s), "SAU", { lat: 24.5, lon: 44 }));
    expect(changesOf(s, "SAU").length).toBe(5);
    for (let n = 0; n < 9 && changesOf(s, "SAU").length; n++) s = changesOf(s, "SAU")[0]!.undo(s);
    expect(s).toEqual(SMALL);
  });

  it("a country from elsewhere brings every country's forces from the whole world", () => {
    const r = withCountry(SMALL, "804", "A");
    expect(r.ok && r.why).toMatch(/all over the world/);
    expect(ok(r).region).toBe("world");
    expect(scenarioProblems(ok(r)).stop).toEqual([]);
    expect(withCountry(SMALL, "250", "A")).toMatchObject({ ok: false }); // France has no file
  });

  it("a removed extra base takes its units and its place in the goals with it", () => {
    let s = ok(withBase(SMALL, scenarioPreview(SMALL), "SAU", { lat: 24.5, lon: 44 }));
    s = withUnit(ok(withAdded(s, "SAU", "f-16", 12, "SAU:n1")), "SAU:e3", { base: "SAU:n1" });
    s = { ...s, goals: [...s.goals, { kind: "protect", bases: ["SAU:n1"], share: 0.5 }] };
    expect(scenarioProblems(s).stop).toEqual([]);
    expect(withoutBase(s, "SAU:n1")).toEqual(SMALL);
  });

  it("ships can start elsewhere at sea, but not on land", () => {
    const s = ok(withCountry(SMALL, "840", "A"));
    const group = scenarioFiles(s).A.find((f) => f.id === "USA")!.bases.find((b) => b.atSea)!;
    expect(withPlace(s, `USA:${group.id}`, { lat: 24, lon: 45 })).toMatchObject({ ok: false });
    const moved = ok(withPlace(s, `USA:${group.id}`, { lat: 20, lon: 63 }));
    expect(scenarioStart(moved).deployment.bases[`USA:${group.id}`]).toMatchObject({ lat: 20, lon: 63 });
    expect(ok(withPlace(moved, `USA:${group.id}`, null))).toEqual(s);
  });

  it("says what does not fit instead of failing, for links of another version", () => {
    const odd: Scenario = {
      ...SMALL, region: "atlantis", goals: [{ kind: "named", bases: ["IRN:nowhere"], share: 0.5 }],
      changes: { SAU: { units: { "SAU:gone": { n: 3 } }, add: [{ id: "x1", equipment: "no-such-thing", n: 1, base: "SAU:taif" }, { id: "x2", equipment: "f-16", n: 4, base: "IRN:shiraz" }] } },
    };
    const p = scenarioProblems(odd);
    expect(p.stop.length).toBe(1);
    expect(p.notes.length).toBe(4);
    expect(() => scenarioStart(odd)).not.toThrow();
  });

  it("does not let a carrier or a satellite be added", () => {
    for (const e of EQUIPMENT_BY_ID.values()) if ((e.kind === "ship" && e.aircraft) || e.kind === "satellite") expect(canAdd(e), e.id).toBe(false);
  });
});

describe("the computer in a made war", () => {
  it("goes for the bases of the goals, but never for oil or nuclear sites", () => {
    const s: Scenario = { ...SMALL, stance: { A: "attack", B: "defend" }, goals: [{ kind: "named", bases: ["IRN:shiraz", "IRN:natanz", "IRN:kharg"], share: 0.5 }] };
    const { A, B } = scenarioFiles(s);
    expect(A[0]!.playbook).toMatchObject({ posture: "attack", focus: ["IRN:shiraz"] });
    expect(A[0]!.playbook.air).toBeDefined();
    expect(B[0]!.playbook.posture).toBe("defend");
    expect(scenarioProblems(s).notes.join()).toMatch(/oil or nuclear/);
  });

  it("a trial is the same every time, and follows the war as it is played", () => {
    const s: Scenario = { ...SMALL, days: 1, stance: { A: "attack", B: "attack" } };
    const c = campaignOf(s), sides = sidesIn(s), start = scenarioStart(s);
    const short = { ...c, lengthH: 8 };
    const play = () => { const g = trial(start, short, 3, sides); let r = g.next(); while (!r.done) r = g.next(); return r.value; };
    const run = play();
    expect(run.hours.length).toBe(8);
    expect(play()).toEqual(run);
    let w: World = { ...scenarioStart(s, 3), ai: ["IRN", "SAU"] };
    for (let h = 0; h < 8; h++) w = step(w, H, sides);
    expect(warStatus(w, short, sides, 0, "A").goals.map((g) => g.n)).toEqual(run.hours.at(-1));
  });

  it("finds goal numbers with which both sides win", () => {
    const goals: GoalDef[] = [{ kind: "launchers", count: 50 }, { kind: "aircraft", max: 3 }];
    const run = (seed: number, kills: number, lost: number): TrialRun => ({ seed, hours: Array.from({ length: 72 }, (_, h) => [Math.round((kills * (h + 1)) / 72), Math.round((lost * (h + 1)) / 72)]) });
    const runs = [run(1, 20, 10), run(2, 24, 20), run(3, 30, 12), run(4, 12, 9), run(5, 18, 22), run(6, 27, 11)];
    expect(runs.some((r) => endOf(r, goals).won)).toBe(false);
    const fair = fairGoals(runs, goals)!;
    const won = runs.filter((r) => endOf(r, fair).won).length;
    expect(won).toBeGreaterThan(0);
    expect(won).toBeLessThan(6);
    expect(goalTarget(fair[0]!)).toBeLessThan(50);
    expect(fairGoals([run(1, 0, 0), run(2, 0, 0)], goals)).toBeNull();
  });

  it("suggests goals that can be played, whoever attacks", () => {
    for (const attacker of ["A", "B"] as const) for (const days of [1, 7]) {
      const s: Scenario = { ...SMALL, attacker, days };
      const goals = suggestGoals(s);
      expect(goals.length).toBeGreaterThan(1);
      expect(scenarioProblems({ ...s, goals }).stop, `${attacker} ${days}`).toEqual([]);
    }
  });

  it("the new kinds of goals count what was destroyed", () => {
    const s: Scenario = {
      ...SMALL, goals: [
        { kind: "named", bases: ["IRN:shiraz", "IRN:jask"], share: 0.5 }, { kind: "destroy", what: "aircraft", count: 5 }, { kind: "destroy", what: "ship", count: 1 },
        { kind: "destroy", what: "air-defence", count: 2 }, { kind: "protect", bases: ["SAU:taif"], share: 0.25 },
      ],
    };
    expect(scenarioProblems(s).stop).toEqual([]);
    const c = campaignOf(s), sides = sidesIn(s), w = scenarioStart(s);
    const hit: World = { ...w, damage: { "IRN:shiraz": 0.6, "IRN:jask": 0.25, "SAU:taif": 0.2 } };
    const a = warStatus(hit, c, sides, 0, "A"), b = warStatus(hit, c, sides, 0, "B");
    expect(a.goals.map((g) => g.now)).toEqual(["1 of 2", "0 of 5", "0 of 1", "0 of 2", "20% of 25%"]);
    expect(a.goals.map((g) => g.limit)).toEqual([false, false, false, false, true]);
    expect(b.goals.map((g) => g.limit)).toEqual([true, true, true, true, false]);
    expect(warStatus({ ...hit, damage: { "SAU:taif": 0.3 } }, c, sides, 0, "A")).toMatchObject({ outcome: "defeat" });
    expect(warStatus({ ...hit, damage: { "SAU:taif": 0.3 } }, c, sides, 0, "B")).toMatchObject({ outcome: "victory" });
  });
});

describe("a scenario as a link", () => {
  it("comes back the same, and stays short", async () => {
    for (const s of [SMALL, scenarioFrom(CAMPAIGN_BY_ID.get("gulf-1")!), ...PICKED_SCENARIOS.map((p) => p.scenario)]) {
      const code = await scenarioCode(s);
      expect(await readScenario(code)).toEqual(ScenarioSchema.parse(s));
      expect(code.length).toBeLessThan(1500);
    }
  });

  it("is found in what somebody pastes", async () => {
    const code = await scenarioCode(SMALL);
    expect(codeIn(`Try this: https://example.org/war/#scenario=${code} good luck`)).toEqual({ kind: "scenario", code });
    expect(codeIn(` ${code} `)).toEqual({ kind: "scenario", code });
    expect(codeIn("https://example.org/#war=abc")).toEqual({ kind: "war", code: "abc" });
    expect(codeIn("hello")).toBeNull();
  });

  it("refuses broken, foreign and oversized links", async () => {
    const pack = async (x: unknown) => { const { toBase64Url } = await import("../src/ui/share"); return `j${toBase64Url(new TextEncoder().encode(JSON.stringify(x)))}`; };
    const code = await scenarioCode(SMALL);
    expect(await readScenario(code.slice(0, 40))).toBeNull();
    expect(await readScenario("znonsense!")).toBeNull();
    expect(await readScenario(await pack({ ...SMALL, days: 400 }))).toBeNull();
    expect(await readScenario(await pack({ ...SMALL, changes: { SAU: { stocks: { jdam: 1e12 } } } }))).toBeNull();
    expect(await readScenario(await pack({ ...SMALL, B: SMALL.A }))).toBeNull();
    expect(await readScenario(await pack({ ...SMALL, story: { A: "x".repeat(300_000), B: "" } }))).toBeNull();
    const bomb = new Uint8Array(await new Response(new Blob([new Uint8Array(5_000_000)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
    const { toBase64Url } = await import("../src/ui/share");
    expect(await readScenario(`z${toBase64Url(bomb)}`)).toBeNull();
  });
});

describe("the builder", () => {
  beforeAll(() => { Object.defineProperty(globalThis, "location", { value: { origin: "http://x", pathname: "/", hash: "" }, configurable: true }); });
  beforeEach(() => { for (const x of savedScenarios()) deleteScenario(x.id); });

  it("builds a war by clicking, keeps it at once, and plays it", () => {
    st().openBuilder();
    expect(st().brush).toBe("A");
    st().clickEarth({ lat: 24, lon: 45 }, "682");
    st().setBrush("B");
    st().clickEarth({ lat: 32, lon: 53 }, "364");
    st().clickEarth({ lat: 46, lon: 2 }, "250"); // France: no forces in the game
    expect(st().notice?.kind).toBe("refused");
    expect(st().build!.scenario).toMatchObject({ A: { countries: ["682"] }, B: { countries: ["364"] } });
    st().setBuild({ tab: "forces" });
    expect(st().brush).toBe("inspect");
    st().startMove("SAU:e3");
    st().selectBase("IRN:shiraz");
    expect(st().notice).toMatchObject({ kind: "refused" });
    st().startMove("SAU:e3");
    st().selectBase("SAU:dhahran");
    expect(st().build!.scenario.changes.SAU!.units).toEqual({ "SAU:e3": { base: "SAU:dhahran" } });
    st().changeScenario((x) => ({ ...x, name: "Two neighbours", goals: suggestGoals(x) }));
    expect(savedScenarios().map((x) => x.scenario.name)).toEqual(["Two neighbours"]);
    // Nothing of the war itself runs while it is being made.
    st().setPlaying(true);
    expect(st().playing).toBe(false);
    st().advanceTime(H);
    expect(st().world.timeS).toBe(0);
    const { scenario, id } = st().build!;
    st().startWar(campaignOf(scenario), undefined, id);
    expect(st().build).toBeNull();
    expect(st().war).toMatchObject({ phase: "briefing", draftId: id, campaign: { name: "Two neighbours" } });
    st().beginWar();
    st().advanceTime(2 * H);
    expect(st().world.deployment.units["SAU:e3"]!.base).toBe("SAU:dhahran");
    st().startWar("made");
    expect(st().world.timeS).toBe(0);
    expect(st().war).toMatchObject({ draftId: id, campaign: { name: "Two neighbours" } });
    st().openBuilder({ scenario, id });
    expect(st().war).toBeNull();
    expect(savedScenarios().length).toBe(1);
    st().closeBuilder();
    expect(st().welcome).toBe(true);
  });

  it("picks the bases of a goal on the map, only those of the right side", () => {
    st().openBuilder({ scenario: { ...SMALL, goals: [{ kind: "named", bases: ["IRN:shiraz"], share: 0.5 }] } });
    st().setBuild({ tab: "goals", picking: 0 });
    st().selectBase("IRN:jask");
    st().selectBase("SAU:taif");
    expect(st().notice?.kind).toBe("refused");
    st().selectBase("IRN:shiraz");
    expect(st().build!.scenario.goals).toEqual([{ kind: "named", bases: ["IRN:jask"], share: 0.5 }]);
    st().closeBuilder();
  });

  it("other numbers for the goals can be read from the same trial, other forces need a new one", () => {
    expect(trialKey({ ...SMALL, goals: [{ kind: "launchers", count: 3 }], name: "x" })).toBe(trialKey(SMALL));
    expect(trialKey(withUnit(SMALL, "SAU:e3", { n: 1 }))).not.toBe(trialKey(SMALL));
    expect(trialKey({ ...SMALL, days: 4 })).not.toBe(trialKey(SMALL));
  });

  it("a finished made war can be shared, and is played out the same", () => {
    const s = withUnit({ ...SMALL, days: 1 }, "SAU:e3", { n: 2 });
    st().startWar(campaignOf(s));
    st().beginWar();
    for (let i = 0; i < 30 && st().war!.phase === "playing"; i++) st().advanceTime(H);
    expect(st().war!.phase).toBe("ended");
    const end = st().war!.status;
    const code = codeIn(st().shareLink()!)!.code;
    st().freePlay("gulf");
    st().loadShared(code);
    expect(st().war).toMatchObject({ phase: "ended", shared: true, status: { score: end.score, outcome: end.outcome } });
    expect(st().war!.campaign.made!.changes).toEqual(s.changes);
    st().freePlay("gulf");
  });

  it("removes an added unit when it is taken out", () => {
    const s = ok(withAdded(SMALL, "SAU", "f-35a", 24, "SAU:taif"));
    expect(withoutAdded(s, "SAU:x1")).toEqual(SMALL);
  });
});

describe("the picked scenarios", () => {
  it.each(PICKED_SCENARIOS.map((p) => [p.id, p] as const))("%s can be played as it is", (_, p) => {
    expect(scenarioProblems(p.scenario)).toEqual({ stop: [], notes: [] });
    expect(p.about.length).toBeGreaterThan(20);
    for (const side of ["A", "B"] as const) expect(p.scenario.story[side].length, side).toBeGreaterThan(40);
    expect(Object.keys(scenarioStart(p.scenario).deployment.units).length).toBeGreaterThan(10);
  });
});
