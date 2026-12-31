import { describe, expect, it } from "vitest";
import { BUILD_KINDS, EMPTY_SCENARIO, FORCES, GULF_EXAMPLE, ScenarioSchema, countryAt, sideOf, wantKind, type BuildKind, type Scenario } from "../src/data";
import {
  BASE_PARTS, RULES, advance, applyOrder, createGame, distanceM, isLand, opensToSea, orderBuildBase, orderLaunch, orderStopBuilding, planLaunch, planMove, replay, roomText, scenarioPreview, scenarioProblems, scenarioStart, shoreNear, stationProblem,
  step, targetFromBase, type Deployment, type Order, type SideOf, type World,
} from "../src/sim";
import { BUILD_TEXT } from "../src/ui/BuildBase";
import { withAdded, withBase } from "../src/ui/scenarioEdit";
import { useUi } from "../src/ui/store";

const sides: SideOf = (id) => sideOf(GULF_EXAMPLE, id);
const ok = <T,>(o: { ok: true; value: T } | { ok: false; reason: string }): T => { if (!o.ok) throw new Error(o.reason); return o.value; };
const why = (o: { ok: boolean; reason?: string }) => (o.ok ? "" : o.reason ?? "");
const H = 3600;
const start = (): Deployment => createGame(1, FORCES).deployment;
const INLAND = { lat: 27.5, lon: 41.7 }; // northern Saudi Arabia
const COAST = { lat: 28.4, lon: 48.45 }; // the coast of Saudi Arabia south of Kuwait
const OFF = { lat: 28.6, lon: 48.6 }; // the sea beside it
const at = (k: BuildKind) => (k === "naval" ? COAST : INLAND);
const built = (k: BuildKind, d = start()): Deployment => advance(ok(orderBuildBase(d, "USA", at(k), sides, undefined, k)), RULES.build[k].hours * H);

