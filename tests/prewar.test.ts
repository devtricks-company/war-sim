import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { CAMPAIGNS, FORCES, GULF_CAMPAIGN as C, PICKED_SCENARIOS, regionOf, sideOf, type Side } from "../src/data";
import {
  aircraftLost, applyOrder, beforeWar, campaignOf, clockText, createGame, crosses, landOf, missionAt, nextDelivery, orderBegin, planFlight, step, suggestPackage, targetFromBase, warStatus, NOT_YET, type World,
} from "../src/sim";
import { infoOf, packGame, readGame, savedFrom } from "../src/ui/savegame";
import { decodeWar, useUi } from "../src/ui/store";

// The time before the war (31 Dec 2026): both sides move and look around on a clock of its own, nobody attacks, and
// the days of the war count from the moment the player presses Start the war.

const H = 3600, DAY = 24 * H;
const sides = (id: string) => sideOf(C.setup, id);
const ready = (ai: string[] = [], seed = 1): World => ({ ...createGame(seed, FORCES), ai, beganS: null });
const ui = () => useUi.getState();
const prepare = () => { ui().startWar("gulf-1", { player: "A", control: { mode: "A" } }); ui().beginWar(true); };
/** Runs a long jump to its end, as the clock on the screen does. */
const runSkip = () => { for (let i = 0; i < 5000 && ui().playing; i++) ui().tick(0.1); expect(ui().playing).toBe(false); };

beforeAll(() => { Object.defineProperty(globalThis, "location", { value: { origin: "http://x", pathname: "/", hash: "" }, configurable: true }); });
afterEach(() => ui().toStart());

