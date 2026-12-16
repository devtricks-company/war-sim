import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { checkSimFolder, checkSimSource } from "../scripts/boundaries";

const SRC = resolve(__dirname, "../src");
const fake = resolve(SRC, "sim/fake.ts");

describe("architecture: the simulation stays independent of the page", () => {
  it("src/sim imports nothing from render, ui, three.js, React or the browser", () => {
    expect(checkSimFolder(SRC)).toEqual([]);
  });

  it("catches an import from render", () => {
    const v = checkSimSource(fake, `import { mountGlobe } from "../render/globe";`, SRC);
    expect(v.map((x) => x.message)).toEqual([`sim must not import "../render/globe" (src/render)`]);
  });

  it("catches an import from ui, three.js and React", () => {
    const src = [
      `import { App } from "../ui/App";`,
      `import * as THREE from "three";`,
      `export { useState } from "react";`,
      `const m = await import("three/addons/controls/OrbitControls.js");`,
    ].join("\n");
    expect(checkSimSource(fake, src, SRC)).toHaveLength(4);
  });

  it("catches browser globals but ignores comments and property names", () => {
    const src = `// window is fine in a comment\nconst a = state.window;\nconst w = window.innerWidth;`;
    const v = checkSimSource(fake, src, SRC);
    expect(v).toHaveLength(1);
    expect(v[0]?.line).toBe(3);
  });

  it("allows shared, data and zod", () => {
    const src = `import { EARTH_RADIUS_M } from "../shared/geo";\nimport { PlatformSchema } from "../data";\nimport { z } from "zod";`;
    expect(checkSimSource(fake, src, SRC)).toEqual([]);
  });
});