describe("building a base of any kind", () => {
  it.each(BUILD_KINDS)("%s: has its own time and room, a name, a text and parts to hit", (k) => {
    const d = ok(orderBuildBase(start(), "USA", at(k), sides, undefined, k)), b = d.bases["USA:built-1"]!, rule = RULES.build[k];
    expect(b).toMatchObject({ kind: k, built: true, hostMapId: "682", readyAtS: rule.hours * H, capacity: rule.room });
    expect(b.name).toMatch(/^United States .+ 1 \(Saudi Arabia\)$/);
    expect(BASE_PARTS[k]!.length).toBeGreaterThan(2);
    expect(BUILD_TEXT[k].use).not.toBe("");
    expect(roomText(k)).toMatch(/launchers|batteries/);
    expect(why(planMove(d, "USA:himars-kwt", b.id, sides))).toMatch(/still being built/);
  });

  it("takes what each kind is for, and refuses the rest", () => {
    const go = (k: BuildKind, unit: string) => why(planMove(built(k), unit, "USA:built-1", sides, true));
    expect(go("artillery", "USA:himars-kwt")).toBe("");
    expect(go("missile", "USA:himars-kwt")).toBe("");
    expect(go("army", "USA:himars-kwt")).toBe("");
    expect(go("air-defence", "USA:himars-kwt")).toMatch(/not a place for launchers/);
    expect(go("air", "USA:mq9")).toBe("");
    for (const k of BUILD_KINDS.filter((x) => x !== "air")) expect(go(k, "USA:mq9"), k).toMatch(/no runway/);
    const d = start(), force = (equipment: string) => ({ name: "This unit", equipment, cls: "ground" as const });
    const fits = (k: BuildKind, equipment: string) => stationProblem(force(equipment), built(k).bases["USA:built-1"]!) ?? "";
    expect(fits("artillery", "m109")).toBe("");
    expect(fits("artillery", "merkava-4")).toMatch(/guns and rocket launchers only/);
    expect(fits("army", "merkava-4")).toBe("");
    expect(fits("missile", "m109")).toMatch(/not a place for/);
    const battery = Object.values(d.units).find((u) => u.cls === "air-defence" && u.country === "USA" && !d.bases[u.base]!.atSea)!.id;
    for (const k of BUILD_KINDS) expect(go(k, battery), k).toBe("");
  });

  it("puts a naval base on the shore, and refuses places without the sea", () => {
    const d = built("naval"), b = d.bases["USA:built-1"]!;
    expect(countryAt(b.lat, b.lon)?.id).toBe("682");
    expect(distanceM(b, COAST)).toBeLessThan(RULES.shoreKm * 1000);
    expect(distanceM(b, shoreNear(b, 5)!)).toBeLessThan(1000);
    // From a point at sea it goes to the shore too.
    const s = shoreNear(OFF, 25)!;
    expect([isLand(s), isLand(OFF)]).toEqual([true, false]);
    expect(why(orderBuildBase(start(), "USA", INLAND, sides, undefined, "naval"))).toMatch(/no coast within 25 km/);
    const caspian = shoreNear({ lat: 40.4, lon: 50.3 }, 25)!; // Baku
    expect(opensToSea(caspian)).toBe(false);
    const all: SideOf = () => "A";
    expect(why(orderBuildBase(start(), "USA", { lat: 40.4, lon: 50.3 }, all, undefined, "naval"))).toMatch(/cannot reach the open sea/);
    expect(why(orderBuildBase(start(), "USA", { lat: 26.5, lon: 52 }, sides, undefined, "artillery"))).toMatch(/at sea/);
  });

  it("lets ships into a new port once it is ready", () => {
    const d = start(), ship = Object.values(d.units).find((u) => u.equipment === "arleigh-burke" && u.base === "USA:rota")!;
    expect(why(planMove(built("naval"), ship.id, "USA:built-1", sides, true))).toBe("");
    expect(why(planMove(built("army"), ship.id, "USA:built-1", sides, true))).toMatch(/not a port/);
  });

  it("keeps each kind at its own distance from other bases, and stops at the limit", () => {
    let d = ok(orderBuildBase(start(), "USA", INLAND, sides, undefined, "army"));
    const near = { lat: INLAND.lat + 0.11, lon: INLAND.lon }; // 12 km
    expect(why(orderBuildBase(d, "USA", near, sides, undefined, "artillery"))).toBe("");
    expect(why(orderBuildBase(d, "USA", near, sides, undefined, "army"))).toMatch(/at least 15 km/);
    expect(why(orderBuildBase(d, "USA", near, sides, undefined, "air"))).toMatch(/at least 30 km/);
    for (let i = 1; i < RULES.maxBuiltPerCountry; i++) d = ok(orderBuildBase(d, "USA", { lat: 27.5, lon: 41.7 + i * 0.2 }, sides, undefined, "artillery"));
    expect(why(orderBuildBase(d, "USA", { lat: 25, lon: 43 }, sides, undefined, "artillery"))).toMatch(/already built 12 bases/);
    const names = Object.values(d.bases).filter((b) => b.built).map((b) => b.name);
    expect(new Set(names).size).toBe(12);
  });

  it("gives up a base only while it is being built", () => {
    const d = ok(orderBuildBase(start(), "USA", INLAND, sides, undefined, "artillery"));
    expect(ok(orderStopBuilding(d, "USA:built-1")).bases).toEqual(start().bases);
    expect(why(orderStopBuilding(advance(d, 12 * H), "USA:built-1"))).toMatch(/is ready/);
    expect(why(orderStopBuilding(d, "USA:arifjan"))).toMatch(/Only a base that is being built/);
  });
});

describe("a built artillery base in the war", () => {
  // Beside the border of Iraq, 230 km from the coast of Iran.
  const FRONT = { lat: 29.0, lon: 47.7 };
  it("takes HIMARS with its ATACMS, which then fire at the enemy", () => {
    const orders: Order[] = [];
    let w: World = createGame(3, FORCES);
    const give = (o: Omit<Order, "t">) => { const x = { ...o, t: w.timeS } as Order; w = ok(applyOrder(w, x, sides)); orders.push(x); };
    give({ kind: "build", country: "USA", at: FRONT, base: "artillery" } as never);
    expect(why(applyOrder(w, { t: 0, kind: "haul", o: { country: "USA", from: "USA:arifjan", to: "USA:built-1", weapon: "atacms", amount: 2, by: "road" } } as never, sides))).toMatch(/still being built/);
    w = step(w, 12 * H, sides);
    give({ kind: "move", unit: "USA:himars-kwt", base: "USA:built-1" } as never);
    w = step(w, 30 * H, sides);
    const u = w.deployment.units["USA:himars-kwt"]!;
    expect([u.base, u.move]).toEqual(["USA:built-1", null]);
    expect(w.depots["USA:built-1"]!["USA"]!["atacms"]).toBeGreaterThan(0);
    const target = Object.values(w.deployment.bases).filter((b) => b.country === "IRN" && !b.atSea).sort((a, b) => distanceM(a, FRONT) - distanceM(b, FRONT))[0]!;
    const o = { unit: "USA:himars-kwt", count: 1, weapon: "atacms", target: targetFromBase(w, "A", target.id)! };
    expect(why(planLaunch(w, o as never, sides))).toBe("");
    expect(orderLaunch(w, o as never, sides).ok).toBe(true);
    // The whole war can be played again from its orders.
    const again = replay(createGame(3, FORCES), orders, w.timeS, sides);
    expect(again.deployment).toEqual(w.deployment);
  });

  it("reads old wars: a build order without a kind is an air base", () => {
    const w = ok(applyOrder(createGame(1, FORCES), { t: 0, kind: "build", country: "USA", at: INLAND }, sides));
    expect(w.deployment.bases["USA:built-1"]).toMatchObject({ kind: "air", readyAtS: 48 * H });
  });

  it("counts as a missile base for a computer opponent that looks for targets", () => {
    expect([wantKind("artillery"), wantKind("naval")]).toEqual(["missile", "naval"]);
  });
});