describe("before the war", () => {
  it("nobody can order an attack", () => {
    const w = ready();
    const target = targetFromBase(w, "A", "IRN:shiraz-missile")!;
    const pkg = suggestPackage(w, "A", sides, () => true, [target]);
    expect(applyOrder(w, { t: 0, kind: "package", side: "A", pkg }, sides)).toEqual({ ok: false, reason: NOT_YET });
    const launcher = Object.values(w.deployment.units).find((u) => u.country === "IRN" && u.cls === "launcher")!;
    expect(applyOrder(w, { t: 0, kind: "launch", o: { unit: launcher.id, weapon: "", count: 1, target: { lat: 29.6, lon: 52.5 } } }, sides)).toEqual({ ok: false, reason: NOT_YET });
    expect(applyOrder(w, { t: 0, kind: "raid", side: "B", o: { units: [], target: "" } }, sides)).toEqual({ ok: false, reason: NOT_YET });
    // The same strike goes out once the war is on.
    const war = orderBegin(w);
    expect(war.ok && applyOrder(war.value, { t: 0, kind: "package", side: "A", pkg }, sides).ok).toBe(true);
  });

  it("the computer attacks nowhere in the world, and the fronts stand still", () => {
    for (const c of CAMPAIGNS.filter((x) => x.lengthH === 72)) {
      const of = (id: string) => sideOf(c.setup, id);
      const start = createGame(1, regionOf(c).forces, c.region);
      const ai = Object.keys(start.deployment.countries).filter((k) => of(start.deployment.countries[k]!.mapId)).sort();
      const w = step({ ...start, ai, beganS: null }, 12 * H, of);
      expect(Object.values(w.missions).filter((m) => m.aim || m.kind === "missile"), c.id).toEqual([]);
      expect(Object.keys(w.damage), c.id).toEqual([]);
      expect(Object.keys(w.boats?.raids ?? {}), c.id).toEqual([]);
      expect(Object.values(w.land?.km ?? {}).every((km) => km === 0), c.id).toBe(true);
      expect(w.waves, c.id).toEqual(start.waves);
    }
  }, 60_000);

  it("ships, coastal batteries and submarines hold their fire until the war begins", () => {
    // The Taiwan Strait: both sides have warships close to each other, and there the war starts at sea at once.
    const c = CAMPAIGNS.find((x) => x.id === "taiwan-1")!, of = (id: string) => sideOf(c.setup, id);
    const start = createGame(1, regionOf(c).forces, c.region);
    const ai = Object.keys(start.deployment.countries).filter((k) => of(start.deployment.countries[k]!.mapId)).sort();
    const quiet = step({ ...start, ai, beganS: null }, 6 * H, of);
    const begun = orderBegin(quiet);
    if (!begun.ok) throw new Error(begun.reason);
    const shots = (w: World) => Object.values(w.missions).filter((m) => m.kind === "missile").length;
    expect(shots(quiet)).toBe(0);
    expect(shots(step(begun.value, 12 * H, of))).toBeGreaterThan(0);
  }, 30_000);

  it("a unit moves as in the war, and its journey uses no day of the war", () => {
    const w = ready();
    const unit = Object.values(w.deployment.units).find((u) => u.country === "USA" && u.cls === "aircraft" && u.base !== "USA:al-udeid" && applyOrder(w, { t: 0, kind: "move", unit: u.id, base: "USA:al-udeid", overRoom: true }, sides).ok)!;
    const r = applyOrder(w, { t: 0, kind: "move", unit: unit.id, base: "USA:al-udeid", overRoom: true }, sides);
    if (!r.ok) throw new Error(r.reason);
    const there = step(r.value, 5 * DAY, sides);
    expect(there.deployment.units[unit.id]!.base).toBe("USA:al-udeid");
    expect(warStatus(there, C, sides, 0).leftS).toBe(C.lengthH * H);
    const begun = orderBegin(there);
    if (!begun.ok) throw new Error(begun.reason);
    const later = step(begun.value, 10 * H, sides);
    expect(warStatus(later, C, sides, 5 * DAY).leftS).toBe((C.lengthH - 10) * H);
  });

  it("air defence fires only at aircraft over land of its own side", () => {
    let w = ready(["IRN", "IRQ", "LBN", "YEM"]);
    // Many flights deep into Iran, and as many along its coast over the Persian Gulf.
    const lost = (target: { lat: number; lon: number }) => {
      let x = w;
      for (let i = 0; i < 4; i++) {
        const r = applyOrder({ ...x }, { t: x.timeS, kind: "flight", o: { unit: "USA:rq4", count: 1, task: "recon", target, loiterH: 4 } }, sides);
        if (r.ok) x = r.value;
        x = step(x, 12 * H, sides);
      }
      return Object.values(x.missions).filter((m) => m.side === "A" && m.lost).map((m) => landOf(x, m.lost!.pos, sides));
    };
    const inside = lost({ lat: 32.6, lon: 51.7 });
    expect(inside.length).toBeGreaterThan(0);
    expect(inside.every((s) => s === "B")).toBe(true);
    expect(lost({ lat: 26.6, lon: 52.2 })).toEqual([]);
    w = ready();
    const plan = planFlight(w, { unit: "USA:rq4", count: 1, task: "recon", target: { lat: 26.6, lon: 52.2 }, loiterH: 4 }, sides);
    expect(plan.ok && crosses(w, plan.value.missions[0]!, "B", sides)).toBe(false);
    expect(plan.ok && missionAt(plan.value.missions[0]!, 0).status).toBe("preparing");
  }, 30_000);

  it("the computer's scouts keep outside the borders and come home", () => {
    const w = step(ready(["IRN", "IRQ", "LBN", "YEM"]), 6 * DAY, sides);
    expect(Object.values(w.missions).filter((m) => m.side === "B" && m.lost)).toEqual([]);
    for (const m of Object.values(w.missions).filter((x) => x.side === "B")) expect(crosses(w, m, "A", sides), m.name).toBe(false);
  }, 30_000);

  it("losses before the war do not count in its goals", () => {
    let w = ready(["IRN", "IRQ", "LBN", "YEM"]);
    for (let i = 0; i < 4; i++) {
      const r = applyOrder(w, { t: w.timeS, kind: "flight", o: { unit: "USA:rq4", count: 1, task: "recon", target: { lat: 32.6, lon: 51.7 }, loiterH: 4 } }, sides);
      if (r.ok) w = r.value;
      w = step(w, 12 * H, sides);
    }
    const lost = Object.values(w.missions).filter((m) => m.side === "A" && m.lost).length;
    expect(lost).toBeGreaterThan(0);
    expect(aircraftLost(w, "A")).toBe(0);
    const begun = orderBegin(w);
    expect(begun.ok && aircraftLost(begun.value, "A")).toBe(0);
    // In a game without such a time every loss counts, as before.
    const { beganS: _b, ...old } = w;
    expect(aircraftLost(old, "A")).toBe(lost);
  }, 30_000);

  it("no new weapons come in while both sides wait, and after that they come as in any war", () => {
    const w = step(ready(), 5 * DAY, sides);
    expect(w.stocks).toEqual(ready().stocks);
    expect(nextDelivery(w, "USA", "patriot", w.timeS)).toBeNull();
    const begun = orderBegin(w);
    if (!begun.ok) throw new Error(begun.reason);
    const late = step(begun.value, 3 * DAY, sides), usual = step(createGame(1, FORCES), 3 * DAY, sides);
    expect(late.stocks).toEqual(usual.stocks);
  }, 30_000);
});

