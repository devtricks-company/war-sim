import { afterEach, describe, expect, it } from "vitest";
import { packText, unpackText } from "../src/shared";
import { ENGINE_VERSION } from "../src/sim";
import { gameChanged, infoOf, packGame, readGame, savedFrom, worthSaving, type SavedGame } from "../src/ui/savegame";
import { useUi } from "../src/ui/store";

// A saved game goes on exactly as if it had never been closed.

const ui = () => useUi.getState();
const H = 3600;
const begin = (id = "gulf-1") => { ui().startWar(id, { player: "A", control: { mode: "A" } }); ui().beginWar(); };
/** Kept, closed, and opened again. */
async function again(): Promise<SavedGame> {
  const id = ui().game!, bytes = await packGame(savedFrom(ui()));
  ui().toStart();
  expect(ui().war).toBeNull();
  const g = await readGame(bytes);
  expect(ui().resume(id, g)).toBe(true);
  expect(ui().game).toBe(id);
  return g;
}
/** A strike on the first enemy base that the game has a suggestion for. */
function strike(): void {
  const s = ui();
  for (const b of Object.values(s.deployment.bases).filter((b) => b.country === "IRN" && !b.atSea).slice(0, 12)) {
    s.addStrikeTargetById(`base:${b.id}`);
    if (ui().strike?.plan?.ok) { ui().launchStrike(); return; }
    ui().cancelStrike();
  }
  throw new Error("no strike possible");
}

afterEach(() => ui().toStart());

describe("packing", () => {
  it("writes what is shared once, and shares it again", () => {
    const base = { name: "Al Dhafra", at: [24.2, 54.5] }, hours = [{ base, n: 1 }, { base, n: 2 }];
    const text = packText({ hours, last: hours[1], gone: undefined, far: Infinity });
    expect(text.match(/Al Dhafra/g)).toHaveLength(1);
    const back = unpackText(text) as { hours: typeof hours; last: unknown; far: number };
    expect(back).toEqual({ hours, last: hours[1], far: Infinity });
    expect(back.hours[0]!.base).toBe(back.hours[1]!.base);
    expect(back.last).toBe(back.hours[1]);
  });
  it("refuses what is not a pack", () => {
    expect(() => unpackText("[]")).toThrow();
    expect(() => unpackText('{"table":[],"root":{"$ref":3}}')).toThrow();
  });
});

describe("saved games", () => {
  it("a war goes on with the same result, and its truth replay still works", async () => {
    begin();
    for (let i = 0; i < 5; i++) ui().advanceTime(H);
    strike();
    ui().advanceTime(4 * H + 1234);
    const going = ui();
    ui().advanceTime(12 * H);
    const without = JSON.stringify(ui().world), orders = ui().war!.orders;

    useUi.setState(going, true);
    const g = await again();
    expect(g.war!.snaps.length).toBe(going.war!.snaps.length);
    expect(g.war!.snaps[3]!.deployment.countries).toBe(g.war!.snaps[4]!.deployment.countries); // one object, not two
    expect(ui().war).toMatchObject({ phase: "playing", shared: false });
    expect(ui().playing).toBe(false);
    ui().advanceTime(12 * H);
    expect(JSON.stringify(ui().world)).toBe(without);
    expect(ui().war!.orders).toEqual(orders);
  }, 60_000);

  it("a finished war opens with its result and replay", async () => {
    begin();
    strike();
    for (let i = 0; i < 80 && ui().war!.phase === "playing"; i++) ui().advanceTime(H);
    expect(ui().war!.phase).toBe("ended");
    const { status, final } = ui().war!;
    ui().openReplay();
    ui().setReplayT(30 * H + 600);
    const then = JSON.stringify(ui().world);
    const g = await again(); // kept as it ended, also from the middle of the replay
    expect(infoOf(g)).toMatchObject({ phase: "ended", outcome: status.outcome, score: status.score, leftS: null });
    expect(ui().war).toMatchObject({ phase: "ended", status });
    expect(ui().world.timeS).toBe(final!.timeS);
    ui().openReplay();
    ui().setReplayT(30 * H + 600);
    expect(JSON.stringify(ui().world)).toBe(then);
  }, 60_000);

  it("two players: the screen is covered first, and the right one goes on", async () => {
    ui().startWar("gulf-1", { player: "A", control: { mode: "A" }, turnHours: 3 });
    ui().beginWar(); ui().turnReady(); ui().turnReady(); ui().endTurn(); ui().turnReady(); ui().turnReady();
    expect(ui().turns).toMatchObject({ who: "B", phase: "plan" });
    const g = await again();
    expect(infoOf(g).side).toBe("Two players, taking turns");
    expect(ui().turns).toMatchObject({ who: "B", phase: "cover", round: 1 });
    ui().turnReady(); ui().turnReady(); ui().endTurn();
    expect(ui().world.timeS).toBe(3 * H);
    expect(ui().turns).toMatchObject({ who: "A", phase: "cover", round: 2 });
  });

  it("free play is kept once both sides have a country", async () => {
    ui().freePlay("gulf");
    expect(worthSaving(ui())).toBe(false);
    ui().assignCountry("840", "A");
    ui().assignCountry("364", "B");
    expect(worthSaving(ui())).toBe(true);
    ui().setControl({ mode: "A" });
    ui().advanceTime(2 * H);
    const g = await again();
    expect(infoOf(g)).toMatchObject({ title: "Free play: United States against Iran", kind: "free", phase: "playing", leftS: null, score: null, timeS: 2 * H });
    expect(ui().war).toBeNull();
    expect(ui().setup.B.countries).toEqual(["364"]);
    ui().advanceTime(H);
    expect(ui().world.timeS).toBe(3 * H);
  });

  it("knows what is worth saving, and when something happened", () => {
    ui().startWar("gulf-1");
    const first = ui().game;
    expect(worthSaving(ui())).toBe(false); // only the briefing
    ui().beginWar();
    expect(worthSaving(ui())).toBe(true);
    const a = ui();
    ui().toggleRecon();
    expect(gameChanged(a, ui())).toBe(false);
    ui().advanceTime(60);
    expect(gameChanged(a, ui())).toBe(true);
    ui().startWar("gulf-1");
    expect(ui().game).not.toBe(first); // starting again does not write over the war before
    ui().openBuilder();
    expect(ui().game).toBeNull();
  });

  it("a game of an older version goes on when it can, and says so when it cannot", async () => {
    begin();
    ui().advanceTime(H);
    const g = await readGame(await packGame(savedFrom(ui())));
    ui().toStart();
    const old = { ...g, world: { ...g.world, engineVersion: "0.40.0" } };
    expect(ui().resume("g1", old)).toBe(true);
    expect(ui().war!.engine).toBe("0.40.0");
    expect(ui().notice!.text).toMatch(/today's rules/);
    ui().toStart();
    expect(ui().resume("g1", { ...old, world: { ...old.world, missions: null as never } })).toBe(false);
    expect(ui().war).toBeNull();
    expect(ui().notice!.text).toMatch(/older version/);
    expect(infoOf(g).engine).toBe(ENGINE_VERSION);
    await expect(readGame(new Uint8Array([1, 2, 3]))).rejects.toThrow();
  });
});
