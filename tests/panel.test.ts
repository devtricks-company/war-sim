import { readFileSync, readdirSync } from "node:fs";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LineKeeper, sameMarkers } from "../src/render/keep";
import type { BaseMarker } from "../src/render";
import { followState, onlyClock } from "../src/ui/panel";
import { useUi } from "../src/ui/store";

// The screen follows a running clock at a calmer pace, so the war plays smoothly. What the player does shows at once.

const ui = () => useUi.getState();

describe("the screen while the clock runs", () => {
  beforeEach(() => { vi.useFakeTimers(); ui().startWar("gulf-1"); ui().beginWar(); ui().setSpeed(600); });
  afterEach(() => { ui().setPlaying(false); vi.useRealTimers(); });

  it("shows steps of the clock at most once per pause, and always the newest", () => {
    const seen: number[] = [];
    ui().setPlaying(true);
    const off = followState(500, (s) => seen.push(s.world.timeS));
    const start = ui().world.timeS;
    for (let i = 0; i < 20; i++) { ui().tick(0.1); vi.advanceTimersByTime(100); }
    vi.advanceTimersByTime(500);
    off();
    expect(ui().world.timeS - start).toBe(1200);
    expect(seen.length).toBeGreaterThanOrEqual(4);
    expect(seen.length).toBeLessThanOrEqual(6);
    expect(seen.at(-1)).toBe(ui().world.timeS);
  });

  it("shows what the player does at once", () => {
    ui().setPlaying(true);
    ui().tick(0.1);
    const show = vi.fn();
    const off = followState(500, show);
    ui().tick(0.1);
    expect(show).toHaveBeenCalledTimes(1);
    ui().tick(0.1);
    expect(show).toHaveBeenCalledTimes(1); // waits
    ui().toggleRecon();
    expect(show).toHaveBeenCalledTimes(2);
    ui().tick(0.1);
    ui().setPlaying(false);
    expect(show).toHaveBeenCalledTimes(3); // a pause shows where the war stands
    off();
  });

  it("knows a step of the clock from anything else", () => {
    ui().setPlaying(true);
    const a = ui();
    ui().tick(0.1);
    expect(onlyClock(a, ui())).toBe(true);
    expect(onlyClock(a, { ...ui(), notice: { kind: "alert", text: "A loss", n: 1 } })).toBe(false);
    expect(onlyClock(a, { ...ui(), war: { ...ui().war!, phase: "ended" } })).toBe(false);
    expect(onlyClock(a, { ...a, world: { ...a.world } })).toBe(false); // an order: the time stands still
  });
});

describe("the map draws only what changed", () => {
  it("keeps the lines that stay the same", () => {
    const group = new THREE.Group(), keeper = new LineKeeper(group), route = [{ lat: 1, lon: 2 }];
    const make = vi.fn(() => new THREE.Line());
    keeper.show([{ key: "a", from: [route], make }, { key: "b", from: [route], make }]);
    const first = group.children[0];
    keeper.show([{ key: "a", from: [route], make }, { key: "b", from: [[...route]], make }]);
    expect(make).toHaveBeenCalledTimes(3); // only b was made again
    expect(group.children).toContain(first);
    expect(group.children.length).toBe(2);
    keeper.show([]);
    expect(group.children.length).toBe(0);
  });

  it("sees when a base icon looks different", () => {
    const m: BaseMarker = { id: "x", name: "X", lat: 1, lon: 2, icon: "A", cls: "side-a", badge: "12", priority: 1, ships: [{ unit: "u", name: "U", svg: "<svg/>", selected: false }] };
    expect(sameMarkers([m], [{ ...m, ships: m.ships!.map((s) => ({ ...s })) }])).toBe(true);
    expect(sameMarkers([m], [{ ...m, badge: "11" }])).toBe(false);
    expect(sameMarkers([m], [{ ...m, ships: [{ ...m.ships![0]!, selected: true }] }])).toBe(false);
    expect(sameMarkers([m], [])).toBe(false);
  });
});

describe("panels", () => {
  it("read the state with usePanel, so a step of the clock does not draw them all again", () => {
    const dir = new URL("../src/ui/", import.meta.url);
    const wrong = readdirSync(dir).filter((f) => f.endsWith(".tsx") && /\buseUi\(\)/.test(readFileSync(new URL(f, dir), "utf8")));
    expect(wrong).toEqual([]);
  });
});