describe("extra bases of any kind in the scenario builder", () => {
  /** Saudi Arabia against Iran. */
  const SMALL: Scenario = { ...EMPTY_SCENARIO, region: "gulf", A: { name: "Kingdom", countries: ["682"] }, B: { name: "Iran", countries: ["364"] }, goals: [{ kind: "launchers", count: 10 }] };
  it("start ready, take units of their kind, and travel in the link", () => {
    let s = SMALL;
    BUILD_KINDS.forEach((k, i) => { s = ok(withBase(s, scenarioPreview(s), "SAU", k === "naval" ? COAST : { lat: 24.5, lon: 42.6 + i * 0.4 }, k)); });
    const list = s.changes.SAU!.bases!;
    expect(list.map((b) => b.kind)).toEqual([undefined, "naval", "army", "artillery", "missile", "air-defence"]); // an air base is written as before
    expect(list[3]!.name).toBe("Saudi Arabia extra artillery base 4");
    expect(ScenarioSchema.parse(JSON.parse(JSON.stringify(s)))).toEqual(s);
    s = ok(withAdded(s, "SAU", "himars", 6, "SAU:n4"));
    expect(withAdded(s, "SAU", "f-16", 6, "SAU:n4")).toMatchObject({ ok: false });
    expect(withAdded(s, "SAU", "himars", 6, "SAU:n6")).toMatchObject({ ok: false });
    expect(scenarioProblems(s)).toMatchObject({ stop: [] });
    const d = scenarioStart(s).deployment;
    expect(BUILD_KINDS.map((_, i) => [d.bases[`SAU:n${i + 1}`]!.kind, d.bases[`SAU:n${i + 1}`]!.readyAtS])).toEqual(BUILD_KINDS.map((k) => [k, 0]));
    expect(d.units["SAU:x1"]).toMatchObject({ equipment: "himars", base: "SAU:n4", count: 6 });
    expect(isLand(d.bases["SAU:n2"]!)).toBe(true);
  });
  it("on the screen: pick the kind, then click", () => {
    Object.defineProperty(globalThis, "location", { value: { origin: "http://x", pathname: "/", hash: "" }, configurable: true });
    const st = () => useUi.getState();
    st().openBuilder({ scenario: SMALL });
    st().startBuild("SAU", "artillery");
    expect(st().tool).toBe("build");
    st().clickEarth({ lat: 24.5, lon: 44 }, "682");
    expect(st().build!.scenario.changes.SAU!.bases).toMatchObject([{ id: "n1", kind: "artillery" }]);
    expect(st()).toMatchObject({ tool: "select", builder: null, buildKind: null, selectedBaseId: "SAU:n1" });
    st().closeBuilder();
  });
});

describe("Build base on the screen", () => {
  it("asks for the kind first, builds on a click, and can stop", () => {
    const st = () => useUi.getState();
    st().startWar("gulf-1");
    st().beginWar();
    const usa = st().world.deployment.countries["USA"] ? "USA" : "";
    st().startBuild(usa);
    st().clickEarth(INLAND, "682");
    expect(st().notice).toMatchObject({ kind: "refused" });
    expect(st().notice!.text).toMatch(/kind of base first/);
    st().startBuild(usa, "artillery");
    st().clickEarth({ lat: 33, lon: 53 }, "364");
    expect([st().notice!.kind, st().tool]).toEqual(["refused", "build"]); // the tool stays on for another try
    st().clickEarth(INLAND, "682");
    expect(st().deployment.bases["USA:built-1"]).toMatchObject({ kind: "artillery", built: true });
    expect(st()).toMatchObject({ tool: "select", selectedBaseId: "USA:built-1" });
    expect(st().war!.orders.at(-1)).toMatchObject({ kind: "build", base: "artillery" });
    st().stopBuild("USA:built-1");
    expect(st().deployment.bases["USA:built-1"]).toBeUndefined();
    expect(st().selectedBaseId).toBeNull();
    expect(st().war!.orders.at(-1)).toMatchObject({ kind: "stopBuild", base: "USA:built-1" });
  });
});