describe("the clock", () => {
  it("counts the days of the war from its beginning", () => {
    expect(clockText(30 * H, {})).toBe("Day 2, 06:00");
    expect(clockText(30 * H, { beganS: null })).toBe("Prep day 2, 06:00");
    const began = { beganS: 4 * DAY + 14 * H };
    expect(clockText(began.beganS, began)).toBe("Day 1, 14:00");
    expect(clockText(began.beganS + DAY, began)).toBe("Day 2, 14:00");
    expect(clockText(began.beganS - H, began)).toBe("Prep day 5, 13:00");
  });
  it("can be started only once", () => {
    const w = orderBegin(ready());
    expect(w.ok && orderBegin(w.value).ok).toBe(false);
    expect(orderBegin(createGame(1, FORCES)).ok).toBe(false);
  });
});

describe("on the screen", () => {
  it("time passes without limit until Start the war, and then all days are there", () => {
    prepare();
    expect(beforeWar(ui().world)).toBe(true);
    ui().advanceTime(9 * DAY); // much longer than the war itself
    runSkip();
    expect(ui().world.timeS).toBe(9 * DAY);
    expect(ui().war!.phase).toBe("playing");
    expect(ui().war!.status.leftS).toBe(72 * H);
    ui().openStrike();
    expect(ui().strike).toBeNull();
    expect(ui().notice!.text).toBe(NOT_YET);
    ui().declareWar();
    expect(ui().war!.startS).toBe(9 * DAY);
    ui().openStrike();
    expect(ui().strike).not.toBeNull();
    ui().cancelStrike();
    ui().advanceTime(5 * H);
    expect(ui().war!.status.leftS).toBe(67 * H);
    ui().advanceTime(100 * H);
    expect(ui().war!.phase).toBe("ended");
    expect(ui().world.timeS).toBe(12 * DAY);
  }, 60_000);

  it("without it the war begins at once, as before", () => {
    ui().startWar("gulf-1", { player: "A", control: { mode: "A" } });
    ui().beginWar();
    expect(ui().world.beganS).toBeUndefined();
    ui().advanceTime(2 * DAY);
    expect(ui().war!.status.leftS).toBe(DAY);
  });

  it("the replay and a shared link show the same war", () => {
    prepare();
    const move = Object.values(ui().world.deployment.units).find((u) => u.country === "USA" && u.cls === "aircraft" && applyOrder(ui().world, { t: 0, kind: "move", unit: u.id, base: "USA:al-udeid" }, sides).ok && u.base !== "USA:al-udeid")!;
    ui().moveUnitTo(move.id, "USA:al-udeid");
    ui().advanceTime(DAY);
    ui().advanceTime(5 * H + 700);
    ui().declareWar();
    const began = ui().world.timeS;
    for (const b of Object.values(ui().deployment.bases).filter((x) => x.country === "IRN" && !x.atSea).slice(0, 12)) {
      ui().addStrikeTargetById(`base:${b.id}`);
      if (ui().strike?.plan?.ok) { ui().launchStrike(); break; }
      ui().cancelStrike();
    }
    ui().advanceTime(9 * H + 300);
    const mid = JSON.stringify(ui().world), midT = ui().world.timeS;
    for (let i = 0; i < 80 && ui().war!.phase === "playing"; i++) ui().advanceTime(H);
    const end = JSON.stringify(ui().war!.final), code = ui().shareLink()!.split("#war=")[1]!;
    expect(decodeWar(code)!.o.map((o) => o.kind)).toEqual(["move", "begin", "package"]);
    const check = () => {
      ui().openReplay();
      expect(ui().world.timeS).toBe(began);
      ui().setReplayT(midT);
      expect(JSON.stringify(ui().world)).toBe(mid);
      ui().closeReplay();
    };
    check();
    ui().toStart();
    ui().loadShared(code);
    expect(JSON.stringify(ui().war!.final)).toBe(end);
    expect(ui().war!.startS).toBe(began);
    check();
  }, 60_000);

  it("a game saved before the war goes on before the war", async () => {
    prepare();
    ui().advanceTime(DAY);
    const g = savedFrom(ui()), info = infoOf(g), id = ui().game!;
    expect(info.before).toBe(true);
    const bytes = await packGame(g);
    ui().toStart();
    expect(ui().resume(id, await readGame(bytes))).toBe(true);
    expect(beforeWar(ui().world)).toBe(true);
    ui().advanceTime(H);
    ui().declareWar();
    const later = infoOf(savedFrom(ui()));
    expect(later.before).toBeUndefined();
    expect(later.timeS).toBe(H); // Day 1, 01:00
  });

  it("with two players the war starts after the turn in which one of them asks for it", () => {
    ui().startWar("gulf-1", { player: "A", control: { mode: "A" }, turnHours: 6 });
    ui().beginWar(true);
    const plan = (who: Side) => { ui().turnReady(); if (ui().turns!.phase === "report") ui().turnReady(); expect(ui().turns).toMatchObject({ who, phase: "plan" }); };
    plan("A"); ui().endTurn();
    plan("B"); ui().declareWar();
    expect(beforeWar(ui().world)).toBe(true);
    ui().declareWar(); // taken back
    expect(ui().turns!.begin).toBeUndefined();
    ui().declareWar(); ui().endTurn();
    expect(ui().world.beganS).toBe(6 * H);
    expect(ui().turns!.begin).toBeUndefined();
    expect(ui().war!.orders.at(-1)).toEqual({ t: 6 * H, kind: "begin" });
    expect(ui().war!.status.leftS).toBe(72 * H);
    plan("A"); ui().endTurn(); plan("B"); ui().endTurn();
    expect(ui().war!.status.leftS).toBe(66 * H);
  });
});

