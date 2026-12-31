import { existsSync, readFileSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Crowd, NEVER } from "../src/render/base3d/crowd";
import { deckSpots, deckTop } from "../src/render/base3d/decks";
import { modelFor } from "../src/render/base3d/models";
import { Pace } from "../src/render/look/pace";
import { SHIPS } from "../src/render/model3d/ships";

/** Light, surfaces and speed of the 3D views (src/render/look), and what stands at a base (src/render/base3d). */
describe("the look of the 3D views", () => {
  it("has every picture that the surfaces ask for", () => {
    const names = [...readFileSync("src/render/look/pictures.ts", "utf8").match(/export type PictureName = ([^;]+);/)![1]!.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
    expect(names.length).toBeGreaterThan(10);
    for (const n of names) expect(existsSync(`public/surface/${n}.jpg`), n).toBe(true);
  });

  it("gets plainer when pictures take too long, and better again when there is time", () => {
    const p = new Pace(), run = (dt: number, n: number) => { for (let i = 0; i < n; i++) p.took(dt); };
    run(1 / 60, 600);
    expect([p.scale, p.full]).toEqual([1, true]);
    // One hitch, for example while something new is made, changes nothing.
    p.took(0.5); run(1 / 60, 100);
    expect(p.scale).toBe(1);
    run(0.05, 120);
    expect(p.scale).toBeLessThan(1);
    run(0.05, 600);
    expect(p.full).toBe(false);
    run(1 / 60, 20_000);
    expect([p.scale, p.full]).toEqual([1, true]);
  });

  it("puts aircraft on the deck of a ship, not beside it", () => {
    let decks = 0;
    for (const id of Object.keys(SHIPS)) {
      const m = modelFor(id, "navy"), spots = deckSpots(id);
      expect(deckTop(id), id).toBeGreaterThan(0);
      if (spots.length) decks++;
      for (const s of spots) { expect(Math.abs(s.z), id).toBeLessThan(m.length / 2); expect(Math.abs(s.x), id).toBeLessThan(m.span * 0.6); }
    }
    expect(decks).toBeGreaterThan(2);
  });

  it("draws each item of a crowd once, near or far, and burns the right one", () => {
    const at = [0, 1, 2, 3].map((i) => ({ x: i * 10, y: 1, z: 0, turn: 0 })), mesh = (n: number) => new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), n);
    const far = mesh(4), c = new Crowd("f-16", "aircraft", at, far, 15, 2), near = mesh(4); near.geometry = far.geometry.clone();
    expect(far.count).toBe(4);
    c.hit[2] = 7;
    c.fill(near, [2, 3], 3); c.fill(far, [0, 1], 2);
    const M = new THREE.Matrix4(), x = (m: THREE.InstancedMesh) => Array.from({ length: m.count }, (_, i) => { m.getMatrixAt(i, M); return [M.elements[12], M.elements[13]]; });
    expect(x(near)).toEqual([[20, 4], [30, 4]]);
    expect(x(far)).toEqual([[0, 3], [10, 3]]);
    expect(near.geometry.getAttribute("aHit").getX(0)).toBe(7);
    expect(near.geometry.getAttribute("aHit").getX(1)).toBe(NEVER);
  });
});
