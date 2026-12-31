import { describe, expect, it } from "vitest";
import { EQUIPMENT } from "../src/data";
import { Wardrobe } from "../src/render/model3d/film/cut";
import { demosOf } from "../src/render/model3d/film/demos";
import { filmOf } from "../src/render/model3d/film/films";
import { checkFilm } from "./film-check";

describe("films of the 3D view", () => {
  it("shows every type in action, with real models and places", () => {
    for (const e of EQUIPMENT) {
      const demos = demosOf(e.id, e.origin), w = new Wardrobe();
      expect(demos.length, e.id).toBeGreaterThan(0);
      expect(new Set(demos.map((d) => d.title)).size, e.id).toBe(demos.length);
      for (const d of demos) {
        const film = filmOf(d.act, w);
        checkFilm(film, `${e.id}, ${d.title}`);
        expect(film.cuts.some((c) => c.actors.some((a) => a.id === e.id)), `${e.id} is in "${d.title}"`).toBe(true);
      }
      w.dispose();
    }
  }, 900_000);
});