describe("every other way to play", () => {
  const free = () => { ui().freePlay("gulf"); ui().assignCountry("840", "A"); ui().assignCountry("634", "A"); ui().assignCountry("364", "B"); ui().setControl({ mode: "A" }); };

  it("free play opens before the war, and Start the war needs a country on both sides", () => {
    ui().freePlay("gulf");
    expect(beforeWar(ui().world)).toBe(true);
    ui().assignCountry("840", "A");
    ui().declareWar();
    expect(beforeWar(ui().world)).toBe(true);
    ui().assignCountry("364", "B");
    ui().openStrike();
    expect(ui().strike).toBeNull();
    expect(ui().notice!.text).toBe(NOT_YET);
    ui().advanceTime(H);
    ui().declareWar();
    expect(ui().world.beganS).toBe(H);
    expect(ui().war).toBeNull();
    ui().openStrike();
    expect(ui().strike).not.toBeNull();
    ui().resetDeployment(); // everything back, and so before the war again
    expect(beforeWar(ui().world)).toBe(true);
  });

  it("in free play forces move and time passes without limit, and the computer attacks nobody", () => {
    free();
    const unit = Object.values(ui().deployment.units).find((u) => u.country === "USA" && u.cls === "air-defence" && u.base !== "USA:al-udeid" && u.count > 0 && !ui().deployment.bases[u.base]!.atSea)!;
    ui().moveUnitTo(unit.id, "USA:al-udeid");
    ui().advanceTime(3 * DAY);
    runSkip();
    expect(ui().world.timeS).toBe(3 * DAY);
    expect(Object.values(ui().deployment.units).some((u) => u.id.startsWith(unit.id) && u.base === "USA:al-udeid" && !u.move)).toBe(true);
    expect(Object.values(ui().world.missions).filter((m) => m.kind !== "flight" || m.task === "strike")).toEqual([]);
  }, 60_000);

  it("a saved free play goes on before the war, and one from before this rule goes on as a war", async () => {
    free();
    const g = savedFrom(ui()), id = ui().game!;
    expect(infoOf(g)).toMatchObject({ kind: "free", before: true });
    const bytes = await packGame(g);
    ui().toStart();
    expect(ui().resume(id, await readGame(bytes))).toBe(true);
    expect(beforeWar(ui().world)).toBe(true);
    ui().toStart();
    const { beganS: _, ...old } = g.world;
    expect(ui().resume(id, { ...g, world: old })).toBe(true);
    ui().openStrike();
    expect(ui().strike).not.toBeNull();
  });

  it("two players in free play start the war after a turn", () => {
    free();
    ui().startTurns(3);
    ui().turnReady(); ui().declareWar();
    expect(beforeWar(ui().world)).toBe(true);
    ui().endTurn(); ui().turnReady(); ui().endTurn();
    expect(ui().world.beganS).toBe(3 * H);
  });

  it("a war left for free play stays before the war or in it", () => {
    prepare();
    ui().freePlay();
    expect(beforeWar(ui().world)).toBe(true);
    ui().startWar("gulf-1", { player: "A", control: { mode: "A" } });
    ui().freePlay(); // straight from the briefing
    expect(beforeWar(ui().world)).toBe(true);
    ui().startWar("gulf-1", { player: "A", control: { mode: "A" } });
    ui().beginWar();
    ui().freePlay();
    expect(beforeWar(ui().world)).toBe(false);
  });

  it("the wars of every region, ready scenarios and wars from the builder can all be prepared", () => {
    for (const c of [...CAMPAIGNS, ...PICKED_SCENARIOS.map((s) => campaignOf(s.scenario))]) {
      ui().startWar(c);
      ui().beginWar(true);
      ui().advanceTime(H);
      expect(beforeWar(ui().world), c.id).toBe(true);
      ui().declareWar();
      expect(ui().war!.status.leftS, c.id).toBe(c.lengthH * H);
    }
  }, 60_000);
});
