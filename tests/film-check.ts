import { expect } from "vitest";
import type { Film } from "../src/render/model3d/film/cut";

/** Everybody has a model and a place at every moment, and the camera looks at something. */
export function checkFilm(film: Film, what: string): void {
  expect(film.cuts.length, what).toBeGreaterThan(0);
  for (const c of film.cuts) {
    const w = `${what}: ${c.name}`, ok = (p: readonly number[]) => p.every((x) => Number.isFinite(x) && Math.abs(x) < 1e5);
    expect(c.length, w).toBeGreaterThan(3);
    expect(c.length, w).toBeLessThan(20);
    expect(c.text.length, w).toBeGreaterThan(8);
    expect(c.text, w).not.toMatch(/undefined|NaN|\s\s|@|__/);
    expect(c.actors.length, w).toBeGreaterThan(0);
    for (const t of [0, c.length * 0.37, c.length * 0.74, c.length]) {
      const cam = c.cam(t);
      if (!ok([...cam.eye, ...cam.look, cam.fov]) || Math.hypot(cam.eye[0] - cam.look[0], cam.eye[1] - cam.look[1], cam.eye[2] - cam.look[2]) < 0.5) throw new Error(`${w}: camera at ${t}`);
      for (const a of c.actors) if (t >= a.from && t <= a.to && !ok([...a.at(t), ...(a.nose?.(t) ?? []), a.roll?.(t) ?? 0])) throw new Error(`${w}: ${a.id} at ${t}`);
      for (const l of c.lines) if (t >= l.t0 && t <= l.t1 && !ok([...l.from(t), ...l.to(t)])) throw new Error(`${w}: line at ${t}`);
    }
    for (const p of c.puffs) if (!ok([...p.at, ...(p.v ?? []), p.t, p.life])) throw new Error(`${w}: smoke`);
  }
}
